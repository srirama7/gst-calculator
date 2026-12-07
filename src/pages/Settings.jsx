import { useState, useEffect } from 'react'
import { db } from '../firebase'
import { collection, doc, getDoc, getDocs, setDoc } from 'firebase/firestore'
import { getStateFromGSTIN, isValidGSTIN, normalizeGSTIN } from '../utils/gstUtils'
import { defaultTerms } from '../components/InvoiceForm'
import toast from 'react-hot-toast'

const COMPANY_DOC = 'default';

const initialCompany = {
  name: '', address: '', city: '', pincode: '',
  phone: '', email: '', gstin: '', dlNo: '',
  invoicePrefix: '', bankName: '', accountNo: '', ifsc: '', upiId: '',
  defaultTerms: defaultTerms
};

export default function Settings() {
  const [company, setCompany] = useState(initialCompany);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    loadCompany();
  }, []);

  async function loadCompany() {
    try {
      const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('Timed out')), 8000));
      const snap = await Promise.race([getDoc(doc(db, 'companies', COMPANY_DOC)), timeout]);
      if (snap.exists()) setCompany({ ...initialCompany, ...snap.data() });
    } catch (e) {
      toast.error('Failed to load company: ' + e.message);
    }
    setLoading(false);
  }

  async function handleSave(e) {
    e.preventDefault();
    if (company.gstin && !isValidGSTIN(company.gstin)) {
      toast.error('Company GSTIN format looks invalid (expected 15-character GSTIN)');
      return;
    }
    setSaving(true);
    try {
      const payload = { ...company, gstin: normalizeGSTIN(company.gstin) };
      const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('Save timed out. Check Firestore rules.')), 10000));
      await Promise.race([setDoc(doc(db, 'companies', COMPANY_DOC), payload), timeout]);
      toast.success('Company details saved!');
    } catch (e) {
      toast.error('Failed to save: ' + e.message);
    }
    setSaving(false);
  }

  async function handleExportBackup() {
    setExporting(true);
    try {
      const [compSnap, custSnap, prodSnap, invSnap] = await Promise.all([
        getDocs(collection(db, 'companies')),
        getDocs(collection(db, 'customers')),
        getDocs(collection(db, 'products')),
        getDocs(collection(db, 'invoices')),
      ]);
      const backup = {
        exportedAt: new Date().toISOString(),
        companies: compSnap.docs.map(d => ({ id: d.id, ...d.data() })),
        customers: custSnap.docs.map(d => ({ id: d.id, ...d.data() })),
        products: prodSnap.docs.map(d => ({ id: d.id, ...d.data() })),
        invoices: invSnap.docs.map(d => ({ id: d.id, ...d.data() })),
      };
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `gst-calculator-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Backup downloaded!');
    } catch (e) {
      toast.error('Backup failed: ' + e.message);
    }
    setExporting(false);
  }

  function update(field, value) {
    setCompany(prev => ({ ...prev, [field]: field === 'gstin' ? value.toUpperCase() : value }));
  }

  if (loading) return <div className="text-center py-10 text-theme-muted">Loading...</div>;

  const detectedState = getStateFromGSTIN(company.gstin);

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gradient">Company Settings</h1>
          <p className="text-xs text-theme-muted mt-1">Business profile, bank details on PDFs, and data backup</p>
        </div>
        <button type="button" onClick={handleExportBackup} disabled={exporting} className="btn-neon btn-glass text-xs sm:text-sm py-2.5 px-5">
          {exporting ? 'Exporting...' : 'Export JSON Backup'}
        </button>
      </div>

      <form onSubmit={handleSave} className="glass-card p-6 sm:p-8 space-y-8">
        <div>
          <h2 className="text-sm font-bold text-gradient mb-5">Business Profile</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="label-dark">Company Name</label>
              <input type="text" value={company.name} onChange={e => update('name', e.target.value)}
                className="input-dark" />
            </div>
            <div>
              <label className="label-dark">Phone</label>
              <input type="text" value={company.phone} onChange={e => update('phone', e.target.value)}
                className="input-dark" />
            </div>
            <div className="md:col-span-2">
              <label className="label-dark">Address</label>
              <input type="text" value={company.address} onChange={e => update('address', e.target.value)}
                className="input-dark" />
            </div>
            <div>
              <label className="label-dark">City</label>
              <input type="text" value={company.city} onChange={e => update('city', e.target.value)}
                className="input-dark" />
            </div>
            <div>
              <label className="label-dark">Pincode</label>
              <input type="text" value={company.pincode} onChange={e => update('pincode', e.target.value)}
                className="input-dark" />
            </div>
            <div>
              <label className="label-dark">Email</label>
              <input type="email" value={company.email} onChange={e => update('email', e.target.value)}
                className="input-dark" />
            </div>
            <div>
              <label className="label-dark">
                GSTIN
                {detectedState && <span className="ml-2 text-xs font-normal" style={{ color: 'var(--accent)' }}>({detectedState})</span>}
              </label>
              <input type="text" value={company.gstin} onChange={e => update('gstin', e.target.value)}
                maxLength={15} className="input-dark" placeholder="15-char GSTIN" />
            </div>
            <div>
              <label className="label-dark">D.L. No.</label>
              <input type="text" value={company.dlNo} onChange={e => update('dlNo', e.target.value)}
                className="input-dark" />
            </div>
            <div>
              <label className="label-dark">Invoice Prefix (Optional)</label>
              <input type="text" value={company.invoicePrefix || ''} onChange={e => update('invoicePrefix', e.target.value)}
                className="input-dark" placeholder="e.g. INV- or 2026/" />
            </div>
          </div>
        </div>

        <div className="pt-6" style={{ borderTop: '1px solid var(--border-color)' }}>
          <h2 className="text-sm font-bold text-gradient mb-5">Bank & UPI Details (Printed on Invoice PDF)</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="label-dark">Bank Name</label>
              <input type="text" value={company.bankName || ''} onChange={e => update('bankName', e.target.value)}
                className="input-dark" placeholder="e.g. HDFC Bank" />
            </div>
            <div>
              <label className="label-dark">Account Number</label>
              <input type="text" value={company.accountNo || ''} onChange={e => update('accountNo', e.target.value)}
                className="input-dark" />
            </div>
            <div>
              <label className="label-dark">IFSC Code</label>
              <input type="text" value={company.ifsc || ''} onChange={e => update('ifsc', e.target.value.toUpperCase())}
                className="input-dark" />
            </div>
            <div>
              <label className="label-dark">UPI ID</label>
              <input type="text" value={company.upiId || ''} onChange={e => update('upiId', e.target.value)}
                className="input-dark" placeholder="e.g. business@okaxis" />
            </div>
          </div>
        </div>

        <div className="pt-6" style={{ borderTop: '1px solid var(--border-color)' }}>
          <label className="label-dark">Default Terms & Conditions</label>
          <textarea
            value={company.defaultTerms || ''}
            onChange={e => update('defaultTerms', e.target.value)}
            rows={4}
            className="input-dark mt-2"
          />
        </div>

        <button type="submit" disabled={saving} className="btn-neon w-full text-center py-3 disabled:opacity-50">
          {saving ? 'Saving...' : 'Save Company Details'}
        </button>
      </form>
    </div>
  );
}
