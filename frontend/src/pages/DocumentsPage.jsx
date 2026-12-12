import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FilePlus2,
  Search,
  Eye,
  EyeOff,
  Download,
  RefreshCcw,
  Trash2,
  Shield,
} from 'lucide-react';
import { apiRequest, downloadAuthenticatedFile } from '../api/client';
import { ValidityBadge } from '../components/StatusBadge';

export default function DocumentsPage() {
  const [documents, setDocuments] = useState([]);
  const [docTypeFilter, setDocTypeFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [revealedNumbers, setRevealedNumbers] = useState({});
  const [renewTarget, setRenewTarget] = useState(null);
  const [renewForm, setRenewForm] = useState({ issueDate: '', expiryDate: '', documentNumber: '', renewalNotes: '' });
  const [feedback, setFeedback] = useState('');

  const fetchDocuments = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (docTypeFilter !== 'all') params.set('docType', docTypeFilter);
      if (search.trim()) params.set('search', search.trim());
      const res = await apiRequest(`/documents?${params.toString()}`);
      setDocuments(res.documents || []);
    } catch (err) {
      setFeedback(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, [docTypeFilter]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchDocuments();
  };

  const toggleReveal = async (docId) => {
    if (revealedNumbers[docId]) {
      setRevealedNumbers((prev) => {
        const next = { ...prev };
        delete next[docId];
        return next;
      });
      return;
    }
    try {
      const res = await apiRequest(`/documents/${docId}?reveal=true`);
      setRevealedNumbers((prev) => ({
        ...prev,
        [docId]: res.document.documentNumber || 'Not stored',
      }));
    } catch (err) {
      setFeedback(err.message);
    }
  };

  const openRenewModal = (doc) => {
    setRenewTarget(doc);
    setRenewForm({
      issueDate: doc.issueDate || '',
      expiryDate: doc.expiryDate || '',
      documentNumber: '',
      renewalNotes: '',
    });
  };

  const handleRenewSubmit = async (e) => {
    e.preventDefault();
    if (!renewTarget) return;
    try {
      await apiRequest(`/documents/${renewTarget.id}`, {
        method: 'PUT',
        body: {
          docType: renewTarget.docType,
          title: renewTarget.title,
          country: renewTarget.country,
          documentNumber: renewForm.documentNumber,
          subType: renewTarget.subType,
          entryType: renewTarget.entryType || '',
          maxStayDays: renewTarget.maxStayDays || '',
          issueDate: renewForm.issueDate,
          expiryDate: renewForm.expiryDate,
          metadata: renewTarget.metadata || {},
          isRenewal: true,
          renewalNotes: renewForm.renewalNotes || 'Renewed via Document Vault',
        },
      });
      setRenewTarget(null);
      setFeedback('Document renewed and logged in your renewal audit trail.');
      fetchDocuments();
    } catch (err) {
      setFeedback(err.message);
    }
  };

  const handleDelete = async (doc) => {
    if (!window.confirm(`Delete "${doc.title}"? This action cannot be undone.`)) return;
    try {
      await apiRequest(`/documents/${doc.id}`, { method: 'DELETE' });
      setFeedback(`Deleted "${doc.title}".`);
      fetchDocuments();
    } catch (err) {
      setFeedback(err.message);
    }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Document Vault</h1>
          <p className="page-subtitle">
            Encrypted storage for passports, visas, travel insurance policies, and vaccination certificates.
          </p>
        </div>
        <Link to="/documents/new" className="btn btn-primary">
          <FilePlus2 size={16} />
          Upload New Document
        </Link>
      </div>

      {feedback && (
        <div className="alert-banner alert-info">
          <span>{feedback}</span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setFeedback('')}>
            Dismiss
          </button>
        </div>
      )}

      <div className="card" style={{ display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between', alignItems: 'center' }}>
        <div className="tabs" style={{ borderBottom: 'none', paddingBottom: 0 }}>
          {['all', 'passport', 'visa', 'insurance', 'vaccination'].map((t) => (
            <button
              key={t}
              type="button"
              className={`tab-btn ${docTypeFilter === t ? 'active' : ''}`}
              onClick={() => setDocTypeFilter(t)}
              style={{ textTransform: 'capitalize' }}
            >
              {t === 'all' ? 'All Documents' : t}
            </button>
          ))}
        </div>

        <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: 8 }}>
          <input
            className="input"
            style={{ width: 230 }}
            placeholder="Search country or title..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button type="submit" className="btn btn-secondary">
            <Search size={15} />
            Search
          </button>
        </form>
      </div>

      <div className="card">
        {loading ? (
          <div>Loading documents...</div>
        ) : documents.length === 0 ? (
          <div className="empty-state">
            <Shield size={36} color="var(--text-muted)" style={{ marginBottom: 8 }} />
            <p>No documents match this filter.</p>
            <Link to="/documents/new" className="btn btn-primary btn-sm">
              Upload Document
            </Link>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Document &amp; Details</th>
                  <th>Encrypted ID</th>
                  <th>Country</th>
                  <th>Validity Dates</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {documents.map((doc) => (
                  <tr key={doc.id}>
                    <td>
                      <div style={{ fontWeight: 700 }}>{doc.title}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', textTransform: 'capitalize' }}>
                        {doc.docType}
                        {doc.subType ? ` • ${doc.subType}` : ''}
                        {doc.entryType ? ` • ${doc.entryType} entry` : ''}
                        {doc.maxStayDays ? ` • max ${doc.maxStayDays}d stay` : ''}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <code style={{ fontSize: '0.82rem', background: 'var(--bg-subtle)', padding: '2px 6px', borderRadius: 5 }}>
                          {revealedNumbers[doc.id] || doc.maskedNumber || '—'}
                        </code>
                        {doc.maskedNumber && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '4px 7px' }}
                            onClick={() => toggleReveal(doc.id)}
                            title={revealedNumbers[doc.id] ? 'Hide number' : 'Decrypt & reveal'}
                          >
                            {revealedNumbers[doc.id] ? <EyeOff size={13} /> : <Eye size={13} />}
                          </button>
                        )}
                      </div>
                    </td>
                    <td>{doc.country}</td>
                    <td>
                      <div style={{ fontSize: '0.84rem' }}>
                        <div>Issued: {doc.issueDate || '—'}</div>
                        <div>
                          Expires: <strong>{doc.expiryDate || 'No expiry'}</strong>
                        </div>
                      </div>
                    </td>
                    <td>
                      <ValidityBadge validityStatus={doc.validityStatus} label={doc.statusLabel} />
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {doc.hasFile && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => downloadAuthenticatedFile(`/documents/${doc.id}/download`, doc.fileName || 'document')}
                            title={`Download ${doc.fileName}`}
                          >
                            <Download size={13} />
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => openRenewModal(doc)}
                        >
                          <RefreshCcw size={13} />
                          Renew
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => handleDelete(doc)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {renewTarget && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <h3 style={{ marginBottom: 6 }}>Renew / Update: {renewTarget.title}</h3>
            <p style={{ marginTop: 0, color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
              Updating the expiration date resets prior alerts and logs an entry in your Renewal History.
            </p>
            <form onSubmit={handleRenewSubmit} className="form-grid">
              <div className="field">
                <label>New Issue Date</label>
                <input
                  type="date"
                  className="input"
                  value={renewForm.issueDate}
                  onChange={(e) => setRenewForm((p) => ({ ...p, issueDate: e.target.value }))}
                />
              </div>
              <div className="field">
                <label>New Expiry Date</label>
                <input
                  type="date"
                  className="input"
                  required
                  value={renewForm.expiryDate}
                  onChange={(e) => setRenewForm((p) => ({ ...p, expiryDate: e.target.value }))}
                />
              </div>
              <div className="field full">
                <label>Updated Document / Visa Number (optional — leave blank to keep existing)</label>
                <input
                  className="input"
                  value={renewForm.documentNumber}
                  onChange={(e) => setRenewForm((p) => ({ ...p, documentNumber: e.target.value }))}
                  placeholder="Enter new passport or visa number if changed"
                />
              </div>
              <div className="field full">
                <label>Renewal Notes</label>
                <input
                  className="input"
                  value={renewForm.renewalNotes}
                  onChange={(e) => setRenewForm((p) => ({ ...p, renewalNotes: e.target.value }))}
                  placeholder="e.g., Renewed at consulate for 10 years"
                />
              </div>
              <div className="field full" style={{ display: 'flex', flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setRenewTarget(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save Renewal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
