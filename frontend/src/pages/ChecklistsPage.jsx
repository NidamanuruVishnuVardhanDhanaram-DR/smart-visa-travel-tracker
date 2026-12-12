import React, { useEffect, useState } from 'react';
import { ClipboardCheck, Download, CheckCircle2, AlertTriangle, XCircle, Info } from 'lucide-react';
import { apiRequest, downloadAuthenticatedFile } from '../api/client';

export default function ChecklistsPage() {
  const [countries, setCountries] = useState([]);
  const [destinationCountry, setDestinationCountry] = useState('United States');
  const [entryDate, setEntryDate] = useState(new Date().toISOString().slice(0, 10));
  const [exitDate, setExitDate] = useState(
    new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  const [evaluation, setEvaluation] = useState(null);
  const [loading, setLoading] = useState(false);

  const evaluate = async (dest = destinationCountry, ent = entryDate, ext = exitDate) => {
    setLoading(true);
    try {
      const res = await apiRequest('/checklists/evaluate', {
        method: 'POST',
        body: { destinationCountry: dest, entryDate: ent, exitDate: ext },
      });
      setEvaluation(res.evaluation);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    apiRequest('/checklists/countries')
      .then((res) => setCountries(res.countries || []))
      .catch(() => {});
    evaluate();
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    evaluate();
  };

  const renderStatusIcon = (status) => {
    if (status === 'met') return <CheckCircle2 size={18} color="var(--success)" />;
    if (status === 'warning') return <AlertTriangle size={18} color="var(--warning)" />;
    if (status === 'missing') return <XCircle size={18} color="var(--danger)" />;
    return <Info size={18} color="var(--brand-primary)" />;
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Destination Compliance &amp; Checklists</h1>
          <p className="page-subtitle">
            Verify passport buffer rules, visa dates, Schengen 90/180 limits, insurance, and vaccinations before travel.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() =>
            downloadAuthenticatedFile(
              `/checklists/download?country=${encodeURIComponent(destinationCountry)}&entryDate=${entryDate}&exitDate=${exitDate}`,
              `travel-checklist-${destinationCountry.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.txt`
            )
          }
        >
          <Download size={16} />
          Download Checklist (.TXT)
        </button>
      </div>

      <form onSubmit={handleSubmit} className="card form-grid" style={{ gridTemplateColumns: '1.5fr 1fr 1fr auto', alignItems: 'end' }}>
        <div className="field">
          <label htmlFor="dest-country">Destination Country</label>
          <input
            id="dest-country"
            list="supported-countries"
            className="input"
            required
            value={destinationCountry}
            onChange={(e) => setDestinationCountry(e.target.value)}
            placeholder="Select or type any country"
          />
          <datalist id="supported-countries">
            {countries.map((c) => (
              <option key={c.country} value={c.country} />
            ))}
          </datalist>
        </div>
        <div className="field">
          <label htmlFor="trip-entry">Planned Entry</label>
          <input
            id="trip-entry"
            type="date"
            className="input"
            value={entryDate}
            onChange={(e) => setEntryDate(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="trip-exit">Planned Exit</label>
          <input
            id="trip-exit"
            type="date"
            className="input"
            value={exitDate}
            onChange={(e) => setExitDate(e.target.value)}
          />
        </div>
        <button type="submit" className="btn btn-primary" disabled={loading}>
          <ClipboardCheck size={16} />
          {loading ? 'Checking...' : 'Evaluate'}
        </button>
      </form>

      {evaluation && (
        <div className="grid-2">
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div>
                <h3 style={{ fontSize: '1.15rem' }}>{evaluation.destination}</h3>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  Region: {evaluation.region} • Rule Profile: {evaluation.matchedRuleCountry}
                </span>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '1.5rem', fontWeight: 800, color: evaluation.readinessScore >= 80 ? 'var(--success)' : 'var(--warning)' }}>
                  {evaluation.readinessScore}%
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Readiness</div>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {evaluation.checklist.map((item) => (
                <div
                  key={item.id}
                  style={{
                    padding: 14,
                    borderRadius: 10,
                    border: '1px solid var(--border-color)',
                    display: 'flex',
                    gap: 12,
                    alignItems: 'flex-start',
                  }}
                >
                  <div style={{ marginTop: 2 }}>{renderStatusIcon(item.status)}</div>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 3 }}>
                      <strong style={{ fontSize: '0.92rem' }}>{item.title}</strong>
                      <span className="badge badge-neutral">{item.category}</span>
                    </div>
                    <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)' }}>{item.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <h3 style={{ fontSize: '1.1rem', marginBottom: 12 }}>Entry Compliance Notes</h3>
            <ul style={{ paddingLeft: 18, margin: 0, display: 'flex', flexDirection: 'column', gap: 10, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
              {evaluation.entryNotes.map((note, idx) => (
                <li key={idx}>{note}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
