import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldCheck, UserPlus } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [bootstrap, setBootstrap] = useState({ hasAdmin: true, requiresInviteKeyForAdmin: false });
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    contactNumber: '',
    homeCountry: 'India',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    accountRole: 'traveler',
    adminInviteKey: '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiRequest('/auth/bootstrap-status')
      .then((res) => setBootstrap(res))
      .catch(() => {});
  }, []);

  const updateField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await register(form);
      navigate(user.role === 'admin' ? '/admin' : '/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <section className="auth-hero">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="brand-icon">
            <ShieldCheck size={22} />
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: '1.25rem' }}>VisaGuard</div>
            <div style={{ fontSize: '0.82rem', color: '#93c5fd' }}>Centralized Travel Document Protection</div>
          </div>
        </div>

        <div style={{ maxWidth: 460 }}>
          <h1 style={{ fontSize: '2.2rem', fontWeight: 800, lineHeight: 1.15, marginBottom: 16 }}>
            Set up your personal travel compliance hub in under a minute.
          </h1>
          <p style={{ color: '#cbd5e1', lineHeight: 1.65 }}>
            Add your real passport, visa, insurance, and vaccination expiry dates to receive proactive 90, 60, and 30-day alerts and destination readiness reports.
          </p>
        </div>

        <div style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
          Zero dummy records • Encrypted identifiers • Real compliance checks
        </div>
      </section>

      <section className="auth-panel">
        <div className="mobile-auth-brand">
          <div className="brand-icon">
            <ShieldCheck size={20} />
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: '1.15rem' }}>VisaGuard</div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Smart Visa &amp; Travel Document Tracker</div>
          </div>
        </div>
        <div className="auth-card" style={{ maxWidth: 500 }}>
          <h2 style={{ fontSize: '1.45rem', fontWeight: 800, marginBottom: 6 }}>Create VisaGuard Account</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginTop: 0, marginBottom: 18 }}>
            Enter your contact and home country details for accurate compliance reminders.
          </p>

          {error && (
            <div className="alert-banner alert-danger" style={{ marginBottom: 16 }}>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="form-grid">
            <div className="field full">
              <label htmlFor="reg-name">Full Name</label>
              <input
                id="reg-name"
                className="input"
                required
                value={form.name}
                onChange={(e) => updateField('name', e.target.value)}
                placeholder="Aarav Sharma"
              />
            </div>

            <div className="field">
              <label htmlFor="reg-email">Email Address</label>
              <input
                id="reg-email"
                type="email"
                className="input"
                required
                value={form.email}
                onChange={(e) => updateField('email', e.target.value)}
                placeholder="aarav@domain.com"
              />
            </div>

            <div className="field">
              <label htmlFor="reg-phone">Contact Number</label>
              <input
                id="reg-phone"
                className="input"
                value={form.contactNumber}
                onChange={(e) => updateField('contactNumber', e.target.value)}
                placeholder="+91 98765 43210"
              />
            </div>

            <div className="field">
              <label htmlFor="reg-country">Home / Passport Country</label>
              <input
                id="reg-country"
                className="input"
                required
                value={form.homeCountry}
                onChange={(e) => updateField('homeCountry', e.target.value)}
                placeholder="India"
              />
            </div>

            <div className="field">
              <label htmlFor="reg-password">Password (min 8 chars)</label>
              <input
                id="reg-password"
                type="password"
                className="input"
                required
                minLength={8}
                value={form.password}
                onChange={(e) => updateField('password', e.target.value)}
                placeholder="Minimum 8 characters"
              />
            </div>

            {(!bootstrap.hasAdmin || bootstrap.requiresInviteKeyForAdmin) && (
              <div className="field">
                <label htmlFor="reg-role">Account Role</label>
                <select
                  id="reg-role"
                  className="select"
                  value={form.accountRole}
                  onChange={(e) => updateField('accountRole', e.target.value)}
                >
                  <option value="traveler">Traveler</option>
                  <option value="admin">
                    Administrator {!bootstrap.hasAdmin ? '(Initial Setup)' : '(Invite Key)'}
                  </option>
                </select>
              </div>
            )}

            {form.accountRole === 'admin' && bootstrap.hasAdmin && (
              <div className="field">
                <label htmlFor="reg-invite">Admin Invite Key</label>
                <input
                  id="reg-invite"
                  type="password"
                  className="input"
                  required
                  value={form.adminInviteKey}
                  onChange={(e) => updateField('adminInviteKey', e.target.value)}
                  placeholder="Enter admin invite key"
                />
              </div>
            )}

            <div className="field full" style={{ marginTop: 4 }}>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                <UserPlus size={16} />
                {submitting ? 'Creating Account...' : 'Create Account'}
              </button>
            </div>
          </form>

          <p style={{ marginTop: 18, fontSize: '0.88rem', color: 'var(--text-secondary)', textAlign: 'center' }}>
            Already registered?{' '}
            <Link to="/login" style={{ color: 'var(--brand-primary)', fontWeight: 600 }}>
              Sign in here
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}
