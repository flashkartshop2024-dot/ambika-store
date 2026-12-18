import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { Request, Response } from 'express';
import nodemailer from 'nodemailer';
import QRCode from 'qrcode';
import type {
  AdminPublicProfile,
  AdminSecurityLog,
  AdminSessionInfo,
  CustomerAddress,
  UserRole,
} from '../src/types/store.ts';

// Runtime HMAC signing secret (process.env.AMBIKA_SERVER_SECRET or secure runtime fallback)
const SERVER_HMAC_SECRET =
  process.env.AMBIKA_SERVER_SECRET || crypto.randomBytes(32).toString('hex');

const COMMON_WEAK_PASSWORDS = new Set([
  'password1234',
  'password@123',
  'admin@123456',
  'ambika@12345',
  'ambikastore12',
  '123456789012',
  'qwertyuiop12',
  'welcome@1234',
  'letmein12345',
  'administrator',
]);

export const ADMIN_SESSION_COOKIE = 'ambika_admin_sid';
export const ADMIN_CHALLENGE_COOKIE = 'ambika_admin_2fa';
export const ADMIN_TRUSTED_COOKIE = 'ambika_admin_td';

export const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
export const ADMIN_CHALLENGE_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const ADMIN_OTP_TTL_MS = Number(process.env.ADMIN_OTP_TTL_SECONDS || 300) * 1000; // 5 mins default
export const ADMIN_TRUSTED_DEVICE_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
export const MAX_OTP_ATTEMPTS = 5;

export interface CustomerDbRecord {
  customerId: string;
  fullName: string;
  email: string;
  mobileNumber: string;
  whatsappNumber: string;
  emailVerified: boolean;
  accountCreatedAt: string;
  lastLoginAt: string;
  addresses: CustomerAddress[];
}

export interface OwnerAdminDbRecord {
  adminId: string;
  username: string;
  usernameLower: string;
  registeredEmail: string;
  emailVerified: boolean;
  passwordHash: string;
  twoFactorEnabled: boolean;
  totpEnabled: boolean;
  totpSecret: string;
  createdAt: string;
  lastLogin?: string;
}

export interface UserRoleRecord {
  userId: string;
  role: UserRole;
  assignedBy: string;
  createdAt: string;
}

export interface CustomerSessionRecord {
  sessionId: string;
  customerId: string;
  email: string;
  createdAt: string;
  expiresAt: string;
}

export interface AdminSessionRecord {
  sessionId: string;
  adminId: string;
  username: string;
  tokenHash: string;
  deviceInformation: string;
  ipAddress: string;
  createdAt: string;
  expiresAt: string;
  lastActiveAt: string;
}

export interface AdminTrustedDeviceRecord {
  deviceId: string;
  adminId: string;
  tokenHash: string;
  uaHash: string;
  deviceLabel: string;
  createdAt: string;
  expiresAt: string;
}

export interface AdminOtpRecord {
  id: string;
  purpose: 'setup_email' | 'login_2fa' | 'password_reset' | 'email_change';
  targetEmail: string;
  adminId?: string;
  otpHash: string;
  salt: string;
  expiresAt: number;
  attempts: number;
  lastSentAt: number;
  used: boolean;
}

export interface AdminPreAuthChallengeRecord {
  challengeId: string;
  tokenHash: string;
  adminId: string;
  username: string;
  registeredEmail: string;
  expiresAt: number;
  attempts: number;
  used: boolean;
}

// --- In-memory Rate Limiter ---
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const existing = rateBuckets.get(key);
  if (!existing || now > existing.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (existing.count >= maxRequests) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)) };
  }
  existing.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

// --- Hashing & Crypto Helpers ---
export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function hmacOtpHash(salt: string, otp: string): string {
  return crypto.createHmac('sha256', SERVER_HMAC_SECRET).update(`${salt}:${otp}`).digest('hex');
}

