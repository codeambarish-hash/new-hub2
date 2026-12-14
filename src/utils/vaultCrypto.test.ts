import assert from 'node:assert/strict';
import test from 'node:test';
import {
  decryptVaultText,
  encryptVaultText,
  generateTeamVaultKey,
  rotateTeamVaultKey,
  unwrapTeamVaultKey,
  wrapTeamVaultKey,
} from './vaultCrypto.ts';

test('AES-256-GCM encryptVaultText & decryptVaultText round-trips with unique IVs', async () => {
  const key = await generateTeamVaultKey();
  const plaintext = 'INVICTUS launch checklist — confidential roadmap';

  const env1 = await encryptVaultText(plaintext, key, 1);
  const env2 = await encryptVaultText(plaintext, key, 1);

  assert.equal(env1.alg, 'AES-256-GCM');
  assert.equal(env1.keyVersion, 1);
  assert.notEqual(env1.iv, env2.iv, 'Each encryption must use a fresh random 96-bit IV');
  assert.notEqual(env1.ciphertext, plaintext);
  assert.notEqual(env1.ciphertext, env2.ciphertext);

  const decrypted1 = await decryptVaultText(env1, key);
  const decrypted2 = await decryptVaultText(env2, key);
  assert.equal(decrypted1, plaintext);
  assert.equal(decrypted2, plaintext);
});

test('PBKDF2 key wrapping unwraps with right passphrase and rejects wrong passphrase', async () => {
  const dek = await generateTeamVaultKey();
  const wrapped = await wrapTeamVaultKey(dek, 'super-secret-passphrase', 1);

  assert.equal(wrapped.alg, 'PBKDF2-AES-256-GCM');
  assert.ok(wrapped.iterations >= 200_000);

  const unwrapped = await unwrapTeamVaultKey(wrapped, 'super-secret-passphrase');
  const encrypted = await encryptVaultText('Shared vault note', dek, 1);
  assert.equal(await decryptVaultText(encrypted, unwrapped), 'Shared vault note');

  await assert.rejects(
    () => unwrapTeamVaultKey(wrapped, 'wrong-passphrase'),
    'Wrong passphrase must fail AES-GCM authentication tag verification'
  );
});

test('AES-GCM decrypt rejects tampered ciphertext', async () => {
  const key = await generateTeamVaultKey();
  const envelope = await encryptVaultText('Tamper check payload', key, 1);

  const bytes = Buffer.from(envelope.ciphertext, 'base64');
  bytes[0] = bytes[0] ^ 0xff;
  const tampered = { ...envelope, ciphertext: bytes.toString('base64') };

  await assert.rejects(
    () => decryptVaultText(tampered, key),
    'Tampered ciphertext must be rejected by AES-GCM tag verification'
  );
});

test('rotateTeamVaultKey generates a distinct versioned key', async () => {
  const v1 = await rotateTeamVaultKey('passphrase-v1', 1);
  const v2 = await rotateTeamVaultKey('passphrase-v2', 2);

  assert.equal(v1.wrappedVaultKey.keyVersion, 1);
  assert.equal(v2.wrappedVaultKey.keyVersion, 2);

  const msgV2 = await encryptVaultText('Rotated secret', v2.vaultKey, 2);
  assert.equal(await decryptVaultText(msgV2, v2.vaultKey), 'Rotated secret');
  await assert.rejects(() => decryptVaultText(msgV2, v1.vaultKey));
});
