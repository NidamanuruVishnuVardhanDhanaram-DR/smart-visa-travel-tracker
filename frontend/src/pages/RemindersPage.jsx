import React, { useEffect, useState } from 'react';
import { Bell, MailCheck, Play, CheckCheck, Plus } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function RemindersPage() {
  const { refreshUnreadCount } = useAuth();
  const [prefs, setPrefs] = useState({
    emailEnabled: true,
    smsEnabled: false,
    leadDays: [90, 60, 30, 14, 7],
    overstayAlertDays: 7,
    passportSixMonthRule: true,
    complianceAlertsEnabled: true,
    digestFrequency: 'immediate',
    emailProviderConfigured: false,
  });
  const [customDay, setCustomDay] = useState('');
  const [notifications, setNotifications] = useState([]);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  const loadAll = async () => {
    try {
      const [pRes, nRes] = await Promise.all([
        apiRequest('/reminders/preferences'),
        apiRequest('/reminders/notifications'),
      ]);
      setPrefs(pRes.preferences);
      setNotifications(nRes.notifications || []);
    } catch (err) {
      setMessage(err.message);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const toggleLeadDay = (day) => {
    setPrefs((prev) => {
      const exists = prev.leadDays.includes(day);
      const next = exists ? prev.leadDays.filter((d) => d !== day) : [...prev.leadDays, day];
      return { ...prev, leadDays: next.length ? next.sort((a, b) => b - a) : [30] };
    });
  };

  const addCustomDay = () => {
    const val = Number(customDay);
    if (!Number.isInteger(val) || val < 1 || val > 365) return;
    if (!prefs.leadDays.includes(val)) {
      setPrefs((prev) => ({ ...prev, leadDays: [...prev.leadDays, val].sort((a, b) => b - a) }));
    }
    setCustomDay('');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      const res = await apiRequest('/reminders/preferences', {
        method: 'PUT',
        body: {
          emailEnabled: prefs.emailEnabled,
          smsEnabled: prefs.smsEnabled,
          leadDays: prefs.leadDays,
          overstayAlertDays: Number(prefs.overstayAlertDays),
          passportSixMonthRule: prefs.passportSixMonthRule,
          complianceAlertsEnabled: prefs.complianceAlertsEnabled,
          digestFrequency: prefs.digestFrequency,
        },
      });
      setPrefs(res.preferences);
      setMessage('Reminder preferences saved successfully.');
    } catch (err) {
      setMessage(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleEvaluateNow = async () => {
    setMessage('');
    try {
      const res = await apiRequest('/reminders/evaluate', { method: 'POST' });
      await loadAll();
      await refreshUnreadCount();
      setMessage(`Evaluation finished: ${res.result.notificationsCreated} new notification(s) created.`);
    } catch (err) {
      setMessage(err.message);
    }
  };

  const handleSendTest = async () => {
    setMessage('');
    try {
      const res = await apiRequest('/reminders/test-email', { method: 'POST' });
      await loadAll();
      await refreshUnreadCount();
      setMessage(`Test dispatch status: ${res.delivery.status} — ${res.delivery.detail}`);
    } catch (err) {
      setMessage(err.message);
    }
  };

  const markRead = async (id) => {
    await apiRequest(`/reminders/notifications/${id}/read`, { method: 'PATCH' });
    await loadAll();
    await refreshUnreadCount();
  };

  const markAllRead = async () => {
    await apiRequest('/reminders/notifications/read-all', { method: 'POST' });
    await loadAll();
    await refreshUnreadCount();
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Reminder Settings &amp; Alert Log</h1>
          <p className="page-subtitle">
            Configure automated 90/60/30-day pre-expiry thresholds, overstay warnings, and email/SMS channels.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={handleSendTest}>
            <MailCheck size={16} />
            Send Test Alert
          </button>
          <button type="button" className="btn btn-primary" onClick={handleEvaluateNow}>
            <Play size={16} />
            Evaluate Due Reminders
          </button>
        </div>
      </div>

      {!prefs.emailProviderConfigured && (
        <div className="alert-banner alert-warning">
          <span>
            <strong>SMTP / SendGrid Not Configured:</strong> Alerts are actively generated and stored in your in-app Notification Center. Configure <code>SMTP_HOST</code> or <code>SENDGRID_API_KEY</code> on the backend for external email delivery.
          </span>
        </div>
      )}

      {message && (
        <div className="alert-banner alert-info">
          <span>{message}</span>
        </div>
      )}

      <div className="grid-2">
        <form onSubmit={handleSave} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h3 style={{ fontSize: '1.1rem' }}>Notification Preferences</h3>

          <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={prefs.emailEnabled}
              onChange={(e) => setPrefs((p) => ({ ...p, emailEnabled: e.target.checked }))}
            />
            <span>Enable Automated Email Reminders</span>
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={prefs.smsEnabled}
              onChange={(e) => setPrefs((p) => ({ ...p, smsEnabled: e.target.checked }))}
            />
            <span>Enable SMS Alert Preference (requires contact number in Profile)</span>
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={prefs.passportSixMonthRule}
              onChange={(e) => setPrefs((p) => ({ ...p, passportSixMonthRule: e.target.checked }))}
            />
            <span>Warn when Passport drops below 6-month international validity rule</span>
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={prefs.complianceAlertsEnabled}
              onChange={(e) => setPrefs((p) => ({ ...p, complianceAlertsEnabled: e.target.checked }))}
            />
            <span>Enable Destination Compliance Alerts</span>
          </label>

          <div className="field">
            <label>Pre-Expiry Reminder Schedule (Days Before Expiry)</label>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {[180, 90, 60, 30, 14, 7, 3, 1].map((day) => {
                const selected = prefs.leadDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    className={`btn btn-sm ${selected ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => toggleLeadDay(day)}
                  >
                    {day}d
                  </button>
                );
              })}
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <input
                type="number"
                min="1"
                max="365"
                className="input"
                style={{ width: 140 }}
                placeholder="Custom days"
                value={customDay}
                onChange={(e) => setCustomDay(e.target.value)}
              />
              <button type="button" className="btn btn-secondary btn-sm" onClick={addCustomDay}>
                <Plus size={14} /> Add Day
              </button>
            </div>
          </div>

          <div className="form-grid">
            <div className="field">
              <label>Overstay Warning Lead Days</label>
              <input
                type="number"
                min="1"
                max="60"
                className="input"
                value={prefs.overstayAlertDays}
                onChange={(e) => setPrefs((p) => ({ ...p, overstayAlertDays: Number(e.target.value) }))}
              />
            </div>

            <div className="field">
              <label>Digest Frequency</label>
              <select
                className="select"
                value={prefs.digestFrequency}
                onChange={(e) => setPrefs((p) => ({ ...p, digestFrequency: e.target.value }))}
              >
                <option value="immediate">Immediate</option>
                <option value="daily">Daily Summary</option>
                <option value="weekly">Weekly Digest</option>
              </select>
            </div>
          </div>

          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : 'Save Reminder Settings'}
          </button>
        </form>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h3 style={{ fontSize: '1.1rem' }}>Notification Delivery History</h3>
            {notifications.some((n) => !n.is_read) && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={markAllRead}>
                <CheckCheck size={14} /> Mark All Read
              </button>
            )}
          </div>

          {notifications.length === 0 ? (
            <div className="empty-state">
              <Bell size={34} color="var(--text-muted)" style={{ marginBottom: 8 }} />
              <p>No notifications logged yet. Add documents with upcoming expiry dates or click Evaluate Due Reminders.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 540, overflowY: 'auto' }}>
              {notifications.map((n) => (
                <div
                  key={n.id}
                  style={{
                    padding: 13,
                    borderRadius: 10,
                    border: '1px solid var(--border-color)',
                    background: n.is_read ? '#fff' : '#f0f9ff',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
                    <strong style={{ fontSize: '0.9rem' }}>{n.title}</strong>
                    <span className={`badge ${n.alert_type === 'EXPIRED' || n.alert_type === 'OVERSTAY_WARNING' ? 'badge-danger' : 'badge-info'}`}>
                      {n.alert_type}
                    </span>
                  </div>
                  <p style={{ margin: '0 0 8px', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>{n.message}</p>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    <span>
                      Status: <strong>{n.delivery_status}</strong> • {n.scheduled_for}
                    </span>
                    {!n.is_read && (
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => markRead(n.id)}>
                        Mark Read
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