export function verifyOtpHash(salt: string, otp: string, expectedHash: string): boolean {
  const candidate = hmacOtpHash(salt, otp);
  const a = Buffer.from(candidate, 'utf8');
  const b = Buffer.from(expectedHash, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function hashAdminPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyAdminPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function validateStrongPassword(password: string, username?: string): { valid: boolean; error?: string } {
  if (typeof password !== 'string' || password.length < 12) {
    return { valid: false, error: 'Password must be at least 12 characters long.' };
  }
  if (password.length > 128) {
    return { valid: false, error: 'Password must not exceed 128 characters.' };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, error: 'Password must include at least one uppercase letter.' };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, error: 'Password must include at least one lowercase letter.' };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, error: 'Password must include at least one number.' };
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return { valid: false, error: 'Password must include at least one special character (e.g. @, #, !, $).' };
  }
  const lower = password.toLowerCase();
  if (COMMON_WEAK_PASSWORDS.has(lower)) {
    return { valid: false, error: 'This password is too common. Please choose a unique passphrase.' };
  }
  if (username && username.length >= 3 && lower.includes(username.toLowerCase())) {
    return { valid: false, error: 'Password must not contain your Admin ID / Username.' };
  }
  return { valid: true };
}

export function validateAdminUsername(username: string): { valid: boolean; error?: string } {
  const clean = username.trim();
  if (!/^[a-zA-Z0-9_.-]{4,32}$/.test(clean)) {
    return {
      valid: false,
      error: 'Admin ID must be 4–32 characters and use only letters, numbers, dots, underscores, or hyphens.',
    };
  }
  return { valid: true };
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const visible = local.length <= 2 ? local[0] || '*' : `${local.slice(0, 2)}***`;
  return `${visible}@${domain}`;
}

// --- TOTP (RFC 6238) ---
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateTotpSecret(): string {
  const bytes = crypto.randomBytes(20);
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function base32Decode(base32: string): Buffer {
  const clean = base32.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function computeTotpForCounter(secret: string, counter: number): string {
  const key = base32Decode(secret);
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', key).update(msg).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binCode =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binCode % 1_000_000).padStart(6, '0');
}

export function verifyTotpToken(
  secret: string,
  code: string,
  adminId: string,
  usedTotpWindows: Record<string, number>
): boolean {
  const cleanCode = code.trim();
  if (!/^[0-9]{6}$/.test(cleanCode)) return false;
  const step = Math.floor(Date.now() / 30_000);
  for (const offset of [-1, 0, 1]) {
    const candidateStep = step + offset;
    const expected = computeTotpForCounter(secret, candidateStep);
    const a = Buffer.from(cleanCode, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      const replayKey = `${adminId}:${candidateStep}`;
      if (usedTotpWindows[replayKey]) {
        return false; // Already used within this 30s window
      }
      usedTotpWindows[replayKey] = Date.now();
      // Cleanup old replay keys
      const cutoff = Date.now() - 5 * 60_000;
      for (const [k, ts] of Object.entries(usedTotpWindows)) {
        if (ts < cutoff) delete usedTotpWindows[k];
      }
      return true;
    }
  }
  return false;
}

export async function generateTotpQrDataUrl(username: string, secret: string): Promise<{ otpauthUri: string; qrDataUrl: string }> {
  const label = encodeURIComponent(`Ambika Store (${username})`);
  const otpauthUri = `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent('Ambika Store')}&algorithm=SHA1&digits=6&period=30`;
  const qrDataUrl = await QRCode.toDataURL(otpauthUri, {
    width: 220,
    margin: 2,
    color: { dark: '#18181B', light: '#FFFFFF' },
  });
  return { otpauthUri, qrDataUrl };
}

// --- Email Transport (SMTP / Resend) ---
export function isEmailServiceConfigured(): boolean {
  const hasResend = Boolean(process.env.RESEND_API_KEY);
  const hasSmtp = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
  return hasResend || hasSmtp;
}

export async function sendSecurityEmail(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<{ sent: boolean; provider?: string; error?: string }> {
  const resendKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.SMTP_FROM || 'Ambika Store Security <no-reply@ambikastore.in>';

  if (resendKey) {
    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [params.to],
          subject: params.subject,
          text: params.text,
          html: params.html,
        }),
      });
      if (r.ok) {
        return { sent: true, provider: 'resend' };
      }
      const errBody = await r.text();
      return { sent: false, error: `Email provider error: ${errBody.slice(0, 180)}` };
    } catch (err) {
      return { sent: false, error: err instanceof Error ? err.message : 'Resend request failed' };
    }
  }

  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (host && user && pass) {
    try {
      const port = Number(process.env.SMTP_PORT || 587);
      const transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass },
      });
      await transporter.sendMail({
        from: fromEmail,
        to: params.to,
        subject: params.subject,
        text: params.text,
        html: params.html,
      });
      return { sent: true, provider: 'smtp' };
    } catch (err) {
      return { sent: false, error: err instanceof Error ? err.message : 'SMTP delivery failed' };
    }
  }

  return {
    sent: false,
    error:
      'Email OTP service is not configured. Configure SMTP_HOST, SMTP_USER, SMTP_PASS (or RESEND_API_KEY) in server environment Secrets.',
  };
}

