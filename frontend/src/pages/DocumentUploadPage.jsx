import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { UploadCloud, Lock, ArrowLeft } from 'lucide-react';
import { apiRequest } from '../api/client';

export default function DocumentUploadPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    docType: 'passport',
    title: '',
    country: '',
    documentNumber: '',
    subType: '',
    entryType: 'multiple',
    maxStayDays: '',
    issueDate: '',
    expiryDate: '',
    notes: '',
    emergencyContact: '',
    coverageAmount: '',
    clinicName: '',
  });
  const [attachment, setAttachment] = useState({ fileName: '', fileMime: '', fileSize: 0, fileData: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const update = (k, v) => setForm((p) => ({ ...p, [k]: v }));

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setError('Attachment must be 4 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setAttachment({
        fileName: file.name,
        fileMime: file.type,
        fileSize: file.size,
        fileData: String(reader.result || ''),
      });
      setError('');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await apiRequest('/documents', {
        method: 'POST',
        body: {
          docType: form.docType,
          title: form.title,
          country: form.country,
          documentNumber: form.documentNumber,
          subType: form.subType,
          entryType: form.docType === 'visa' ? form.entryType : '',
          maxStayDays: form.docType === 'visa' && form.maxStayDays ? Number(form.maxStayDays) : null,
          issueDate: form.issueDate,
          expiryDate: form.expiryDate,
          metadata: {
            notes: form.notes,
            emergencyContact: form.emergencyContact,
            coverageAmount: form.coverageAmount,
            clinicName: form.clinicName,
          },
          ...attachment,
        },
      });
      navigate('/documents');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Upload Travel Document</h1>
          <p className="page-subtitle">
            Store encrypted passport, visa, insurance, or vaccination details with automated expiry monitoring.
          </p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={() => navigate('/documents')}>
          <ArrowLeft size={16} />
          Back to Vault
        </button>
      </div>

      <div className="card" style={{ maxWidth: 820 }}>
        {error && (
          <div className="alert-banner alert-danger" style={{ marginBottom: 16 }}>
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="form-grid">
          <div className="field">
            <label htmlFor="doc-type">Document Category</label>
            <select
              id="doc-type"
              className="select"
              value={form.docType}
              onChange={(e) => update('docType', e.target.value)}
            >
              <option value="passport">Passport</option>
              <option value="visa">Visa / Entry Permit</option>
              <option value="insurance">Travel Insurance</option>
              <option value="vaccination">Vaccination Record</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="doc-title">Document Title</label>
            <input
              id="doc-title"
              className="input"
              required
              value={form.title}
              onChange={(e) => update('title', e.target.value)}
              placeholder={
                form.docType === 'passport'
                  ? 'e.g., Primary Indian Passport'
                  : form.docType === 'visa'
                    ? 'e.g., US B1/B2 Tourist Visa'
                    : form.docType === 'insurance'
                      ? 'e.g., Allianz Global Travel Medical'
                      : 'e.g., Yellow Fever ICVP Certificate'
              }
            />
          </div>

          <div className="field">
            <label htmlFor="doc-country">
              {form.docType === 'passport'
                ? 'Country of Issue'
                : form.docType === 'visa'
                  ? 'Destination Country'
                  : form.docType === 'insurance'
                    ? 'Coverage Region / Country'
                    : 'Issuing Country'}
            </label>
            <input
              id="doc-country"
              className="input"
              required
              value={form.country}
              onChange={(e) => update('country', e.target.value)}
              placeholder="e.g., United States, Schengen Area, India"
            />
          </div>

          <div className="field">
            <label htmlFor="doc-number">
              {form.docType === 'passport'
                ? 'Passport Number (AES-256 Encrypted)'
                : form.docType === 'visa'
                  ? 'Visa ID / Control Number (Encrypted)'
                  : form.docType === 'insurance'
                    ? 'Policy Number (Encrypted)'
                    : 'Certificate / Batch Number'}
            </label>
            <input
              id="doc-number"
              className="input"
              value={form.documentNumber}
              onChange={(e) => update('documentNumber', e.target.value)}
              placeholder="Encrypted before storage"
            />
          </div>

          {form.docType === 'visa' && (
            <>
              <div className="field">
                <label htmlFor="visa-type">Visa Type</label>
                <select
                  id="visa-type"
                  className="select"
                  value={form.subType}
                  onChange={(e) => update('subType', e.target.value)}
                >
                  <option value="">Select Visa Type</option>
                  <option value="Tourist">Tourist (B2 / Visitor)</option>
                  <option value="Business">Business (B1)</option>
                  <option value="Work">Work / Employment</option>
                  <option value="Student">Student (F1 / Tier 4)</option>
                  <option value="Transit">Transit</option>
                  <option value="Residence">Residence Permit</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="entry-type">Entry Type</label>
                <select
                  id="entry-type"
                  className="select"
                  value={form.entryType}
                  onChange={(e) => update('entryType', e.target.value)}
                >
                  <option value="multiple">Multiple Entry</option>
                  <option value="single">Single Entry</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="max-stay">Max Stay Per Entry (Days)</label>
                <input
                  id="max-stay"
                  type="number"
                  min="1"
                  max="3650"
                  className="input"
                  value={form.maxStayDays}
                  onChange={(e) => update('maxStayDays', e.target.value)}
                  placeholder="e.g., 90 or 180"
                />
              </div>
            </>
          )}

          {form.docType === 'insurance' && (
            <>
              <div className="field">
                <label>Insurance Provider</label>
                <input
                  className="input"
                  value={form.subType}
                  onChange={(e) => update('subType', e.target.value)}
                  placeholder="e.g., Allianz, AXA, Tata AIG"
                />
              </div>
              <div className="field">
                <label>Medical Coverage Limit</label>
                <input
                  className="input"
                  value={form.coverageAmount}
                  onChange={(e) => update('coverageAmount', e.target.value)}
                  placeholder="e.g., $100,000 USD"
                />
              </div>
              <div className="field">
                <label>24/7 Emergency Assistance Phone</label>
                <input
                  className="input"
                  value={form.emergencyContact}
                  onChange={(e) => update('emergencyContact', e.target.value)}
                  placeholder="+1-800-..."
                />
              </div>
            </>
          )}

          {form.docType === 'vaccination' && (
            <>
              <div className="field">
                <label>Vaccine Name</label>
                <input
                  className="input"
                  value={form.subType}
                  onChange={(e) => update('subType', e.target.value)}
                  placeholder="e.g., Yellow Fever, Polio, Hepatitis A"
                />
              </div>
              <div className="field">
                <label>Issuing Clinic / Authority</label>
                <input
                  className="input"
                  value={form.clinicName}
                  onChange={(e) => update('clinicName', e.target.value)}
                  placeholder="Authorized Travel Health Clinic"
                />
              </div>
            </>
          )}

          <div className="field">
            <label htmlFor="issue-date">
              {form.docType === 'visa' ? 'Valid From / Issue Date' : 'Issue / Administered Date'}
            </label>
            <input
              id="issue-date"
              type="date"
              className="input"
              value={form.issueDate}
              onChange={(e) => update('issueDate', e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="expiry-date">
              {form.docType === 'vaccination'
                ? 'Booster Due / Valid Until (optional)'
                : 'Valid Until / Expiry Date *'}
            </label>
            <input
              id="expiry-date"
              type="date"
              className="input"
              required={form.docType !== 'vaccination'}
              value={form.expiryDate}
              onChange={(e) => update('expiryDate', e.target.value)}
            />
          </div>

          <div className="field full">
            <label htmlFor="doc-file">Attach Scanned Copy (PDF, PNG, JPG, WEBP up to 4 MB)</label>
            <input
              id="doc-file"
              type="file"
              accept=".pdf,image/png,image/jpeg,image/webp"
              className="input"
              onChange={handleFileChange}
            />
            {attachment.fileName && (
              <span style={{ fontSize: '0.82rem', color: 'var(--success)' }}>
                Attached: {attachment.fileName} ({Math.round(attachment.fileSize / 1024)} KB)
              </span>
            )}
          </div>

          <div className="field full">
            <label htmlFor="doc-notes">Compliance Notes</label>
            <textarea
              id="doc-notes"
              rows={2}
              className="textarea"
              value={form.notes}
              onChange={(e) => update('notes', e.target.value)}
              placeholder="Optional notes (port restrictions, sponsorship details, renewal office)"
            />
          </div>

          <div className="field full" style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              <Lock size={14} /> Sensitive IDs are encrypted with AES-256-GCM at rest.
            </span>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              <UploadCloud size={16} />
              {submitting ? 'Encrypting & Saving...' : 'Save to Document Vault'}
            </button>
          </div>
        </form>
      </div>
    </>
  );
}
