import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FilePlus2,
  ClipboardCheck,
  BellRing,
  AlertTriangle,
  ShieldCheck,
  PlaneTakeoff,
  RefreshCw,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ValidityBadge } from '../components/StatusBadge';

export default function DashboardPage() {
  const { user, refreshUnreadCount } = useAuth();
  const [documents, setDocuments] = useState([]);
  const [trips, setTrips] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [evaluating, setEvaluating] = useState(false);
  const [evalMessage, setEvalMessage] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [docRes, tripRes, notifRes] = await Promise.all([
        apiRequest('/documents'),
        apiRequest('/trips'),
        apiRequest('/reminders/notifications'),
      ]);
      setDocuments(docRes.documents || []);
      setTrips(tripRes.trips || []);
      setNotifications(notifRes.notifications || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRunCheck = async () => {
    setEvaluating(true);
    setEvalMessage('');
    try {
      const res = await apiRequest('/reminders/evaluate', { method: 'POST' });
      await loadData();
      await refreshUnreadCount();
      setEvalMessage(
        `Reminder check complete: ${res.result.notificationsCreated} new alert(s) generated.`
      );
    } catch (err) {
      setEvalMessage(err.message);
    } finally {
      setEvaluating(false);
    }
  };

  const expiredDocs = documents.filter((d) => d.validityStatus === 'expired');
  const criticalDocs = documents.filter((d) => d.validityStatus === 'critical');
  const warningDocs = documents.filter(
    (d) => d.validityStatus === 'expiring_soon' || d.validityStatus === 'six_month_warning'
  );
  const overstayTrips = trips.filter((t) => t.overstay?.risk !== 'none');

  const validDocsCount = documents.filter((d) => d.validityStatus === 'valid').length;
  const complianceScore =
    documents.length > 0
      ? Math.round(((documents.length - expiredDocs.length - overstayTrips.length) / documents.length) * 100)
      : 100;

  const nextExpiring = documents.find((d) => d.daysRemaining !== null && d.daysRemaining >= 0);

  if (loading) {
    return <div className="card">Loading compliance dashboard...</div>;
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Welcome back, {user?.name}</h1>
          <p className="page-subtitle">
            Centralized document validity, upcoming renewals, and active travel compliance status.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleRunCheck}
            disabled={evaluating}
          >
            <RefreshCw size={16} />
            {evaluating ? 'Scanning...' : 'Run Compliance Check'}
          </button>
          <Link to="/checklists" className="btn btn-secondary">
            <ClipboardCheck size={16} />
            Check Destination
          </Link>
          <Link to="/documents/new" className="btn btn-primary">
            <FilePlus2 size={16} />
            Upload Document
          </Link>
        </div>
      </div>

      {evalMessage && (
        <div className="alert-banner alert-info">
          <span>{evalMessage}</span>
        </div>
      )}

      {(expiredDocs.length > 0 || overstayTrips.length > 0 || criticalDocs.length > 0) && (
        <div className="alert-banner alert-danger">
          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <AlertTriangle size={20} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>Immediate Compliance Action Required:</strong>{' '}
              {expiredDocs.length > 0 && `${expiredDocs.length} expired document(s). `}
              {criticalDocs.length > 0 && `${criticalDocs.length} document(s) expiring within 30 days. `}
              {overstayTrips.length > 0 && `${overstayTrips.length} trip(s) flagged with overstay risk.`}
            </div>
          </div>
          <Link to="/reminders" className="btn btn-danger btn-sm">
            Review Alerts
          </Link>
        </div>
      )}

      <div className="grid-4">
        <div className="card kpi-card">
          <span className="kpi-label">Documents Tracked</span>
          <span className="kpi-value">{documents.length}</span>
          <span className="kpi-meta">{validDocsCount} fully valid</span>
        </div>
        <div className="card kpi-card">
          <span className="kpi-label">Expiring (&le; 90 Days)</span>
          <span className="kpi-value" style={{ color: criticalDocs.length + warningDocs.length > 0 ? 'var(--warning)' : 'inherit' }}>
            {criticalDocs.length + warningDocs.length}
          </span>
          <span className="kpi-meta">{expiredDocs.length} already expired</span>
        </div>
        <div className="card kpi-card">
          <span className="kpi-label">Next Upcoming Expiry</span>
          <span className="kpi-value" style={{ fontSize: '1.45rem' }}>
            {nextExpiring ? `${nextExpiring.daysRemaining} days` : 'None'}
          </span>
          <span className="kpi-meta">
            {nextExpiring ? `${nextExpiring.title} (${nextExpiring.expiryDate})` : 'Add documents to track'}
          </span>
        </div>
        <div className="card kpi-card">
          <span className="kpi-label">Compliance Readiness</span>
          <span className="kpi-value" style={{ color: complianceScore >= 85 ? 'var(--success)' : 'var(--warning)' }}>
            {Math.max(0, complianceScore)}%
          </span>
          <span className="kpi-meta">{overstayTrips.length} overstay warning(s)</span>
        </div>
      </div>

      {documents.length === 0 ? (
        <div className="card empty-state">
          <ShieldCheck size={42} color="var(--brand-primary)" style={{ marginBottom: 10 }} />
          <h3 style={{ marginBottom: 8 }}>Your Document Vault is Ready</h3>
          <p style={{ maxWidth: 520, margin: '0 auto 18px', color: 'var(--text-secondary)' }}>
            Start by adding your real passport, active visas, travel insurance policy, and vaccination certificates so VisaGuard can monitor expiry thresholds and trip compliance.
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link to="/documents/new" className="btn btn-primary">
              <FilePlus2 size={16} />
              Add First Document
            </Link>
            <Link to="/travel-history" className="btn btn-secondary">
              <PlaneTakeoff size={16} />
              Log a Trip
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid-2">
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ fontSize: '1.05rem' }}>Document Expiry Watchlist</h3>
              <Link to="/documents" style={{ fontSize: '0.84rem', color: 'var(--brand-primary)', fontWeight: 600 }}>
                View All &rarr;
              </Link>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Document</th>
                    <th>Country</th>
                    <th>Expiry</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {documents.slice(0, 6).map((doc) => (
                    <tr key={doc.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{doc.title}</div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', textTransform: 'capitalize' }}>
                          {doc.docType} {doc.maskedNumber ? `• ${doc.maskedNumber}` : ''}
                        </div>
                      </td>
                      <td>{doc.country}</td>
                      <td>{doc.expiryDate || '—'}</td>
                      <td>
                        <ValidityBadge validityStatus={doc.validityStatus} label={doc.statusLabel} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ fontSize: '1.05rem' }}>Recent Compliance Notifications</h3>
              <Link to="/reminders" style={{ fontSize: '0.84rem', color: 'var(--brand-primary)', fontWeight: 600 }}>
                Settings &amp; Logs &rarr;
              </Link>
            </div>
            {notifications.length === 0 ? (
              <div className="empty-state" style={{ padding: '24px 10px' }}>
                <BellRing size={28} color="var(--text-muted)" style={{ marginBottom: 8 }} />
                <div>No notifications triggered yet. Click "Run Compliance Check" to evaluate active milestones.</div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {notifications.slice(0, 5).map((n) => (
                  <div
                    key={n.id}
                    style={{
                      padding: 12,
                      borderRadius: 10,
                      border: '1px solid var(--border-color)',
                      background: n.is_read ? '#fff' : '#f0f9ff',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
                      <strong style={{ fontSize: '0.88rem' }}>{n.title}</strong>
                      <span className="badge badge-neutral">{n.alert_type}</span>
                    </div>
                    <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                      {n.message}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
