import assert from 'node:assert/strict';
import http from 'node:http';
import test, { after, before } from 'node:test';

process.env.NODE_ENV = 'test';
process.env.SQLITE_PATH = ':memory:';
process.env.JWT_SECRET = 'test-jwt-secret-visaguard';
process.env.ENCRYPTION_KEY = 'test-aes256-encryption-key-32ch';

const { createApp } = await import('../server.js');
const { initDatabase, resetTestDatabase } = await import('../src/db/database.js');
const { evaluateDocumentExpiry, evaluateDestinationCompliance } = await import('../src/services/complianceEngine.js');
const { resolveMilestoneThreshold } = await import('../src/services/reminderEngine.js');

let server;
let baseUrl;

async function api(path, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, data: json, headers: res.headers };
}

before(async () => {
  await initDatabase();
  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await resetTestDatabase();
});

test('Compliance & Reminder unit logic evaluates thresholds accurately', () => {
  const ref = new Date('2026-06-01T00:00:00Z');
  const exp25 = evaluateDocumentExpiry({ doc_type: 'visa', expiry_date: '2026-06-26' }, ref);
  assert.equal(exp25.daysRemaining, 25);
  assert.equal(exp25.validityStatus, 'critical');

  const milestone = resolveMilestoneThreshold(25, [90, 60, 30, 14, 7]);
  assert.equal(milestone.alertType, 'PRE_EXPIRY');
  assert.equal(milestone.threshold, 30);

  const expired = evaluateDocumentExpiry({ doc_type: 'passport', expiry_date: '2026-05-20' }, ref);
  assert.equal(expired.validityStatus, 'expired');
  assert.equal(resolveMilestoneThreshold(-12, [90, 60, 30]).alertType, 'EXPIRED');
});

