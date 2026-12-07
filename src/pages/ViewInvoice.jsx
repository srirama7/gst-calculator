import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { db } from '../firebase'
import { doc, getDoc, updateDoc } from 'firebase/firestore'
import { generateInvoicePDF } from '../utils/generatePDF'
import { downloadPdf, getPdfPreviewUrl, isNativePlatform, savePdfToDevice, sharePdf } from '../utils/mobilePdf'
import { formatINR, safeNum } from '../utils/gstUtils'
import toast from 'react-hot-toast'

function safeFixed(val, digits = 2) {
  const num = parseFloat(val);
  return isNaN(num) ? '0.00' : num.toFixed(digits);
}

export default function ViewInvoice() {
  const { id } = useParams();
  const [invoice, setInvoice] = useState(null);
  const [company, setCompany] = useState({});
  const [loading, setLoading] = useState(true);
  const [pdfUrl, setPdfUrl] = useState(null);

  useEffect(() => {
    loadData();
  }, [id]);

  useEffect(() => {
    return () => {
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    };
  }, [pdfUrl]);

  async function loadData() {
    try {
      const [invSnap, compSnap] = await Promise.all([
        getDoc(doc(db, 'invoices', id)),
        getDoc(doc(db, 'companies', 'default'))
      ]);
      let inv = null;
      let comp = {};
      if (invSnap.exists()) inv = { id: invSnap.id, ...invSnap.data() };
      if (compSnap.exists()) comp = compSnap.data();
      setInvoice(inv);
      setCompany(comp);

      if (inv) {
        try {
          const pdfDoc = generateInvoicePDF(inv, comp);
          const url = getPdfPreviewUrl(pdfDoc);
          setPdfUrl(url);
        } catch (e) {
          console.error('PDF generation failed:', e);
        }
      }
    } catch (e) {
      toast.error('Failed to load: ' + e.message);
    }
    setLoading(false);
  }

  async function handleDownload() {
    try {
      const pdfDoc = generateInvoicePDF(invoice, company);
      const filename = `Invoice_${invoice.invoiceNo || 'draft'}.pdf`;
      await downloadPdf(pdfDoc, filename);
      toast.success('PDF downloaded!');
    } catch (e) {
      toast.error('PDF download failed: ' + e.message);
    }
  }

  async function handleRegenerate() {
    try {
      const pdfDoc = generateInvoicePDF(invoice, company);
      if (isNativePlatform()) {
        const filename = `Invoice_${invoice.invoiceNo || 'draft'}.pdf`;
        const uri = await savePdfToDevice(pdfDoc, filename);
        await sharePdf(uri, filename);
      } else {
        const blob = pdfDoc.output('blob');
        if (pdfUrl) URL.revokeObjectURL(pdfUrl);
        setPdfUrl(URL.createObjectURL(blob));
      }
    } catch (e) {
      toast.error('PDF preview failed: ' + e.message);
    }
  }

  async function handleTogglePaid() {
    const currentStatus = invoice.paymentStatus || (invoice.billType === 'CASH BILL' ? 'Paid' : 'Unpaid');
    const nextStatus = currentStatus === 'Paid' ? 'Unpaid' : 'Paid';
    const nextPaid = nextStatus === 'Paid' ? safeNum(invoice.grandTotal) : 0;
    const nextBalance = nextStatus === 'Paid' ? 0 : safeNum(invoice.grandTotal);
    try {
      await updateDoc(doc(db, 'invoices', id), {
        paymentStatus: nextStatus,
        paidAmount: nextPaid,
        balanceDue: nextBalance,
      });
      const updated = { ...invoice, paymentStatus: nextStatus, paidAmount: nextPaid, balanceDue: nextBalance };
      setInvoice(updated);
      if (!isNativePlatform()) {
        const pdfDoc = generateInvoicePDF(updated, company);
        if (pdfUrl) URL.revokeObjectURL(pdfUrl);
        setPdfUrl(getPdfPreviewUrl(pdfDoc));
      }
      toast.success(`Marked as ${nextStatus}`);
    } catch (e) {
      toast.error('Status update failed: ' + e.message);
    }
  }

  async function handleCopySummary() {
    const status = invoice.paymentStatus || (invoice.billType === 'CASH BILL' ? 'Paid' : 'Unpaid');
    const summary = [
      `Tax Invoice #${invoice.invoicePrefix || ''}${invoice.invoiceNo}`,
      company.name ? `From: ${company.name}` : null,
      invoice.customer?.name ? `To: ${invoice.customer.name}` : null,
      `Date: ${invoice.date}${invoice.dueDate ? ` | Due: ${invoice.dueDate}` : ''}`,
      `Taxable: ${formatINR(invoice.taxableAmount)}`,
      invoice.igstAmount > 0
        ? `IGST: ${formatINR(invoice.igstAmount)}`
        : `CGST: ${formatINR(invoice.cgstAmount)} | SGST: ${formatINR(invoice.sgstAmount)}`,
      `Grand Total: ${formatINR(invoice.grandTotal)} (${status})`,
    ].filter(Boolean).join('\n');

    try {
      await navigator.clipboard.writeText(summary);
      toast.success('Invoice summary copied!');
    } catch {
      toast.error('Could not copy to clipboard');
    }
  }

  if (loading) return <div className="text-center py-10 text-theme-muted">Loading...</div>;
  if (!invoice) return <div className="text-center py-10 text-theme-muted">Invoice not found</div>;

  const status = invoice.paymentStatus || (invoice.billType === 'CASH BILL' ? 'Paid' : 'Unpaid');
  const badgeClass = status === 'Paid' ? 'badge-paid' : status === 'Partial' ? 'badge-partial' : 'badge-unpaid';

  return (
    <div className="max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
        <div>
          <Link to="/" style={{ color: 'var(--accent)' }} className="text-sm hover:opacity-70">&larr; Back to Dashboard</Link>
          <div className="flex items-center gap-3 mt-2">
            <h1 className="text-xl sm:text-2xl font-bold text-gradient">
              Invoice #{invoice.invoicePrefix || ''}{invoice.invoiceNo}
            </h1>
            <span className={`badge ${badgeClass}`}>{status}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={handleTogglePaid} className="btn-neon btn-glass text-xs sm:text-sm py-2.5 px-4">
            Mark {status === 'Paid' ? 'Unpaid' : 'Paid'}
          </button>
          <button type="button" onClick={handleCopySummary} className="btn-neon btn-glass text-xs sm:text-sm py-2.5 px-4">
            Copy Summary
          </button>
          <Link to={`/invoice/new?duplicate=${id}`} className="btn-neon btn-glass text-xs sm:text-sm py-2.5 px-4">
            Duplicate
          </Link>
          <Link to={`/invoice/${id}/edit`} className="btn-neon text-xs sm:text-sm py-2.5 px-4" style={{ background: 'linear-gradient(135deg, #ff8e53, #ffb347)' }}>
            Edit
          </Link>
          <button type="button" onClick={handleRegenerate} className="btn-neon btn-glass text-xs sm:text-sm py-2.5 px-4">
            Refresh PDF
          </button>
          <button type="button" onClick={handleDownload} className="btn-neon btn-cyan text-xs sm:text-sm py-2.5 px-5">
            Download PDF
          </button>
        </div>
      </div>

      {/* PDF Preview */}
      {pdfUrl ? (
        <div className="glass-card p-6 sm:p-8 mb-8">
          <h2 className="text-sm font-bold text-gradient mb-4">Invoice PDF</h2>
          <iframe src={pdfUrl} className="w-full rounded-xl" style={{ height: '85vh', border: '1px solid var(--border-color)' }} title="Invoice PDF Preview" />
        </div>
      ) : isNativePlatform() && (
        <div className="glass-card p-6 sm:p-8 mb-8 text-center">
          <p className="text-theme-muted text-sm mb-4">PDF preview is not available in the app. Use the buttons below to view or download.</p>
          <div className="flex justify-center gap-4">
            <button type="button" onClick={handleRegenerate} className="btn-neon btn-glass text-xs sm:text-sm py-2.5 px-4 sm:px-6">
              View PDF
            </button>
            <button type="button" onClick={handleDownload} className="btn-neon btn-cyan text-xs sm:text-sm py-2.5 px-4 sm:px-6">
              Download PDF
            </button>
          </div>
        </div>
      )}

      {/* Invoice Details Summary */}
      <div className="glass-card p-6 sm:p-8">
        <h2 className="text-sm font-bold text-gradient mb-4">Invoice Details</h2>

        {/* Header */}
        <div className="text-center pb-5 mb-5" style={{ borderBottom: '1px solid var(--border-color)' }}>
          <p className="text-xs text-theme-muted">TAX INVOICE</p>
          <h2 className="text-xl font-bold text-gradient">{company.name || 'Company Name'}</h2>
          <p className="text-sm text-theme-secondary">{company.address}</p>
          <p className="text-sm text-theme-secondary">{company.city}{company.pincode ? ` - ${company.pincode}` : ''}</p>
          <p className="text-xs text-theme-muted">Ph: {company.phone} | Email: {company.email}</p>
          <p className="text-xs text-theme-muted">GSTIN: {company.gstin} | D.L.No: {company.dlNo}</p>
        </div>

        {/* Invoice info */}
        <div className="flex flex-wrap justify-between gap-3 pb-4 mb-5" style={{ borderBottom: '1px solid var(--border-color)' }}>
          <div><span className="font-semibold text-sm text-theme-secondary">INV No:</span> <span className="text-sm font-bold" style={{ color: 'var(--accent)' }}>{invoice.invoicePrefix || ''}{invoice.invoiceNo}</span></div>
          <div className="font-semibold text-sm text-theme-secondary">{invoice.billType}</div>
          <div><span className="font-semibold text-sm text-theme-secondary">Date:</span> <span className="text-sm text-theme-muted">{invoice.date}</span></div>
          {invoice.dueDate && <div><span className="font-semibold text-sm text-theme-secondary">Due:</span> <span className="text-sm text-theme-muted">{invoice.dueDate}</span></div>}
        </div>

        {/* Customer + Transport */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pb-5 mb-5 text-sm" style={{ borderBottom: '1px solid var(--border-color)' }}>
          <div>
            <p className="font-bold italic" style={{ color: 'var(--accent)' }}>{invoice.customer?.name}</p>
            <p className="text-theme-secondary">{invoice.customer?.address}</p>
            <p className="text-theme-secondary">{invoice.customer?.city}{invoice.customer?.pincode ? ` - ${invoice.customer?.pincode}` : ''}</p>
            <p className="text-theme-muted">GSTIN: {invoice.customer?.gstin || '-'}</p>
            <p className="text-theme-muted">Phone: {invoice.customer?.phone || '-'}</p>
            <p className="text-theme-muted">Rep: {invoice.repName || '-'}</p>
          </div>
          <div className="text-theme-muted space-y-1">
            <p>Transport: <span className="text-theme-secondary">{invoice.transport?.name || '-'}</span></p>
            <p>L.R. No: <span className="text-theme-secondary">{invoice.transport?.lrNo || '-'}</span></p>
            <p>L.R. Date: <span className="text-theme-secondary">{invoice.transport?.lrDate || '-'}</span></p>
            <p>Supply Type: <span className="text-theme-secondary">{invoice.supplyType === 'inter' || (invoice.igstAmount > 0 && !invoice.cgstAmount) ? 'Inter-State (IGST)' : 'Intra-State (CGST+SGST)'}</span></p>
          </div>
        </div>

        {/* Items Breakdown */}
        <div className="overflow-x-auto mb-6">
          <table className="table-dark min-w-[600px]">
            <thead>
              <tr>
                <th>#</th>
                <th>Particulars</th>
                <th>HSN</th>
                <th>Qty</th>
                <th>Rate</th>
                <th>Disc%</th>
                <th>GST%</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              {(invoice.items || []).map((item, idx) => (
                <tr key={idx}>
                  <td className="text-theme-muted">{idx + 1}</td>
                  <td className="text-theme-primary">
                    <div>{item.particulars || '-'}</div>
                    {(item.mfr || item.batchNo) && (
                      <div className="text-xs text-theme-muted font-normal">
                        {[item.mfr, item.batchNo ? `Batch: ${item.batchNo}` : '', item.exp ? `Exp: ${item.exp}` : ''].filter(Boolean).join(' • ')}
                      </div>
                    )}
                  </td>
                  <td className="text-theme-secondary">{item.hsn || '-'}</td>
                  <td className="text-theme-secondary">{item.qty}{item.free ? ` (+${item.free})` : ''}</td>
                  <td className="text-theme-secondary">{'\u20B9'}{safeFixed(item.rate)}</td>
                  <td className="text-theme-secondary">{safeFixed(item.discount)}%</td>
                  <td className="text-theme-secondary">{safeFixed(item.gstPercent)}%</td>
                  <td className="font-semibold" style={{ color: 'var(--success-text)' }}>{'\u20B9'}{safeFixed(item.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 pt-5" style={{ borderTop: '1px solid var(--border-color)' }}>
          <div className="text-sm space-y-2">
            <p className="italic text-xs text-theme-muted">{invoice.amountInWords}</p>
            {invoice.terms && (
              <div className="pt-3 text-xs text-theme-muted whitespace-pre-line">
                <p className="font-bold text-theme-secondary mb-1">Terms & Conditions</p>
                {invoice.terms}
              </div>
            )}
          </div>
          <div className="space-y-3">
            <div className="flex justify-between text-base font-bold"><span className="text-theme-secondary">Sub Total:</span><span className="text-theme-primary">{'\u20B9'}{safeFixed(invoice.subTotal)}</span></div>
            <div className="flex justify-between text-base font-bold"><span className="text-theme-secondary">Discount:</span><span className="text-theme-primary">{'\u20B9'}{safeFixed(invoice.discount)}</span></div>
            <div className="flex justify-between text-base font-bold"><span className="text-theme-secondary">CGST:</span><span className="text-theme-primary">{'\u20B9'}{safeFixed(invoice.cgstAmount)}</span></div>
            <div className="flex justify-between text-base font-bold"><span className="text-theme-secondary">SGST:</span><span className="text-theme-primary">{'\u20B9'}{safeFixed(invoice.sgstAmount)}</span></div>
            <div className="flex justify-between text-base font-bold"><span className="text-theme-secondary">IGST:</span><span className="text-theme-primary">{'\u20B9'}{safeFixed(invoice.igstAmount)}</span></div>
            <div className="flex justify-between text-base font-bold"><span className="text-theme-secondary">Freight:</span><span className="text-theme-primary">{'\u20B9'}{safeFixed(invoice.freight)}</span></div>
            <div className="flex justify-between text-base font-bold"><span className="text-theme-secondary">Round Off:</span><span className="text-theme-primary">{'\u20B9'}{safeFixed(invoice.roundOff)}</span></div>
            <div className="flex justify-between text-xl font-bold pt-3" style={{ borderTop: '2px solid var(--border-color)' }}>
              <span className="text-theme-primary">GRAND TOTAL:</span><span style={{ color: 'var(--success-text)' }}>{'\u20B9'}{safeFixed(invoice.grandTotal)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
