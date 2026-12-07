import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { connectDatabase } from '../config/database.js';
import { verifyPassword, hashPassword } from '../auth/password.js';
import {
  clearSessionCookieOptions,
  createSessionToken,
  hashSessionToken,
  readSessionCookie,
  SESSION_COOKIE,
  sessionCookieOptions,
} from '../auth/session.js';
import { requireAllowedOrigin, requireAuth } from '../middleware/requireAuth.js';
import { Session } from '../models/Session.js';
import { User, toPublicUser } from '../models/User.js';

const router = Router();
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILURES = 10;
const failedLogins = new Map();
let dummyPasswordHashPromise;

function clientAddress(req) {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function checkLoginLimit(req, res) {
  const now = Date.now();
  const key = clientAddress(req);
  const entry = failedLogins.get(key);
  if (entry && entry.expiresAt > now && entry.count >= LOGIN_MAX_FAILURES) {
    res.set('Retry-After', String(Math.ceil((entry.expiresAt - now) / 1000)));
    res.status(429).json({ error: 'Too many sign-in attempts. Try again later.' });
    return false;
  }
  if (failedLogins.size > 5000) {
    for (const [address, value] of failedLogins) {
      if (value.expiresAt <= now) failedLogins.delete(address);
    }
  }
  return true;
}

function recordFailedLogin(req) {
  const now = Date.now();
  const key = clientAddress(req);
  const previous = failedLogins.get(key);
  if (!previous || previous.expiresAt <= now) {
    failedLogins.set(key, { count: 1, expiresAt: now + LOGIN_WINDOW_MS });
    return;
  }
  previous.count += 1;
}

function clearFailedLogins(req) {
  failedLogins.delete(clientAddress(req));
}

async function dummyHash() {
  dummyPasswordHashPromise ??= hashPassword(randomBytes(32).toString('base64url'));
  return dummyPasswordHashPromise;
}

router.post('/login', requireAllowedOrigin((process.env.CLIENT_ORIGIN || 'http://localhost:3000').split(',').map((value) => value.trim())), async (req, res, next) => {
  try {
    if (!checkLoginLimit(req, res)) return;
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const remember = req.body?.remember === true;
    if (!email || email.length > 254 || !password || Buffer.byteLength(password, 'utf8') > 1024) {
      return res.status(400).json({ error: 'Enter a valid email and password.' });
    }

    await connectDatabase();
    const user = await User.findOne({ email }).select('+passwordHash');
    const candidateHash = user?.passwordHash || await dummyHash();
    const passwordMatches = await verifyPassword(password, candidateHash);
    if (!user || !user.isActive || !passwordMatches) {
      recordFailedLogin(req);
      return res.status(401).json({ error: 'Email or password is incorrect.' });
    }

    const { token, ttl, userId, expiresAt } = createSessionToken(user.id, remember);
    clearFailedLogins(req);
    user.lastLoginAt = new Date();
    await user.save();
    await Session.create({ userId, tokenHash: hashSessionToken(token), expiresAt });

    res.cookie(SESSION_COOKIE, token, sessionCookieOptions(ttl));
    return res.json({ user: toPublicUser(user) });
  } catch (error) {
    return next(error);
  }
});

router.get('/me', requireAuth, (req, res) => res.json({ user: req.user }));

router.post('/logout', requireAllowedOrigin((process.env.CLIENT_ORIGIN || 'http://localhost:3000').split(',').map((value) => value.trim())), async (req, res, next) => {
  const token = readSessionCookie(req.headers.cookie);
  res.clearCookie(SESSION_COOKIE, clearSessionCookieOptions());
  if (!token) return res.json({ ok: true });
  try {
    await connectDatabase();
    await Session.deleteOne({ tokenHash: hashSessionToken(token) });
    return res.json({ ok: true });
  } catch (error) {
    return next(error);
  }
});

export default router;
