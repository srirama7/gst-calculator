import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { numberToWords } from './numberToWords.js';

function n(val) {
  const num = parseFloat(val);
  return Number.isFinite(num) ? num : 0;
}

function s(val) {
  return val != null ? String(val) : '';
}

export function generateInvoicePDF(invoice, company) {
  invoice = invoice || {};
  company = company || {};
  const customer = invoice.customer || {};
  const transport = invoice.transport || {};

  const PDFCtor = jsPDF.jsPDF || jsPDF;
  const doc = new PDFCtor('p', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 8;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  function drawPageBorder() {
    doc.setDrawColor(0);
    doc.setLineWidth(0.5);
    doc.rect(margin, margin, contentWidth, pageHeight - margin * 2);
  }

  drawPageBorder();

  // --- HEADER: Company Details ---
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text('TAX INVOICE', pageWidth / 2, y + 5, { align: 'center' });

  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(s(company.name) || 'YOUR COMPANY NAME', pageWidth / 2, y + 12, { align: 'center' });

  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.text(s(company.address), pageWidth / 2, y + 17, { align: 'center' });
  doc.text(
    `${s(company.city)}${company.pincode ? ' - ' + s(company.pincode) : ''}`,
    pageWidth / 2, y + 21, { align: 'center' }
  );
  doc.text(
    `Ph.: ${s(company.phone)}  E-mail: ${s(company.email)}`,
    pageWidth / 2, y + 25, { align: 'center' }
  );
  doc.text(
    `GSTINo.: ${s(company.gstin)}  D.L.No.: ${s(company.dlNo)}`,
    pageWidth / 2, y + 29, { align: 'center' }
  );

  y += 32;
  doc.setLineWidth(0.3);
  doc.line(margin, y, pageWidth - margin, y);

  // --- INVOICE INFO ROW ---
  y += 1;
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  const invLabel = invoice.invoicePrefix ? `${s(invoice.invoicePrefix)}${s(invoice.invoiceNo)}` : s(invoice.invoiceNo);
  doc.text(`INV. No.: ${invLabel}`, margin + 3, y + 5);
  doc.text(s(invoice.billType) || 'CREDIT BILL', pageWidth / 2, y + 5, { align: 'center' });
  doc.text(`Date: ${s(invoice.date)}`, pageWidth - margin - 3, y + 5, { align: 'right' });

  y += 8;
  doc.line(margin, y, pageWidth - margin, y);

  // --- CUSTOMER + TRANSPORT SECTION ---
  y += 1;
  const custX = margin + 3;
  const midX = pageWidth * 0.38;
  const transX = pageWidth * 0.72;
  const custColWidth = midX - 3 - custX - 2;
  const transValMaxWidth = pageWidth - margin - (transX + 22) - 2;

  doc.setFontSize(8);
  doc.setFont('helvetica', 'bolditalic');
  const nameLines = doc.splitTextToSize(s(customer.name), custColWidth);
  doc.text(nameLines, custX, y + 4);

  doc.setFont('helvetica', 'normal');
  const addrLines = doc.splitTextToSize(s(customer.address), custColWidth);
  let addrY = y + 4 + nameLines.length * 4;
  doc.text(addrLines, custX, addrY);
  addrY += addrLines.length * 3.5;
  doc.text(s(customer.city), custX, addrY);
  doc.text(s(customer.pincode), custX, addrY + 4);

  const custSectionHeight = Math.max(33, (addrY + 7) - y);

  doc.line(midX - 3, y, midX - 3, y + custSectionHeight);

  doc.text('D.L.No.:', midX, y + 4);
  doc.text(s(customer.dlNo), midX + 18, y + 4);
  doc.text(`GSTNo.: ${s(customer.gstin)}`, midX, y + 10);
  doc.text(`Phone  : ${s(customer.phone)}`, midX, y + 16);
  doc.text(`Rep Name: ${s(invoice.repName)}`, midX, y + 22);
  if (invoice.placeOfSupply) {
    doc.text(`Supply: ${s(invoice.placeOfSupply)}`, midX, y + 28);
  }

  doc.line(transX - 3, y, transX - 3, y + custSectionHeight);

  doc.text('Transport:', transX, y + 4);
  const tNameLines = doc.splitTextToSize(s(transport.name), transValMaxWidth);
  doc.text(tNameLines.slice(0, 2), transX + 20, y + 4);
  doc.text('L.R. No.', transX, y + 10);
  doc.text(s(transport.lrNo), transX + 20, y + 10);
  doc.text('L.R. Date', transX, y + 15);
  doc.text(s(transport.lrDate), transX + 20, y + 15);
  doc.text('No of C/s', transX, y + 20);
  doc.text(s(transport.noOfCs), transX + 20, y + 20);
  doc.text('Phone', transX, y + 25);
  doc.text(s(transport.phone), transX + 20, y + 25);

  y += custSectionHeight;
  doc.line(margin, y, pageWidth - margin, y);

  // --- ITEMS TABLE ---
  const items = invoice.items || [];
  const tableBody = items.map((item, i) => [
    i + 1,
    s(item.mfr),
    s(item.particulars),
    s(item.hsn),
    s(item.pack),
    n(item.qty) || '',
    n(item.free) || '',
    s(item.batchNo),
    s(item.exp),
    n(item.mrp) ? n(item.mrp).toFixed(2) : '',
    n(item.rate) ? n(item.rate).toFixed(2) : '',
    n(item.amount) ? n(item.amount).toFixed(2) : '',
    n(item.discount) ? n(item.discount).toFixed(2) : '',
    item.gstPercent !== '' && item.gstPercent != null ? n(item.gstPercent).toFixed(2) : ''
  ]);

  const bottomSectionHeight = 96;
  const tableTargetEndY = pageHeight - margin - bottomSectionHeight;

  doc.autoTable({
    startY: y,
    margin: { left: margin, right: margin, top: margin, bottom: margin + 4 },
    head: [['Sl', 'Mfr', 'Particulars', 'HSN', 'Pack', 'Qty', 'Free', 'Batch No', 'Exp', 'MRP', 'Rate', 'Amount', 'Disc', 'GST%']],
    body: tableBody,
    theme: 'grid',
    styles: {
      fontSize: 8,
      fontStyle: 'bold',
      cellPadding: 1.5,
      lineColor: [0, 0, 0],
      lineWidth: 0.3,
      textColor: [0, 0, 0],
      minCellHeight: 7
    },
    headStyles: {
      fillColor: [240, 240, 240],
      textColor: [0, 0, 0],
      fontStyle: 'bold',
      halign: 'center',
      lineColor: [0, 0, 0],
      lineWidth: 0.3,
      fontSize: 7.5
    },
    bodyStyles: {
      lineColor: [0, 0, 0],
      lineWidth: 0.3
    },
    columnStyles: {
      0: { cellWidth: 7, halign: 'center' },
      1: { cellWidth: 12 },
      2: { cellWidth: 36 },
      3: { cellWidth: 12, halign: 'center' },
      4: { cellWidth: 11, halign: 'center' },
      5: { cellWidth: 9, halign: 'center' },
      6: { cellWidth: 9, halign: 'center' },
      7: { cellWidth: 16, halign: 'center' },
      8: { cellWidth: 12, halign: 'center' },
      9: { cellWidth: 14, halign: 'right' },
      10: { cellWidth: 13, halign: 'right' },
      11: { cellWidth: 17, halign: 'right' },
      12: { cellWidth: 10, halign: 'right' },
      13: { cellWidth: 12, halign: 'right' }
    },
    didDrawCell: function (data) {
      if (data.section === 'body' && data.row.index < tableBody.length - 1) {
        doc.setDrawColor(255, 255, 255);
        doc.setLineWidth(0.4);
        doc.line(
          data.cell.x + 0.2,
          data.cell.y + data.cell.height,
          data.cell.x + data.cell.width - 0.2,
          data.cell.y + data.cell.height
        );
        doc.setDrawColor(0);
      }
    },
    didDrawPage: function () {
      drawPageBorder();
    }
  });

  const tableEndY = doc.lastAutoTable.finalY;

  if (tableEndY > tableTargetEndY) {
    // Overflow onto a new page for the tax summary & footer
    doc.addPage();
    drawPageBorder();
    y = margin + 4;
  } else if (tableEndY < tableTargetEndY) {
    doc.setDrawColor(0);
    doc.setLineWidth(0.3);
    doc.line(margin, tableEndY, margin, tableTargetEndY);
    doc.line(pageWidth - margin, tableEndY, pageWidth - margin, tableTargetEndY);
    doc.line(margin, tableTargetEndY, pageWidth - margin, tableTargetEndY);
    const colWidths = [7, 12, 36, 12, 11, 9, 9, 16, 12, 14, 13, 17, 10, 12];
    let colX = margin;
    for (let i = 0; i < colWidths.length - 1; i++) {
      colX += colWidths[i];
      doc.line(colX, tableEndY, colX, tableTargetEndY);
    }
    y = tableTargetEndY;
  } else {
    y = tableTargetEndY;
  }

  // --- TAX SUMMARY SECTION ---
  const isInterState = invoice.supplyType === 'inter' || (n(invoice.igstAmount) > 0 && n(invoice.cgstAmount) === 0);
  const taxGroups = {};
  items.forEach(item => {
    const gst = n(item.gstPercent);
    if (!taxGroups[gst]) {
      taxGroups[gst] = { taxable: 0, cgst: 0, sgst: 0, igst: 0, exempted: 0 };
    }
    const amt = n(item.amount);
    if (gst === 0) {
      taxGroups[gst].exempted += amt;
    } else {
      taxGroups[gst].taxable += amt;
      if (isInterState) {
        taxGroups[gst].igst += (amt * gst) / 100;
      } else {
        taxGroups[gst].cgst += (amt * gst / 2) / 100;
        taxGroups[gst].sgst += (amt * gst / 2) / 100;
      }
    }
  });

  const currentPage = doc.internal.getNumberOfPages();
  doc.setDrawColor(0);
  doc.setLineWidth(0.3);
  doc.line(margin, y, pageWidth - margin, y);
  doc.setFontSize(7);
  doc.setFont('helvetica', 'bold');
  const supplyLabel = isInterState ? 'Supply: Inter-State (IGST)' : 'Supply: Intra-State (CGST+SGST)';
  doc.text(supplyLabel, margin + 3, y + 4);
  doc.text(`Page No.  ${currentPage}`, pageWidth - margin - 3, y + 4, { align: 'right' });
  y += 6;
  doc.line(margin, y, pageWidth - margin, y);

  const summaryDividerX = pageWidth * 0.52;
  const bottomSectionStartY = y;

  // --- LEFT SIDE: Tax breakdown table ---
  const taxKeys = Object.keys(taxGroups).sort((a, b) => parseFloat(a) - parseFloat(b));
  const taxTableHeaders = isInterState
    ? ['Taxable', 'IGST%', 'IGST Amt', 'Exempted', 'FreeGST']
    : ['Taxable', 'CGST%', 'CGST Amt', 'SGST%', 'SGST Amt', 'Exempted', 'FreeGST'];
  const taxColWidths = isInterState
    ? [22, 14, 22, 20, 16]
    : [16, 10, 14, 10, 14, 16, 14];
  const taxTableLeftX = margin;
  const taxTableWidth = summaryDividerX - margin;
  const totalTaxW = taxColWidths.reduce((a, b) => a + b, 0);

  doc.setFontSize(7);
  doc.setFont('helvetica', 'bold');
  let txX = taxTableLeftX;
  taxColWidths.forEach((w, i) => {
    doc.text(taxTableHeaders[i], txX + 1, y + 3.5);
    txX += (taxTableWidth / totalTaxW) * w;
  });
  y += 5;
  doc.line(margin, y, summaryDividerX, y);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  taxKeys.forEach(gst => {
    txX = taxTableLeftX;
    const grp = taxGroups[gst];
    const row = isInterState
      ? [
          grp.taxable.toFixed(2),
          parseFloat(gst).toFixed(2),
          grp.igst.toFixed(2),
          grp.exempted > 0 ? grp.exempted.toFixed(2) : '',
          '0.00'
        ]
      : [
          grp.taxable.toFixed(2),
          (parseFloat(gst) / 2).toFixed(2),
          grp.cgst.toFixed(2),
          (parseFloat(gst) / 2).toFixed(2),
          grp.sgst.toFixed(2),
          grp.exempted > 0 ? grp.exempted.toFixed(2) : '',
          '0.00'
        ];
    row.forEach((val, i) => {
      doc.text(val, txX + 1, y + 3.5);
      txX += (taxTableWidth / totalTaxW) * taxColWidths[i];
    });
    y += 5;
  });

  // Bank details inside bottom-left tax box if configured
  const hasBankInfo = company.bankName || company.accountNo || company.ifsc || company.upiId;
  if (hasBankInfo) {
    y = Math.max(y + 2, bottomSectionStartY + 26);
    doc.setFontSize(6.5);
    doc.setFont('helvetica', 'bold');
    doc.text('Bank Details:', margin + 2, y);
    doc.setFont('helvetica', 'normal');
    const bankParts = [];
    if (company.bankName) bankParts.push(company.bankName);
    if (company.accountNo) bankParts.push(`A/c: ${company.accountNo}`);
    if (company.ifsc) bankParts.push(`IFSC: ${company.ifsc}`);
    if (company.upiId) bankParts.push(`UPI: ${company.upiId}`);
    const bankLines = doc.splitTextToSize(bankParts.join(' | '), taxTableWidth - 4);
    doc.text(bankLines.slice(0, 2), margin + 2, y + 3.5);
    y += 3.5 + bankLines.slice(0, 2).length * 3;
  }

  const taxTableEndY = y;

  // --- RIGHT SIDE SUMMARY ---
  const labelX = summaryDividerX + 2;
  const summaryLabelX = summaryDividerX + 34;
  const valX = pageWidth - margin - 3;
  let sy = bottomSectionStartY + 1;

  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');

  const totalItems = items.reduce((sum, i) => sum + n(i.qty), 0);
  const totalFree = items.reduce((sum, i) => sum + n(i.free), 0);

  const summaryLines = [
    [`Items    ${items.length}`, 'Sub Total', n(invoice.subTotal).toFixed(2)],
    [`Total Qty ${totalItems}${totalFree ? '+' + totalFree : ''}`, 'Discount', n(invoice.discount).toFixed(2)],
    ['PC/BC :', 'CGST Amount', n(invoice.cgstAmount).toFixed(2)],
    ['Cr/Db Amt', 'SGST Amount', n(invoice.sgstAmount).toFixed(2)],
    ['', 'IGST Amount', n(invoice.igstAmount).toFixed(2)],
  ];

  summaryLines.forEach(([left, label, value]) => {
    doc.text(left, labelX, sy + 4);
    doc.text(label, summaryLabelX, sy + 4);
    doc.text(value, valX, sy + 4, { align: 'right' });
    sy += 5.5;
  });

  doc.text(`Freight    ${n(invoice.freight).toFixed(2)}`, labelX, sy + 4);
  doc.text('Round Off', summaryLabelX, sy + 4);
  doc.text(n(invoice.roundOff).toFixed(2), valX, sy + 4, { align: 'right' });
  sy += 7;

  doc.setLineWidth(0.4);
  doc.line(summaryDividerX, sy, pageWidth - margin, sy);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('GRAND TOTAL :', summaryLabelX - 2, sy + 5.5);
  doc.text(n(invoice.grandTotal).toFixed(2), valX, sy + 5.5, { align: 'right' });
  sy += 9;

  const summaryHeightEnd = Math.max(taxTableEndY, sy);
  doc.setLineWidth(0.3);
  doc.line(summaryDividerX, bottomSectionStartY, summaryDividerX, summaryHeightEnd);
  doc.line(summaryLabelX - 2, bottomSectionStartY, summaryLabelX - 2, summaryHeightEnd);

  // Due Date + Payment Status row
  y = summaryHeightEnd + 1;
  doc.line(margin, y, pageWidth - margin, y);

  doc.setFontSize(7);
  doc.setFont('helvetica', 'bold');
  doc.text(`Due Date    ${s(invoice.dueDate)}`, margin + 3, y + 4);
  if (invoice.paymentStatus) {
    const statusText = `Status: ${String(invoice.paymentStatus).toUpperCase()}`;
    doc.text(statusText, pageWidth - margin - 3, y + 4, { align: 'right' });
  }
  y += 6;
  doc.line(margin, y, pageWidth - margin, y);

  // --- AMOUNT IN WORDS ---
  doc.setFontSize(7);
  doc.setFont('helvetica', 'bolditalic');
  const amtWords = s(invoice.amountInWords) || numberToWords(n(invoice.grandTotal));
  doc.text(amtWords, margin + 3, y + 4);

  // --- TERMS ---
  y += 6;
  doc.line(margin, y, pageWidth - margin, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.5);
  const terms = invoice.terms || [
    '1) We are registered under GST Rule and liable to pay tax.',
    '2) Goods once sold will not be taken back or exchanged',
    '3) Interest will be charged @24%p.a for the delayed payment if not made within duedate',
    '4) Payments should be made by Draft or Cheques in the name of company only'
  ];
  const termsArray = Array.isArray(terms) ? terms : String(terms).split('\n');
  const termsMaxWidth = contentWidth - 55;
  let termsY = y + 4;
  termsArray.slice(0, 6).forEach((t) => {
    const wrapped = doc.splitTextToSize(s(t), termsMaxWidth);
    doc.text(wrapped, margin + 3, termsY);
    termsY += wrapped.length * 3.2;
  });

  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text(`For ${s(company.name)}`, pageWidth - margin - 5, y + 5, { align: 'right' });

  y = Math.max(termsY + 2, y + 18);

  // --- BOTTOM BOX: E&OE (left) + Signatory (right) ---
  const bottomBoxBottomY = pageHeight - margin;
  doc.setFontSize(6);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `E. & O.E. Subject to ${s(company.city)}${company.pincode ? '-' + s(company.pincode) : ''} Jurisdiction`,
    margin + 3,
    Math.min(y + 2, bottomBoxBottomY - 3)
  );

  doc.setFontSize(7);
  doc.setFont('helvetica', 'bold');
  doc.text('Authorised Signatory', pageWidth - margin - 5, bottomBoxBottomY - 3, { align: 'right' });

  return doc;
}
