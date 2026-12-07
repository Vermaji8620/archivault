import { createHash, randomBytes } from 'node:crypto';

export const SESSION_COOKIE = 'av_session';
const DEFAULT_TTL_SECONDS = 8 * 60 * 60;
const REMEMBER_TTL_SECONDS = 30 * 24 * 60 * 60;

export function createSessionToken(userId, remember = false) {
  const ttl = remember ? REMEMBER_TTL_SECONDS : DEFAULT_TTL_SECONDS;
  return {
    token: randomBytes(32).toString('base64url'),
    userId: String(userId),
    ttl,
    expiresAt: new Date(Date.now() + ttl * 1000),
  };
}

export function hashSessionToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

export function readSessionCookie(cookieHeader = '') {
  for (const item of cookieHeader.split(';')) {
    const separator = item.indexOf('=');
    if (separator < 0 || item.slice(0, separator).trim() !== SESSION_COOKIE) continue;
    try {
      const token = decodeURIComponent(item.slice(separator + 1).trim());
      return token.length <= 256 ? token : '';
    } catch {
      return '';
    }
  }
  return '';
}

export function sessionCookieOptions(ttlSeconds) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: ttlSeconds * 1000,
  };
}

export function clearSessionCookieOptions() {
  return { ...sessionCookieOptions(0), expires: new Date(0) };
}
