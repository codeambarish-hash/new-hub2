import type { EncryptedEnvelope, WrappedVaultKey } from '../types/teamhub';

const PBKDF2_ITERATIONS = 210_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;

function getSubtle(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API is unavailable in this environment.');
  }
  return subtle;
}

function getRandomBytes(length: number): Uint8Array<ArrayBuffer> {
  const buf = new ArrayBuffer(length);
  const bytes = new Uint8Array(buf);
  globalThis.crypto.getRandomValues(bytes);
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  if (typeof Buffer !== 'undefined') {
    const nodeBuf = Buffer.from(b64, 'base64');
    const ab = new ArrayBuffer(nodeBuf.length);
    const out = new Uint8Array(ab);
    out.set(nodeBuf);
    return out;
  }
  const binary = atob(b64);
  const ab = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(ab);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Generates a cryptographically secure random 256-bit AES-GCM Team Vault Data Encryption Key (DEK).
 */
export async function generateTeamVaultKey(): Promise<CryptoKey> {
  return getSubtle().generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
}

/**
 * Derives a 256-bit AES-GCM key-wrapping key from a user passphrase using PBKDF2-SHA256.
 */
async function derivePassphraseKey(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations = PBKDF2_ITERATIONS
): Promise<CryptoKey> {
  const subtle = getSubtle();
  const enc = new TextEncoder();
  const baseKey = await subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['wrapKey', 'unwrapKey']
  );
}

/**
 * Wraps (encrypts) the Team Vault DEK using a passphrase-derived PBKDF2 AES-256-GCM wrapping key.
 * Safe to store in shared team metadata; cannot be unwrapped without the passphrase.
 */
export async function wrapTeamVaultKey(
  vaultKey: CryptoKey,
  passphrase: string,
  keyVersion = 1
): Promise<WrappedVaultKey> {
  if (!passphrase || passphrase.trim().length < 6) {
    throw new Error('Vault passphrase must be at least 6 characters.');
  }
  const subtle = getSubtle();
  const salt = getRandomBytes(SALT_BYTES);
  const iv = getRandomBytes(IV_BYTES);
  const wrappingKey = await derivePassphraseKey(passphrase, salt, PBKDF2_ITERATIONS);

  const wrappedRaw = await subtle.wrapKey('raw', vaultKey, wrappingKey, {
    name: 'AES-GCM',
    iv,
  });

  return {
    alg: 'PBKDF2-AES-256-GCM',
    iterations: PBKDF2_ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    wrappedKey: bytesToBase64(new Uint8Array(wrappedRaw)),
    keyVersion,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Unwraps the Team Vault DEK using the authorized member's passphrase.
 * Throws if the passphrase is incorrect or the wrapped key was tampered with.
 */
export async function unwrapTeamVaultKey(
  wrapped: WrappedVaultKey,
  passphrase: string
): Promise<CryptoKey> {
  if (wrapped.alg !== 'PBKDF2-AES-256-GCM') {
    throw new Error(`Unsupported wrapped key algorithm: ${wrapped.alg}`);
  }
  const subtle = getSubtle();
  const salt = base64ToBytes(wrapped.salt);
  const iv = base64ToBytes(wrapped.iv);
  const wrappedBytes = base64ToBytes(wrapped.wrappedKey);
  const wrappingKey = await derivePassphraseKey(passphrase, salt, wrapped.iterations);

  return subtle.unwrapKey(
    'raw',
    wrappedBytes,
    wrappingKey,
    { name: 'AES-GCM', iv },
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypts plaintext with AES-256-GCM using a fresh 96-bit random IV.
 */
export async function encryptVaultText(
  plaintext: string,
  vaultKey: CryptoKey,
  keyVersion = 1
): Promise<EncryptedEnvelope> {
  const subtle = getSubtle();
  const iv = getRandomBytes(IV_BYTES);
  const encoded = new TextEncoder().encode(plaintext);

  const cipherBuffer = await subtle.encrypt(
    { name: 'AES-GCM', iv },
    vaultKey,
    encoded
  );

  return {
    alg: 'AES-256-GCM',
    keyVersion,
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(cipherBuffer)),
  };
}

/**
 * Decrypts an AES-256-GCM encrypted envelope. Throws on wrong key or integrity tamper.
 */
export async function decryptVaultText(
  envelope: EncryptedEnvelope,
  vaultKey: CryptoKey
): Promise<string> {
  if (envelope.alg !== 'AES-256-GCM') {
    throw new Error(`Unsupported encryption algorithm: ${envelope.alg}`);
  }
  const subtle = getSubtle();
  const iv = base64ToBytes(envelope.iv);
  const ciphertext = base64ToBytes(envelope.ciphertext);

  const plainBuffer = await subtle.decrypt(
    { name: 'AES-GCM', iv },
    vaultKey,
    ciphertext
  );

  return new TextDecoder().decode(plainBuffer);
}

/**
 * Generates a fresh 256-bit DEK and wraps it under a new passphrase/version for key rotation.
 */
export async function rotateTeamVaultKey(
  newPassphrase: string,
  nextKeyVersion: number
): Promise<{ vaultKey: CryptoKey; wrappedVaultKey: WrappedVaultKey }> {
  const vaultKey = await generateTeamVaultKey();
  const wrappedVaultKey = await wrapTeamVaultKey(vaultKey, newPassphrase, nextKeyVersion);
  return { vaultKey, wrappedVaultKey };
}
