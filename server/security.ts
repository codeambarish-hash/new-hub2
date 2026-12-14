import crypto from 'crypto';
import type { Request, Response } from 'express';
import type { MemberRole } from '../src/types/teamhub';

const EPHEMERAL_DEV_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : EPHEMERAL_DEV_SECRET;
}

export function getEncryptionKeyVersion(): number {
  const raw = Number(process.env.ENCRYPTION_KEY_VERSION);
  return Number.isInteger(raw) && raw >= 1 ? raw : 1;
}

export function getAppBaseUrl(req?: Request): string {
  const configured = process.env.APP_BASE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  if (req) {
    const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol || 'http';
    const host = (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim() || req.get('host');
    if (host) return `${proto}://${host}`;
  }
  return 'http://localhost:3000';
}

export function generateSecureTeamId(): string {
  return `team_${crypto.randomBytes(9).toString('hex')}`;
}

export function generateUniqueSixDigitCode(existingCodes: Set<string>): string {
  for (let attempt = 0; attempt < 100; attempt++) {
    const code = String(crypto.randomInt(100000, 1000000));
    if (!existingCodes.has(code)) return code;
  }
  return String(crypto.randomInt(100000, 1000000));
}

export function generateManagementCredential(): string {
  return `THV2-${crypto.randomBytes(18).toString('base64url')}`;
}

export function hashCredential(rawSecret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(rawSecret, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyCredential(rawSecret: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(rawSecret, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export interface SessionTokenPayload {
  sid: string;
  teamId: string;
  memberId: string;
  role: MemberRole;
  kind: 'member' | 'pending';
  ver: number;
  iat: number;
  exp: number;
}

const DEFAULT_TOKEN_TTL_SEC = 60 * 60 * 24 * 14; // 14 days

export function signSessionToken(
  input: Omit<SessionTokenPayload, 'sid' | 'iat' | 'exp'>,
  ttlSeconds = DEFAULT_TOKEN_TTL_SEC
): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionTokenPayload = {
    ...input,
    sid: crypto.randomBytes(12).toString('hex'),
    iat: now,
    exp: now + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionTokenPayload;
    const now = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp < now) return null;
    if (!payload.teamId || !payload.memberId || !payload.sid) return null;
    return payload;
  } catch {
    return null;
  }
}

export const SESSION_COOKIE_NAME = 'teamhub_v2_sessions';

export function parseCookieHeader(header?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

export function readSessionTokenJar(req: Request): Record<string, string> {
  const cookies = parseCookieHeader(req.headers.cookie);
  const raw = cookies[SESSION_COOKIE_NAME];
  if (!raw) return {};
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as Record<string, unknown>;
    const jar: Record<string, string> = {};
    for (const [teamId, token] of Object.entries(parsed)) {
      if (isValidTeamId(teamId) && typeof token === 'string') {
        jar[teamId] = token;
      }
    }
    return jar;
  } catch {
    return {};
  }
}

export function writeSessionTokenJar(
  req: Request,
  res: Response,
  jar: Record<string, string>
): void {
  const entries = Object.entries(jar).slice(-12);
  const encoded = Buffer.from(JSON.stringify(Object.fromEntries(entries)), 'utf8').toString('base64url');
  const isHttps =
    req.secure ||
    (typeof req.headers['x-forwarded-proto'] === 'string' &&
      req.headers['x-forwarded-proto'].split(',')[0].trim() === 'https');

  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(encoded)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${DEFAULT_TOKEN_TTL_SEC}`,
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function extractRequestTokenForTeam(req: Request, teamId: string): string | null {
  const auth = req.headers.authorization;
  if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
    const bearer = auth.slice(7).trim();
    if (bearer) return bearer;
  }
  const jar = readSessionTokenJar(req);
  return jar[teamId] ?? null;
}

export function verifyCsrfProtection(req: Request): boolean {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase())) return true;
  if (req.headers.authorization?.startsWith('Bearer ')) return true;
  if (req.headers['x-requested-with'] === 'TeamHub-V2') return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim() || req.get('host');
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return true;
    } catch {
      return false;
    }
  }
  return false;
}

export type PermissionAction =
  | 'read_team'
  | 'manage_team'
  | 'delete_team'
  | 'manage_security'
  | 'rotate_keys'
  | 'manage_members'
  | 'manage_invitations'
  | 'approve_requests'
  | 'manage_projects'
  | 'manage_announcements'
  | 'assign_tasks'
  | 'update_assigned_task'
  | 'create_todo'
  | 'chat'
  | 'upload_file'
  | 'add_expense';

export function normalizeRole(role: string): MemberRole {
  if (role === 'Team Owner') return 'Team Owner';
  if (role === 'Team Leader' || role === 'Team Admin' || role === 'Team Lead') return role;
  return 'Member';
}

export function isOwnerRole(role: MemberRole): boolean {
  return role === 'Team Owner';
}

export function isLeaderOrAbove(role: MemberRole): boolean {
  return (
    role === 'Team Owner' ||
    role === 'Team Leader' ||
    role === 'Team Admin' ||
    role === 'Team Lead'
  );
}

export function canPerform(role: MemberRole, action: PermissionAction): boolean {
  if (isOwnerRole(role)) return true;

  switch (action) {
    case 'delete_team':
    case 'manage_security':
    case 'rotate_keys':
      return false;
    case 'manage_team':
    case 'manage_members':
    case 'manage_invitations':
    case 'approve_requests':
    case 'manage_projects':
    case 'manage_announcements':
    case 'assign_tasks':
      return isLeaderOrAbove(role);
    case 'read_team':
    case 'update_assigned_task':
    case 'create_todo':
    case 'chat':
    case 'upload_file':
    case 'add_expense':
      return true;
    default:
      return false;
  }
}

export function isValidTeamId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(value);
}

export function isValidSixDigitCode(value: unknown): value is string {
  return typeof value === 'string' && /^\d{6}$/.test(value);
}

export function sanitizeText(value: unknown, maxLength = 240): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

export function isSafeMediaUrl(value: unknown): boolean {
  if (typeof value !== 'string' || !value.trim()) return true;
  const trimmed = value.trim();
  if (/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed.length <= 350_000;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export class SlidingWindowRateLimiter {
  private hits = new Map<string, number[]>();

  check(key: string, maxRequests: number, windowMs: number, now = Date.now()): {
    allowed: boolean;
    remaining: number;
    retryAfterSec: number;
  } {
    const cutoff = now - windowMs;
    const recent = (this.hits.get(key) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= maxRequests) {
      const oldest = recent[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      this.hits.set(key, recent);
      return { allowed: false, remaining: 0, retryAfterSec };
    }
    recent.push(now);
    this.hits.set(key, recent);
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - recent.length),
      retryAfterSec: 0,
    };
  }
}

export function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}
