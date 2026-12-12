import express from 'express';
import { query } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { COUNTRY_COMPLIANCE_RULES } from '../utils/complianceRules.js';
import { evaluateDestinationCompliance } from '../services/complianceEngine.js';

const router = express.Router();

router.use(requireAuth);

router.get('/countries', (_req, res) => {
  res.json({ countries: COUNTRY_COMPLIANCE_RULES });
});

router.post('/evaluate', async (req, res, next) => {
  try {
    const { destinationCountry, entryDate, exitDate } = req.body || {};
    if (!destinationCountry) {
      return res.status(400).json({ error: 'Destination country is required' });
    }

    const docsRes = await query(`SELECT * FROM documents WHERE user_id = $1`, [req.user.id]);
    const tripsRes = await query(`SELECT * FROM travel_history WHERE user_id = $1`, [req.user.id]);

    const evaluation = evaluateDestinationCompliance({
      destinationCountry,
      entryDate,
      exitDate,
      documents: docsRes.rows,
      trips: tripsRes.rows,
    });

    res.json({ evaluation });
  } catch (err) {
    next(err);
  }
});

router.get('/download', async (req, res, next) => {
  try {
    const destinationCountry = String(req.query.country || 'United States');
    const entryDate = String(req.query.entryDate || '');
    const exitDate = String(req.query.exitDate || '');
    const format = String(req.query.format || 'txt').toLowerCase();

    const docsRes = await query(`SELECT * FROM documents WHERE user_id = $1`, [req.user.id]);
    const tripsRes = await query(`SELECT * FROM travel_history WHERE user_id = $1`, [req.user.id]);

    const evaluation = evaluateDestinationCompliance({
      destinationCountry,
      entryDate,
      exitDate,
      documents: docsRes.rows,
      trips: tripsRes.rows,
    });

    const safeSlug = destinationCountry.toLowerCase().replace(/[^a-z0-9]+/g, '-');

    if (format === 'json') {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="travel-checklist-${safeSlug}.json"`);
      return res.send(JSON.stringify(evaluation, null, 2));
    }

    const lines = [
      '====================================================================',
      `VISAGUARD TRAVEL DOCUMENT CHECKLIST: ${evaluation.destination.toUpperCase()}`,
      '====================================================================',
      `Traveler: ${req.user.name} (${req.user.email})`,
      `Region: ${evaluation.region}`,
      `Travel Window: ${evaluation.entryDate} -> ${evaluation.exitDate}`,
      `Compliance Readiness Score: ${evaluation.readinessScore}%`,
      `Generated: ${new Date().toISOString()}`,
      '',
      'DOCUMENT & COMPLIANCE CHECKS:',
      ...evaluation.checklist.map((item, idx) => {
        const mark = item.status === 'met' ? '[OK]' : item.status === 'warning' ? '[WARN]' : '[ACTION NEEDED]';
        return `${idx + 1}. ${mark} ${item.category}: ${item.title}\n   -> ${item.detail}`;
      }),
      '',
      'DESTINATION ENTRY NOTES:',
      ...evaluation.entryNotes.map((note) => `- ${note}`),
      '',
      'Disclaimer: Verify final entry requirements with the destination embassy before departure.',
    ];

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="travel-checklist-${safeSlug}.txt"`);
    res.send(lines.join('\n'));
  } catch (err) {
    next(err);
  }
});

export default router;
