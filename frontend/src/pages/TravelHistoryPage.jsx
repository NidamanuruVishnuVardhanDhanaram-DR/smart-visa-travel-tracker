import React, { useEffect, useState } from 'react';
import { PlaneTakeoff, Plus, Trash2, History } from 'lucide-react';
import { apiRequest } from '../api/client';
import { ValidityBadge } from '../components/StatusBadge';

export default function TravelHistoryPage() {
  const [tab, setTab] = useState('trips');
  const [trips, setTrips] = useState([]);
  const [summary, setSummary] = useState({ totalTrips: 0, uniqueCountries: 0, activeTrips: 0, overstayWarnings: 0 });
  const [visas, setVisas] = useState([]);
  const [renewalLogs, setRenewalLogs] = useState([]);
  const [form, setForm] = useState({
    countryVisited: '',
    entryDate: '',
    exitDate: '',
    purpose: 'Tourism',
    visaId: '',
    portOfEntry: '',
    tripStatus: 'completed',
    notes: '',
  });
  const [feedback, setFeedback] = useState('');

  const loadData = async () => {
    try {
      const [tripRes, docRes, logRes] = await Promise.all([
        apiRequest('/trips'),
        apiRequest('/documents?docType=visa'),
        apiRequest('/documents/logs/renewals'),
      ]);
      setTrips(tripRes.trips || []);
      setSummary(tripRes.summary || {});
      setVisas(docRes.documents || []);
      setRenewalLogs(logRes.logs || []);
    } catch (err) {
      setFeedback(err.message);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFeedback('');
    try {
      await apiRequest('/trips', {
        method: 'POST',
        body: form,
      });
      setForm({
        countryVisited: '',
        entryDate: '',
        exitDate: '',
        purpose: 'Tourism',
        visaId: '',
        portOfEntry: '',
        tripStatus: 'completed',
        notes: '',
      });
      setFeedback('Trip recorded in your travel history.');
      loadData();
    } catch (err) {
      setFeedback(err.message);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Remove this trip record?')) return;
    await apiRequest(`/trips/${id}`, { method: 'DELETE' });
    loadData();
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Travel History &amp; Renewal Logs</h1>
          <p className="page-subtitle">
            Track country visits, visa usage history, active stay overstay risks, and document renewal audits.
          </p>
        </div>
      </div>

      <div className="grid-4">
        <div className="card kpi-card">
          <span className="kpi-label">Total Trips Logged</span>
          <span className="kpi-value">{summary.totalTrips}</span>
        </div>
        <div className="card kpi-card">
          <span className="kpi-label">Countries Visited</span>
          <span className="kpi-value">{summary.uniqueCountries}</span>
        </div>
        <div className="card kpi-card">
          <span className="kpi-label">Active In-Country Stays</span>
          <span className="kpi-value">{summary.activeTrips}</span>
        </div>
        <div className="card kpi-card">
          <span className="kpi-label">Overstay Alerts</span>
          <span className="kpi-value" style={{ color: summary.overstayWarnings > 0 ? 'var(--danger)' : 'var(--success)' }}>
            {summary.overstayWarnings}
          </span>
        </div>
      </div>

      {feedback && (
        <div className="alert-banner alert-info">
          <span>{feedback}</span>
        </div>
      )}

      <div className="tabs">
        <button
          type="button"
          className={`tab-btn ${tab === 'trips' ? 'active' : ''}`}
          onClick={() => setTab('trips')}
        >
          <PlaneTakeoff size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
          Trips &amp; Visa Usage ({trips.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'renewals' ? 'active' : ''}`}
          onClick={() => setTab('renewals')}
        >
          <History size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
          Document Renewal Logs ({renewalLogs.length})
        </button>
      </div>

      {tab === 'trips' ? (
        <div className="grid-2" style={{ gridTemplateColumns: '1fr 1.4fr', alignItems: 'start' }}>
          <form onSubmit={handleSubmit} className="card form-grid">
            <h3 className="field full" style={{ fontSize: '1.05rem', marginBottom: 4 }}>
              Record Trip / Visa Entry
            </h3>

            <div className="field full">
              <label>Country Visited *</label>
              <input
                className="input"
                required
                value={form.countryVisited}
                onChange={(e) => setForm((p) => ({ ...p, countryVisited: e.target.value }))}
                placeholder="e.g., Japan, Germany, United States"
              />
            </div>

            <div className="field">
              <label>Entry Date *</label>
              <input
                type="date"
                className="input"
                required
                value={form.entryDate}
                onChange={(e) => setForm((p) => ({ ...p, entryDate: e.target.value }))}
              />
            </div>

            <div className="field">
              <label>Exit Date (blank if active stay)</label>
              <input
                type="date"
                className="input"
                value={form.exitDate}
                onChange={(e) => setForm((p) => ({ ...p, exitDate: e.target.value }))}
              />
            </div>

            <div className="field">
              <label>Purpose of Visit</label>
              <select
                className="select"
                value={form.purpose}
                onChange={(e) => setForm((p) => ({ ...p, purpose: e.target.value }))}
              >
                <option value="Tourism">Tourism</option>
                <option value="Business">Business</option>
                <option value="Work">Work</option>
                <option value="Study">Study</option>
                <option value="Family">Family</option>
                <option value="Transit">Transit</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div className="field">
              <label>Trip Status</label>
              <select
                className="select"
                value={form.tripStatus}
                onChange={(e) => setForm((p) => ({ ...p, tripStatus: e.target.value }))}
              >
                <option value="completed">Completed</option>
                <option value="active">Active (Currently In Country)</option>
                <option value="planned">Planned Upcoming</option>
              </select>
            </div>

            <div className="field full">
              <label>Linked Visa (for stay limit &amp; overstay monitoring)</label>
              <select
                className="select"
                value={form.visaId}
                onChange={(e) => setForm((p) => ({ ...p, visaId: e.target.value }))}
              >
                <option value="">No visa linked / Visa-free</option>
                {visas.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.title} ({v.country} — exp {v.expiryDate})
                  </option>
                ))}
              </select>
            </div>

            <div className="field full">
              <label>Port of Entry / Notes</label>
              <input
                className="input"
                value={form.portOfEntry}
                onChange={(e) => setForm((p) => ({ ...p, portOfEntry: e.target.value }))}
                placeholder="e.g., JFK Terminal 4"
              />
            </div>

            <button type="submit" className="btn btn-primary field full">
              <Plus size={16} />
              Save Trip Record
            </button>
          </form>

          <div className="card">
            <h3 style={{ fontSize: '1.05rem', marginBottom: 14 }}>Recorded Travel &amp; Visa Usage</h3>
            {trips.length === 0 ? (
              <div className="empty-state">
                No trips logged yet. Record past or active trips to track visa usage and stay compliance.
              </div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Destination</th>
                      <th>Dates &amp; Stay</th>
                      <th>Visa Linked</th>
                      <th>Compliance</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {trips.map((t) => (
                      <tr key={t.id}>
                        <td>
                          <div style={{ fontWeight: 700 }}>{t.countryVisited}</div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                            {t.purpose} • {t.tripStatus}
                          </div>
                        </td>
                        <td>
                          <div>
                            {t.entryDate} &rarr; {t.exitDate || 'Present'}
                          </div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                            {t.overstay?.daysInCountry} day(s)
                          </div>
                        </td>
                        <td>{t.visaTitle || '—'}</td>
                        <td>
                          {t.overstay?.risk === 'none' ? (
                            <ValidityBadge validityStatus="valid" label="Compliant" />
                          ) : (
                            <div>
                              <ValidityBadge validityStatus={t.overstay.risk} label="Overstay Risk" />
                              <div style={{ fontSize: '0.75rem', color: 'var(--danger)', marginTop: 4 }}>
                                {t.overstay.warnings?.[0]}
                              </div>
                            </div>
                          )}
                        </td>
                        <td>
                          <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDelete(t.id)}>
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="card">
          <h3 style={{ fontSize: '1.05rem', marginBottom: 14 }}>Document Renewal &amp; Update Audit Log</h3>
          {renewalLogs.length === 0 ? (
            <div className="empty-state">No document renewals or updates recorded yet.</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Document</th>
                    <th>Action</th>
                    <th>Previous Expiry</th>
                    <th>New Expiry</th>
                    <th>Notes</th>
                    <th>Timestamp</th>
                  </tr>
                </thead>
                <tbody>
                  {renewalLogs.map((log) => (
                    <tr key={log.id}>
                      <td>
                        <strong>{log.document_title || 'Document'}</strong>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', textTransform: 'capitalize' }}>
                          {log.doc_type} • {log.country}
                        </div>
                      </td>
                      <td>
                        <span className="badge badge-info" style={{ textTransform: 'capitalize' }}>
                          {log.action}
                        </span>
                      </td>
                      <td>{log.previous_expiry_date || '—'}</td>
                      <td>{log.new_expiry_date || '—'}</td>
                      <td>{log.notes}</td>
                      <td>{new Date(log.created_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </>
  );
}