test('End-to-end traveler, encryption, checklist, trip overstay, and admin workflow', async () => {
  // 1. Health check
  const health = await api('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.status, 'ok');
  assert.equal(health.data.storageMode, 'sqlite');

  // 2. Register initial admin user
  const adminReg = await api('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Compliance Admin',
      email: 'admin@visaguard.test',
      password: 'StrongPassword123',
      homeCountry: 'India',
      accountRole: 'admin',
    },
  });
  assert.equal(adminReg.status, 201);
  assert.equal(adminReg.data.user.role, 'admin');
  const adminToken = adminReg.data.token;

  // 3. Register traveler user
  const travReg = await api('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Priya Nair',
      email: 'priya@visaguard.test',
      password: 'TravelerPassword123',
      contactNumber: '+919900112233',
      homeCountry: 'India',
    },
  });
  assert.equal(travReg.status, 201);
  assert.equal(travReg.data.user.role, 'traveler');
  const travelerToken = travReg.data.token;

  // Role guard check: traveler cannot access admin analytics
  const forbidden = await api('/api/admin/analytics', { token: travelerToken });
  assert.equal(forbidden.status, 403);

  // 4. Upload encrypted passport & expiring visa
  const future400Days = new Date(Date.now() + 400 * 86400000).toISOString().slice(0, 10);
  const future20Days = new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10);
  const past10Days = new Date(Date.now() - 10 * 86400000).toISOString().slice(0, 10);

  const passportRes = await api('/api/documents', {
    method: 'POST',
    token: travelerToken,
    body: {
      docType: 'passport',
      title: 'Indian Passport',
      country: 'India',
      documentNumber: 'Z9876543',
      issueDate: '2020-01-15',
      expiryDate: future400Days,
      fileName: 'passport-scan.png',
      fileMime: 'image/png',
      fileSize: 16,
      fileData: 'data:image/png;base64,iVBORw0KGgo=',
    },
  });
  assert.equal(passportRes.status, 201);
  assert.equal(passportRes.data.document.maskedNumber, '••••6543');
  assert.equal(passportRes.data.document.documentNumber, undefined);

  // Verify reveal decrypts original number
  const revealRes = await api(`/api/documents/${passportRes.data.document.id}?reveal=true`, {
    token: travelerToken,
  });
  assert.equal(revealRes.status, 200);
  assert.equal(revealRes.data.document.documentNumber, 'Z9876543');

  // Add US visa expiring in 20 days
  const visaRes = await api('/api/documents', {
    method: 'POST',
    token: travelerToken,
    body: {
      docType: 'visa',
      title: 'US B1/B2 Visa',
      country: 'United States',
      documentNumber: 'USVISA998877',
      subType: 'Tourist',
      entryType: 'multiple',
      maxStayDays: 180,
      issueDate: '2024-01-01',
      expiryDate: future20Days,
    },
  });
  assert.equal(visaRes.status, 201);
  const visaId = visaRes.data.document.id;

  // 5. Log active trip with planned exit exceeding visa expiry -> overstay warning
  const future40Days = new Date(Date.now() + 40 * 86400000).toISOString().slice(0, 10);
  const tripRes = await api('/api/trips', {
    method: 'POST',
    token: travelerToken,
    body: {
      countryVisited: 'United States',
      entryDate: past10Days,
      exitDate: future40Days,
      purpose: 'Business',
      visaId,
      tripStatus: 'active',
    },
  });
  assert.equal(tripRes.status, 201);

  const tripsList = await api('/api/trips', { token: travelerToken });
  assert.equal(tripsList.status, 200);
  assert.equal(tripsList.data.summary.overstayWarnings, 1);

  // 6. Verify pre-expiry + overstay alerts were generated automatically and deduplication holds
  const notifList = await api('/api/reminders/notifications', { token: travelerToken });
  assert.equal(notifList.status, 200);
  assert.ok(notifList.data.notifications.some((n) => n.alert_type === 'PRE_EXPIRY'));
  assert.ok(notifList.data.notifications.some((n) => n.alert_type === 'OVERSTAY_WARNING'));

  const eval2 = await api('/api/reminders/evaluate', { method: 'POST', token: travelerToken });
  assert.equal(eval2.status, 200);
  assert.equal(eval2.data.result.notificationsCreated, 0);

  // 7. Destination checklist evaluation & download
  const checklistRes = await api('/api/checklists/evaluate', {
    method: 'POST',
    token: travelerToken,
    body: {
      destinationCountry: 'United States',
      entryDate: new Date().toISOString().slice(0, 10),
      exitDate: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
    },
  });
  assert.equal(checklistRes.status, 200);
  assert.ok(checklistRes.data.evaluation.readinessScore >= 50);

  const downloadChecklist = await api('/api/checklists/download?country=United%20States', {
    token: travelerToken,
  });
  assert.equal(downloadChecklist.status, 200);
  assert.match(downloadChecklist.data, /VISAGUARD TRAVEL DOCUMENT CHECKLIST/);

  // 8. Renew visa and confirm renewal log created
  const renewRes = await api(`/api/documents/${visaId}`, {
    method: 'PUT',
    token: travelerToken,
    body: {
      docType: 'visa',
      title: 'US B1/B2 Visa',
      country: 'United States',
      subType: 'Tourist',
      entryType: 'multiple',
      maxStayDays: 180,
      issueDate: '2026-01-01',
      expiryDate: future400Days,
      isRenewal: true,
      renewalNotes: 'Renewed for 10 years',
    },
  });
  assert.equal(renewRes.status, 200);

  const renewalLogs = await api('/api/documents/logs/renewals', { token: travelerToken });
  assert.equal(renewalLogs.status, 200);
  assert.ok(renewalLogs.data.logs.some((l) => l.action === 'renewed'));

  // 9. Traveler submits query, Admin responds & checks analytics/CSV
  const qRes = await api('/api/queries', {
    method: 'POST',
    token: travelerToken,
    body: {
      subject: '6-month passport validity question',
      category: 'visa_rule',
      message: 'Does Singapore require 6 months passport validity from arrival?',
    },
  });
  assert.equal(qRes.status, 201);

  const adminAnalytics = await api('/api/admin/analytics', { token: adminToken });
  assert.equal(adminAnalytics.status, 200);
  assert.equal(adminAnalytics.data.kpis.registeredUsers, 2);
  assert.equal(adminAnalytics.data.kpis.openQueries, 1);

  const adminResolve = await api(`/api/admin/queries/${qRes.data.query.id}`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'resolved', adminResponse: 'Yes, Singapore enforces a strict 6-month passport validity rule.' },
  });
  assert.equal(adminResolve.status, 200);
  assert.equal(adminResolve.data.query.status, 'resolved');

  const csvRes = await api('/api/admin/compliance-report?format=csv', { token: adminToken });
  assert.equal(csvRes.status, 200);
  assert.match(csvRes.data, /Priya Nair/);

  // Direct unit check on Schengen 90/180 calculation
  const schengenEval = evaluateDestinationCompliance({
    destinationCountry: 'France',
    entryDate: '2026-07-01',
    exitDate: '2026-07-15',
    documents: [],
    trips: [{ country_visited: 'Germany', entry_date: '2026-04-01', exit_date: '2026-06-20' }],
    referenceDate: new Date('2026-06-25T00:00:00Z'),
  });
  const schengenRule = schengenEval.checklist.find((c) => c.id === 'schengen-90-180');
  assert.equal(schengenRule.status, 'warning');
});
