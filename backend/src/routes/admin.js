import express from 'express';
import { z } from 'zod';
import { getStorageMode, query, queryOne } from '../db/database.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { evaluateDocumentExpiry, evaluateTripOverstay } from '../services/complianceEngine.js';
import { isEmailConfigured } from '../services/emailService.js';
import { runReminderEvaluation } from '../services/reminderEngine.js';

const router = express.Router();

router.use(requireAuth, requireRole('admin'));

router.get('/analytics', async (_req, res, next) => {
  try {
    const usersRes = await query(`SELECT id, status, role, created_at, last_login_at FROM users`);
    const docsRes = await query(`SELECT id, user_id, doc_type, country, expiry_date, status FROM documents`);
    const tripsRes = await query(`SELECT id, user_id, country_visited, entry_date, exit_date, trip_status, visa_id FROM travel_history`);
    const notifRes = await query(`SELECT id, alert_type, delivery_status, is_read, created_at FROM notifications`);
    const queriesRes = await query(`SELECT id, status FROM user_queries`);

    const users = usersRes.rows;
    const docs = docsRes.rows;
    const trips = tripsRes.rows;
    const notifications = notifRes.rows;
    const queries = queriesRes.rows;

    const docMap = new Map(docs.map((d) => [d.id, d]));

    let expiredCount = 0;
    let critical30Count = 0;
    let expiring90Count = 0;
    let validCount = 0;
    const documentsByType = { passport: 0, visa: 0, insurance: 0, vaccination: 0 };

    for (const d of docs) {
      if (documentsByType[d.doc_type] !== undefined) {
        documentsByType[d.doc_type] += 1;
      }
      const ev = evaluateDocumentExpiry(d);
      if (ev.validityStatus === 'expired') expiredCount += 1;
      else if (ev.validityStatus === 'critical') critical30Count += 1;
      else if (ev.validityStatus === 'expiring_soon' || ev.validityStatus === 'six_month_warning') expiring90Count += 1;
      else validCount += 1;
    }

    let overstayRiskTrips = 0;
    const countryCounts = new Map();
    for (const t of trips) {
      const c = t.country_visited || 'Unknown';
      countryCounts.set(c, (countryCounts.get(c) || 0) + 1);
      const linkedVisa = t.visa_id ? docMap.get(t.visa_id) : null;
      const ov = evaluateTripOverstay(t, linkedVisa);
      if (ov.risk !== 'none') overstayRiskTrips += 1;
    }

    const topDestinations = [...countryCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([country, visits]) => ({ country, visits }));

    const sentOrLogged = notifications.filter(
      (n) => n.delivery_status === 'sent' || n.delivery_status === 'logged_no_smtp'
    ).length;
    const deliverySuccessRate =
      notifications.length > 0 ? Math.round((sentOrLogged / notifications.length) * 100) : 100;

    const usersWithContent = new Set([
      ...docs.map((d) => d.user_id),
      ...trips.map((t) => t.user_id),
    ]).size;
    const userEngagementRate =
      users.length > 0 ? Math.round((usersWithContent / users.length) * 100) : 0;

    const openQueries = queries.filter((q) => q.status !== 'resolved').length;

    res.json({
      kpis: {
        registeredUsers: users.length,
        activeUsers: users.filter((u) => u.status === 'active').length,
        totalDocuments: docs.length,
        totalTrips: trips.length,
        totalNotifications: notifications.length,
        deliverySuccessRate,
        userEngagementRate,
        overstayRiskTrips,
        openQueries,
        complianceHealthScore:
          docs.length > 0 ? Math.round(((docs.length - expiredCount) / docs.length) * 100) : 100,
      },
      documentsByType,
      documentHealthBreakdown: {
        valid: validCount,
        expiringSoon: expiring90Count,
        critical30: critical30Count,
        expired: expiredCount,
      },
      topDestinations,
      systemStatus: {
        storageMode: getStorageMode(),
        emailProviderConfigured: isEmailConfigured(),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/users', async (_req, res, next) => {
  try {
    const usersRes = await query(
      `SELECT u.id, u.name, u.email, u.contact_number, u.home_country, u.role, u.status, u.last_login_at, u.created_at,
              (SELECT COUNT(*) FROM documents d WHERE d.user_id = u.id) AS document_count,
              (SELECT COUNT(*) FROM travel_history th WHERE th.user_id = u.id) AS trip_count,
              (SELECT COUNT(*) FROM notifications n WHERE n.user_id = u.id) AS alert_count
       FROM users u
       ORDER BY u.created_at DESC`
    );
    res.json({ users: usersRes.rows });
  } catch (err) {
    next(err);
  }
});

const updateUserSchema = z.object({
  role: z.enum(['traveler', 'admin']).optional(),
  status: z.enum(['active', 'suspended']).optional(),
});

router.patch('/users/:id', async (req, res, next) => {
  try {
    const parsed = updateUserSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid user update fields' });
    }
    if (req.params.id === req.user.id && parsed.data.status === 'suspended') {
      return res.status(400).json({ error: 'You cannot suspend your own administrator account' });
    }
    const target = await queryOne(`SELECT id, role, status FROM users WHERE id = $1`, [req.params.id]);
    if (!target) {
      return res.status(404).json({ error: 'User not found' });
    }

    const nextRole = parsed.data.role || target.role;
    const nextStatus = parsed.data.status || target.status;

    await query(`UPDATE users SET role = $1, status = $2, updated_at = $3 WHERE id = $4`, [
      nextRole,
      nextStatus,
      new Date().toISOString(),
      target.id,
    ]);

    const updated = await queryOne(
      `SELECT id, name, email, contact_number, home_country, role, status, last_login_at, created_at FROM users WHERE id = $1`,
      [target.id]
    );
    res.json({ user: updated });
  } catch (err) {
    next(err);
  }
});

router.get('/compliance-report', async (req, res, next) => {
  try {
    const docsRes = await query(
      `SELECT d.id, d.doc_type, d.title, d.country, d.expiry_date, d.status, u.name AS user_name, u.email AS user_email
       FROM documents d
       JOIN users u ON u.id = d.user_id
       ORDER BY CASE WHEN d.expiry_date = '' THEN 1 ELSE 0 END, d.expiry_date ASC`
    );

    const reportRows = docsRes.rows.map((row) => {
      const ev = evaluateDocumentExpiry(row);
      return {
        documentId: row.id,
        userName: row.user_name,
        userEmail: row.user_email,
        docType: row.doc_type,
        title: row.title,
        country: row.country,
        expiryDate: row.expiry_date || 'N/A',
        daysRemaining: ev.daysRemaining,
        validityStatus: ev.validityStatus,
        statusLabel: ev.statusLabel,
      };
    });

    if (req.query.format === 'csv') {
      const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
      const header = ['User Name', 'Email', 'Type', 'Title', 'Country', 'Expiry Date', 'Days Left', 'Status'].join(',');
      const lines = reportRows.map((r) =>
        [
          escapeCsv(r.userName),
          escapeCsv(r.userEmail),
          escapeCsv(r.docType),
          escapeCsv(r.title),
          escapeCsv(r.country),
          escapeCsv(r.expiryDate),
          escapeCsv(r.daysRemaining ?? ''),
          escapeCsv(r.statusLabel),
        ].join(',')
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="visaguard-compliance-report.csv"');
      return res.send([header, ...lines].join('\n'));
    }

    res.json({ report: reportRows });
  } catch (err) {
    next(err);
  }
});

router.get('/notifications', async (_req, res, next) => {
  try {
    const rowsRes = await query(
      `SELECT n.*, u.name AS user_name, u.email AS user_email
       FROM notifications n
       JOIN users u ON u.id = n.user_id
       ORDER BY n.created_at DESC
       LIMIT 100`
    );
    res.json({ notifications: rowsRes.rows });
  } catch (err) {
    next(err);
  }
});

router.post('/reminders/dispatch', async (_req, res, next) => {
  try {
    const result = await runReminderEvaluation();
    res.json({ result });
  } catch (err) {
    next(err);
  }
});

router.get('/queries', async (_req, res, next) => {
  try {
    const rowsRes = await query(
      `SELECT q.*, u.name AS user_name, u.email AS user_email
       FROM user_queries q
       JOIN users u ON u.id = q.user_id
       ORDER BY CASE WHEN q.status = 'open' THEN 0 WHEN q.status = 'in_review' THEN 1 ELSE 2 END, q.created_at DESC`
    );
    res.json({ queries: rowsRes.rows });
  } catch (err) {
    next(err);
  }
});

const respondQuerySchema = z.object({
  status: z.enum(['open', 'in_review', 'resolved']),
  adminResponse: z.string().trim().max(2000),
});

router.patch('/queries/:id', async (req, res, next) => {
  try {
    const parsed = respondQuerySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid query response payload' });
    }
    const existing = await queryOne(`SELECT id FROM user_queries WHERE id = $1`, [req.params.id]);
    if (!existing) {
      return res.status(404).json({ error: 'Query not found' });
    }
    await query(
      `UPDATE user_queries
       SET status = $1, admin_response = $2, responded_by = $3, updated_at = $4
       WHERE id = $5`,
      [
        parsed.data.status,
        parsed.data.adminResponse,
        req.user.email,
        new Date().toISOString(),
        existing.id,
      ]
    );
    const updated = await queryOne(`SELECT * FROM user_queries WHERE id = $1`, [existing.id]);
    res.json({ query: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
