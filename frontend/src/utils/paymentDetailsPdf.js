import { jsPDF } from 'jspdf';

const fmtCurrency = (val) => `Rs. ${Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const generatePaymentDetailsPdf = ({
  summary = {},
  transactions = [],
  pharmacyMedicinesSummary = [],
  periodLabel = 'Today',
  sourceLabel = 'All Sources (Lab, OPD, Pharmacy & Billing)',
  hospitalName = 'Hospital'
}) => {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 297
  const pageHeight = doc.internal.pageSize.getHeight(); // 210
  const margin = 12;
  const contentWidth = pageWidth - margin * 2;
  let y = 14;

  const drawHeader = (isFirstPage) => {
    y = 14;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(234, 88, 12);
    doc.text(String(hospitalName || 'Hospital').toUpperCase(), margin, y);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`Generated: ${new Date().toLocaleString('en-IN')}`, pageWidth - margin, y, { align: 'right' });

    y += 6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text('HOSPITAL PAYMENT COLLECTION REPORT (CASH, UPI, LAB & OPD)', margin, y);

    y += 4;
    doc.setDrawColor(234, 88, 12);
    doc.setLineWidth(0.6);
    doc.line(margin, y, pageWidth - margin, y);
    y += 6;

    if (isFirstPage) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(51, 65, 85);
      doc.text(`Period: ${periodLabel}   |   Source: ${sourceLabel}   |   Transactions: ${transactions.length}`, margin, y);
      y += 6;

      // Summary Box
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(margin, y, contentWidth, 22, 2, 2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      doc.text(`Cash Total: ${fmtCurrency(summary.cashTotal)}`, margin + 4, y + 7);
      doc.text(`UPI Total: ${fmtCurrency(summary.upiTotal)}`, margin + 78, y + 7);
      doc.setTextColor(21, 128, 61);
      doc.text(`Cash + UPI Total: ${fmtCurrency(summary.cashPlusUpiTotal)}`, margin + 150, y + 7);
      doc.setTextColor(15, 23, 42);
      doc.text(`Grand Total: ${fmtCurrency(summary.grandTotal)}`, pageWidth - margin - 4, y + 7, { align: 'right' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      const opd = summary.opd || {};
      const lab = summary.lab || {};
      const pharm = summary.pharmacy || {};
      doc.text(
        `OPD (${opd.count || 0}): Cash ${fmtCurrency(opd.cash)} + UPI ${fmtCurrency(opd.upi)} = ${fmtCurrency(opd.total)}   |   Lab (${lab.count || 0}): Cash ${fmtCurrency(lab.cash)} + UPI ${fmtCurrency(lab.upi)} = ${fmtCurrency(lab.total)}`,
        margin + 4,
        y + 14.5
      );
      doc.text(
        `Pharmacy (${pharm.count || 0} Bills, ${pharm.totalMedicinesQty || 0} Qty): Cash ${fmtCurrency(pharm.cash)} + UPI ${fmtCurrency(pharm.upi)} = ${fmtCurrency(pharm.total)}`,
        margin + 4,
        y + 20
      );

      y += 28;
    }
  };

  const drawTableHeader = () => {
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y, contentWidth, 7.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);

    doc.text('DATE', margin + 2, y + 5);
    doc.text('SOURCE', margin + 28, y + 5);
    doc.text('BILL / REG #', margin + 52, y + 5);
    doc.text('PATIENT & UHID', margin + 88, y + 5);
    doc.text('DOCTOR', margin + 148, y + 5);
    doc.text('MODE', margin + 190, y + 5);
    doc.text('CASH (Rs.)', margin + 225, y + 5, { align: 'right' });
    doc.text('UPI (Rs.)', margin + 249, y + 5, { align: 'right' });
    doc.text('TOTAL (Rs.)', pageWidth - margin - 2, y + 5, { align: 'right' });
    y += 9;
  };

  drawHeader(true);
  drawTableHeader();

  if (transactions.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(100, 116, 139);
    doc.text('No payment transactions found for the selected period and source.', margin + 2, y + 4);
    y += 10;
  } else {
    transactions.forEach((tx, idx) => {
      if (y > pageHeight - 20) {
        doc.addPage();
        drawHeader(false);
        drawTableHeader();
      }
      if (idx % 2 === 1) {
        doc.setFillColor(250, 250, 252);
        doc.rect(margin, y - 3.5, contentWidth, 6.5, 'F');
      }

      const dStr = tx.date ? new Date(tx.date).toLocaleDateString('en-IN') : '-';
      const patStr = `${String(tx.patientName || 'Patient').slice(0, 22)}${tx.uhid ? ` (${tx.uhid})` : ''}`;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);

      doc.text(dStr, margin + 2, y);
      doc.text(String(tx.source || '-'), margin + 28, y);
      doc.text(String(tx.referenceNo || '-').slice(0, 16), margin + 52, y);
      doc.text(patStr.slice(0, 30), margin + 88, y);
      doc.text(String(tx.doctorName || '-').slice(0, 20), margin + 148, y);
      doc.text(String(tx.paymentMode || '-').slice(0, 12), margin + 190, y);

      doc.text(Number(tx.cashAmount || 0).toFixed(2), margin + 225, y, { align: 'right' });
      doc.text(Number(tx.upiAmount || 0).toFixed(2), margin + 249, y, { align: 'right' });
      doc.setFont('helvetica', 'bold');
      doc.text(Number(tx.totalAmount || 0).toFixed(2), pageWidth - margin - 2, y, { align: 'right' });

      y += 6.5;

      if (tx.source === 'Pharmacy' && Array.isArray(tx.items) && tx.items.length > 0) {
        const medsLine = tx.items.map((it) => `${it.medicineName} x${it.quantity} (Rs.${Number(it.amount || 0).toFixed(2)})`).join(', ');
        const wrapped = doc.splitTextToSize(`Medicines: ${medsLine}`, contentWidth - 32);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.2);
        doc.setTextColor(71, 85, 105);
        wrapped.slice(0, 3).forEach((wLine) => {
          if (y > pageHeight - 18) {
            doc.addPage();
            drawHeader(false);
            drawTableHeader();
          }
          doc.text(wLine, margin + 28, y);
          y += 4.2;
        });
        y += 1.5;
      }
    });
  }

  // Grand Total Footer Row
  if (y > pageHeight - 18) {
    doc.addPage();
    drawHeader(false);
  }
  y += 2;
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(167, 243, 208);
  doc.rect(margin, y, contentWidth, 8.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(6, 95, 70);
  doc.text(`GRAND TOTAL (${transactions.length} Payments)  |  Cash + UPI: ${fmtCurrency(summary.cashPlusUpiTotal)}`, margin + 3, y + 5.8);
  doc.text(Number(summary.cashTotal || 0).toFixed(2), margin + 225, y + 5.8, { align: 'right' });
  doc.text(Number(summary.upiTotal || 0).toFixed(2), margin + 249, y + 5.8, { align: 'right' });
  doc.text(fmtCurrency(summary.grandTotal), pageWidth - margin - 2, y + 5.8, { align: 'right' });

  if (Array.isArray(pharmacyMedicinesSummary) && pharmacyMedicinesSummary.length > 0) {
    y += 14;
    if (y > pageHeight - 35) {
      doc.addPage();
      drawHeader(false);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(`PHARMACY MEDICINE-WISE SUMMARY (${pharmacyMedicinesSummary.length} Medicines)`, margin, y);
    y += 4;

    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y, contentWidth, 7, 'F');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text('#', margin + 2, y + 4.8);
    doc.text('MEDICINE NAME', margin + 14, y + 4.8);
    doc.text('BILLS', margin + 175, y + 4.8, { align: 'right' });
    doc.text('QTY SOLD', margin + 215, y + 4.8, { align: 'right' });
    doc.text('TOTAL PRICE (Rs.)', pageWidth - margin - 2, y + 4.8, { align: 'right' });
    y += 8.5;

    pharmacyMedicinesSummary.forEach((m, idx) => {
      if (y > pageHeight - 16) {
        doc.addPage();
        drawHeader(false);
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text(String(idx + 1), margin + 2, y);
      doc.setFont('helvetica', 'bold');
      doc.text(String(m.medicineName || '-').slice(0, 65), margin + 14, y);
      doc.setFont('helvetica', 'normal');
      doc.text(String(m.billsCount || 0), margin + 175, y, { align: 'right' });
      doc.text(String(m.totalQty || 0), margin + 215, y, { align: 'right' });
      doc.setFont('helvetica', 'bold');
      doc.text(Number(m.totalAmount || 0).toFixed(2), pageWidth - margin - 2, y, { align: 'right' });
      y += 6;
    });
  }

  const safePeriod = String(periodLabel || 'Report').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Hospital_Payment_Details_${safePeriod}.pdf`);
};

