import { useState, useRef, useEffect } from 'react'
import toast from 'react-hot-toast'

const MODES = ['Scientific', 'GST', 'Margin', 'Tax'];

export default function CalculatorWidget() {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState('Scientific');
  const [display, setDisplay] = useState('0');
  const [expression, setExpression] = useState('');
  const [memory, setMemory] = useState(0);
  const [isNewNumber, setIsNewNumber] = useState(true);
  const [angleMode, setAngleMode] = useState('DEG');

  // GST mode state
  const [gstAmount, setGstAmount] = useState('');
  const [gstRate, setGstRate] = useState(18);
  const [gstType, setGstType] = useState('exclusive');

  // Margin mode state
  const [costPrice, setCostPrice] = useState('');
  const [sellPrice, setSellPrice] = useState('');

  // Tax mode state
  const [taxIncome, setTaxIncome] = useState('');
  const [taxRegime, setTaxRegime] = useState('new26');
  const [salaried, setSalaried] = useState(true);

  function toRad(val) {
    return angleMode === 'DEG' ? (val * Math.PI / 180) : (angleMode === 'GRAD' ? (val * Math.PI / 200) : val);
  }

  function fromRad(val) {
    return angleMode === 'DEG' ? (val * 180 / Math.PI) : (angleMode === 'GRAD' ? (val * 200 / Math.PI) : val);
  }

  function inputDigit(d) {
    if (isNewNumber || display === 'Error') {
      setDisplay(d === '.' ? '0.' : d);
      setIsNewNumber(false);
    } else {
      if (d === '.' && display.includes('.')) return;
      setDisplay(display + d);
    }
  }

  function inputOperator(op) {
    const safeDisp = display === 'Error' ? '0' : display;
    if (expression && !isNewNumber) {
      setExpression(expression + safeDisp + ' ' + op + ' ');
    } else if (expression && isNewNumber) {
      setExpression(expression.slice(0, -3) + ' ' + op + ' ');
    } else {
      setExpression(safeDisp + ' ' + op + ' ');
    }
    setIsNewNumber(true);
  }

  function calculate() {
    try {
      const safeDisp = display === 'Error' ? '0' : display;
      const fullExpr = expression + safeDisp;
      const sanitized = fullExpr
        .replace(/\u00d7/g, '*')
        .replace(/\u00f7/g, '/')
        .replace(/\^/g, '**');
      if (!/^[0-9+\-*/().\s*eE]+$/.test(sanitized)) {
        throw new Error('Invalid');
      }
      const result = Function('"use strict"; return (' + sanitized + ')')();
      if (!Number.isFinite(result)) throw new Error('Invalid');
      setDisplay(String(parseFloat(result.toPrecision(12))));
      setExpression('');
      setIsNewNumber(true);
    } catch {
      setDisplay('Error');
      setExpression('');
      setIsNewNumber(true);
    }
  }

  function clear() {
    setDisplay('0');
    setExpression('');
    setIsNewNumber(true);
  }

  function backspace() {
    if (display === 'Error') {
      clear();
      return;
    }
    if (display.length > 1) {
      setDisplay(display.slice(0, -1));
    } else {
      setDisplay('0');
      setIsNewNumber(true);
    }
  }

  function sciFunction(fn) {
    const val = parseFloat(display);
    if (isNaN(val) && fn !== 'pi' && fn !== 'e') {
      setDisplay('Error');
      setIsNewNumber(true);
      return;
    }
    let result;
    try {
      switch (fn) {
        case 'sin': result = Math.sin(toRad(val)); break;
        case 'cos': result = Math.cos(toRad(val)); break;
        case 'tan': result = Math.tan(toRad(val)); break;
        case 'asin': result = fromRad(Math.asin(val)); break;
        case 'acos': result = fromRad(Math.acos(val)); break;
        case 'atan': result = fromRad(Math.atan(val)); break;
        case 'log': result = Math.log10(val); break;
        case 'ln': result = Math.log(val); break;
        case 'sqrt': result = Math.sqrt(val); break;
        case 'cbrt': result = Math.cbrt(val); break;
        case 'x2': result = val * val; break;
        case 'x3': result = val * val * val; break;
        case '1/x': result = 1 / val; break;
        case 'abs': result = Math.abs(val); break;
        case 'fact': result = factorial(val); break;
        case 'exp': result = Math.exp(val); break;
        case '10x': result = Math.pow(10, val); break;
        case 'pi': result = Math.PI; break;
        case 'e': result = Math.E; break;
        case '%': result = val / 100; break;
        case '+/-': result = -val; break;
        default: result = val;
      }
      if (!Number.isFinite(result)) throw new Error('NaN');
      setDisplay(String(parseFloat(result.toPrecision(12))));
      setIsNewNumber(true);
    } catch {
      setDisplay('Error');
      setIsNewNumber(true);
    }
  }

  function factorial(n) {
    if (n < 0) return NaN;
    if (n === 0 || n === 1) return 1;
    if (n > 170) return Infinity;
    let r = 1;
    for (let i = 2; i <= Math.floor(n); i++) r *= i;
    return r;
  }

  function memoryOp(op) {
    const val = parseFloat(display) || 0;
    switch (op) {
      case 'MC': setMemory(0); break;
      case 'MR': setDisplay(String(memory)); setIsNewNumber(true); break;
      case 'M+': setMemory(memory + val); break;
      case 'M-': setMemory(memory - val); break;
    }
  }

  async function copyVal(text) {
    try {
      await navigator.clipboard.writeText(String(text));
      toast.success('Copied: ' + text);
    } catch {
      // ignore
    }
  }

  function calcGST() {
    const amt = parseFloat(gstAmount) || 0;
    const rate = parseFloat(gstRate) || 0;
    if (gstType === 'exclusive') {
      const gst = amt * rate / 100;
      return { base: amt, gst, cgst: gst / 2, sgst: gst / 2, igst: gst, total: amt + gst };
    }
    const base = amt / (1 + rate / 100);
    const gst = amt - base;
    return { base, gst, cgst: gst / 2, sgst: gst / 2, igst: gst, total: amt };
  }

  function calcMargin() {
    const cost = parseFloat(costPrice) || 0;
    const sell = parseFloat(sellPrice) || 0;
    const profit = sell - cost;
    const marginPct = sell > 0 ? (profit / sell) * 100 : 0;
    const markupPct = cost > 0 ? (profit / cost) * 100 : 0;
    return { profit, marginPct, markupPct };
  }

  function computeSlabs(income, slabs) {
    let tax = 0;
    let remaining = income;
    let prev = 0;
    for (const slab of slabs) {
      const taxable = Math.min(remaining, slab.limit - prev);
      if (taxable <= 0) break;
      tax += taxable * slab.rate / 100;
      remaining -= taxable;
      prev = slab.limit;
    }
    return tax;
  }

  function calcTax() {
    const grossIncome = parseFloat(taxIncome) || 0;
    const stdDed = salaried ? (taxRegime === 'old' ? 50000 : 75000) : 0;
    const taxableIncome = Math.max(0, grossIncome - stdDed);
    let tax = 0;

    if (taxRegime === 'new26') {
      // FY 2025-26 / 2026-27 New Regime
      const slabs = [
        { limit: 400000, rate: 0 },
        { limit: 800000, rate: 5 },
        { limit: 1200000, rate: 10 },
        { limit: 1600000, rate: 15 },
        { limit: 2000000, rate: 20 },
        { limit: 2400000, rate: 25 },
        { limit: Infinity, rate: 30 },
      ];
      tax = computeSlabs(taxableIncome, slabs);
      if (taxableIncome <= 1200000) tax = 0;
    } else if (taxRegime === 'new25') {
      const slabs = [
        { limit: 300000, rate: 0 },
        { limit: 700000, rate: 5 },
        { limit: 1000000, rate: 10 },
        { limit: 1200000, rate: 15 },
        { limit: 1500000, rate: 20 },
        { limit: Infinity, rate: 30 },
      ];
      tax = computeSlabs(taxableIncome, slabs);
      if (taxableIncome <= 700000) tax = 0;
    } else {
      const slabs = [
        { limit: 250000, rate: 0 },
        { limit: 500000, rate: 5 },
        { limit: 1000000, rate: 20 },
        { limit: Infinity, rate: 30 },
      ];
      tax = computeSlabs(taxableIncome, slabs);
      if (taxableIncome <= 500000) tax = 0;
    }

    const cess = tax * 0.04;
    const total = tax + cess;
    return {
      taxableIncome,
      tax,
      cess,
      total,
      effective: grossIncome > 0 ? (total / grossIncome) * 100 : 0
    };
  }

  const btnBase = 'flex items-center justify-center rounded-lg font-semibold transition-all duration-200 active:scale-95 select-none';

  function renderScientific() {
    const sciBtns = [
      ['sin', 'cos', 'tan', 'pi'],
      ['asin', 'acos', 'atan', 'e'],
      ['log', 'ln', 'sqrt', 'cbrt'],
      ['x2', 'x3', '1/x', 'fact'],
      ['exp', '10x', '%', '+/-'],
    ];
    const sciBtnLabels = {
      sin: 'sin', cos: 'cos', tan: 'tan', pi: '\u03C0',
      asin: 'sin\u207B\u00B9', acos: 'cos\u207B\u00B9', atan: 'tan\u207B\u00B9', e: 'e',
      log: 'log', ln: 'ln', sqrt: '\u221A', cbrt: '\u221B',
      x2: 'x\u00B2', x3: 'x\u00B3', '1/x': '1/x', fact: 'n!',
      exp: 'e\u02E3', '10x': '10\u02E3', '%': '%', '+/-': '\u00B1',
    };

    return (
      <div>
        <div
          onClick={() => copyVal(display)}
          title="Click to copy result"
          className="rounded-xl p-3 mb-3 cursor-pointer"
          style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)' }}
        >
          <div className="text-xs text-right" style={{ color: 'var(--text-muted)', minHeight: '16px' }}>{expression || '\u00A0'}</div>
          <div className="text-right text-2xl font-mono font-bold truncate" style={{ color: 'var(--text-primary)' }}>{display}</div>
        </div>

        <div className="flex gap-1 mb-2">
          <button type="button" onClick={() => setAngleMode(a => a === 'DEG' ? 'RAD' : a === 'RAD' ? 'GRAD' : 'DEG')}
            className={`${btnBase} text-[10px] py-1 px-2`} style={{ background: 'var(--bg-input)', color: 'var(--accent)', border: '1px solid var(--border-color)' }}>
            {angleMode}
          </button>
          {['MC', 'MR', 'M+', 'M-'].map(m => (
            <button type="button" key={m} onClick={() => memoryOp(m)}
              className={`${btnBase} text-[10px] py-1 px-2 flex-1`} style={{ background: 'var(--bg-input)', color: 'var(--text-muted)', border: '1px solid var(--border-color)' }}>
              {m}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-4 gap-1 mb-2">
          {sciBtns.flat().map(fn => (
            <button type="button" key={fn} onClick={() => sciFunction(fn)}
              className={`${btnBase} text-[11px] py-2`} style={{ background: 'var(--bg-input)', color: 'var(--accent)', border: '1px solid var(--border-color)' }}>
              {sciBtnLabels[fn]}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-4 gap-1">
          <button type="button" onClick={clear} className={`${btnBase} py-2.5 text-sm`} style={{ background: 'rgba(255,107,107,0.2)', color: 'var(--danger-text)', border: '1px solid rgba(255,107,107,0.3)' }}>AC</button>
          <button type="button" onClick={backspace} className={`${btnBase} py-2.5 text-sm`} style={{ background: 'var(--bg-input)', color: 'var(--text-primary)', border: '1px solid var(--border-color)' }}>DEL</button>
          <button type="button" onClick={() => inputOperator('^')} className={`${btnBase} py-2.5 text-sm`} style={{ background: 'var(--bg-input)', color: 'var(--accent)', border: '1px solid var(--border-color)' }}>x^y</button>
          <button type="button" onClick={() => inputOperator('\u00f7')} className={`${btnBase} py-2.5 text-lg`} style={{ background: 'linear-gradient(135deg, #00ffcc, #00ccff)', color: '#0a0e27' }}>{'\u00f7'}</button>

          {['7', '8', '9'].map(d => <button type="button" key={d} onClick={() => inputDigit(d)} className={`${btnBase} py-2.5 text-base`} style={{ background: 'var(--bg-input)', color: 'var(--text-primary)', border: '1px solid var(--border-color)' }}>{d}</button>)}
          <button type="button" onClick={() => inputOperator('\u00d7')} className={`${btnBase} py-2.5 text-lg`} style={{ background: 'linear-gradient(135deg, #00ffcc, #00ccff)', color: '#0a0e27' }}>{'\u00d7'}</button>

          {['4', '5', '6'].map(d => <button type="button" key={d} onClick={() => inputDigit(d)} className={`${btnBase} py-2.5 text-base`} style={{ background: 'var(--bg-input)', color: 'var(--text-primary)', border: '1px solid var(--border-color)' }}>{d}</button>)}
          <button type="button" onClick={() => inputOperator('-')} className={`${btnBase} py-2.5 text-lg`} style={{ background: 'linear-gradient(135deg, #00ffcc, #00ccff)', color: '#0a0e27' }}>-</button>

          {['1', '2', '3'].map(d => <button type="button" key={d} onClick={() => inputDigit(d)} className={`${btnBase} py-2.5 text-base`} style={{ background: 'var(--bg-input)', color: 'var(--text-primary)', border: '1px solid var(--border-color)' }}>{d}</button>)}
          <button type="button" onClick={() => inputOperator('+')} className={`${btnBase} py-2.5 text-lg`} style={{ background: 'linear-gradient(135deg, #00ffcc, #00ccff)', color: '#0a0e27' }}>+</button>

          <button type="button" onClick={() => inputDigit('0')} className={`${btnBase} py-2.5 text-base col-span-2`} style={{ background: 'var(--bg-input)', color: 'var(--text-primary)', border: '1px solid var(--border-color)' }}>0</button>
          <button type="button" onClick={() => inputDigit('.')} className={`${btnBase} py-2.5 text-base`} style={{ background: 'var(--bg-input)', color: 'var(--text-primary)', border: '1px solid var(--border-color)' }}>.</button>
          <button type="button" onClick={calculate} className={`${btnBase} py-2.5 text-lg`} style={{ background: 'linear-gradient(135deg, #ff6b6b, #ff8e53)', color: 'white' }}>=</button>
        </div>
      </div>
    );
  }

  function renderGST() {
    const result = calcGST();
    return (
      <div className="space-y-4">
        <div>
          <label className="text-xs font-medium block mb-1" style={{ color: 'var(--text-muted)' }}>Amount ({'\u20B9'})</label>
          <input type="number" value={gstAmount} onChange={e => setGstAmount(e.target.value)}
            placeholder="Enter amount" className="w-full px-3 py-2 rounded-lg text-sm"
            style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', color: 'var(--text-primary)' }} />
        </div>
        <div>
          <label className="text-xs font-medium block mb-1" style={{ color: 'var(--text-muted)' }}>GST Rate</label>
          <div className="grid grid-cols-5 gap-1">
            {[0, 5, 12, 18, 28].map(r => (
              <button type="button" key={r} onClick={() => setGstRate(r)}
                className={`${btnBase} text-xs py-2`}
                style={{ background: gstRate === r ? 'linear-gradient(135deg, #00ffcc, #00ccff)' : 'var(--bg-input)', color: gstRate === r ? '#0a0e27' : 'var(--text-primary)', border: '1px solid var(--border-color)', fontWeight: gstRate === r ? 700 : 400 }}>
                {r}%
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="text-xs font-medium block mb-1" style={{ color: 'var(--text-muted)' }}>Type</label>
          <div className="grid grid-cols-2 gap-1">
            {['exclusive', 'inclusive'].map(t => (
              <button type="button" key={t} onClick={() => setGstType(t)}
                className={`${btnBase} text-xs py-2 capitalize`}
                style={{ background: gstType === t ? 'linear-gradient(135deg, #00ffcc, #00ccff)' : 'var(--bg-input)', color: gstType === t ? '#0a0e27' : 'var(--text-primary)', border: '1px solid var(--border-color)', fontWeight: gstType === t ? 700 : 400 }}>
                GST {t}
              </button>
            ))}
          </div>
        </div>

        {gstAmount && (
          <div className="rounded-xl p-4 space-y-2" style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)' }}>
            <div className="flex justify-between text-sm"><span style={{ color: 'var(--text-muted)' }}>Base Amount:</span><span style={{ color: 'var(--text-primary)' }}>{'\u20B9'}{result.base.toFixed(2)}</span></div>
            <div className="flex justify-between text-sm"><span style={{ color: 'var(--text-muted)' }}>CGST ({gstRate / 2}%):</span><span style={{ color: 'var(--text-primary)' }}>{'\u20B9'}{result.cgst.toFixed(2)}</span></div>
            <div className="flex justify-between text-sm"><span style={{ color: 'var(--text-muted)' }}>SGST ({gstRate / 2}%):</span><span style={{ color: 'var(--text-primary)' }}>{'\u20B9'}{result.sgst.toFixed(2)}</span></div>
            <div className="flex justify-between text-sm"><span style={{ color: 'var(--text-muted)' }}>IGST ({gstRate}%):</span><span style={{ color: 'var(--text-primary)' }}>{'\u20B9'}{result.igst.toFixed(2)}</span></div>
            <div className="flex justify-between text-sm"><span style={{ color: 'var(--text-muted)' }}>Total GST:</span><span style={{ color: 'var(--accent)' }}>{'\u20B9'}{result.gst.toFixed(2)}</span></div>
            <div className="flex justify-between items-center text-sm font-bold pt-2" style={{ borderTop: '1px solid var(--border-color)' }}>
              <span style={{ color: 'var(--text-primary)' }}>Total:</span>
              <button type="button" onClick={() => copyVal(result.total.toFixed(2))} style={{ color: 'var(--success-text)' }} title="Copy total">
                {'\u20B9'}{result.total.toFixed(2)}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  function renderMargin() {
    const result = calcMargin();
    return (
      <div className="space-y-4">
        <div>
          <label className="text-xs font-medium block mb-1" style={{ color: 'var(--text-muted)' }}>Cost / Purchase Price ({'\u20B9'})</label>
          <input type="number" value={costPrice} onChange={e => setCostPrice(e.target.value)}
            placeholder="Enter cost price" className="w-full px-3 py-2 rounded-lg text-sm"
            style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', color: 'var(--text-primary)' }} />
        </div>
        <div>
          <label className="text-xs font-medium block mb-1" style={{ color: 'var(--text-muted)' }}>Selling Price ({'\u20B9'})</label>
          <input type="number" value={sellPrice} onChange={e => setSellPrice(e.target.value)}
            placeholder="Enter selling price" className="w-full px-3 py-2 rounded-lg text-sm"
            style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', color: 'var(--text-primary)' }} />
        </div>
        {(costPrice || sellPrice) && (
          <div className="rounded-xl p-4 space-y-2" style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)' }}>
            <div className="flex justify-between text-sm">
              <span style={{ color: 'var(--text-muted)' }}>Net Profit:</span>
              <span style={{ color: result.profit >= 0 ? 'var(--success-text)' : 'var(--danger-text)', fontWeight: 700 }}>
                {'\u20B9'}{result.profit.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span style={{ color: 'var(--text-muted)' }}>Profit Margin:</span>
              <span style={{ color: 'var(--accent)', fontWeight: 700 }}>{result.marginPct.toFixed(2)}%</span>
            </div>
            <div className="flex justify-between text-sm">
              <span style={{ color: 'var(--text-muted)' }}>Markup on Cost:</span>
              <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{result.markupPct.toFixed(2)}%</span>
            </div>
          </div>
        )}
      </div>
    );
  }

  function renderTax() {
    const result = calcTax();
    return (
      <div className="space-y-3">
        <div>
          <label className="text-xs font-medium block mb-1" style={{ color: 'var(--text-muted)' }}>Annual Income ({'\u20B9'})</label>
          <input type="number" value={taxIncome} onChange={e => setTaxIncome(e.target.value)}
            placeholder="Enter annual income" className="w-full px-3 py-2 rounded-lg text-sm"
            style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', color: 'var(--text-primary)' }} />
        </div>
        <div>
          <label className="text-xs font-medium block mb-1" style={{ color: 'var(--text-muted)' }}>Tax Regime</label>
          <div className="grid grid-cols-3 gap-1">
            {[
              { key: 'new26', label: 'New 25-26' },
              { key: 'new25', label: 'New 24-25' },
              { key: 'old', label: 'Old' }
            ].map(r => (
              <button type="button" key={r.key} onClick={() => setTaxRegime(r.key)}
                className={`${btnBase} text-[11px] py-2`}
                style={{ background: taxRegime === r.key ? 'linear-gradient(135deg, #00ffcc, #00ccff)' : 'var(--bg-input)', color: taxRegime === r.key ? '#0a0e27' : 'var(--text-primary)', border: '1px solid var(--border-color)', fontWeight: taxRegime === r.key ? 700 : 400 }}>
                {r.label}
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
          <input type="checkbox" checked={salaried} onChange={e => setSalaried(e.target.checked)} />
          Salaried Std. Deduction ({taxRegime === 'old' ? '\u20B950,000' : '\u20B975,000'})
        </label>

        <div className="rounded-xl p-3" style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)' }}>
          <p className="text-xs font-bold mb-1.5" style={{ color: 'var(--accent)' }}>
            {taxRegime === 'new26' ? 'New Regime (FY 2025-26+)' : taxRegime === 'new25' ? 'New Regime (FY 2024-25)' : 'Old Regime'} Slabs
          </p>
          {taxRegime === 'new26' ? (
            <div className="text-[10px] space-y-0.5" style={{ color: 'var(--text-muted)' }}>
              <p>0-4L: Nil | 4-8L: 5% | 8-12L: 10%</p>
              <p>12-16L: 15% | 16-20L: 20% | 20-24L: 25%</p>
              <p>Above 24L: 30% (87A rebate up to 12L)</p>
            </div>
          ) : taxRegime === 'new25' ? (
            <div className="text-[10px] space-y-0.5" style={{ color: 'var(--text-muted)' }}>
              <p>0-3L: Nil | 3-7L: 5% | 7-10L: 10%</p>
              <p>10-12L: 15% | 12-15L: 20% | Above 15L: 30%</p>
            </div>
          ) : (
            <div className="text-[10px] space-y-0.5" style={{ color: 'var(--text-muted)' }}>
              <p>0-2.5L: Nil | 2.5-5L: 5%</p>
              <p>5-10L: 20% | Above 10L: 30%</p>
            </div>
          )}
        </div>

        {taxIncome && (
          <div className="rounded-xl p-4 space-y-2" style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)' }}>
            <div className="flex justify-between text-xs"><span style={{ color: 'var(--text-muted)' }}>Taxable Income:</span><span style={{ color: 'var(--text-primary)' }}>{'\u20B9'}{result.taxableIncome.toFixed(0)}</span></div>
            <div className="flex justify-between text-sm"><span style={{ color: 'var(--text-muted)' }}>Income Tax:</span><span style={{ color: 'var(--text-primary)' }}>{'\u20B9'}{result.tax.toFixed(2)}</span></div>
            <div className="flex justify-between text-sm"><span style={{ color: 'var(--text-muted)' }}>Cess (4%):</span><span style={{ color: 'var(--text-primary)' }}>{'\u20B9'}{result.cess.toFixed(2)}</span></div>
            <div className="flex justify-between text-sm font-bold pt-2" style={{ borderTop: '1px solid var(--border-color)' }}>
              <span style={{ color: 'var(--text-primary)' }}>Total Tax:</span>
              <span style={{ color: 'var(--danger-text)' }}>{'\u20B9'}{result.total.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-xs"><span style={{ color: 'var(--text-muted)' }}>Effective Rate:</span><span style={{ color: 'var(--accent)' }}>{result.effective.toFixed(2)}%</span></div>
          </div>
        )}
      </div>
    );
  }

  const panelRef = useRef(null);
  const fabRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    function handleClickOutside(e) {
      if (
        panelRef.current && !panelRef.current.contains(e.target) &&
        fabRef.current && !fabRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        ref={fabRef}
        onClick={() => setOpen(!open)}
        className="fixed z-[60] calc-fab-pos flex items-center justify-center rounded-full shadow-lg transition-all duration-300 hover:scale-110 active:scale-95"
        style={{
          width: '52px',
          height: '52px',
          background: 'linear-gradient(135deg, #00ffcc, #00ccff)',
          color: '#0a0e27',
          boxShadow: '0 4px 20px rgba(0,255,204,0.4)',
          fontSize: '22px',
        }}
        title="Open Calculator"
      >
        {'\u{1F5A9}'}
      </button>

      {open && (
        <div
          ref={panelRef}
          className="fixed z-[55] calc-panel-pos rounded-2xl overflow-hidden shadow-2xl flex flex-col"
          style={{
            width: 'min(350px, calc(100vw - 32px))',
            maxHeight: 'min(74vh, 540px)',
            background: 'var(--bg-nav)',
            border: '1px solid var(--border-color)',
            backdropFilter: 'blur(20px)',
          }}
        >
          <div className="flex items-center p-2 gap-1" style={{ borderBottom: '1px solid var(--border-color)' }}>
            {MODES.map(m => (
              <button type="button" key={m} onClick={() => setMode(m)}
                className={`${btnBase} text-xs py-1.5 px-2 flex-1`}
                style={{
                  background: mode === m ? 'linear-gradient(135deg, #00ffcc, #00ccff)' : 'transparent',
                  color: mode === m ? '#0a0e27' : 'var(--text-muted)',
                  fontWeight: mode === m ? 700 : 400,
                  borderRadius: '8px',
                }}>
                {m}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3" style={{ scrollbarWidth: 'thin' }}>
            {mode === 'Scientific' && renderScientific()}
            {mode === 'GST' && renderGST()}
            {mode === 'Margin' && renderMargin()}
            {mode === 'Tax' && renderTax()}
          </div>
        </div>
      )}
    </>
  );
}
