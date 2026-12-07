import { useState, useEffect, useMemo } from 'react'
import { db } from '../firebase'
import { collection, getDocs, addDoc, updateDoc, deleteDoc, doc } from 'firebase/firestore'
import { getStateFromGSTIN, isValidGSTIN, normalizeGSTIN } from '../utils/gstUtils'
import toast from 'react-hot-toast'

const emptyCustomer = {
  name: '', address: '', city: '', pincode: '',
  gstin: '', phone: '', dlNo: ''
};

export default function Customers() {
  const [customers, setCustomers] = useState([]);
  const [form, setForm] = useState({ ...emptyCustomer });
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => { loadCustomers(); }, []);

  async function loadCustomers() {
    try {
      const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('Loading timed out. Check Firebase Firestore.')), 8000));
      const snap = await Promise.race([getDocs(collection(db, 'customers')), timeout]);
      setCustomers(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch (e) {
      toast.error('Failed to load customers: ' + e.message);
    }
    setLoading(false);
  }

  function startAdd() {
    setEditingId(null);
    setForm({ ...emptyCustomer });
    setShowForm(!showForm);
  }

  function startEdit(c) {
    setEditingId(c.id);
    setForm({
      name: c.name || '',
      address: c.address || '',
      city: c.city || '',
      pincode: c.pincode || '',
      gstin: c.gstin || '',
      phone: c.phone || '',
      dlNo: c.dlNo || '',
    });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error('Customer name is required');
      return;
    }
    if (form.gstin && !isValidGSTIN(form.gstin)) {
      toast.error('Invalid GSTIN format (15 characters expected)');
      return;
    }
    setSaving(true);
    const payload = { ...form, gstin: normalizeGSTIN(form.gstin) };
    try {
      const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('Save timed out. Check Firebase Firestore connection.')), 10000));
      if (editingId) {
        await Promise.race([updateDoc(doc(db, 'customers', editingId), payload), timeout]);
        toast.success('Customer updated!');
      } else {
        await Promise.race([addDoc(collection(db, 'customers'), payload), timeout]);
        toast.success('Customer added!');
      }
      setForm({ ...emptyCustomer });
      setEditingId(null);
      setShowForm(false);
      loadCustomers();
    } catch (e) {
      toast.error('Failed: ' + e.message);
    }
    setSaving(false);
  }

  async function handleDelete(id) {
    if (!confirm('Delete this customer?')) return;
    try {
      const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('Delete timed out.')), 10000));
      await Promise.race([deleteDoc(doc(db, 'customers', id)), timeout]);
      toast.success('Deleted');
      setCustomers(prev => prev.filter(c => c.id !== id));
    } catch (e) {
      toast.error('Failed: ' + e.message);
    }
  }

  function update(field, value) {
    setForm(prev => ({ ...prev, [field]: field === 'gstin' ? value.toUpperCase() : value }));
  }

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return customers;
    return customers.filter(c =>
      (c.name || '').toLowerCase().includes(term) ||
      (c.city || '').toLowerCase().includes(term) ||
      (c.gstin || '').toLowerCase().includes(term) ||
      (c.phone || '').toLowerCase().includes(term)
    );
  }, [customers, search]);

  if (loading) return <div className="text-center py-10 text-theme-muted">Loading...</div>;

  const detectedState = getStateFromGSTIN(form.gstin);

  return (
    <div>
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gradient">Customers ({customers.length})</h1>
          <p className="text-xs text-theme-muted mt-1">Manage customer profiles, GSTINs, and D.L. numbers</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search name, city, GSTIN..."
            className="input-dark text-xs py-2 px-3 flex-1 sm:w-56"
          />
          <button type="button" onClick={startAdd}
            className={`${showForm ? 'btn-neon btn-glass' : 'btn-neon'} text-sm py-2.5 px-6`}>
            {showForm ? 'Cancel' : '+ Add Customer'}
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="glass-card p-6 sm:p-8 mb-8">
          <h2 className="text-base font-bold text-gradient mb-6">
            {editingId ? 'Edit Customer' : 'Add New Customer'}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {Object.keys(emptyCustomer).map(field => (
              <div key={field}>
                <label className="label-dark capitalize">
                  {field === 'gstin' ? 'GSTIN' : field === 'dlNo' ? 'D.L. No.' : field.replace(/([A-Z])/g, ' $1')}
                  {field === 'gstin' && detectedState && (
                    <span className="ml-2 text-xs font-normal" style={{ color: 'var(--accent)' }}>({detectedState})</span>
                  )}
                </label>
                <input
                  type="text"
                  value={form[field]}
                  onChange={e => update(field, e.target.value)}
                  maxLength={field === 'gstin' ? 15 : undefined}
                  className="input-dark"
                />
              </div>
            ))}
          </div>
          <div className="flex gap-3 mt-8">
            <button type="submit" disabled={saving}
              className="btn-neon btn-success py-2.5 px-6 disabled:opacity-50">
              {saving ? 'Saving...' : (editingId ? 'Update Customer' : 'Save Customer')}
            </button>
            <button type="button" onClick={() => { setShowForm(false); setEditingId(null); }}
              className="btn-neon btn-glass py-2.5 px-6">
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="glass-card overflow-hidden overflow-x-auto">
        <table className="table-dark min-w-[580px]">
          <thead>
            <tr>
              <th>Name</th>
              <th>City</th>
              <th>GSTIN</th>
              <th>Phone</th>
              <th>D.L. No</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(c => {
              const st = getStateFromGSTIN(c.gstin);
              return (
                <tr key={c.id}>
                  <td className="font-medium text-theme-primary">{c.name || '-'}</td>
                  <td className="text-theme-secondary">{c.city || '-'}</td>
                  <td className="text-theme-secondary">
                    <span>{c.gstin || '-'}</span>
                    {st && <span className="block text-[11px] text-theme-muted font-normal">{st}</span>}
                  </td>
                  <td className="text-theme-secondary">{c.phone || '-'}</td>
                  <td className="text-theme-secondary">{c.dlNo || '-'}</td>
                  <td>
                    <div className="flex items-center gap-3">
                      <button type="button" onClick={() => startEdit(c)} className="text-sm hover:opacity-80" style={{ color: '#ff8e53' }}>Edit</button>
                      <button type="button" onClick={() => handleDelete(c.id)} className="text-sm hover:opacity-80" style={{ color: 'var(--danger-text)' }}>Delete</button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr><td colSpan="6" className="text-center py-6 text-theme-muted">
                {customers.length === 0 ? 'No customers yet' : 'No matching customers'}
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
