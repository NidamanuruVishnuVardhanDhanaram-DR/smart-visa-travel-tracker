import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { queryOne } from '../db/database.js';

export function signAuthToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
    },
    env.jwtSecret,
    { expiresIn: '7d' }
  );
}

export async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const decoded = jwt.verify(token, env.jwtSecret);
    const user = await queryOne(
      `SELECT id, name, email, contact_number, home_country, timezone, role, status, last_login_at, created_at
       FROM users WHERE id = $1`,
      [decoded.sub]
    );

    if (!user) {
      return res.status(401).json({ error: 'User account no longer exists' });
    }
    if (user.status !== 'active') {
      return res.status(403).json({ error: 'Account is suspended. Contact an administrator.' });
    }

    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session token' });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions for this resource' });
    }
    next();
  };
}
