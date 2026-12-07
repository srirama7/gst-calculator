import { useState, useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { db } from '../firebase'
import { collection, getDocs, query, orderBy } from 'firebase/firestore'
import { formatINR, parseDisplayDate, safeGstPercent, safeNum } from '../utils/gstUtils'
import toast from 'react-hot-toast'

function downloadCsv(filename, headers, rows) {
  const escapeCell = (val) => {
    const str = val == null ? '' : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map(r => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function Reports() {
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [supplyFilter, setSupplyFilter] = useState('ALL');
  const [billFilter, setBillFilter] = useState('ALL');

  useEffect(() => {
    loadInvoices();
  }, []);

  async function loadInvoices() {
    try {
      let snap;
      try {
        snap = await getDocs(query(collection(db, 'invoices'), orderBy('createdAt', 'desc')));
      } catch {
        snap = await getDocs(collection(db, 'invoices'));
      }
      setInvoices(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch (e) {
      toast.error('Failed to load report data: ' + e.message);
    }
    setLoading(false);
  }

  const filtered = useMemo(() => {
    const fromDt = fromDate ? new Date(fromDate + 'T00:00:00') : null;
    const toDt = toDate ? new Date(toDate + 'T23:59:59') : null;

    return invoices.filter(inv => {
      const supply = inv.supplyType || (safeNum(inv.igstAmount) > 0 && safeNum(inv.cgstAmount) === 0 ? 'inter' : 'intra');
      if (supplyFilter !== 'ALL' && supply !== supplyFilter) return false;
      if (billFilter !== 'ALL' && (inv.billType || 'CREDIT BILL') !== billFilter) return false;

      if (fromDt || toDt) {
        const dt = parseDisplayDate(inv.date);
        if (!dt) return false;
        if (fromDt && dt < fromDt) return false;
        if (toDt && dt > toDt) return false;
      }
      return true;
    });
  }, [invoices, fromDate, toDate, supplyFilter, billFilter]);

  const summary = useMemo(() => {
    const totals = {
      count: filtered.length,
      taxable: 0,
      cgst: 0,
      sgst: 0,
      igst: 0,
      freight: 0,
      grandTotal: 0,
    };
    const slabMap = {};
    const hsnMap = {};

    filtered.forEach(inv => {
      totals.taxable += safeNum(inv.taxableAmount);
      totals.cgst += safeNum(inv.cgstAmount);
      totals.sgst += safeNum(inv.sgstAmount);
      totals.igst += safeNum(inv.igstAmount);
      totals.freight += safeNum(inv.freight);
      totals.grandTotal += safeNum(inv.grandTotal);

      const isInter = inv.supplyType === 'inter' || (safeNum(inv.igstAmount) > 0 && safeNum(inv.cgstAmount) === 0);

      (inv.items || []).forEach(item => {
        const rate = safeGstPercent(item.gstPercent, 0);
        const amt = safeNum(item.amount);
        const gstAmt = (amt * rate) / 100;
        const cgst = isInter ? 0 : gstAmt / 2;
        const sgst = isInter ? 0 : gstAmt / 2;
        const igst = isInter ? gstAmt : 0;

        if (!slabMap[rate]) {
          slabMap[rate] = { rate, taxable: 0, cgst: 0, sgst: 0, igst: 0, totalTax: 0 };
        }
        slabMap[rate].taxable += amt;
        slabMap[rate].cgst += cgst;
        slabMap[rate].sgst += sgst;
        slabMap[rate].igst += igst;
        slabMap[rate].totalTax += gstAmt;

        const hsnKey = (item.hsn || 'N/A').trim() || 'N/A';
        if (!hsnMap[hsnKey]) {
          hsnMap[hsnKey] = { hsn: hsnKey, qty: 0, taxable: 0, totalTax: 0 };
        }
        hsnMap[hsnKey].qty += safeNum(item.qty);
        hsnMap[hsnKey].taxable += amt;
        hsnMap[hsnKey].totalTax += gstAmt;
      });
    });

    const slabs = Object.values(slabMap).sort((a, b) => a.rate - b.rate);
    const hsnRows = Object.values(hsnMap).sort((a, b) => b.taxable - a.taxable);
    return { totals, slabs, hsnRows };
  }, [filtered]);

  function handleExportInvoicesCsv() {
    const headers = ['Invoice No', 'Date', 'Bill Type', 'Supply Type', 'Customer Name', 'Customer GSTIN', 'Taxable Amount', 'CGST', 'SGST', 'IGST', 'Freight', 'Round Off', 'Grand Total', 'Status'];
    const rows = filtered.map(inv => {
      const supply = inv.supplyType === 'inter' || (safeNum(inv.igstAmount) > 0 && safeNum(inv.cgstAmount) === 0) ? 'Inter-State' : 'Intra-State';
      const status = inv.paymentStatus || (inv.billType === 'CASH BILL' ? 'Paid' : 'Unpaid');
      return [
        `${inv.invoicePrefix || ''}${inv.invoiceNo || ''}`,
        inv.date || '',
        inv.billType || '',
        supply,
        inv.customer?.name || '',
        inv.customer?.gstin || '',
        safeNum(inv.taxableAmount).toFixed(2),
        safeNum(inv.cgstAmount).toFixed(2),
        safeNum(inv.sgstAmount).toFixed(2),
        safeNum(inv.igstAmount).toFixed(2),
        safeNum(inv.freight).toFixed(2),
        safeNum(inv.roundOff).toFixed(2),
        safeNum(inv.grandTotal).toFixed(2),
        status,
      ];
    });
    downloadCsv(`gst-invoices-report-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    toast.success('Invoices CSV exported!');
  }

  function handleExportHsnCsv() {
    const headers = ['HSN Code', 'Total Qty', 'Taxable Value', 'Total GST', 'Total Value'];
    const rows = summary.hsnRows.map(r => [
      r.hsn,
      r.qty,
      r.taxable.toFixed(2),
      r.totalTax.toFixed(2),
      (r.taxable + r.totalTax).toFixed(2),
    ]);
    downloadCsv(`gst-hsn-summary-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    toast.success('HSN Summary CSV exported!');
  }

  if (loading) return <div className="text-center py-10 text-theme-muted">Loading...</div>;

  const totalGst = summary.totals.cgst + summary.totals.sgst + summary.totals.igst;

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gradient">GST Tax Reports</h1>
          <p className="text-xs text-theme-muted mt-1">GSTR-1 style slab breakdown, HSN summary, and CSV export</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={handleExportHsnCsv} className="btn-neon btn-glass text-xs sm:text-sm py-2.5 px-4">
            Export HSN CSV
          </button>
          <button type="button" onClick={handleExportInvoicesCsv} className="btn-neon btn-cyan text-xs sm:text-sm py-2.5 px-5">
            Export Invoices CSV
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="glass-card p-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div>
            <label className="label-dark">From Date</label>
            <input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} className="input-dark" />
          </div>
          <div>
            <label className="label-dark">To Date</label>
            <input type="date" value={toDate} onChange={e => setToDate(e.target.value)} className="input-dark" />
          </div>
          <div>
            <label className="label-dark">Supply Type</label>
            <select value={supplyFilter} onChange={e => setSupplyFilter(e.target.value)} className="input-dark">
              <option value="ALL">All Supplies</option>
              <option value="intra">Intra-State (CGST+SGST)</option>
              <option value="inter">Inter-State (IGST)</option>
            </select>
          </div>
          <div>
            <label className="label-dark">Bill Type</label>
            <select value={billFilter} onChange={e => setBillFilter(e.target.value)} className="input-dark">
              <option value="ALL">All Bills</option>
              <option value="CREDIT BILL">Credit Bill</option>
              <option value="CASH BILL">Cash Bill</option>
            </select>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="glass-card p-6">
          <p className="text-xs text-theme-muted mb-2">Matching Invoices</p>
          <p className="stat-neon">{summary.totals.count}</p>
        </div>
        <div className="glass-card p-6">
          <p className="text-xs text-theme-muted mb-2">Taxable Turnover</p>
          <p className="stat-neon">{formatINR(summary.totals.taxable)}</p>
        </div>
        <div className="glass-card p-6">
          <p className="text-xs text-theme-muted mb-2">Total Tax (CGST/SGST/IGST)</p>
          <p className="stat-neon">{formatINR(totalGst)}</p>
          <p className="text-[11px] text-theme-muted mt-1">
            C: {formatINR(summary.totals.cgst)} • S: {formatINR(summary.totals.sgst)} • I: {formatINR(summary.totals.igst)}
          </p>
        </div>
        <div className="glass-card p-6">
          <p className="text-xs text-theme-muted mb-2">Gross Billed Total</p>
          <p className="stat-neon">{formatINR(summary.totals.grandTotal)}</p>
        </div>
      </div>

      {/* GST Slab Breakdown */}
      <div className="glass-card overflow-hidden">
        <h2 className="px-6 py-4 text-base font-bold text-gradient" style={{ borderBottom: '1px solid var(--border-color)' }}>
          GST Rate-wise Summary
        </h2>
        <div className="overflow-x-auto">
          <table className="table-dark min-w-[560px]">
            <thead>
              <tr>
                <th>GST Rate</th>
                <th>Taxable Value</th>
                <th>CGST</th>
                <th>SGST</th>
                <th>IGST</th>
                <th>Total Tax</th>
              </tr>
            </thead>
            <tbody>
              {summary.slabs.map(s => (
                <tr key={s.rate}>
                  <td className="font-bold text-theme-primary">{s.rate}%</td>
                  <td className="text-theme-secondary">{formatINR(s.taxable)}</td>
                  <td className="text-theme-secondary">{formatINR(s.cgst)}</td>
                  <td className="text-theme-secondary">{formatINR(s.sgst)}</td>
                  <td className="text-theme-secondary">{formatINR(s.igst)}</td>
                  <td className="font-semibold" style={{ color: 'var(--success-text)' }}>{formatINR(s.totalTax)}</td>
                </tr>
              ))}
              {summary.slabs.length === 0 && (
                <tr><td colSpan="6" className="text-center py-6 text-theme-muted">No tax records for selected filters</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* HSN Summary */}
      <div className="glass-card overflow-hidden">
        <h2 className="px-6 py-4 text-base font-bold text-gradient" style={{ borderBottom: '1px solid var(--border-color)' }}>
          HSN-wise Summary
        </h2>
        <div className="overflow-x-auto">
          <table className="table-dark min-w-[500px]">
            <thead>
              <tr>
                <th>HSN Code</th>
                <th>Total Qty</th>
                <th>Taxable Value</th>
                <th>Total GST</th>
                <th>Total Value</th>
              </tr>
            </thead>
            <tbody>
              {summary.hsnRows.map(r => (
                <tr key={r.hsn}>
                  <td className="font-bold text-theme-primary">{r.hsn}</td>
                  <td className="text-theme-secondary">{r.qty}</td>
                  <td className="text-theme-secondary">{formatINR(r.taxable)}</td>
                  <td className="text-theme-secondary">{formatINR(r.totalTax)}</td>
                  <td className="font-semibold" style={{ color: 'var(--success-text)' }}>{formatINR(r.taxable + r.totalTax)}</td>
                </tr>
              ))}
              {summary.hsnRows.length === 0 && (
                <tr><td colSpan="5" className="text-center py-6 text-theme-muted">No HSN records for selected filters</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Matching Invoices quick links */}
      <div className="glass-card overflow-hidden">
        <h2 className="px-6 py-4 text-base font-bold text-gradient" style={{ borderBottom: '1px solid var(--border-color)' }}>
          Filtered Invoices ({filtered.length})
        </h2>
        <div className="overflow-x-auto">
          <table className="table-dark min-w-[600px]">
            <thead>
              <tr>
                <th>Inv No</th>
                <th>Date</th>
                <th>Customer</th>
                <th>GSTIN</th>
                <th>Taxable</th>
                <th>Total Tax</th>
                <th>Grand Total</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(inv => {
                const tax = safeNum(inv.cgstAmount) + safeNum(inv.sgstAmount) + safeNum(inv.igstAmount);
                return (
                  <tr key={inv.id}>
                    <td>
                      <Link to={`/invoice/${inv.id}`} className="font-bold hover:opacity-80" style={{ color: 'var(--accent)' }}>
                        {inv.invoicePrefix || ''}{inv.invoiceNo}
                      </Link>
                    </td>
                    <td className="text-theme-secondary">{inv.date}</td>
                    <td className="text-theme-primary">{inv.customer?.name || '-'}</td>
                    <td className="text-theme-muted">{inv.customer?.gstin || '-'}</td>
                    <td className="text-theme-secondary">{formatINR(inv.taxableAmount)}</td>
                    <td className="text-theme-secondary">{formatINR(tax)}</td>
                    <td className="font-semibold" style={{ color: 'var(--success-text)' }}>{formatINR(inv.grandTotal)}</td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr><td colSpan="7" className="text-center py-6 text-theme-muted">No matching invoices</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
