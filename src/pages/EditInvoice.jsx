import { useState, useEffect } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { db } from '../firebase'
import { collection, getDocs, doc, getDoc, updateDoc, serverTimestamp } from 'firebase/firestore'
import InvoiceForm, { emptyItem } from '../components/InvoiceForm'
import { calculateItemLine, safeGstPercent, safeNum } from '../utils/gstUtils'
import toast from 'react-hot-toast'

export default function EditInvoice() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [company, setCompany] = useState({});
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  const [invoice, setInvoice] = useState({
    invoiceNo: '',
    date: '',
    dueDate: '',
    billType: 'CREDIT BILL',
    supplyType: 'intra',
    placeOfSupply: '',
    paymentStatus: 'Unpaid',
    paidAmount: 0,
    customer: { name: '', address: '', city: '', pincode: '', gstin: '', phone: '', dlNo: '' },
    transport: { name: '', lrNo: '', lrDate: '', noOfCs: '', phone: '' },
    repName: '',
    items: [{ ...emptyItem }],
    freight: 0,
    terms: ''
  });

  useEffect(() => {
    loadAll();
  }, [id]);

  async function loadAll() {
    try {
      const [invSnap, compSnap, custSnap, prodSnap] = await Promise.all([
        getDoc(doc(db, 'invoices', id)),
        getDoc(doc(db, 'companies', 'default')),
        getDocs(collection(db, 'customers')),
        getDocs(collection(db, 'products'))
      ]);

      if (compSnap.exists()) setCompany(compSnap.data());
      setCustomers(custSnap.docs.map(d => ({ id: d.id, ...d.data() })));
      setProducts(prodSnap.docs.map(d => ({ id: d.id, ...d.data() })));

      if (invSnap.exists()) {
        const data = invSnap.data();
        const inferredSupply = data.supplyType || (safeNum(data.igstAmount) > 0 && safeNum(data.cgstAmount) === 0 ? 'inter' : 'intra');
        setInvoice({
          invoiceNo: data.invoiceNo || '',
          invoicePrefix: data.invoicePrefix || '',
          date: data.date || '',
          dueDate: data.dueDate || '',
          billType: data.billType || 'CREDIT BILL',
          supplyType: inferredSupply,
          placeOfSupply: data.placeOfSupply || '',
          paymentStatus: data.paymentStatus || (data.billType === 'CASH BILL' ? 'Paid' : 'Unpaid'),
          paidAmount: safeNum(data.paidAmount, 0),
          customer: data.customer || { name: '', address: '', city: '', pincode: '', gstin: '', phone: '', dlNo: '' },
          transport: data.transport || { name: '', lrNo: '', lrDate: '', noOfCs: '', phone: '' },
          repName: data.repName || '',
          items: (data.items && data.items.length > 0) ? data.items.map(item => {
            const next = {
              ...emptyItem,
              ...item,
              qty: safeNum(item.qty, 0),
              free: safeNum(item.free, 0),
              mrp: safeNum(item.mrp, 0),
              rate: safeNum(item.rate, 0),
              discount: safeNum(item.discount, 0),
              gstPercent: safeGstPercent(item.gstPercent, 18),
              gstMode: item.gstMode || 'exclude',
            };
            next.amount = item.amount != null ? safeNum(item.amount) : calculateItemLine(next).amount;
            return next;
          }) : [{ ...emptyItem }],
          freight: safeNum(data.freight, 0),
          terms: data.terms || ''
        });
      } else {
        toast.error('Invoice not found');
        navigate('/');
      }
    } catch (e) {
      toast.error('Failed to load invoice: ' + e.message);
    }
    setLoading(false);
  }

  async function handleSave(data) {
    setSaving(true);
    const payload = {
      ...data,
      updatedAt: serverTimestamp()
    };

    try {
      const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('Save timed out.')), 10000));
      await Promise.race([updateDoc(doc(db, 'invoices', id), payload), timeout]);
      toast.success('Invoice updated!');
      navigate(`/invoice/${id}`);
    } catch (e) {
      toast.error('Failed to update: ' + e.message);
    }
    setSaving(false);
  }

  if (loading) return <div className="text-center py-10 text-theme-muted">Loading...</div>;

  return (
    <InvoiceForm
      title={`Edit Invoice #${invoice.invoiceNo}`}
      submitLabel="Update Invoice"
      headerExtra={
        <Link to={`/invoice/${id}`} style={{ color: 'var(--accent)' }} className="text-sm hover:opacity-70 inline-block mb-1">
          &larr; Back to Invoice
        </Link>
      }
      invoice={invoice}
      setInvoice={setInvoice}
      company={company}
      customers={customers}
      products={products}
      saving={saving}
      onSubmit={handleSave}
    />
  );
}
