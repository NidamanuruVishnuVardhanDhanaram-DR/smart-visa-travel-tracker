import crypto from 'node:crypto';
import express from 'express';
import { z } from 'zod';
import { query, queryOne } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

const querySchema = z.object({
  subject: z.string().trim().min(3).max(160),
  category: z.enum(['visa_rule', 'reminder_issue', 'document_error', 'account', 'other']),
  message: z.string().trim().min(5).max(2000),
});

router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const resRows = await query(
      `SELECT * FROM user_queries WHERE user_id = $1 ORDER BY created_at DESC`,
      [req.user.id]
    );
    res.json({ queries: resRows.rows });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const parsed = querySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid query submission' });
    }
    const id = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    await query(
      `INSERT INTO user_queries (id, user_id, subject, category, message, status, admin_response, responded_by, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, 'open', '', '', $6, $7)`,
      [id, req.user.id, parsed.data.subject, parsed.data.category, parsed.data.message, nowIso, nowIso]
    );
    const created = await queryOne(`SELECT * FROM user_queries WHERE id = $1`, [id]);
    res.status(201).json({ query: created });
  } catch (err) {
    next(err);
  }
});

export default router;
