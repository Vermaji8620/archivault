import { connectDatabase } from '../config/database.js';
import { hashSessionToken, readSessionCookie } from '../auth/session.js';
import { Session } from '../models/Session.js';
import { User, toPublicUser } from '../models/User.js';
import { Workspace } from '../models/Workspace.js';

export async function requireAuth(req, res, next) {
  const token = readSessionCookie(req.headers.cookie);
  if (!token) return res.status(401).json({ error: 'Authentication required.' });

  try {
    await connectDatabase();
    const session = await Session.findOne({
      tokenHash: hashSessionToken(token),
      expiresAt: { $gt: new Date() },
    }).select('userId').lean();
    if (!session) return res.status(401).json({ error: 'Session is invalid or expired.' });

    const user = await User.findById(session.userId).select('_id name email role title timezone team isActive workspaceId').lean();
    if (!user || !user.isActive) return res.status(401).json({ error: 'Session is invalid or expired.' });
    if (!user.workspaceId) return res.status(403).json({ error: 'Workspace membership is required.' });
    if (!await Workspace.exists({ key: user.workspaceId })) return res.status(403).json({ error: 'Workspace membership is invalid.' });
    req.user = toPublicUser(user);
    return next();
  } catch (error) {
    return next(error);
  }
}

export function requireAllowedOrigin(allowedOrigins) {
  return (req, res, next) => {
    const origin = req.get('origin');
    if (origin && !allowedOrigins.includes(origin)) {
      return res.status(403).json({ error: 'Origin is not allowed.' });
    }
    return next();
  };
}

export function requireTrustedMutationOrigin(allowedOrigins) {
  const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);
  return (req, res, next) => {
    if (safeMethods.has(req.method)) return next();
    const origin = req.get('origin');
    if (!origin || !allowedOrigins.includes(origin)) {
      return res.status(403).json({ error: 'A trusted request origin is required.' });
    }
    return next();
  };
}
