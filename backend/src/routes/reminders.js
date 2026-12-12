import crypto from 'node:crypto';
import express from 'express';
import { z } from 'zod';
import { query, queryOne } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { isEmailConfigured, sendAlertEmail } from '../services/emailService.js';
import { runReminderEvaluation } from '../services/reminderEngine.js';

const router = express.Router();

const preferencesSchema = z.object({
  emailEnabled: z.boolean(),
  smsEnabled: z.boolean(),
  leadDays: z.array(z.number().int().min(1).max(365)).min(1).max(10),
  overstayAlertDays: z.number().int().min(1).max(60),
  passportSixMonthRule: z.boolean(),
  complianceAlertsEnabled: z.boolean(),
  digestFrequency: z.enum(['immediate', 'daily', 'weekly']),
});

function formatPreferences(row) {
  let leadDays = [90, 60, 30, 14, 7];
  try {
    leadDays = JSON.parse(row.lead_days_json || '[90,60,30,14,7]');
  } catch {
    leadDays = [90, 60, 30, 14, 7];
  }
  return {
    emailEnabled: Boolean(row.email_enabled),
    smsEnabled: Boolean(row.sms_enabled),
    leadDays,
    overstayAlertDays: Number(row.overstay_alert_days || 7),
    passportSixMonthRule: Boolean(row.passport_six_month_rule),
    complianceAlertsEnabled: Boolean(row.compliance_alerts_enabled),
    digestFrequency: row.digest_frequency || 'immediate',
    updatedAt: row.updated_at,
    emailProviderConfigured: isEmailConfigured(),
  };
}

router.use(requireAuth);

router.get('/preferences', async (req, res, next) => {
  try {
    let row = await queryOne(`SELECT * FROM reminder_preferences WHERE user_id = $1`, [req.user.id]);
    if (!row) {
      const nowIso = new Date().toISOString();
      await query(
        `INSERT INTO reminder_preferences (user_id, email_enabled, sms_enabled, lead_days_json, overstay_alert_days, passport_six_month_rule, compliance_alerts_enabled, digest_frequency, updated_at)
         VALUES ($1, 1, 0, '[90,60,30,14,7]', 7, 1, 1, 'immediate', $2)`,
        [req.user.id, nowIso]
      );
      row = await queryOne(`SELECT * FROM reminder_preferences WHERE user_id = $1`, [req.user.id]);
    }
    res.json({ preferences: formatPreferences(row) });
  } catch (err) {
    next(err);
  }
});

router.put('/preferences', async (req, res, next) => {
  try {
    const parsed = preferencesSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reminder settings' });
    }
    const d = parsed.data;
    const uniqueSorted = [...new Set(d.leadDays)].sort((a, b) => b - a);
    const nowIso = new Date().toISOString();

    await query(
      `INSERT INTO reminder_preferences
        (user_id, email_enabled, sms_enabled, lead_days_json, overstay_alert_days, passport_six_month_rule, compliance_alerts_enabled, digest_frequency, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT(user_id) DO UPDATE SET
         email_enabled = excluded.email_enabled,
         sms_enabled = excluded.sms_enabled,
         lead_days_json = excluded.lead_days_json,
         overstay_alert_days = excluded.overstay_alert_days,
         passport_six_month_rule = excluded.passport_six_month_rule,
         compliance_alerts_enabled = excluded.compliance_alerts_enabled,
         digest_frequency = excluded.digest_frequency,
         updated_at = excluded.updated_at`,
      [
        req.user.id,
        d.emailEnabled ? 1 : 0,
        d.smsEnabled ? 1 : 0,
        JSON.stringify(uniqueSorted),
        d.overstayAlertDays,
        d.passportSixMonthRule ? 1 : 0,
        d.complianceAlertsEnabled ? 1 : 0,
        d.digestFrequency,
        nowIso,
      ]
    );

    const updated = await queryOne(`SELECT * FROM reminder_preferences WHERE user_id = $1`, [req.user.id]);
    res.json({ preferences: formatPreferences(updated) });
  } catch (err) {
    next(err);
  }
});

router.get('/notifications', async (req, res, next) => {
  try {
    const resRows = await query(
      `SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100`,
      [req.user.id]
    );
    const unreadCount = resRows.rows.filter((n) => !n.is_read).length;
    res.json({
      notifications: resRows.rows,
      unreadCount,
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/notifications/:id/read', async (req, res, next) => {
  try {
    await query(`UPDATE notifications SET is_read = 1 WHERE id = $1 AND user_id = $2`, [
      req.params.id,
      req.user.id,
    ]);
    res.json({ updated: true });
  } catch (err) {
    next(err);
  }
});

router.post('/notifications/read-all', async (req, res, next) => {
  try {
    await query(`UPDATE notifications SET is_read = 1 WHERE user_id = $1`, [req.user.id]);
    res.json({ updated: true });
  } catch (err) {
    next(err);
  }
});

router.post('/evaluate', async (req, res, next) => {
  try {
    const result = await runReminderEvaluation({ userId: req.user.id });
    res.json({ result });
  } catch (err) {
    next(err);
  }
});

router.post('/test-email', async (req, res, next) => {
  try {
    const emailRes = await sendAlertEmail({
      to: req.user.email,
      subject: '[VisaGuard] Test Compliance Notification',
      text: `Hello ${req.user.name},\n\nThis is a live test notification from VisaGuard confirming your alert channel.`,
    });

    const nowIso = new Date().toISOString();
    const id = crypto.randomUUID();
    await query(
      `INSERT INTO notifications
        (id, user_id, alert_type, milestone_key, channel, title, message, scheduled_for, delivery_status, delivery_detail, is_read, created_at)
       VALUES ($1, $2, 'SYSTEM_TEST', $3, 'email', 'Test Notification Dispatch', $4, $5, $6, $7, 0, $8)`,
      [
        id,
        req.user.id,
        `test:${Date.now()}`,
        `Verification test alert triggered by ${req.user.email}`,
        nowIso.slice(0, 10),
        emailRes.status,
        emailRes.detail,
        nowIso,
      ]
    );

    res.json({ delivery: emailRes });
  } catch (err) {
    next(err);
  }
});

export default router;
