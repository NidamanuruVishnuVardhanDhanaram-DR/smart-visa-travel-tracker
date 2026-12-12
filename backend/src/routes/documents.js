import crypto from 'node:crypto';
import express from 'express';
import { z } from 'zod';
import { query, queryOne } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { decryptText, encryptText, maskIdentifier } from '../utils/crypto.js';
import { evaluateDocumentExpiry } from '../services/complianceEngine.js';
import { runReminderEvaluation } from '../services/reminderEngine.js';

const router = express.Router();

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);
const MAX_FILE_BYTES = 4 * 1024 * 1024; // 4 MB

const documentSchema = z.object({
  docType: z.enum(['passport', 'visa', 'insurance', 'vaccination']),
  title: z.string().trim().min(2).max(140),
  country: z.string().trim().min(2).max(100),
  documentNumber: z.string().trim().max(80).optional().default(''),
  subType: z.string().trim().max(100).optional().default(''),
  entryType: z.enum(['single', 'multiple', '']).optional().default(''),
  maxStayDays: z.union([z.number().int().min(1).max(3650), z.null(), z.literal('')]).optional(),
  issueDate: z.string().trim().max(20).optional().default(''),
  expiryDate: z.string().trim().max(20).optional().default(''),
  metadata: z.record(z.any()).optional().default({}),
  fileName: z.string().trim().max(200).optional().default(''),
  fileMime: z.string().trim().max(100).optional().default(''),
  fileSize: z.number().int().min(0).max(MAX_FILE_BYTES).optional().default(0),
  fileData: z.string().optional().default(''),
  isRenewal: z.boolean().optional().default(false),
  renewalNotes: z.string().trim().max(300).optional().default(''),
});

function formatDocumentRow(row, revealNumber = false) {
  let parsedMeta = {};
  try {
    parsedMeta = JSON.parse(row.metadata_json || '{}');
  } catch {
    parsedMeta = {};
  }
  const expiryInfo = evaluateDocumentExpiry(row);
  return {
    id: row.id,
    userId: row.user_id,
    docType: row.doc_type,
    title: row.title,
    country: row.country,
    maskedNumber: row.masked_number || '',
    documentNumber: revealNumber && row.encrypted_number ? decryptText(row.encrypted_number) : undefined,
    subType: row.sub_type || '',
    entryType: row.entry_type || '',
    maxStayDays: row.max_stay_days || null,
    issueDate: row.issue_date || '',
    expiryDate: row.expiry_date || '',
    metadata: parsedMeta,
    hasFile: Boolean(row.file_name && row.file_data),
    fileName: row.file_name || '',
    fileMime: row.file_mime || '',
    fileSize: row.file_size || 0,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...expiryInfo,
  };
}

function validateFileAttachment(data) {
  if (!data.fileData) return null;
  if (!ALLOWED_MIME_TYPES.has(data.fileMime)) {
    return 'Only PDF, PNG, JPG, or WEBP attachments are allowed.';
  }
  const approxBytes = Math.ceil((data.fileData.length * 3) / 4);
  if (approxBytes > MAX_FILE_BYTES) {
    return 'Uploaded document attachment exceeds 4 MB limit.';
  }
  return null;
}

router.use(requireAuth);

router.get('/logs/renewals', async (req, res, next) => {
  try {
    const logsRes = await query(
      `SELECT rl.*, d.title AS document_title, d.doc_type, d.country
       FROM renewal_logs rl
       LEFT JOIN documents d ON d.id = rl.document_id
       WHERE rl.user_id = $1
       ORDER BY rl.created_at DESC
       LIMIT 100`,
      [req.user.id]
    );
    res.json({ logs: logsRes.rows });
  } catch (err) {
    next(err);
  }
});

