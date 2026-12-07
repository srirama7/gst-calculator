// Indian GST State Codes (first 2 digits of GSTIN)
export const GST_STATE_CODES = {
  '01': 'Jammu & Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '25': 'Daman & Diu',
  '26': 'Dadra & Nagar Haveli',
  '27': 'Maharashtra',
  '28': 'Andhra Pradesh (Old)',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman & Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh',
  '38': 'Ladakh',
  '97': 'Other Territory',
};

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export function normalizeGSTIN(gstin) {
  return (gstin || '').trim().toUpperCase();
}

export function isValidGSTIN(gstin) {
  const clean = normalizeGSTIN(gstin);
  if (!clean) return true; // optional field
  return GSTIN_REGEX.test(clean);
}

export function getStateFromGSTIN(gstin) {
  const clean = normalizeGSTIN(gstin);
  if (clean.length < 2) return '';
  const code = clean.slice(0, 2);
  return GST_STATE_CODES[code] || '';
}

export function detectSupplyType(companyGstin, customerGstin) {
  const compCode = normalizeGSTIN(companyGstin).slice(0, 2);
  const custCode = normalizeGSTIN(customerGstin).slice(0, 2);
  if (compCode.length === 2 && custCode.length === 2 && GST_STATE_CODES[compCode] && GST_STATE_CODES[custCode]) {
    return compCode === custCode ? 'intra' : 'inter';
  }
  return 'intra';
}

export function safeNum(val, fallback = 0) {
  if (val === '' || val === null || val === undefined) return fallback;
  const n = parseFloat(val);
  return Number.isFinite(n) ? n : fallback;
}

export function safeGstPercent(val, fallback = 18) {
  if (val === '' || val === null || val === undefined) return fallback;
  const n = parseFloat(val);
  return Number.isFinite(n) ? n : fallback;
}

export function calculateItemLine(item) {
  const qty = safeNum(item.qty);
  const rate = safeNum(item.rate);
  const disc = safeNum(item.discount);
  const gstPercent = safeGstPercent(item.gstPercent, 0);
  const gstMode = item.gstMode || 'exclude';

  const baseRate = gstMode === 'include' ? rate / (1 + gstPercent / 100) : rate;
  const gross = qty * baseRate;
  const discountAmt = (gross * disc) / 100;
  const amount = gross - discountAmt;

  return {
    baseRate,
    gross,
    discountAmt,
    amount,
  };
}

export function calculateInvoiceTotals(items = [], freightVal = 0, supplyType = 'intra') {
  let subTotal = 0;
  let totalDiscount = 0;
  let totalGst = 0;

  items.forEach(item => {
    const line = calculateItemLine(item);
    const gstPercent = safeGstPercent(item.gstPercent, 0);
    subTotal += line.amount;
    totalDiscount += line.discountAmt;
    totalGst += (line.amount * gstPercent) / 100;
  });

  const taxableAmount = subTotal;
  const isInter = supplyType === 'inter';
  const cgstAmount = isInter ? 0 : totalGst / 2;
  const sgstAmount = isInter ? 0 : totalGst / 2;
  const igstAmount = isInter ? totalGst : 0;
  const freight = safeNum(freightVal);
  const beforeRound = taxableAmount + cgstAmount + sgstAmount + igstAmount + freight;
  const grandTotal = Math.round(beforeRound);
  const roundOff = +(grandTotal - beforeRound).toFixed(2);

  return {
    subTotal,
    discount: totalDiscount,
    taxableAmount,
    cgstAmount,
    sgstAmount,
    igstAmount,
    freight,
    roundOff,
    grandTotal,
  };
}

export function todayDisplayDate() {
  const now = new Date();
  const d = String(now.getDate()).padStart(2, '0');
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const y = now.getFullYear();
  return `${d}/${m}/${y}`;
}

export function toInputDate(displayDate) {
  if (!displayDate) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(displayDate)) return displayDate;
  const parts = String(displayDate).trim().split(/[/-]/);
  if (parts.length !== 3) return '';
  const [d, m, y] = parts;
  if (y.length === 4) {
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  return '';
}

export function toDisplayDate(inputDate) {
  if (!inputDate) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(inputDate)) {
    const [y, m, d] = inputDate.split('-');
    return `${d}/${m}/${y}`;
  }
  return inputDate;
}

export function parseDisplayDate(displayDate) {
  if (!displayDate) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(displayDate)) return new Date(displayDate + 'T00:00:00');
  const parts = String(displayDate).trim().split(/[/-]/);
  if (parts.length !== 3) return null;
  const [d, m, y] = parts.map(Number);
  if (!d || !m || !y) return null;
  const dt = new Date(y, m - 1, d);
  return isNaN(dt.getTime()) ? null : dt;
}

export function formatINR(val) {
  const num = safeNum(val);
  return '\u20B9' + num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
