import crypto from 'node:crypto';
import express from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { env } from '../config/env.js';
import { query, queryOne } from '../db/database.js';
import { requireAuth, signAuthToken } from '../middleware/auth.js';
import { runReminderEvaluation } from '../services/reminderEngine.js';

const router = express.Router();

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(128),
  contactNumber: z.string().trim().max(30).optional().default(''),
  homeCountry: z.string().trim().max(80).optional().default('India'),
  timezone: z.string().trim().max(64).optional().default('UTC'),
  accountRole: z.enum(['traveler', 'admin']).optional().default('traveler'),
  adminInviteKey: z.string().optional().default(''),
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(100),
  contactNumber: z.string().trim().max(30).optional().default(''),
  homeCountry: z.string().trim().max(80).optional().default('India'),
  timezone: z.string().trim().max(64).optional().default('UTC'),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

router.get('/bootstrap-status', async (_req, res, next) => {
  try {
    const adminRow = await queryOne(`SELECT COUNT(*) AS count FROM users WHERE role = 'admin'`);
    const adminCount = Number(adminRow?.count || 0);
    res.json({
      hasAdmin: adminCount > 0,
      requiresInviteKeyForAdmin: adminCount > 0 && Boolean(env.adminInviteKey),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/register', async (req, res, next) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data' });
    }

    const data = parsed.data;
    const normalizedEmail = data.email.toLowerCase();

    const existing = await queryOne(`SELECT id FROM users WHERE email = $1`, [normalizedEmail]);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    let assignedRole = 'traveler';
    if (data.accountRole === 'admin') {
      const adminRow = await queryOne(`SELECT COUNT(*) AS count FROM users WHERE role = 'admin'`);
      const adminCount = Number(adminRow?.count || 0);
      if (adminCount === 0) {
        assignedRole = 'admin';
      } else if (env.adminInviteKey && data.adminInviteKey === env.adminInviteKey) {
        assignedRole = 'admin';
      } else {
        return res.status(403).json({
          error: 'Admin registration requires a valid Admin Invite Key because an administrator already exists.',
        });
      }
    }

    const userId = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(data.password, 10);
    const nowIso = new Date().toISOString();

    await query(
      `INSERT INTO users (id, name, email, password_hash, contact_number, home_country, timezone, role, status, last_login_at, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active', $9, $10, $11)`,
      [
        userId,
        data.name,
        normalizedEmail,
        passwordHash,
        data.contactNumber,
        data.homeCountry,
        data.timezone,
        assignedRole,
        nowIso,
        nowIso,
        nowIso,
      ]
    );

    await query(
      `INSERT INTO reminder_preferences (user_id, email_enabled, sms_enabled, lead_days_json, overstay_alert_days, passport_six_month_rule, compliance_alerts_enabled, digest_frequency, updated_at)
       VALUES ($1, 1, 0, '[90,60,30,14,7]', 7, 1, 1, 'immediate', $2)`,
      [userId, nowIso]
    );

    const user = await queryOne(
      `SELECT id, name, email, contact_number, home_country, timezone, role, status, last_login_at, created_at
       FROM users WHERE id = $1`,
      [userId]
    );

    const token = signAuthToken(user);
    res.status(201).json({ token, user });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Valid email and password are required' });
    }

    const normalizedEmail = parsed.data.email.toLowerCase();
    const userRow = await queryOne(`SELECT * FROM users WHERE email = $1`, [normalizedEmail]);

    if (!userRow) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    if (userRow.status !== 'active') {
      return res.status(403).json({ error: 'Account is suspended. Please contact an administrator.' });
    }

    const validPassword = await bcrypt.compare(parsed.data.password, userRow.password_hash);
    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const nowIso = new Date().toISOString();
    await query(`UPDATE users SET last_login_at = $1, updated_at = $2 WHERE id = $3`, [
      nowIso,
      nowIso,
      userRow.id,
    ]);

    try {
      await runReminderEvaluation({ userId: userRow.id });
    } catch (err) {
      console.error('[Reminder Eval on Login]', err.message);
    }

    const user = {
      id: userRow.id,
      name: userRow.name,
      email: userRow.email,
      contact_number: userRow.contact_number,
      home_country: userRow.home_country,
      timezone: userRow.timezone,
      role: userRow.role,
      status: userRow.status,
      last_login_at: nowIso,
      created_at: userRow.created_at,
    };

    const token = signAuthToken(user);
    res.json({ token, user });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res) => {
  res.json({ user: req.user });
});

router.patch('/me', requireAuth, async (req, res, next) => {
  try {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile data' });
    }
    const nowIso = new Date().toISOString();
    await query(
      `UPDATE users SET name = $1, contact_number = $2, home_country = $3, timezone = $4, updated_at = $5 WHERE id = $6`,
      [
        parsed.data.name,
        parsed.data.contactNumber,
        parsed.data.homeCountry,
        parsed.data.timezone,
        nowIso,
        req.user.id,
      ]
    );
    const updated = await queryOne(
      `SELECT id, name, email, contact_number, home_country, timezone, role, status, last_login_at, created_at
       FROM users WHERE id = $1`,
      [req.user.id]
    );
    res.json({ user: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/change-password', requireAuth, async (req, res, next) => {
  try {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password payload' });
    }
    const row = await queryOne(`SELECT password_hash FROM users WHERE id = $1`, [req.user.id]);
    const valid = await bcrypt.compare(parsed.data.currentPassword, row.password_hash);
    if (!valid) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }
    const nextHash = await bcrypt.hash(parsed.data.newPassword, 10);
    await query(`UPDATE users SET password_hash = $1, updated_at = $2 WHERE id = $3`, [
      nextHash,
      new Date().toISOString(),
      req.user.id,
    ]);
    res.json({ message: 'Password updated successfully' });
  } catch (err) {
    next(err);
  }
});

export default router;
