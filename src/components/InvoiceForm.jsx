import { useState, useEffect } from 'react'
import { numberToWords } from '../utils/numberToWords'
import { generateInvoicePDF } from '../utils/generatePDF'
import { downloadPdf, getPdfPreviewUrl, isNativePlatform, savePdfToDevice, sharePdf } from '../utils/mobilePdf'
import {
  calculateItemLine,
  calculateInvoiceTotals,
  detectSupplyType,
  getStateFromGSTIN,
  isValidGSTIN,
  normalizeGSTIN,
  safeGstPercent,
  safeNum,
  toDisplayDate,
  toInputDate,
} from '../utils/gstUtils'
import toast from 'react-hot-toast'

export const emptyItem = {
  mfr: '', particulars: '', hsn: '', pack: '',
  qty: 1, free: 0, batchNo: '', exp: '',
  mrp: 0, rate: 0, discount: 0, gstPercent: 18,
  gstMode: 'exclude',
  amount: 0,
};

export const defaultTerms =
  '1) We are registered under GST Rule and liable to pay tax.\n' +
  '2) Goods once sold will not be taken back or exchanged\n' +
  '3) Interest will be charged @24%p.a for the delayed payment if not made within duedate\n' +
  '4) Payments should be made by Draft or Cheques in the name of company only';

