import React, { useEffect, useState } from 'react';
import { Download, Play, ShieldCheck, Users, FileSpreadsheet, MessageSquare } from 'lucide-react';
import { apiRequest, downloadAuthenticatedFile } from '../api/client';
import { ValidityBadge } from '../components/StatusBadge';

export default function AdminPanelPage() {
  const [tab, setTab] = useState('overview');
  const [analytics, setAnalytics] = useState(null);
  const [users, setUsers] = useState([]);
  const [report, setReport] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [queries, setQueries] = useState([]);
  const [responseDrafts, setResponseDrafts] = useState({});
  const [feedback, setFeedback] = useState('');
  const [loading, setLoading] = useState(true);

  const loadAdminData = async () => {
    setLoading(true);
    try {
      const [anRes, usRes, repRes, notRes, qRes] = await Promise.all([
        apiRequest('/admin/analytics'),
        apiRequest('/admin/users'),
        apiRequest('/admin/compliance-report'),
        apiRequest('/admin/notifications'),
        apiRequest('/admin/queries'),
      ]);
      setAnalytics(anRes);
      setUsers(usRes.users || []);
      setReport(repRes.report || []);
      setNotifications(notRes.notifications || []);
      setQueries(qRes.queries || []);
    } catch (err) {
      setFeedback(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminData();
  }, []);

  const handleDispatchReminders = async () => {
    setFeedback('');
    try {
      const res = await apiRequest('/admin/reminders/dispatch', { method: 'POST' });
      setFeedback(
        `Batch reminder job completed: scanned ${res.result.evaluatedUsers} user(s), created ${res.result.notificationsCreated} notification(s).`
      );
      loadAdminData();
    } catch (err) {
      setFeedback(err.message);
    }
  };

  const handleUserUpdate = async (userId, patch) => {
    try {
      await apiRequest(`/admin/users/${userId}`, { method: 'PATCH', body: patch });
      loadAdminData();
    } catch (err) {
      setFeedback(err.message);
    }
  };

  const handleResolveQuery = async (qId, status) => {
    try {
      await apiRequest(`/admin/queries/${qId}`, {
        method: 'PATCH',
        body: {
          status,
          adminResponse: responseDrafts[qId] || 'Reviewed by VisaGuard Compliance Admin.',
        },
      });
      setFeedback('Query response saved.');
      loadAdminData();
    } catch (err) {
      setFeedback(err.message);
    }
  };

  if (loading && !analytics) {
    return <div className="card">Loading Admin Monitoring Panel...</div>;
  }

  const kpis = analytics?.kpis || {};
  const health = analytics?.documentHealthBreakdown || {};
  const totalDocs = Math.max(1, kpis.totalDocuments || 0);

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Admin Compliance &amp; Monitoring Panel</h1>
          <p className="page-subtitle">
            Monitor registered users, document compliance KPIs, reminder delivery rates, and support queries.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => downloadAuthenticatedFile('/admin/compliance-report?format=csv', 'visaguard-compliance-report.csv')}
          >
            <Download size={16} />
            Export Compliance CSV
          </button>
          <button type="button" className="btn btn-primary" onClick={handleDispatchReminders}>
            <Play size={16} />
            Run Global Reminder Dispatch
          </button>
        </div>
      </div>

      {feedback && (
        <div className="alert-banner alert-info">
          <span>{feedback}</span>
        </div>
      )}

      <div className="grid-4">
        <div className="card kpi-card">
          <span className="kpi-label">Registered Users</span>
          <span className="kpi-value">{kpis.registeredUsers || 0}</span>
          <span className="kpi-meta">{kpis.activeUsers || 0} active • {kpis.userEngagementRate || 0}% engaged</span>
        </div>
        <div className="card kpi-card">
          <span className="kpi-label">Documents Tracked</span>
          <span className="kpi-value">{kpis.totalDocuments || 0}</span>
          <span className="kpi-meta">{kpis.complianceHealthScore || 100}% non-expired</span>
        </div>
        <div className="card kpi-card">
          <span className="kpi-label">Reminder Delivery Rate</span>
          <span className="kpi-value">{kpis.deliverySuccessRate ?? 100}%</span>
          <span className="kpi-meta">{kpis.totalNotifications || 0} total alerts logged</span>
        </div>
        <div className="card kpi-card">
          <span className="kpi-label">Open User Queries</span>
          <span className="kpi-value">{kpis.openQueries || 0}</span>
          <span className="kpi-meta">{kpis.overstayRiskTrips || 0} trip overstay warning(s)</span>
        </div>
      </div>

      <div className="tabs">
        <button type="button" className={`tab-btn ${tab === 'overview' ? 'active' : ''}`} onClick={() => setTab('overview')}>
          <ShieldCheck size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
          Analytics &amp; Delivery
        </button>
        <button type="button" className={`tab-btn ${tab === 'users' ? 'active' : ''}`} onClick={() => setTab('users')}>
          <Users size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
          Manage Users ({users.length})
        </button>
        <button type="button" className={`tab-btn ${tab === 'compliance' ? 'active' : ''}`} onClick={() => setTab('compliance')}>
          <FileSpreadsheet size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
          Compliance Report ({report.length})
        </button>
        <button type="button" className={`tab-btn ${tab === 'queries' ? 'active' : ''}`} onClick={() => setTab('queries')}>
          <MessageSquare size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
          User Queries ({queries.length})
        </button>
      </div>

      {tab === 'overview' && (
        <div className="grid-2">
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h3 style={{ fontSize: '1.08rem' }}>Document Compliance Health Distribution</h3>
            {[
              { label: 'Valid (>90 days)', count: health.valid || 0, color: 'var(--success)' },
              { label: 'Expiring Soon (31–90 days)', count: health.expiringSoon || 0, color: 'var(--warning)' },
              { label: 'Critical (0–30 days)', count: health.critical30 || 0, color: '#f97316' },
              { label: 'Expired', count: health.expired || 0, color: 'var(--danger)' },
            ].map((row) => (
              <div key={row.label}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem', marginBottom: 5 }}>
                  <span>{row.label}</span>
                  <strong>{row.count}</strong>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{
                      width: `${Math.round((row.count / totalDocs) * 100)}%`,
                      background: row.color,
                    }}
                  />
                </div>
              </div>
            ))}
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 8 }}>
              Storage Engine: <strong>{analytics?.systemStatus?.storageMode}</strong> • Email Service:{' '}
              <strong>{analytics?.systemStatus?.emailProviderConfigured ? 'Configured' : 'In-App Log (No SMTP)'}</strong>
            </div>
          </div>

          <div className="card">
            <h3 style={{ fontSize: '1.08rem', marginBottom: 12 }}>Recent System Alert Dispatches</h3>
            {notifications.length === 0 ? (
              <div className="empty-state">No system notifications dispatched yet.</div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>User</th>
                      <th>Alert</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {notifications.slice(0, 8).map((n) => (
                      <tr key={n.id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{n.user_name}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{n.user_email}</div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>{n.title}</div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{n.alert_type}</div>
                        </td>
                        <td>
                          <span className="badge badge-info">{n.delivery_status}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>User</th>
                  <th>Home Country</th>
                  <th>Docs / Trips</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div style={{ fontWeight: 700 }}>{u.name}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{u.email}</div>
                    </td>
                    <td>{u.home_country}</td>
                    <td>
                      {u.document_count} docs • {u.trip_count} trips
                    </td>
                    <td>
                      <span className="badge badge-neutral" style={{ textTransform: 'capitalize' }}>
                        {u.role}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${u.status === 'active' ? 'badge-valid' : 'badge-danger'}`}>
                        {u.status}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleUserUpdate(u.id, { role: u.role === 'admin' ? 'traveler' : 'admin' })}
                        >
                          Make {u.role === 'admin' ? 'Traveler' : 'Admin'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() =>
                            handleUserUpdate(u.id, { status: u.status === 'active' ? 'suspended' : 'active' })
                          }
                        >
                          {u.status === 'active' ? 'Suspend' : 'Activate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'compliance' && (
        <div className="card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Traveler</th>
                  <th>Document</th>
                  <th>Country</th>
                  <th>Expiry Date</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {report.map((r) => (
                  <tr key={r.documentId}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{r.userName}</div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{r.userEmail}</div>
                    </td>
                    <td>
                      <strong>{r.title}</strong> ({r.docType})
                    </td>
                    <td>{r.country}</td>
                    <td>{r.expiryDate}</td>
                    <td>
                      <ValidityBadge validityStatus={r.validityStatus} label={r.statusLabel} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'queries' && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {queries.length === 0 ? (
            <div className="empty-state">No user support queries submitted yet.</div>
          ) : (
            queries.map((q) => (
              <div key={q.id} style={{ padding: 14, borderRadius: 10, border: '1px solid var(--border-color)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginBottom: 6 }}>
                  <div>
                    <strong>{q.subject}</strong>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      From {q.user_name} ({q.user_email}) • Category: {q.category}
                    </div>
                  </div>
                  <span className={`badge ${q.status === 'resolved' ? 'badge-valid' : 'badge-warning'}`}>
                    {q.status}
                  </span>
                </div>
                <p style={{ margin: '0 0 10px', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>{q.message}</p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <input
                    className="input"
                    style={{ flex: 1, minWidth: 220 }}
                    placeholder={q.admin_response || 'Write response to user...'}
                    value={responseDrafts[q.id] ?? q.admin_response ?? ''}
                    onChange={(e) => setResponseDrafts((p) => ({ ...p, [q.id]: e.target.value }))}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleResolveQuery(q.id, 'in_review')}
                  >
                    Mark In Review
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => handleResolveQuery(q.id, 'resolved')}
                  >
                    Resolve &amp; Reply
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </>
  );
}
