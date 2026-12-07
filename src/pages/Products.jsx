import { useState, useEffect, useMemo } from 'react'
import { db } from '../firebase'
import { collection, getDocs, addDoc, updateDoc, deleteDoc, doc } from 'firebase/firestore'
import { safeGstPercent, safeNum } from '../utils/gstUtils'
import toast from 'react-hot-toast'

const emptyProduct = {
  name: '', mfr: '', hsn: '', pack: '',
  mrp: '', rate: '', gstPercent: 18
};

export default function Products() {
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState({ ...emptyProduct });
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => { loadProducts(); }, []);

  async function loadProducts() {
    try {
      const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('Loading timed out. Check Firebase Firestore.')), 8000));
      const snap = await Promise.race([getDocs(collection(db, 'products')), timeout]);
      setProducts(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch (e) {
      toast.error('Failed to load products: ' + e.message);
    }
    setLoading(false);
  }

  function startAdd() {
    setEditingId(null);
    setForm({ ...emptyProduct });
    setShowForm(!showForm);
  }

  function startEdit(p) {
    setEditingId(p.id);
    setForm({
      name: p.name || '',
      mfr: p.mfr || '',
      hsn: p.hsn || '',
      pack: p.pack || '',
      mrp: p.mrp ?? '',
      rate: p.rate ?? '',
      gstPercent: safeGstPercent(p.gstPercent, 18),
    });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error('Product name is required');
      return;
    }
    setSaving(true);
    const payload = {
      name: form.name.trim(),
      mfr: form.mfr || '',
      hsn: form.hsn || '',
      pack: form.pack || '',
      mrp: safeNum(form.mrp),
      rate: safeNum(form.rate),
      gstPercent: safeGstPercent(form.gstPercent, 18)
    };
    try {
      const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('Save timed out. Check Firebase Firestore connection.')), 10000));
      if (editingId) {
        await Promise.race([updateDoc(doc(db, 'products', editingId), payload), timeout]);
        toast.success('Product updated!');
      } else {
        await Promise.race([addDoc(collection(db, 'products'), payload), timeout]);
        toast.success('Product added!');
      }
      setForm({ ...emptyProduct });
      setEditingId(null);
      setShowForm(false);
      loadProducts();
    } catch (e) {
      toast.error('Failed to save product: ' + e.message);
    }
    setSaving(false);
  }

  async function handleDelete(id) {
    if (!confirm('Delete this product?')) return;
    try {
      const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('Delete timed out.')), 10000));
      await Promise.race([deleteDoc(doc(db, 'products', id)), timeout]);
      toast.success('Deleted');
      setProducts(prev => prev.filter(p => p.id !== id));
    } catch (e) {
      toast.error('Failed: ' + e.message);
    }
  }

  function update(field, value) {
    setForm(prev => ({ ...prev, [field]: value }));
  }

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return products;
    return products.filter(p =>
      (p.name || '').toLowerCase().includes(term) ||
      (p.mfr || '').toLowerCase().includes(term) ||
      (p.hsn || '').toLowerCase().includes(term)
    );
  }, [products, search]);

  if (loading) return <div className="text-center py-10 text-theme-muted">Loading...</div>;

  return (
    <div>
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gradient">Products ({products.length})</h1>
          <p className="text-xs text-theme-muted mt-1">Catalog of items with HSN, MRP, Rate, and GST slab</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search name, Mfr, HSN..."
            className="input-dark text-xs py-2 px-3 flex-1 sm:w-56"
          />
          <button type="button" onClick={startAdd}
            className={`${showForm ? 'btn-neon btn-glass' : 'btn-neon'} text-sm py-2.5 px-6`}>
            {showForm ? 'Cancel' : '+ Add Product'}
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="glass-card p-6 sm:p-8 mb-8">
          <h2 className="text-base font-bold text-gradient mb-6">
            {editingId ? 'Edit Product' : 'Add New Product'}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <label className="label-dark">Product Name</label>
              <input type="text" value={form.name} onChange={e => update('name', e.target.value)}
                className="input-dark" placeholder="e.g. Paracetamol 500mg" />
            </div>
            <div>
              <label className="label-dark">Manufacturer</label>
              <input type="text" value={form.mfr} onChange={e => update('mfr', e.target.value)}
                className="input-dark" />
            </div>
            <div>
              <label className="label-dark">HSN Code</label>
              <input type="text" value={form.hsn} onChange={e => update('hsn', e.target.value)}
                className="input-dark" />
            </div>
            <div>
              <label className="label-dark">Pack</label>
              <input type="text" value={form.pack} onChange={e => update('pack', e.target.value)}
                className="input-dark" placeholder="e.g. 10x10" />
            </div>
            <div>
              <label className="label-dark">MRP</label>
              <input type="number" step="0.01" value={form.mrp} onChange={e => update('mrp', e.target.value)}
                className="input-dark" />
            </div>
            <div>
              <label className="label-dark">Rate</label>
              <input type="number" step="0.01" value={form.rate} onChange={e => update('rate', e.target.value)}
                className="input-dark" />
            </div>
            <div>
              <label className="label-dark">GST %</label>
              <select value={form.gstPercent} onChange={e => update('gstPercent', e.target.value)}
                className="input-dark">
                <option value={0}>0% (Exempt)</option>
                <option value={5}>5%</option>
                <option value={12}>12%</option>
                <option value={18}>18%</option>
                <option value={28}>28%</option>
              </select>
            </div>
          </div>
          <div className="flex gap-3 mt-8">
            <button type="submit" disabled={saving}
              className="btn-neon btn-success py-2.5 px-6 disabled:opacity-50">
              {saving ? 'Saving...' : (editingId ? 'Update Product' : 'Save Product')}
            </button>
            <button type="button" onClick={() => { setShowForm(false); setEditingId(null); }}
              className="btn-neon btn-glass py-2.5 px-6">
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="glass-card overflow-hidden overflow-x-auto">
        <table className="table-dark min-w-[650px]">
          <thead>
            <tr>
              <th>Product Name</th>
              <th>Mfr</th>
              <th>HSN</th>
              <th>Pack</th>
              <th>MRP</th>
              <th>Rate</th>
              <th>GST%</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(p => (
              <tr key={p.id}>
                <td className="font-medium text-theme-primary">{p.name || '-'}</td>
                <td className="text-theme-secondary">{p.mfr || '-'}</td>
                <td className="text-theme-secondary">{p.hsn || '-'}</td>
                <td className="text-theme-secondary">{p.pack || '-'}</td>
                <td className="text-theme-secondary">{'\u20B9'}{safeNum(p.mrp).toFixed(2)}</td>
                <td className="text-theme-secondary">{'\u20B9'}{safeNum(p.rate).toFixed(2)}</td>
                <td className="text-theme-secondary">{safeGstPercent(p.gstPercent, 18)}%</td>
                <td>
                  <div className="flex items-center gap-3">
                    <button type="button" onClick={() => startEdit(p)} className="text-sm hover:opacity-80" style={{ color: '#ff8e53' }}>Edit</button>
                    <button type="button" onClick={() => handleDelete(p.id)} className="text-sm hover:opacity-80" style={{ color: 'var(--danger-text)' }}>Delete</button>
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr><td colSpan="8" className="text-center py-6 text-theme-muted">
                {products.length === 0 ? 'No products yet. Add your first!' : 'No matching products'}
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
