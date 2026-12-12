import crypto from 'node:crypto';
import { query, queryOne } from '../db/database.js';
import { daysBetween, evaluateTripOverstay } from './complianceEngine.js';
import { sendAlertEmail } from './emailService.js';

const DEFAULT_LEAD_DAYS = [90, 60, 30, 14, 7];

function parseLeadDays(jsonStr) {
  try {
    const parsed = JSON.parse(jsonStr || '[]');
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed
        .map((n) => Number(n))
        .filter((n) => Number.isFinite(n) && n >= 0)
        .sort((a, b) => b - a);
    }
  } catch {
    // fallback below
  }
  return DEFAULT_LEAD_DAYS;
}

/**
 * Computes which milestone threshold a document has reached.
 * For example, with thresholds [90, 60, 30, 14, 7], if daysRemaining === 25,
 * the active milestone is 30d (`PRE_EXPIRY_30`).
 */
export function resolveMilestoneThreshold(daysRemaining, leadDays = DEFAULT_LEAD_DAYS) {
  if (daysRemaining === null || daysRemaining === undefined) return null;
  if (daysRemaining < 0) return { alertType: 'EXPIRED', threshold: 0, keySuffix: 'expired' };
  const sortedAsc = [...leadDays].sort((a, b) => a - b);
  for (const threshold of sortedAsc) {
    if (daysRemaining <= threshold) {
      return {
        alertType: 'PRE_EXPIRY',
        threshold,
        keySuffix: `${threshold}d`,
      };
    }
  }
  return null;
}

async function createAndDeliverNotification({
  user,
  documentId = null,
  tripId = null,
  alertType,
  milestoneKey,
  title,
  message,
  emailEnabled,
  smsEnabled,
  referenceDate,
}) {
  const existing = await queryOne(
    `SELECT id FROM notifications WHERE user_id = $1 AND milestone_key = $2`,
    [user.id, milestoneKey]
  );
  if (existing) {
    return null;
  }

  let deliveryStatus = 'logged_no_smtp';
  let deliveryDetail = 'Stored in in-app alert center';
  let channel = 'in_app';

  if (emailEnabled) {
    channel = 'email';
    const emailResult = await sendAlertEmail({
      to: user.email,
      subject: `[VisaGuard] ${title}`,
      text: `Hello ${user.name},\n\n${message}\n\nLog in to VisaGuard to review or renew your document.\n`,
      html: `<div style="font-family:sans-serif;max-width:560px;margin:auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
        <h2 style="color:#0f172a;margin-top:0;">${title}</h2>
        <p style="color:#334155;line-height:1.6;">Hello ${user.name},</p>
        <p style="color:#334155;line-height:1.6;">${message}</p>
        <p style="color:#64748b;font-size:12px;margin-top:24px;">Smart Visa & Travel Document Tracker — Automated Compliance Notification</p>
      </div>`,
    });
    deliveryStatus = emailResult.status;
    deliveryDetail = emailResult.detail;
    if (smsEnabled && user.contact_number) {
      deliveryDetail += ` | SMS preference active for ${user.contact_number}`;
    }
  }

  const id = crypto.randomUUID();
  const nowIso = referenceDate.toISOString();
  await query(
    `INSERT INTO notifications
      (id, user_id, document_id, trip_id, alert_type, milestone_key, channel, title, message, scheduled_for, delivery_status, delivery_detail, is_read, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 0, $13)`,
    [
      id,
      user.id,
      documentId,
      tripId,
      alertType,
      milestoneKey,
      channel,
      title,
      message,
      nowIso.slice(0, 10),
      deliveryStatus,
      deliveryDetail,
      nowIso,
    ]
  );

  return { id, userId: user.id, alertType, title, deliveryStatus };
}

/**
 * Evaluates all due pre-expiry, 6-month passport rule, and overstay alerts for one user or all active users.
 */