router.get('/', async (req, res, next) => {
  try {
    const { docType, status, search } = req.query;
    const params = [req.user.id];
    let sql = `SELECT id, user_id, doc_type, title, country, masked_number, sub_type, entry_type, max_stay_days,
                      issue_date, expiry_date, metadata_json, file_name, file_mime, file_size,
                      CASE WHEN file_data != '' THEN '1' ELSE '' END AS file_data,
                      status, created_at, updated_at
               FROM documents WHERE user_id = $1`;

    if (docType && docType !== 'all') {
      params.push(docType);
      sql += ` AND doc_type = $${params.length}`;
    }
    if (status && status !== 'all') {
      params.push(status);
      sql += ` AND status = $${params.length}`;
    }
    if (search) {
      params.push(`%${String(search).toLowerCase()}%`);
      sql += ` AND (LOWER(title) LIKE $${params.length} OR LOWER(country) LIKE $${params.length} OR LOWER(sub_type) LIKE $${params.length})`;
    }

    sql += ` ORDER BY CASE WHEN expiry_date = '' THEN 1 ELSE 0 END, expiry_date ASC, created_at DESC`;
    const result = await query(sql, params);

    const documents = result.rows.map((r) => formatDocumentRow(r, false));
    res.json({ documents });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const row = await queryOne(`SELECT * FROM documents WHERE id = $1 AND user_id = $2`, [
      req.params.id,
      req.user.id,
    ]);
    if (!row) {
      return res.status(404).json({ error: 'Document not found' });
    }
    const reveal = req.query.reveal === 'true';
    const logsRes = await query(
      `SELECT * FROM renewal_logs WHERE document_id = $1 AND user_id = $2 ORDER BY created_at DESC`,
      [row.id, req.user.id]
    );
    res.json({
      document: formatDocumentRow(row, reveal),
      renewalLogs: logsRes.rows,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/download', async (req, res, next) => {
  try {
    const row = await queryOne(
      `SELECT file_name, file_mime, file_data FROM documents WHERE id = $1 AND user_id = $2`,
      [req.params.id, req.user.id]
    );
    if (!row || !row.file_data) {
      return res.status(404).json({ error: 'No attachment found for this document' });
    }
    const base64Body = row.file_data.includes(',') ? row.file_data.split(',')[1] : row.file_data;
    const buffer = Buffer.from(base64Body, 'base64');
    res.setHeader('Content-Type', row.file_mime || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(row.file_name || 'document')}"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const parsed = documentSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid document input' });
    }
    const data = parsed.data;
    const fileError = validateFileAttachment(data);
    if (fileError) {
      return res.status(400).json({ error: fileError });
    }

    if (['passport', 'visa', 'insurance'].includes(data.docType) && !data.expiryDate) {
      return res.status(400).json({ error: `Expiry date is required for ${data.docType} documents` });
    }

    const id = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const encryptedNum = data.documentNumber ? encryptText(data.documentNumber) : '';
    const maskedNum = data.documentNumber ? maskIdentifier(data.documentNumber) : '';
    const maxStay = data.maxStayDays === '' || data.maxStayDays === undefined ? null : Number(data.maxStayDays);

    await query(
      `INSERT INTO documents
        (id, user_id, doc_type, title, country, encrypted_number, masked_number, sub_type, entry_type, max_stay_days,
         issue_date, expiry_date, metadata_json, file_name, file_mime, file_size, file_data, status, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, 'active', $18, $19)`,
      [
        id,
        req.user.id,
        data.docType,
        data.title,
        data.country,
        encryptedNum,
        maskedNum,
        data.subType,
        data.entryType,
        maxStay,
        data.issueDate,
        data.expiryDate,
        JSON.stringify(data.metadata || {}),
        data.fileName,
        data.fileMime,
        data.fileSize || 0,
        data.fileData,
        nowIso,
        nowIso,
      ]
    );

    await query(
      `INSERT INTO renewal_logs (id, user_id, document_id, action, previous_expiry_date, new_expiry_date, notes, created_at)
       VALUES ($1, $2, $3, 'created', '', $4, $5, $6)`,
      [crypto.randomUUID(), req.user.id, id, data.expiryDate, 'Initial document registration', nowIso]
    );

    try {
      await runReminderEvaluation({ userId: req.user.id });
    } catch (err) {
      console.error('[Reminder Eval after doc create]', err.message);
    }

    const created = await queryOne(`SELECT * FROM documents WHERE id = $1`, [id]);
    res.status(201).json({ document: formatDocumentRow(created, false) });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const existing = await queryOne(`SELECT * FROM documents WHERE id = $1 AND user_id = $2`, [
      req.params.id,
      req.user.id,
    ]);
    if (!existing) {
      return res.status(404).json({ error: 'Document not found' });
    }

    const parsed = documentSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid document input' });
    }
    const data = parsed.data;
    const fileError = validateFileAttachment(data);
    if (fileError) {
      return res.status(400).json({ error: fileError });
    }

    const nowIso = new Date().toISOString();
    const encryptedNum = data.documentNumber ? encryptText(data.documentNumber) : existing.encrypted_number;
    const maskedNum = data.documentNumber ? maskIdentifier(data.documentNumber) : existing.masked_number;
    const maxStay = data.maxStayDays === '' || data.maxStayDays === undefined ? null : Number(data.maxStayDays);

    const nextFileName = data.fileData ? data.fileName : existing.file_name;
    const nextFileMime = data.fileData ? data.fileMime : existing.file_mime;
    const nextFileSize = data.fileData ? data.fileSize : existing.file_size;
    const nextFileData = data.fileData ? data.fileData : existing.file_data;

    await query(
      `UPDATE documents
       SET doc_type = $1, title = $2, country = $3, encrypted_number = $4, masked_number = $5,
           sub_type = $6, entry_type = $7, max_stay_days = $8, issue_date = $9, expiry_date = $10,
           metadata_json = $11, file_name = $12, file_mime = $13, file_size = $14, file_data = $15, updated_at = $16
       WHERE id = $17 AND user_id = $18`,
      [
        data.docType,
        data.title,
        data.country,
        encryptedNum,
        maskedNum,
        data.subType,
        data.entryType,
        maxStay,
        data.issueDate,
        data.expiryDate,
        JSON.stringify(data.metadata || {}),
        nextFileName,
        nextFileMime,
        nextFileSize,
        nextFileData,
        nowIso,
        existing.id,
        req.user.id,
      ]
    );

    const action = data.isRenewal || existing.expiry_date !== data.expiryDate ? 'renewed' : 'updated';
    await query(
      `INSERT INTO renewal_logs (id, user_id, document_id, action, previous_expiry_date, new_expiry_date, notes, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        crypto.randomUUID(),
        req.user.id,
        existing.id,
        action,
        existing.expiry_date,
        data.expiryDate,
        data.renewalNotes || (action === 'renewed' ? 'Document validity renewed/extended' : 'Document details updated'),
        nowIso,
      ]
    );

    if (existing.expiry_date !== data.expiryDate) {
      await query(
        `DELETE FROM notifications WHERE user_id = $1 AND document_id = $2`,
        [req.user.id, existing.id]
      );
      try {
        await runReminderEvaluation({ userId: req.user.id });
      } catch (err) {
        console.error('[Reminder Eval after renewal]', err.message);
      }
    }

    const updated = await queryOne(`SELECT * FROM documents WHERE id = $1`, [existing.id]);
    res.json({ document: formatDocumentRow(updated, false) });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const existing = await queryOne(`SELECT id FROM documents WHERE id = $1 AND user_id = $2`, [
      req.params.id,
      req.user.id,
    ]);
    if (!existing) {
      return res.status(404).json({ error: 'Document not found' });
    }
    await query(`DELETE FROM documents WHERE id = $1 AND user_id = $2`, [existing.id, req.user.id]);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
