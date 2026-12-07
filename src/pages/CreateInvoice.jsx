import { useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { db } from '../firebase'
import { collection, addDoc, getDocs, doc, getDoc, query, orderBy, limit, serverTimestamp } from 'firebase/firestore'
import InvoiceForm, { emptyItem, defaultTerms } from '../components/InvoiceForm'
import { calculateItemLine, safeGstPercent, safeNum, todayDisplayDate } from '../utils/gstUtils'
import toast from 'react-hot-toast'

export default function CreateInvoice() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const duplicateId = searchParams.get('duplicate');

  const [company, setCompany] = useState({});
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [saving, setSaving] = useState(false);

  const [invoice, setInvoice] = useState({
    invoiceNo: '',
    date: todayDisplayDate(),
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
    terms: defaultTerms
  });

  useEffect(() => {
    loadInitialData();
  }, [duplicateId]);

  async function loadInitialData() {
    const [compRes, custRes, prodRes, nextNo] = await Promise.allSettled([
      getDoc(doc(db, 'companies', 'default')),
      getDocs(collection(db, 'customers')),
      getDocs(collection(db, 'products')),
      fetchNextInvoiceNo(),
    ]);

    let compData = {};
    if (compRes.status === 'fulfilled' && compRes.value.exists()) {
      compData = compRes.value.data();
      setCompany(compData);
    }
    if (custRes.status === 'fulfilled') {
      setCustomers(custRes.value.docs.map(d => ({ id: d.id, ...d.data() })));
    }
    if (prodRes.status === 'fulfilled') {
      setProducts(prodRes.value.docs.map(d => ({ id: d.id, ...d.data() })));
    }

    const invoiceNo = nextNo.status === 'fulfilled' ? nextNo.value : 1;

    if (duplicateId) {
      try {
        const dupSnap = await getDoc(doc(db, 'invoices', duplicateId));
        if (dupSnap.exists()) {
          const src = dupSnap.data();
          const clonedItems = (src.items && src.items.length > 0)
            ? src.items.map(item => {
                const next = {
                  ...emptyItem,
                  ...item,
                  qty: safeNum(item.qty, 1),
                  free: safeNum(item.free, 0),
                  mrp: safeNum(item.mrp, 0),
                  rate: safeNum(item.rate, 0),
                  discount: safeNum(item.discount, 0),
                  gstPercent: safeGstPercent(item.gstPercent, 18),
                  gstMode: item.gstMode || 'exclude',
                };
                next.amount = calculateItemLine(next).amount;
                return next;
              })
            : [{ ...emptyItem }];

          setInvoice({
            invoiceNo,
            date: todayDisplayDate(),
            dueDate: '',
            billType: src.billType || 'CREDIT BILL',
            supplyType: src.supplyType || (src.igstAmount > 0 && !src.cgstAmount ? 'inter' : 'intra'),
            placeOfSupply: src.placeOfSupply || '',
            paymentStatus: src.billType === 'CASH BILL' ? 'Paid' : 'Unpaid',
            paidAmount: 0,
            customer: src.customer || { name: '', address: '', city: '', pincode: '', gstin: '', phone: '', dlNo: '' },
            transport: src.transport || { name: '', lrNo: '', lrDate: '', noOfCs: '', phone: '' },
            repName: src.repName || '',
            items: clonedItems,
            freight: safeNum(src.freight, 0),
            terms: src.terms || compData.defaultTerms || defaultTerms,
          });
          toast.success(`Duplicated from Invoice #${src.invoiceNo}`);
          return;
        }
      } catch {
        // Fallback to fresh invoice
      }
    }

    setInvoice(prev => ({
      ...prev,
      invoiceNo,
      terms: compData.defaultTerms || prev.terms,
    }));
  }

  async function fetchNextInvoiceNo() {
    try {
      const q = query(collection(db, 'invoices'), orderBy('invoiceNo', 'desc'), limit(1));
      const snap = await getDocs(q);
      const lastNo = snap.empty ? 0 : (snap.docs[0].data().invoiceNo || 0);
      return lastNo + 1;
    } catch {
      return 1;
    }
  }

  async function handleSave(data) {
    setSaving(true);
    const payload = {
      ...data,
      invoicePrefix: company.invoicePrefix || '',
      createdAt: serverTimestamp()
    };

    try {
      const timeout = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Save timed out. Please check your Firebase Firestore database is created and rules allow writes.')), 10000)
      );
      const docRef = await Promise.race([addDoc(collection(db, 'invoices'), payload), timeout]);
      toast.success('Invoice saved!');
      navigate(`/invoice/${docRef.id}`);
    } catch (e) {
      toast.error('Failed to save: ' + e.message);
    }
    setSaving(false);
  }

  return (
    <InvoiceForm
      title={duplicateId ? 'Duplicate Invoice' : 'Create Invoice'}
      submitLabel="Save Invoice"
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