export async function runReminderEvaluation({ userId = null, referenceDate = new Date() } = {}) {
  const usersRes = userId
    ? await query(`SELECT * FROM users WHERE id = $1 AND status = 'active'`, [userId])
    : await query(`SELECT * FROM users WHERE status = 'active'`);

  const generated = [];

  for (const user of usersRes.rows) {
    const prefs = (await queryOne(`SELECT * FROM reminder_preferences WHERE user_id = $1`, [user.id])) || {
      email_enabled: 1,
      sms_enabled: 0,
      lead_days_json: JSON.stringify(DEFAULT_LEAD_DAYS),
      overstay_alert_days: 7,
      passport_six_month_rule: 1,
      compliance_alerts_enabled: 1,
    };

    const leadDays = parseLeadDays(prefs.lead_days_json);
    const emailEnabled = Boolean(prefs.email_enabled);
    const smsEnabled = Boolean(prefs.sms_enabled);

    const docsRes = await query(
      `SELECT * FROM documents WHERE user_id = $1 AND status = 'active'`,
      [user.id]
    );
    const docs = docsRes.rows;

    // 1. Document pre-expiry & expired alerts
    for (const doc of docs) {
      if (!doc.expiry_date) continue;
      const daysRemaining = daysBetween(referenceDate, doc.expiry_date);
      if (daysRemaining === null) continue;

      const milestone = resolveMilestoneThreshold(daysRemaining, leadDays);
      if (milestone) {
        const title =
          milestone.alertType === 'EXPIRED'
            ? `${doc.doc_type.toUpperCase()} Expired: ${doc.title}`
            : `${doc.doc_type.toUpperCase()} Expiring in ${daysRemaining} Day(s): ${doc.title}`;
        const message =
          milestone.alertType === 'EXPIRED'
            ? `Your ${doc.doc_type} "${doc.title}" (${doc.country}) expired on ${doc.expiry_date} (${Math.abs(daysRemaining)} day(s) ago). Renew or archive it immediately to avoid travel penalties.`
            : `Your ${doc.doc_type} "${doc.title}" (${doc.country}) expires on ${doc.expiry_date} (${daysRemaining} day(s) remaining; ${milestone.threshold}-day reminder window).`;

        const created = await createAndDeliverNotification({
          user,
          documentId: doc.id,
          alertType: milestone.alertType,
          milestoneKey: `doc:${doc.id}:${milestone.keySuffix}`,
          title,
          message,
          emailEnabled,
          smsEnabled,
          referenceDate,
        });
        if (created) generated.push(created);
      }

      // 2. Passport 6-month compliance rule alert
      if (
        doc.doc_type === 'passport' &&
        prefs.passport_six_month_rule &&
        prefs.compliance_alerts_enabled &&
        daysRemaining > 0 &&
        daysRemaining <= 183
      ) {
        const created = await createAndDeliverNotification({
          user,
          documentId: doc.id,
          alertType: 'COMPLIANCE_ALERT',
          milestoneKey: `doc:${doc.id}:6mo_rule`,
          title: `Passport 6-Month Validity Compliance Warning: ${doc.title}`,
          message: `Your passport "${doc.title}" expires on ${doc.expiry_date} (${daysRemaining} days left). Many destination countries deny boarding or entry if passport validity is under 6 months.`,
          emailEnabled,
          smsEnabled,
          referenceDate,
        });
        if (created) generated.push(created);
      }
    }

    // 3. Overstay warning alerts for active/planned trips
    const tripsRes = await query(
      `SELECT * FROM travel_history WHERE user_id = $1 AND trip_status IN ('active', 'planned')`,
      [user.id]
    );
    const docMap = new Map(docs.map((d) => [d.id, d]));

    for (const trip of tripsRes.rows) {
      const linkedVisa = trip.visa_id ? docMap.get(trip.visa_id) : null;
      const evalResult = evaluateTripOverstay(trip, linkedVisa, referenceDate);

      if (evalResult.risk !== 'none') {
        const isBreach = evalResult.risk === 'overstay_breach';
        const created = await createAndDeliverNotification({
          user,
          documentId: linkedVisa ? linkedVisa.id : null,
          tripId: trip.id,
          alertType: 'OVERSTAY_WARNING',
          milestoneKey: `trip:${trip.id}:${isBreach ? 'breach' : 'warn'}`,
          title: isBreach
            ? `URGENT Overstay Risk in ${trip.country_visited}`
            : `Overstay Warning for ${trip.country_visited}`,
          message: evalResult.warnings.join(' '),
          emailEnabled,
          smsEnabled,
          referenceDate,
        });
        if (created) generated.push(created);
      }
    }
  }

  return {
    evaluatedUsers: usersRes.rows.length,
    notificationsCreated: generated.length,
    notifications: generated,
  };
}