export default function InvoiceForm({
  title,
  submitLabel,
  headerExtra,
  invoice,
  setInvoice,
  company,
  customers,
  products,
  saving,
  onSubmit,
}) {
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState(null);

  useEffect(() => {
    return () => {
      if (pdfPreviewUrl) URL.revokeObjectURL(pdfPreviewUrl);
    };
  }, [pdfPreviewUrl]);

  const supplyType = invoice.supplyType || 'intra';
  const totals = calculateInvoiceTotals(invoice.items, invoice.freight, supplyType);
  const { subTotal, discount: totalDiscount, taxableAmount, cgstAmount, sgstAmount, igstAmount, freight, roundOff, grandTotal } = totals;

  const paymentStatus = invoice.paymentStatus || (invoice.billType === 'CASH BILL' ? 'Paid' : 'Unpaid');
  const paidAmount = paymentStatus === 'Paid'
    ? grandTotal
    : paymentStatus === 'Unpaid'
      ? 0
      : Math.min(grandTotal, Math.max(0, safeNum(invoice.paidAmount)));
  const balanceDue = Math.max(0, grandTotal - paidAmount);

  function selectCustomer(custId) {
    const c = customers.find(x => x.id === custId);
    if (!c) return;
    const detectedSupply = detectSupplyType(company.gstin, c.gstin);
    const custState = getStateFromGSTIN(c.gstin);
    setInvoice(prev => ({
      ...prev,
      supplyType: detectedSupply,
      placeOfSupply: custState || c.city || prev.placeOfSupply || '',
      customer: {
        name: c.name || '',
        address: c.address || '',
        city: c.city || '',
        pincode: c.pincode || '',
        gstin: c.gstin || '',
        phone: c.phone || '',
        dlNo: c.dlNo || ''
      }
    }));
  }

  function updateCustomer(field, value) {
    setInvoice(prev => {
      const nextCustomer = { ...prev.customer, [field]: field === 'gstin' ? value.toUpperCase() : value };
      const updates = { customer: nextCustomer };
      if (field === 'gstin') {
        const detected = detectSupplyType(company.gstin, value);
        const stateName = getStateFromGSTIN(value);
        updates.supplyType = detected;
        if (stateName) updates.placeOfSupply = stateName;
      }
      return { ...prev, ...updates };
    });
  }

  function updateTransport(field, value) {
    setInvoice(prev => ({ ...prev, transport: { ...prev.transport, [field]: value } }));
  }

  function updateItem(index, field, value) {
    setInvoice(prev => {
      const items = [...prev.items];
      const updated = { ...items[index], [field]: value };
      updated.amount = calculateItemLine(updated).amount;
      items[index] = updated;
      return { ...prev, items };
    });
  }

  function selectProduct(index, prodId) {
    const p = products.find(x => x.id === prodId);
    if (!p) return;
    setInvoice(prev => {
      const items = [...prev.items];
      const current = items[index];
      const nextItem = {
        ...current,
        mfr: p.mfr || '',
        particulars: p.name || '',
        hsn: p.hsn || '',
        pack: p.pack || '',
        mrp: safeNum(p.mrp),
        rate: safeNum(p.rate),
        gstPercent: safeGstPercent(p.gstPercent, 18),
        qty: safeNum(current.qty) > 0 ? current.qty : 1,
      };
      nextItem.amount = calculateItemLine(nextItem).amount;
      items[index] = nextItem;
      return { ...prev, items };
    });
  }

  function addItem() {
    setInvoice(prev => ({ ...prev, items: [...prev.items, { ...emptyItem }] }));
  }

  function duplicateItem(index) {
    setInvoice(prev => {
      const items = [...prev.items];
      items.splice(index + 1, 0, { ...items[index] });
      return { ...prev, items };
    });
  }

  function removeItem(index) {
    setInvoice(prev => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index)
    }));
  }

  function buildInvoiceData() {
    return {
      ...invoice,
      supplyType,
      paymentStatus,
      paidAmount,
      balanceDue,
      invoiceNo: parseInt(invoice.invoiceNo, 10) || 1,
      subTotal,
      discount: totalDiscount,
      taxableAmount,
      cgstAmount,
      sgstAmount,
      igstAmount,
      freight,
      roundOff,
      grandTotal,
      amountInWords: numberToWords(grandTotal),
    };
  }

  async function handlePreviewPDF() {
    try {
      const data = buildInvoiceData();
      const pdfDoc = generateInvoicePDF(data, company);
      if (isNativePlatform()) {
        const filename = `Invoice_${invoice.invoiceNo || 'draft'}.pdf`;
        const uri = await savePdfToDevice(pdfDoc, filename);
        await sharePdf(uri, filename);
      } else {
        if (pdfPreviewUrl) URL.revokeObjectURL(pdfPreviewUrl);
        const url = getPdfPreviewUrl(pdfDoc);
        setPdfPreviewUrl(url);
      }
    } catch (e) {
      toast.error('PDF preview failed: ' + e.message);
    }
  }

  async function handleDownloadPDF() {
    try {
      const data = buildInvoiceData();
      const pdfDoc = generateInvoicePDF(data, company);
      const filename = `Invoice_${invoice.invoiceNo || 'draft'}.pdf`;
      await downloadPdf(pdfDoc, filename);
      toast.success('PDF downloaded!');
    } catch (e) {
      toast.error('PDF download failed: ' + e.message);
    }
  }

  function handleFormSubmit() {
    if (invoice.customer?.gstin && !isValidGSTIN(invoice.customer.gstin)) {
      toast.error('Customer GSTIN format looks invalid (expected 15-character GSTIN)');
      return;
    }
    const hasItem = invoice.items.some(i => (i.particulars || '').trim() || safeNum(i.amount) > 0);
    if (!hasItem) {
      toast.error('Please add at least one item with particulars or amount');
      return;
    }
    onSubmit(buildInvoiceData());
  }

  const inputSmall = 'input-dark text-xs py-1.5 px-2';
  const companyState = getStateFromGSTIN(company.gstin);
  const customerState = getStateFromGSTIN(invoice.customer?.gstin);
  const gstinValid = isValidGSTIN(invoice.customer?.gstin);

  return (
    <div className="max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
        <div>
          {headerExtra}
          <h1 className="text-2xl sm:text-3xl font-bold text-gradient">{title}</h1>
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={handlePreviewPDF} className="btn-neon btn-glass text-xs sm:text-sm py-2.5 px-4 sm:px-6">
            {isNativePlatform() ? 'View PDF' : 'Preview PDF'}
          </button>
          <button type="button" onClick={handleDownloadPDF} className="btn-neon btn-cyan text-xs sm:text-sm py-2.5 px-4 sm:px-6">
            Download PDF
          </button>
          <button type="button" onClick={handleFormSubmit} disabled={saving}
            className="btn-neon text-xs sm:text-sm py-2.5 px-4 sm:px-6 disabled:opacity-50">
            {saving ? 'Saving...' : submitLabel}
          </button>
        </div>
      </div>

      {/* Invoice Header */}
      <div className="glass-card p-6 sm:p-8 mb-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5">
          <div>
            <label className="label-dark">Invoice No.</label>
            <input type="number" value={invoice.invoiceNo}
              onChange={e => setInvoice(prev => ({ ...prev, invoiceNo: e.target.value }))}
              className="input-dark" />
          </div>
          <div>
            <label className="label-dark">Date</label>
            <div className="flex gap-2">
              <input type="text" value={invoice.date} placeholder="DD/MM/YYYY"
                onChange={e => setInvoice(prev => ({ ...prev, date: e.target.value }))}
                className="input-dark flex-1" />
              <input type="date" value={toInputDate(invoice.date)}
                onChange={e => e.target.value && setInvoice(prev => ({ ...prev, date: toDisplayDate(e.target.value) }))}
                className="input-dark w-11 px-2 cursor-pointer" title="Pick date" />
            </div>
          </div>
          <div>
            <label className="label-dark">Due Date</label>
            <div className="flex gap-2">
              <input type="text" value={invoice.dueDate} placeholder="DD/MM/YYYY"
                onChange={e => setInvoice(prev => ({ ...prev, dueDate: e.target.value }))}
                className="input-dark flex-1" />
              <input type="date" value={toInputDate(invoice.dueDate)}
                onChange={e => e.target.value && setInvoice(prev => ({ ...prev, dueDate: toDisplayDate(e.target.value) }))}
                className="input-dark w-11 px-2 cursor-pointer" title="Pick due date" />
            </div>
          </div>
          <div>
            <label className="label-dark">Bill Type</label>
            <select value={invoice.billType}
              onChange={e => {
                const nextBillType = e.target.value;
                setInvoice(prev => ({
                  ...prev,
                  billType: nextBillType,
                  paymentStatus: nextBillType === 'CASH BILL' ? 'Paid' : (prev.paymentStatus || 'Unpaid')
                }));
              }}
              className="input-dark">
              <option>CREDIT BILL</option>
              <option>CASH BILL</option>
            </select>
          </div>
          <div>
            <label className="label-dark">Supply Type (GST)</label>
            <select value={supplyType}
              onChange={e => setInvoice(prev => ({ ...prev, supplyType: e.target.value }))}
              className="input-dark">
              <option value="intra">Intra-State (CGST + SGST)</option>
              <option value="inter">Inter-State (IGST)</option>
            </select>
            {(companyState || customerState) && (
              <p className="text-[11px] mt-1 text-theme-muted">
                {companyState ? `From: ${companyState}` : ''}{companyState && customerState ? ' → ' : ''}{customerState ? `To: ${customerState}` : ''}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Customer + Transport */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
        <div className="glass-card p-6 sm:p-8">
          <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
            <h2 className="text-sm font-bold text-gradient">Customer Details</h2>
            <select onChange={e => selectCustomer(e.target.value)} defaultValue=""
              className="input-dark text-xs py-1.5 w-auto max-w-[220px]">
              <option value="">-- Select saved customer --</option>
              {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="sm:col-span-2">
              <label className="label-dark">Name</label>
              <input type="text" value={invoice.customer.name} onChange={e => updateCustomer('name', e.target.value)} className="input-dark" placeholder="Customer / Pharmacy / Business name" />
            </div>
            <div className="sm:col-span-2">
              <label className="label-dark">Address</label>
              <input type="text" value={invoice.customer.address} onChange={e => updateCustomer('address', e.target.value)} className="input-dark" />
            </div>
            <div>
              <label className="label-dark">City</label>
              <input type="text" value={invoice.customer.city} onChange={e => updateCustomer('city', e.target.value)} className="input-dark" />
            </div>
            <div>
              <label className="label-dark">Pincode</label>
              <input type="text" value={invoice.customer.pincode} onChange={e => updateCustomer('pincode', e.target.value)} className="input-dark" />
            </div>
            <div>
              <label className="label-dark">
                GSTIN
                {customerState && <span className="ml-2 text-xs font-normal" style={{ color: 'var(--accent)' }}>({customerState})</span>}
              </label>
              <input type="text" value={invoice.customer.gstin} onChange={e => updateCustomer('gstin', e.target.value)}
                className="input-dark" placeholder="15-char GSTIN" maxLength={15} />
              {!gstinValid && (
                <p className="text-xs mt-1" style={{ color: 'var(--danger-text)' }}>Invalid GSTIN format</p>
              )}
            </div>
            <div>
              <label className="label-dark">Phone</label>
              <input type="text" value={invoice.customer.phone} onChange={e => updateCustomer('phone', e.target.value)} className="input-dark" />
            </div>
            <div>
              <label className="label-dark">D.L. No.</label>
              <input type="text" value={invoice.customer.dlNo} onChange={e => updateCustomer('dlNo', e.target.value)} className="input-dark" />
            </div>
            <div>
              <label className="label-dark">Rep Name</label>
              <input type="text" value={invoice.repName} onChange={e => setInvoice(prev => ({ ...prev, repName: e.target.value }))} className="input-dark" />
            </div>
          </div>
        </div>

        <div className="glass-card p-6 sm:p-8">
          <h2 className="text-sm font-bold text-gradient mb-6">Transport & Payment</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="sm:col-span-2">
              <label className="label-dark">Transport Name</label>
              <input type="text" value={invoice.transport.name} onChange={e => updateTransport('name', e.target.value)} className="input-dark" />
            </div>
            <div>
              <label className="label-dark">L.R. No.</label>
              <input type="text" value={invoice.transport.lrNo} onChange={e => updateTransport('lrNo', e.target.value)} className="input-dark" />
            </div>
            <div>
              <label className="label-dark">L.R. Date</label>
              <input type="text" value={invoice.transport.lrDate} onChange={e => updateTransport('lrDate', e.target.value)} className="input-dark" placeholder="DD/MM/YYYY" />
            </div>
            <div>
              <label className="label-dark">No of C/s</label>
              <input type="text" value={invoice.transport.noOfCs} onChange={e => updateTransport('noOfCs', e.target.value)} className="input-dark" />
            </div>
            <div>
              <label className="label-dark">Transport Phone</label>
              <input type="text" value={invoice.transport.phone} onChange={e => updateTransport('phone', e.target.value)} className="input-dark" />
            </div>
          </div>

          <h2 className="text-sm font-bold text-gradient mt-8 mb-4">Additional & Payment Status</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div>
              <label className="label-dark">Freight ({'\u20B9'})</label>
              <input type="number" step="0.01" value={invoice.freight}
                onChange={e => setInvoice(prev => ({ ...prev, freight: parseFloat(e.target.value) || 0 }))}
                className="input-dark" />
            </div>
            <div>
              <label className="label-dark">Payment Status</label>
              <select value={paymentStatus}
                onChange={e => {
                  const status = e.target.value;
                  setInvoice(prev => ({
                    ...prev,
                    paymentStatus: status,
                    paidAmount: status === 'Paid' ? grandTotal : status === 'Unpaid' ? 0 : (prev.paidAmount || 0)
                  }));
                }}
                className="input-dark">
                <option value="Unpaid">Unpaid</option>
                <option value="Paid">Paid</option>
                <option value="Partial">Partial</option>
              </select>
            </div>
            <div>
              <label className="label-dark">Place of Supply</label>
              <input type="text" value={invoice.placeOfSupply || ''}
                onChange={e => setInvoice(prev => ({ ...prev, placeOfSupply: e.target.value }))}
                className="input-dark" placeholder="State / City" />
            </div>
            {paymentStatus === 'Partial' && (
              <div className="sm:col-span-3">
                <label className="label-dark">Amount Paid ({'\u20B9'})</label>
                <input type="number" step="0.01" min="0" max={grandTotal}
                  value={invoice.paidAmount ?? ''}
                  onChange={e => setInvoice(prev => ({ ...prev, paidAmount: parseFloat(e.target.value) || 0 }))}
                  className="input-dark" placeholder="Enter amount received" />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Items Table */}
      <div className="glass-card p-6 sm:p-8 mb-8 overflow-x-auto">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h2 className="text-sm font-bold text-gradient">Items ({invoice.items.length})</h2>
          </div>
          <button type="button" onClick={addItem} className="btn-neon btn-success text-xs py-2 px-5">+ Add Item</button>
        </div>
        <div className="space-y-6">
          {invoice.items.map((item, i) => {
            const lineGst = safeGstPercent(item.gstPercent, 0);
            const lineTax = (safeNum(item.amount) * lineGst) / 100;
            return (
              <div key={i} className="p-5 sm:p-6 rounded-lg" style={{ background: 'var(--item-card-bg)', border: '1px solid var(--item-card-border)' }}>
                <div className="flex flex-wrap justify-between items-center gap-3 mb-5">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-xs font-bold text-theme-muted">Item {i + 1}</span>
                    <select value="" onChange={e => { if (e.target.value) selectProduct(i, e.target.value); }}
                      className="input-dark text-xs py-1 px-2 w-auto max-w-[240px]">
                      <option value="">-- Select saved product --</option>
                      {products.map(p => (
                        <option key={p.id} value={p.id}>
                          {p.name}{p.pack ? ` (${p.pack})` : ''} - {'\u20B9'}{safeNum(p.rate).toFixed(2)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <span className="text-sm font-bold" style={{ color: 'var(--success-text)' }}>
                        {'\u20B9'}{safeNum(item.amount).toFixed(2)}
                      </span>
                      <span className="text-[11px] ml-2 text-theme-muted">
                        (+GST {'\u20B9'}{lineTax.toFixed(2)})
                      </span>
                    </div>
                    <button type="button" onClick={() => duplicateItem(i)} className="text-xs px-2 py-1 hover:opacity-70 rounded" style={{ color: 'var(--accent)' }} title="Duplicate item">
                      Copy
                    </button>
                    {invoice.items.length > 1 && (
                      <button type="button" onClick={() => removeItem(i)} style={{ color: 'var(--danger-text)' }} className="text-xs px-2 py-1 hover:opacity-70 rounded" title="Remove item">
                        Remove
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  <div>
                    <label className="text-xs text-theme-muted mb-1.5 block">Mfr</label>
                    <input type="text" value={item.mfr} onChange={e => updateItem(i, 'mfr', e.target.value)} className={`${inputSmall} w-full`} />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-xs text-theme-muted mb-1.5 block">Particulars</label>
                    <input type="text" value={item.particulars} onChange={e => updateItem(i, 'particulars', e.target.value)} className={`${inputSmall} w-full`} placeholder="Item / Medicine / Product description" />
                  </div>
                  <div>
                    <label className="text-xs text-theme-muted mb-1.5 block">HSN</label>
                    <input type="text" value={item.hsn} onChange={e => updateItem(i, 'hsn', e.target.value)} className={`${inputSmall} w-full`} />
                  </div>
                  <div>
                    <label className="text-xs text-theme-muted mb-1.5 block">Pack</label>
                    <input type="text" value={item.pack} onChange={e => updateItem(i, 'pack', e.target.value)} className={`${inputSmall} w-full`} />
                  </div>
                  <div>
                    <label className="text-xs text-theme-muted mb-1.5 block">Qty</label>
                    <input type="number" min="0" value={item.qty} onChange={e => updateItem(i, 'qty', e.target.value)} className={`${inputSmall} w-full`} />
                  </div>
                  <div>
                    <label className="text-xs text-theme-muted mb-1.5 block">Free</label>
                    <input type="number" min="0" value={item.free} onChange={e => updateItem(i, 'free', e.target.value)} className={`${inputSmall} w-full`} />
                  </div>
                  <div>
                    <label className="text-xs text-theme-muted mb-1.5 block">Batch No</label>
                    <input type="text" value={item.batchNo} onChange={e => updateItem(i, 'batchNo', e.target.value)} className={`${inputSmall} w-full`} />
                  </div>
                  <div>
                    <label className="text-xs text-theme-muted mb-1.5 block">Exp</label>
                    <input type="text" value={item.exp} onChange={e => updateItem(i, 'exp', e.target.value)} className={`${inputSmall} w-full`} placeholder="MM/YY" />
                  </div>
                  <div>
                    <label className="text-xs text-theme-muted mb-1.5 block">MRP</label>
                    <input type="number" step="0.01" min="0" value={item.mrp} onChange={e => updateItem(i, 'mrp', e.target.value)} className={`${inputSmall} w-full`} />
                  </div>
                  <div>
                    <label className="text-xs text-theme-muted mb-1.5 block">Rate</label>
                    <input type="number" step="0.01" min="0" value={item.rate} onChange={e => updateItem(i, 'rate', e.target.value)} className={`${inputSmall} w-full`} />
                  </div>
                  <div>
                    <label className="text-xs text-theme-muted mb-1.5 block">Disc%</label>
                    <input type="number" step="0.01" min="0" max="100" value={item.discount} onChange={e => updateItem(i, 'discount', e.target.value)} className={`${inputSmall} w-full`} />
                  </div>
                  <div>
                    <label className="text-xs text-theme-muted mb-1.5 block">GST%</label>
                    <select value={lineGst} onChange={e => updateItem(i, 'gstPercent', parseFloat(e.target.value))} className={`${inputSmall} w-full`}>
                      <option value={0}>0% (Exempt)</option>
                      <option value={5}>5%</option>
                      <option value={12}>12%</option>
                      <option value={18}>18%</option>
                      <option value={28}>28%</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-theme-muted mb-1.5 block">GST Mode</label>
                    <select value={item.gstMode || 'exclude'} onChange={e => updateItem(i, 'gstMode', e.target.value)} className={`${inputSmall} w-full`}>
                      <option value="exclude">Exclude (Base Rate)</option>
                      <option value="include">Include (MRP/Tax Incl.)</option>
                    </select>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Totals */}
      <div className="glass-card p-6 sm:p-8 mb-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8">
          <div className="space-y-4">
            <div className="flex justify-between text-sm"><span className="text-theme-muted">Taxable Total:</span><span className="font-semibold text-theme-primary">{'\u20B9'}{subTotal.toFixed(2)}</span></div>
            <div className="flex justify-between text-sm"><span className="text-theme-muted">Discount Saved:</span><span className="font-semibold text-theme-primary">{'\u20B9'}{totalDiscount.toFixed(2)}</span></div>
          </div>
          <div className="space-y-4">
            <div className="flex justify-between text-sm"><span className="text-theme-muted">CGST:</span><span className="font-semibold text-theme-primary">{'\u20B9'}{cgstAmount.toFixed(2)}</span></div>
            <div className="flex justify-between text-sm"><span className="text-theme-muted">SGST:</span><span className="font-semibold text-theme-primary">{'\u20B9'}{sgstAmount.toFixed(2)}</span></div>
          </div>
          <div className="space-y-4">
            <div className="flex justify-between text-sm"><span className="text-theme-muted">IGST:</span><span className="font-semibold text-theme-primary">{'\u20B9'}{igstAmount.toFixed(2)}</span></div>
            <div className="flex justify-between text-sm"><span className="text-theme-muted">Freight:</span><span className="font-semibold text-theme-primary">{'\u20B9'}{freight.toFixed(2)}</span></div>
          </div>
          <div className="space-y-4">
            <div className="flex justify-between text-sm"><span className="text-theme-muted">Round Off:</span><span className="font-semibold text-theme-primary">{'\u20B9'}{roundOff.toFixed(2)}</span></div>
            <div className="flex justify-between text-lg pt-4" style={{ borderTop: '1px solid var(--border-color)' }}>
              <span className="font-bold text-theme-primary">GRAND TOTAL:</span>
              <span className="font-bold" style={{ color: 'var(--success-text)' }}>{'\u20B9'}{grandTotal.toFixed(2)}</span>
            </div>
            {paymentStatus !== 'Paid' && (
              <div className="flex justify-between text-xs">
                <span className="text-theme-muted">Balance Due:</span>
                <span className="font-bold" style={{ color: 'var(--danger-text)' }}>{'\u20B9'}{balanceDue.toFixed(2)}</span>
              </div>
            )}
          </div>
        </div>
        <p className="text-xs mt-4 italic text-theme-muted">{numberToWords(grandTotal)}</p>
      </div>

      {/* Terms */}
      <div className="glass-card p-6 sm:p-8 mb-8">
        <label className="label-dark">Terms & Conditions</label>
        <textarea value={invoice.terms}
          onChange={e => setInvoice(prev => ({ ...prev, terms: e.target.value }))}
          rows={4} className="input-dark mt-2" />
      </div>

      {/* PDF Preview */}
      {pdfPreviewUrl && (
        <div className="glass-card p-6 sm:p-8 mb-8">
          <div className="flex justify-between items-center mb-5">
            <h2 className="text-sm font-bold text-gradient">PDF Preview</h2>
            <button type="button" onClick={() => { URL.revokeObjectURL(pdfPreviewUrl); setPdfPreviewUrl(null); }}
              style={{ color: 'var(--danger-text)' }} className="text-sm hover:opacity-70">Close Preview</button>
          </div>
          <iframe src={pdfPreviewUrl} className="w-full rounded-xl" style={{ height: '80vh', border: '1px solid var(--border-color)' }} title="Invoice PDF Preview" />
        </div>
      )}
    </div>
  );
}
