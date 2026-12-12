import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldCheck, Lock, BellRing, Globe2, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email, password);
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
            <div style={{ fontSize: '0.82rem', color: '#93c5fd' }}>Smart Visa &amp; Travel Document Tracker</div>
          </div>
        </div>

        <div style={{ maxWidth: 480 }}>
          <h1 style={{ fontSize: '2.35rem', fontWeight: 800, lineHeight: 1.15, marginBottom: 16 }}>
            Never miss a visa renewal or border compliance deadline.
          </h1>
          <p style={{ color: '#cbd5e1', lineHeight: 1.65, fontSize: '1rem', marginBottom: 28 }}>
            Centralize encrypted passports, visas, travel insurance, and vaccination records with automated 90/60/30-day expiry alerts and overstay protection.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <Lock size={18} color="#38bdf8" />
              <span>AES-256-GCM encrypted passport &amp; visa storage</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <BellRing size={18} color="#38bdf8" />
              <span>Automated pre-expiry &amp; active trip overstay alerts</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <Globe2 size={18} color="#38bdf8" />
              <span>Multi-country compliance checks &amp; downloadable checklists</span>
            </div>
          </div>
        </div>

        <div style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
          Role-Based Travel Compliance Platform • Built for Global Travelers &amp; Admins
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
        <div className="auth-card">
          <h2 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: 6 }}>Sign in to VisaGuard</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: 0, marginBottom: 22 }}>
            Access your encrypted document vault and compliance dashboard.
          </p>

          {error && (
            <div className="alert-banner alert-danger" style={{ marginBottom: 16 }}>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="field">
              <label htmlFor="login-email">Email Address</label>
              <input
                id="login-email"
                type="email"
                className="input"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="traveler@domain.com"
              />
            </div>

            <div className="field">
              <label htmlFor="login-password">Password</label>
              <input
                id="login-password"
                type="password"
                className="input"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={submitting} style={{ marginTop: 4 }}>
              {submitting ? 'Signing in...' : 'Sign In'}
              <ArrowRight size={16} />
            </button>
          </form>

          <p style={{ marginTop: 22, fontSize: '0.88rem', color: 'var(--text-secondary)', textAlign: 'center' }}>
            New to VisaGuard?{' '}
            <Link to="/register" style={{ color: 'var(--brand-primary)', fontWeight: 600 }}>
              Create an account
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}
