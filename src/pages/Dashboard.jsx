import { useState, useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { db } from '../firebase'
import { collection, getDocs, query, orderBy, deleteDoc, doc, updateDoc, getDoc } from 'firebase/firestore'
import { generateInvoicePDF } from '../utils/generatePDF'
import { downloadPdf } from '../utils/mobilePdf'
import { formatINR, safeNum } from '../utils/gstUtils'
import toast from 'react-hot-toast'

export default function Dashboard() {
  const [invoices, setInvoices] = useState([]);
  const [company, setCompany] = useState({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [billFilter, setBillFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    try {
      const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('Loading timed out. Check Firebase Firestore is created.')), 8000));
      let invSnap;
      try {
        const q = query(collection(db, 'invoices'), orderBy('createdAt', 'desc'));
        invSnap = await Promise.race([getDocs(q), timeout]);
      } catch {
        invSnap = await Promise.race([getDocs(collection(db, 'invoices')), timeout]);
      }
      const list = invSnap.docs.map(d => ({ id: d.id, ...d.data() }));
      setInvoices(list);

      try {
        const compSnap = await getDoc(doc(db, 'companies', 'default'));
        if (compSnap.exists()) setCompany(compSnap.data());
      } catch {
        // ignore company fetch error on dashboard
      }
    } catch (e) {
      toast.error('Failed to load invoices: ' + e.message);
    }
    setLoading(false);
  }

  function getStatus(inv) {
    if (inv.paymentStatus) return inv.paymentStatus;
    return inv.billType === 'CASH BILL' ? 'Paid' : 'Unpaid';
  }

  function getBalance(inv) {
    const status = getStatus(inv);
    const total = safeNum(inv.grandTotal);
    if (status === 'Paid') return 0;
    if (status === 'Unpaid') return total;
    return Math.max(0, total - safeNum(inv.paidAmount));
  }

  const stats = useMemo(() => {
    const totalRevenue = invoices.reduce((s, i) => s + safeNum(i.grandTotal), 0);
    const totalGST = invoices.reduce((s, i) => s + safeNum(i.cgstAmount) + safeNum(i.sgstAmount) + safeNum(i.igstAmount), 0);
    const totalDue = invoices.reduce((s, i) => s + getBalance(i), 0);
    const unpaidCount = invoices.filter(i => getStatus(i) !== 'Paid').length;
    return { total: totalRevenue, count: invoices.length, gst: totalGST, due: totalDue, unpaidCount };
  }, [invoices]);

  const filteredInvoices = useMemo(() => {
    const term = search.trim().toLowerCase();
    return invoices.filter(inv => {
      const status = getStatus(inv);
      if (billFilter !== 'ALL' && (inv.billType || 'CREDIT BILL') !== billFilter) return false;
      if (statusFilter !== 'ALL' && status !== statusFilter) return false;
      if (!term) return true;
      const invStr = `${inv.invoicePrefix || ''}${inv.invoiceNo || ''}`.toLowerCase();
      const custName = (inv.customer?.name || '').toLowerCase();
      const custGstin = (inv.customer?.gstin || '').toLowerCase();
      const city = (inv.customer?.city || '').toLowerCase();
      return invStr.includes(term) || custName.includes(term) || custGstin.includes(term) || city.includes(term);
    });
  }, [invoices, search, billFilter, statusFilter]);

  async function handleToggleStatus(inv) {
    const current = getStatus(inv);
    const nextStatus = current === 'Paid' ? 'Unpaid' : 'Paid';
    const nextPaid = nextStatus === 'Paid' ? safeNum(inv.grandTotal) : 0;
    const nextBalance = nextStatus === 'Paid' ? 0 : safeNum(inv.grandTotal);
    try {
      await updateDoc(doc(db, 'invoices', inv.id), {
        paymentStatus: nextStatus,
        paidAmount: nextPaid,
        balanceDue: nextBalance,
      });
      setInvoices(prev => prev.map(x => x.id === inv.id ? { ...x, paymentStatus: nextStatus, paidAmount: nextPaid, balanceDue: nextBalance } : x));
      toast.success(`Invoice #${inv.invoiceNo} marked as ${nextStatus}`);
    } catch (e) {
      toast.error('Failed to update status: ' + e.message);
    }
  }

  async function handleQuickPdf(inv) {
    try {
      const pdfDoc = generateInvoicePDF(inv, company);
      await downloadPdf(pdfDoc, `Invoice_${inv.invoiceNo || 'draft'}.pdf`);
      toast.success('PDF downloaded!');
    } catch (e) {
      toast.error('PDF failed: ' + e.message);
    }
  }

  async function handleDelete(id) {
    if (!confirm('Delete this invoice?')) return;
    try {
      await deleteDoc(doc(db, 'invoices', id));
      toast.success('Invoice deleted');
      setInvoices(prev => prev.filter(i => i.id !== id));
    } catch (e) {
      toast.error('Delete failed: ' + e.message);
    }
  }

  if (loading) return <div className="text-center py-10 text-theme-muted">Loading...</div>;

  return (
    <div>
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gradient">Dashboard</h1>
          <p className="text-xs text-theme-muted mt-1">Manage tax invoices, GST collections, and payment status</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link to="/reports" className="btn-neon btn-glass text-sm py-2.5 px-5">
            GST Reports
          </Link>
          <Link to="/invoice/new" className="btn-neon text-sm py-2.5 px-6">
            + New Invoice
          </Link>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-10">
        <div className="glass-card glass-card-glow p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center text-lg"
              style={{ background: 'linear-gradient(135deg, #00ffcc, #00ccff)' }}>
              <span role="img" aria-label="invoices">&#128202;</span>
            </div>
            <span className="text-sm text-theme-muted">Total Invoices</span>
          </div>
          <p className="stat-neon">{stats.count}</p>
          <p className="text-xs text-theme-muted mt-2">All time invoices created</p>
        </div>

        <div className="glass-card glass-card-glow p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center text-lg"
              style={{ background: 'linear-gradient(135deg, #4ade80, #22c55e)' }}>
              <span role="img" aria-label="revenue">&#128176;</span>
            </div>
            <span className="text-sm text-theme-muted">Total Revenue</span>
          </div>
          <p className="stat-neon">{formatINR(stats.total)}</p>
          <p className="text-xs text-theme-muted mt-2">Cumulative billed value</p>
        </div>

        <div className="glass-card glass-card-glow p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center text-lg"
              style={{ background: 'linear-gradient(135deg, #a78bfa, #6366f1)' }}>
              <span role="img" aria-label="gst">&#127919;</span>
            </div>
            <span className="text-sm text-theme-muted">Total GST Collected</span>
          </div>
          <p className="stat-neon">{formatINR(stats.gst)}</p>
          <p className="text-xs text-theme-muted mt-2">CGST + SGST + IGST</p>
        </div>

        <div className="glass-card glass-card-glow p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center text-lg"
              style={{ background: 'linear-gradient(135deg, #ff6b6b, #ff8e53)' }}>
              <span role="img" aria-label="pending">&#9203;</span>
            </div>
            <span className="text-sm text-theme-muted">Pending Dues</span>
          </div>
          <p className="stat-neon">{formatINR(stats.due)}</p>
          <p className="text-xs text-theme-muted mt-2">{stats.unpaidCount} unpaid / partial</p>
        </div>
      </div>

      {/* Invoices List */}
      <div className="glass-card overflow-hidden">
        <div className="px-4 sm:px-6 py-5 flex flex-col md:flex-row justify-between items-start md:items-center gap-4" style={{ borderBottom: '1px solid var(--border-color)' }}>
          <h2 className="text-base sm:text-lg font-semibold text-gradient">
            Invoices ({filteredInvoices.length})
          </h2>
          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search #, customer, GSTIN..."
              className="input-dark text-xs py-2 px-3 flex-1 md:w-56"
            />
            <select value={billFilter} onChange={e => setBillFilter(e.target.value)} className="input-dark text-xs py-2 px-3 w-auto">
              <option value="ALL">All Bills</option>
              <option value="CREDIT BILL">Credit Bill</option>
              <option value="CASH BILL">Cash Bill</option>
            </select>
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="input-dark text-xs py-2 px-3 w-auto">
              <option value="ALL">All Status</option>
              <option value="Paid">Paid</option>
              <option value="Unpaid">Unpaid</option>
              <option value="Partial">Partial</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="table-dark min-w-[680px]">
            <thead>
              <tr>
                <th>Inv No</th>
                <th>Date</th>
                <th>Customer</th>
                <th>Type</th>
                <th>Status</th>
                <th>Grand Total</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredInvoices.map(inv => {
                const status = getStatus(inv);
                const badgeClass = status === 'Paid' ? 'badge-paid' : status === 'Partial' ? 'badge-partial' : 'badge-unpaid';
                return (
                  <tr key={inv.id}>
                    <td className="font-bold text-theme-primary">{inv.invoicePrefix || ''}{inv.invoiceNo}</td>
                    <td className="text-theme-secondary">{inv.date}</td>
                    <td className="text-theme-primary">
                      <div>{inv.customer?.name || '-'}</div>
                      {inv.customer?.city && <div className="text-xs text-theme-muted font-normal">{inv.customer.city}</div>}
                    </td>
                    <td>
                      <span className="text-xs text-theme-muted">{inv.billType || 'CREDIT BILL'}</span>
                    </td>
                    <td>
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(inv)}
                        className={`badge ${badgeClass} cursor-pointer hover:opacity-80`}
                        title="Click to toggle Paid / Unpaid"
                      >
                        {status}
                      </button>
                    </td>
                    <td className="font-semibold" style={{ color: 'var(--success-text)' }}>{formatINR(inv.grandTotal)}</td>
                    <td>
                      <div className="flex items-center gap-3 flex-wrap">
                        <Link to={`/invoice/${inv.id}`} className="text-sm hover:opacity-80" style={{ color: '#00ccff' }}>View</Link>
                        <Link to={`/invoice/${inv.id}/edit`} className="text-sm hover:opacity-80" style={{ color: '#ff8e53' }}>Edit</Link>
                        <button type="button" onClick={() => handleQuickPdf(inv)} className="text-sm hover:opacity-80" style={{ color: 'var(--accent)' }}>PDF</button>
                        <Link to={`/invoice/new?duplicate=${inv.id}`} className="text-sm hover:opacity-80 text-theme-muted">Clone</Link>
                        <button type="button" onClick={() => handleDelete(inv.id)} className="text-sm hover:opacity-80" style={{ color: 'var(--danger-text)' }}>Delete</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredInvoices.length === 0 && (
                <tr>
                  <td colSpan="7" className="text-center py-8 text-theme-muted">
                    {invoices.length === 0 ? 'No invoices yet. Create your first!' : 'No invoices match your filters.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
