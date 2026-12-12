import React, { useEffect, useState } from 'react';
import { Save, KeyRound, MessageSquarePlus } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function ProfilePage() {
  const { user, setUser } = useAuth();
  const [profile, setProfile] = useState({
    name: user?.name || '',
    contactNumber: user?.contact_number || '',
    homeCountry: user?.home_country || 'India',
    timezone: user?.timezone || 'UTC',
  });
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' });
  const [queries, setQueries] = useState([]);
  const [queryForm, setQueryForm] = useState({ subject: '', category: 'visa_rule', message: '' });
  const [feedback, setFeedback] = useState('');

  const loadQueries = async () => {
    try {
      const res = await apiRequest('/queries');
      setQueries(res.queries || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadQueries();
  }, []);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setFeedback('');
    try {
      const res = await apiRequest('/auth/me', { method: 'PATCH', body: profile });
      setUser(res.user);
      setFeedback('Profile details updated.');
    } catch (err) {
      setFeedback(err.message);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setFeedback('');
    try {
      const res = await apiRequest('/auth/change-password', { method: 'POST', body: passwords });
      setPasswords({ currentPassword: '', newPassword: '' });
      setFeedback(res.message);
    } catch (err) {
      setFeedback(err.message);
    }
  };

  const handleQuerySubmit = async (e) => {
    e.preventDefault();
    setFeedback('');
    try {
      await apiRequest('/queries', { method: 'POST', body: queryForm });
      setQueryForm({ subject: '', category: 'visa_rule', message: '' });
      setFeedback('Your support query has been submitted to the Admin team.');
      loadQueries();
    } catch (err) {
      setFeedback(err.message);
    }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Profile &amp; Support Queries</h1>
          <p className="page-subtitle">
            Manage your contact information, security credentials, and compliance questions with administrators.
          </p>
        </div>
      </div>

      {feedback && (
        <div className="alert-banner alert-info">
          <span>{feedback}</span>
        </div>
      )}

      <div className="grid-2">
        <form onSubmit={handleProfileSave} className="card form-grid">
          <h3 className="field full" style={{ fontSize: '1.08rem' }}>Traveler Profile</h3>
          <div className="field full">
            <label>Email (Account ID)</label>
            <input className="input" disabled value={user?.email || ''} />
          </div>
          <div className="field">
            <label>Full Name</label>
            <input
              className="input"
              required
              value={profile.name}
              onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))}
            />
          </div>
          <div className="field">
            <label>Contact Number (SMS Alerts)</label>
            <input
              className="input"
              value={profile.contactNumber}
              onChange={(e) => setProfile((p) => ({ ...p, contactNumber: e.target.value }))}
              placeholder="+91 98765 43210"
            />
          </div>
          <div className="field">
            <label>Home / Passport Country</label>
            <input
              className="input"
              value={profile.homeCountry}
              onChange={(e) => setProfile((p) => ({ ...p, homeCountry: e.target.value }))}
            />
          </div>
          <div className="field">
            <label>Timezone</label>
            <input
              className="input"
              value={profile.timezone}
              onChange={(e) => setProfile((p) => ({ ...p, timezone: e.target.value }))}
            />
          </div>
          <button type="submit" className="btn btn-primary field full">
            <Save size={16} /> Save Profile
          </button>
        </form>

        <form onSubmit={handlePasswordChange} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h3 style={{ fontSize: '1.08rem' }}>Account Security</h3>
          <div className="field">
            <label>Current Password</label>
            <input
              type="password"
              className="input"
              required
              value={passwords.currentPassword}
              onChange={(e) => setPasswords((p) => ({ ...p, currentPassword: e.target.value }))}
            />
          </div>
          <div className="field">
            <label>New Password (min 8 chars)</label>
            <input
              type="password"
              className="input"
              required
              minLength={8}
              value={passwords.newPassword}
              onChange={(e) => setPasswords((p) => ({ ...p, newPassword: e.target.value }))}
            />
          </div>
          <button type="submit" className="btn btn-secondary">
            <KeyRound size={16} /> Update Password
          </button>
        </form>
      </div>

      <div className="grid-2">
        <form onSubmit={handleQuerySubmit} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h3 style={{ fontSize: '1.08rem' }}>Submit Compliance / Support Query</h3>
          <div className="field">
            <label>Subject</label>
            <input
              className="input"
              required
              value={queryForm.subject}
              onChange={(e) => setQueryForm((p) => ({ ...p, subject: e.target.value }))}
              placeholder="e.g., Clarification on Schengen 90/180 rule calculation"
            />
          </div>
          <div className="field">
            <label>Category</label>
            <select
              className="select"
              value={queryForm.category}
              onChange={(e) => setQueryForm((p) => ({ ...p, category: e.target.value }))}
            >
              <option value="visa_rule">Visa &amp; Compliance Rule</option>
              <option value="reminder_issue">Reminder / Email Alert Issue</option>
              <option value="document_error">Document Vault Question</option>
              <option value="account">Account &amp; Access</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div className="field">
            <label>Message</label>
            <textarea
              rows={3}
              className="textarea"
              required
              value={queryForm.message}
              onChange={(e) => setQueryForm((p) => ({ ...p, message: e.target.value }))}
              placeholder="Describe your compliance question or issue..."
            />
          </div>
          <button type="submit" className="btn btn-primary">
            <MessageSquarePlus size={16} /> Submit Query
          </button>
        </form>

        <div className="card">
          <h3 style={{ fontSize: '1.08rem', marginBottom: 12 }}>My Submitted Queries</h3>
          {queries.length === 0 ? (
            <div className="empty-state">You have not submitted any support queries yet.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {queries.map((q) => (
                <div key={q.id} style={{ padding: 12, borderRadius: 10, border: '1px solid var(--border-color)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
                    <strong>{q.subject}</strong>
                    <span className={`badge ${q.status === 'resolved' ? 'badge-valid' : 'badge-warning'}`}>
                      {q.status}
                    </span>
                  </div>
                  <p style={{ margin: '0 0 6px', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>{q.message}</p>
                  {q.admin_response && (
                    <div style={{ padding: 8, borderRadius: 8, background: 'var(--bg-subtle)', fontSize: '0.82rem' }}>
                      <strong>Admin Response:</strong> {q.admin_response}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