// --- Cookie Parsing, Secure Cookie Attributes & Request Metadata ---
export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie || '';
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0]?.trim().toLowerCase();
  return proto === 'https';
}

export function appendSecureCookie(
  res: Response,
  req: Request,
  name: string,
  value: string,
  maxAgeSeconds: number
): void {
  const https = isHttpsRequest(req);
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
    'HttpOnly',
    https ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (https) {
    parts.push('Secure', 'Partitioned');
  }
  const existing = res.getHeader('Set-Cookie');
  const next = Array.isArray(existing)
    ? [...existing.map(String), parts.join('; ')]
    : existing
    ? [String(existing), parts.join('; ')]
    : [parts.join('; ')];
  res.setHeader('Set-Cookie', next);
}

export function clearSecureCookie(res: Response, req: Request, name: string): void {
  appendSecureCookie(res, req, name, '', 0);
}

export function extractRequestMeta(req: Request): { ipAddress: string; deviceInformation: string; uaHash: string } {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0]?.trim();
  const ipAddress = fwd || req.ip || 'unknown';
  const ua = String(req.headers['user-agent'] || 'Unknown Device').slice(0, 220);
  return {
    ipAddress,
    deviceInformation: ua,
    uaHash: sha256Hex(ua),
  };
}

export function verifyCookieCsrf(req: Request): boolean {
  const xrw = req.headers['x-requested-with'];
  const origin = req.headers.origin;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();

  if (origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (host && originHost !== host) {
        return false;
      }
    } catch {
      return false;
    }
  }
  return xrw === 'ambika-admin';
}

export function toAdminPublicProfile(admin: OwnerAdminDbRecord): AdminPublicProfile {
  return {
    adminId: admin.adminId,
    username: admin.username,
    registeredEmail: admin.registeredEmail,
    emailVerified: admin.emailVerified,
    twoFactorEnabled: admin.twoFactorEnabled,
    totpEnabled: admin.totpEnabled,
    emailOtpAvailable: isEmailServiceConfigured(),
    createdAt: admin.createdAt,
    lastLogin: admin.lastLogin,
  };
}

export function toAdminSessionInfo(sess: AdminSessionRecord, currentSessionId?: string): AdminSessionInfo {
  return {
    sessionId: sess.sessionId,
    adminId: sess.adminId,
    deviceInformation: sess.deviceInformation,
    ipAddress: sess.ipAddress,
    createdAt: sess.createdAt,
    expiresAt: sess.expiresAt,
    lastActiveAt: sess.lastActiveAt,
    isCurrent: sess.sessionId === currentSessionId,
  };
}

export function appendSecurityLog(
  logs: AdminSecurityLog[],
  entry: Omit<AdminSecurityLog, 'logId' | 'loginTime'>
): AdminSecurityLog {
  const log: AdminSecurityLog = {
    logId: `sec_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    loginTime: new Date().toISOString(),
    ...entry,
  };
  logs.unshift(log);
  if (logs.length > 300) {
    logs.length = 300;
  }
  return log;
}