export const generateDoctorWiseCollectionPdf = ({
  rows = [],
  totals = {},
  periodLabel = 'Today',
  sourceLabel = 'All Sources',
  hospitalName = 'Hospital'
}) => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210
  const pageHeight = doc.internal.pageSize.getHeight(); // 297
  const margin = 12;
  const tableWidth = pageWidth - margin * 2; // 186

  const fmtAmt = (val) => Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const colWidths = [52, 22, 22, 22, 22, 22, 24]; // sum = 186
  const headers = ['Doctor', 'Cash', 'Credit Card', 'Debit Card', 'UPI', 'Net Banking', 'Total'];

  const drawPageHeader = () => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(234, 88, 12);
    doc.text(String(hospitalName || 'Hospital').toUpperCase(), margin, 13);

    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42);
    doc.text('DOCTOR / PAYMENT MODE WISE COLLECTION', pageWidth / 2, 21, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(`Period: ${periodLabel}   |   Source: ${sourceLabel}`, pageWidth / 2, 27, { align: 'center' });
  };

  const drawTableHeader = (startY) => {
    const rowH = 8;
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.25);
    doc.rect(margin, startY, tableWidth, rowH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    let x = margin;
    headers.forEach((h, i) => {
      if (i > 0) doc.line(x, startY, x, startY + rowH);
      if (i === 0) {
        doc.text(h, x + 2, startY + 5.5);
      } else {
        doc.text(h, x + colWidths[i] - 2, startY + 5.5, { align: 'right' });
      }
      x += colWidths[i];
    });
    return startY + rowH;
  };

  drawPageHeader();
  let y = drawTableHeader(32);

  rows.forEach((r) => {
    const rowH = 7;
    if (y + rowH > pageHeight - 20) {
      doc.addPage();
      drawPageHeader();
      y = drawTableHeader(32);
    }
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.2);
    doc.rect(margin, y, tableWidth, rowH);

    const vals = [
      String(r.doctorName || 'SELF').slice(0, 28),
      fmtAmt(r.cash),
      fmtAmt(r.creditCard),
      fmtAmt(r.debitCard),
      fmtAmt(r.upi),
      fmtAmt(r.netBanking),
      fmtAmt(r.total)
    ];

    let x = margin;
    vals.forEach((v, i) => {
      if (i > 0) doc.line(x, y, x, y + rowH);
      doc.setFont('helvetica', i === 0 || i === 6 ? 'bold' : 'normal');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      if (i === 0) {
        doc.text(v, x + 2, y + 4.8);
      } else {
        doc.text(v, x + colWidths[i] - 2, y + 4.8, { align: 'right' });
      }
      x += colWidths[i];
    });
    y += rowH;
  });

  // Grand Total row
  const totH = 8;
  if (y + totH > pageHeight - 15) {
    doc.addPage();
    drawPageHeader();
    y = drawTableHeader(32);
  }
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.3);
  doc.rect(margin, y, tableWidth, totH, 'FD');

  const totVals = [
    'Total',
    fmtAmt(totals.cash),
    fmtAmt(totals.creditCard),
    fmtAmt(totals.debitCard),
    fmtAmt(totals.upi),
    fmtAmt(totals.netBanking),
    fmtAmt(totals.total)
  ];
  let x = margin;
  totVals.forEach((v, i) => {
    if (i > 0) doc.line(x, y, x, y + totH);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    if (i === 0) {
      doc.text(v, x + 2, y + 5.5);
    } else {
      doc.text(v, x + colWidths[i] - 2, y + 5.5, { align: 'right' });
    }
    x += colWidths[i];
  });

  const safePeriod = String(periodLabel || 'Report').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Doctor_Payment_Mode_Collection_${safePeriod}.pdf`);
};
