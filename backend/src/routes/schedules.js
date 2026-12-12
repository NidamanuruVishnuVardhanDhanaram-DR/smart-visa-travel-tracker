import express from 'express';
import { env } from '../config/env.js';
import { runReminderEvaluation } from '../services/reminderEngine.js';

const router = express.Router();

/**
 * Scheduled job endpoint invoked by Vercel Schedules (daily-expiry-reminders).
 * Validates CRON_SECRET when configured.
 */
router.post('/dispatch-reminders', async (req, res, next) => {
  try {
    if (env.cronSecret) {
      const authHeader = req.headers.authorization || '';
      if (authHeader !== `Bearer ${env.cronSecret}`) {
        return res.status(401).json({ error: 'Unauthorized schedule invocation' });
      }
    }
    const result = await runReminderEvaluation();
    res.json({ ok: true, result });
  } catch (err) {
    next(err);
  }
});

export default router;
