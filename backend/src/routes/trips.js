import crypto from 'node:crypto';
import express from 'express';
import { z } from 'zod';
import { query, queryOne } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { evaluateTripOverstay } from '../services/complianceEngine.js';
import { runReminderEvaluation } from '../services/reminderEngine.js';

const router = express.Router();

const tripSchema = z.object({
  countryVisited: z.string().trim().min(2).max(100),
  entryDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Entry date must be YYYY-MM-DD'),
  exitDate: z.string().trim().optional().default(''),
  purpose: z.enum(['Tourism', 'Business', 'Work', 'Study', 'Transit', 'Family', 'Other']),
  visaId: z.string().trim().optional().default(''),
  portOfEntry: z.string().trim().max(100).optional().default(''),
  tripStatus: z.enum(['planned', 'active', 'completed']).optional().default('completed'),
  notes: z.string().trim().max(500).optional().default(''),
});

router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const tripsRes = await query(
      `SELECT th.*, d.title AS visa_title, d.sub_type AS visa_type, d.expiry_date AS visa_expiry_date,
              d.entry_type AS visa_entry_type, d.max_stay_days AS visa_max_stay_days
       FROM travel_history th
       LEFT JOIN documents d ON d.id = th.visa_id
       WHERE th.user_id = $1
       ORDER BY th.entry_date DESC, th.created_at DESC`,
      [req.user.id]
    );

    const trips = tripsRes.rows.map((row) => {
      const linkedVisa = row.visa_id
        ? {
            id: row.visa_id,
            title: row.visa_title,
            sub_type: row.visa_type,
            expiry_date: row.visa_expiry_date,
            entry_type: row.visa_entry_type,
            max_stay_days: row.visa_max_stay_days,
          }
        : null;
      const overstayEval = evaluateTripOverstay(row, linkedVisa);
      return {
        id: row.id,
        countryVisited: row.country_visited,
        entryDate: row.entry_date,
        exitDate: row.exit_date || '',
        purpose: row.purpose,
        visaId: row.visa_id || '',
        visaTitle: row.visa_title || '',
        visaExpiryDate: row.visa_expiry_date || '',
        portOfEntry: row.port_of_entry || '',
        tripStatus: row.trip_status,
        notes: row.notes || '',
        createdAt: row.created_at,
        overstay: overstayEval,
      };
    });

    const uniqueCountries = new Set(trips.map((t) => t.countryVisited.toLowerCase())).size;
    const activeTrips = trips.filter((t) => t.tripStatus === 'active').length;
    const overstayWarnings = trips.filter((t) => t.overstay.risk !== 'none').length;

    res.json({
      trips,
      summary: {
        totalTrips: trips.length,
        uniqueCountries,
        activeTrips,
        overstayWarnings,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const parsed = tripSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid trip payload' });
    }
    const d = parsed.data;
    if (d.exitDate && d.exitDate < d.entryDate) {
      return res.status(400).json({ error: 'Exit date cannot be earlier than entry date' });
    }

    let validVisaId = null;
    if (d.visaId) {
      const visaRow = await queryOne(
        `SELECT id FROM documents WHERE id = $1 AND user_id = $2 AND doc_type = 'visa'`,
        [d.visaId, req.user.id]
      );
      if (!visaRow) {
        return res.status(400).json({ error: 'Selected visa was not found in your vault' });
      }
      validVisaId = visaRow.id;
    }

    const id = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    await query(
      `INSERT INTO travel_history
        (id, user_id, country_visited, entry_date, exit_date, purpose, visa_id, port_of_entry, trip_status, notes, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        id,
        req.user.id,
        d.countryVisited,
        d.entryDate,
        d.exitDate || '',
        d.purpose,
        validVisaId,
        d.portOfEntry,
        d.tripStatus,
        d.notes,
        nowIso,
        nowIso,
      ]
    );

    if (d.tripStatus === 'active' || d.tripStatus === 'planned') {
      try {
        await runReminderEvaluation({ userId: req.user.id });
      } catch (err) {
        console.error('[Reminder Eval after trip create]', err.message);
      }
    }

    const created = await queryOne(`SELECT * FROM travel_history WHERE id = $1`, [id]);
    res.status(201).json({ trip: created });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const existing = await queryOne(`SELECT * FROM travel_history WHERE id = $1 AND user_id = $2`, [
      req.params.id,
      req.user.id,
    ]);
    if (!existing) {
      return res.status(404).json({ error: 'Trip record not found' });
    }

    const parsed = tripSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid trip payload' });
    }
    const d = parsed.data;
    if (d.exitDate && d.exitDate < d.entryDate) {
      return res.status(400).json({ error: 'Exit date cannot be earlier than entry date' });
    }

    let validVisaId = null;
    if (d.visaId) {
      const visaRow = await queryOne(
        `SELECT id FROM documents WHERE id = $1 AND user_id = $2 AND doc_type = 'visa'`,
        [d.visaId, req.user.id]
      );
      if (visaRow) validVisaId = visaRow.id;
    }

    await query(
      `UPDATE travel_history
       SET country_visited = $1, entry_date = $2, exit_date = $3, purpose = $4, visa_id = $5,
           port_of_entry = $6, trip_status = $7, notes = $8, updated_at = $9
       WHERE id = $10 AND user_id = $11`,
      [
        d.countryVisited,
        d.entryDate,
        d.exitDate || '',
        d.purpose,
        validVisaId,
        d.portOfEntry,
        d.tripStatus,
        d.notes,
        new Date().toISOString(),
        existing.id,
        req.user.id,
      ]
    );

    const updated = await queryOne(`SELECT * FROM travel_history WHERE id = $1`, [existing.id]);
    res.json({ trip: updated });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const existing = await queryOne(`SELECT id FROM travel_history WHERE id = $1 AND user_id = $2`, [
      req.params.id,
      req.user.id,
    ]);
    if (!existing) {
      return res.status(404).json({ error: 'Trip record not found' });
    }
    await query(`DELETE FROM travel_history WHERE id = $1 AND user_id = $2`, [existing.id, req.user.id]);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
