/**
 * Lightweight zero-dependency PDF 1.4 generator for Doctor-wise Lab Test Billing (A4 Portrait: 595 x 842 pt).
 * Produces a valid downloadable PDF Blob/File without requiring external npm packages.
 */

const sanitizePdfText = (str) => {
  return String(str ?? '')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u20B9/g, 'Rs.')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/\s+/g, ' ')
    .trim();
};

const wrapText = (text, maxChars) => {
  const clean = sanitizePdfText(text);
  if (!clean) return [''];
  const words = clean.split(' ');
  const lines = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w.length > maxChars ? w.slice(0, maxChars) : w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current += ` ${w}`;
    } else {
      lines.push(current);
      current = w.length > maxChars ? w.slice(0, maxChars) : w;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
};

export function generateDoctorBillPdf({
  doctorLabel = 'All Doctors',
  periodLabel = 'All Dates',
  testFilterLabel = 'All Lab Tests',
  rows = [],
  testSummary = [],
  doctorBreakdown = [],
  totals = { totalBills: 0, totalTests: 0, totalAmount: 0, paidAmount: 0, dueAmount: 0 },
  hospitalSettings,
  user
}) {
  const hospName = hospitalSettings?.hospitalName || user?.hospitalName || user?.hospital?.name || 'Hospital Laboratory';
  const hospAddress = hospitalSettings?.address || '';
  const hospPhone = Array.isArray(hospitalSettings?.mobileNumbers)
    ? hospitalSettings.mobileNumbers.filter(Boolean).join(', ')
    : (hospitalSettings?.mobile || '');

  const pages = [];
  let commands = [];
  let y = 800;

  const pushText = (text, x, yPos, size = 10, bold = false, rgb = [0.12, 0.16, 0.23]) => {
    const font = bold ? 'F2' : 'F1';
    const [r, g, b] = rgb;
    commands.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`);
    commands.push(`BT /${font} ${size} Tf 1 0 0 1 ${x.toFixed(2)} ${yPos.toFixed(2)} Tm (${sanitizePdfText(text)}) Tj ET`);
  };

  const pushLine = (x1, y1, x2, y2, width = 0.6, rgb = [0.82, 0.85, 0.89]) => {
    const [r, g, b] = rgb;
    commands.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} RG ${width} w ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`);
  };

  const pushRect = (x, yBottom, w, h, rgb = [0.96, 0.97, 0.98]) => {
    const [r, g, b] = rgb;
    commands.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg ${x.toFixed(2)} ${yBottom.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
  };

  const drawHeader = (isFirstPage) => {
    y = 805;
    pushText(hospName.toUpperCase(), 36, y, 15, true, [0.92, 0.35, 0.05]);
    y -= 14;
    if (hospAddress) {
      for (const ln of wrapText(hospAddress, 85).slice(0, 2)) {
        pushText(ln, 36, y, 8.5, false, [0.35, 0.4, 0.48]);
        y -= 11;
      }
    }
    if (hospPhone) {
      pushText(`Phone: ${hospPhone}`, 36, y, 8.5, false, [0.35, 0.4, 0.48]);
      y -= 11;
    }
    pushLine(36, y, 559, y, 1.2, [0.92, 0.35, 0.05]);
    y -= 16;

    pushText('DOCTOR-WISE LAB TEST BILLING STATEMENT', 36, y, 12, true, [0.08, 0.12, 0.18]);
    pushText(`Generated: ${new Date().toLocaleString('en-IN')}`, 395, y, 8, false, [0.4, 0.45, 0.52]);
    y -= 12;

    if (isFirstPage) {
      pushRect(36, y - 48, 523, 46, [0.97, 0.98, 0.99]);
      pushLine(36, y - 48, 559, y - 48, 0.5, [0.85, 0.88, 0.92]);
      pushLine(36, y - 2, 559, y - 2, 0.5, [0.85, 0.88, 0.92]);

      pushText(`Doctor: ${doctorLabel}`, 44, y - 15, 9.5, true);
      pushText(`Period: ${periodLabel}`, 310, y - 15, 9, false);
      pushText(`Lab Test Filter: ${testFilterLabel}`, 44, y - 29, 9, false);
      pushText(`Bills: ${totals.totalBills} | Tests: ${totals.totalTests}`, 310, y - 29, 9, true);
      pushText(
        `Total Billed Amount: Rs. ${Number(totals.totalAmount || 0).toFixed(2)}`,
        44,
        y - 43,
        9.5,
        true,
        [0.08, 0.4, 0.22]
      );
      y -= 60;
    } else {
      y -= 6;
    }
  };

  const drawItemizedTableHeader = () => {
    pushRect(36, y - 16, 523, 18, [0.95, 0.96, 0.98]);
    pushLine(36, y - 16, 559, y - 16, 0.8, [0.7, 0.74, 0.8]);
    pushText('DATE / BILL', 40, y - 11, 8, true);
    pushText('DOCTOR', 125, y - 11, 8, true);
    pushText('PATIENT', 225, y - 11, 8, true);
    pushText('LAB TEST', 340, y - 11, 8, true);
    pushText('PRICE (Rs.)', 490, y - 11, 8, true);
    y -= 24;
  };

  const startNewPage = (withItemizedHeader = false) => {
    if (commands.length) pages.push(commands.join('\n'));
    commands = [];
    drawHeader(false);
    if (withItemizedHeader) drawItemizedTableHeader();
  };

  const ensureSpace = (needed, withItemizedHeader = false) => {
    if (y - needed < 54) startNewPage(withItemizedHeader);
  };

  drawHeader(true);

  // Section 0: Doctor-wise Breakdown (Each Doctor + Particular Tests + Doctor Subtotal + All Doctors Total)
  if (doctorBreakdown.length > 0) {
    pushText('DOCTOR-WISE BILLING SUMMARY', 36, y, 9.5, true, [0.08, 0.12, 0.18]);
    y -= 8;
    pushRect(36, y - 15, 523, 16, [0.95, 0.96, 0.98]);
    pushLine(36, y - 15, 559, y - 15, 0.7, [0.75, 0.78, 0.84]);
    pushText('DOCTOR', 42, y - 10, 8, true);
    pushText('PARTICULAR LAB TESTS & PRICES', 155, y - 10, 8, true);
    pushText('TESTS', 420, y - 10, 8, true);
    pushText('DOCTOR TOTAL (Rs.)', 468, y - 10, 8, true);
    y -= 23;

    for (const doc of doctorBreakdown) {
      const testsText = doc.tests
        .map((t) => `${t.testName} x${t.count} (Rs. ${Number(t.totalAmount || 0).toFixed(2)})`)
        .join(', ');
      const docLines = wrapText(doc.doctorName || 'Doctor', 18);
      const testLines = wrapText(testsText || '-', 46);
      const rowLines = Math.max(docLines.length, testLines.length, 1);
      const rowH = rowLines * 10 + 6;
      ensureSpace(rowH, false);

      docLines.forEach((ln, idx) => pushText(ln, 42, y - idx * 10, 8.5, true));
      testLines.forEach((ln, idx) => pushText(ln, 155, y - idx * 10, 8, false));
      pushText(String(doc.testsCount || 0), 425, y, 8.5, true);
      pushText(`Rs. ${Number(doc.totalAmount || 0).toFixed(2)}`, 472, y, 8.5, true);

      y -= rowH;
      pushLine(36, y + 4, 559, y + 4, 0.3, [0.9, 0.92, 0.94]);
    }
    ensureSpace(22, false);
    pushRect(36, y - 14, 523, 18, [0.94, 0.98, 0.95]);
    pushText('ALL DOCTORS GRAND TOTAL', 42, y - 8, 8.5, true, [0.08, 0.12, 0.18]);
    pushText(String(totals.totalTests || 0), 425, y - 8, 8.5, true, [0.08, 0.12, 0.18]);
    pushText(`Rs. ${Number(totals.totalAmount || 0).toFixed(2)}`, 472, y - 8, 8.5, true, [0.08, 0.4, 0.22]);
    y -= 24;
  }

  // Section 1: Test-wise Summary
  if (testSummary.length > 0) {
    pushText('TEST-WISE SUMMARY', 36, y, 9.5, true, [0.08, 0.12, 0.18]);
    y -= 8;
    pushRect(36, y - 15, 523, 16, [0.95, 0.96, 0.98]);
    pushLine(36, y - 15, 559, y - 15, 0.7, [0.75, 0.78, 0.84]);
    pushText('LAB TEST NAME', 42, y - 10, 8, true);
    pushText('COUNT', 370, y - 10, 8, true);
    pushText('TOTAL AMOUNT (Rs.)', 455, y - 10, 8, true);
    y -= 23;

    for (const item of testSummary) {
      ensureSpace(18, false);
      const nameLines = wrapText(item.testName || '-', 54);
      pushText(nameLines[0], 42, y, 8.5, false);
      pushText(String(item.count || 0), 375, y, 8.5, true);
      pushText(`Rs. ${Number(item.totalAmount || 0).toFixed(2)}`, 460, y, 8.5, true);
      y -= 13;
      pushLine(36, y + 3, 559, y + 3, 0.3, [0.9, 0.92, 0.94]);
    }
    ensureSpace(22, false);
    pushRect(36, y - 14, 523, 18, [0.95, 0.97, 0.99]);
    pushText('TOTAL (ALL LAB TESTS)', 42, y - 8, 8.5, true, [0.08, 0.12, 0.18]);
    pushText(String(totals.totalTests || 0), 375, y - 8, 8.5, true, [0.08, 0.12, 0.18]);
    pushText(`Rs. ${Number(totals.totalAmount || 0).toFixed(2)}`, 460, y - 8, 8.5, true, [0.08, 0.4, 0.22]);
    y -= 24;
  }

  // Section 2: Itemized Doctor Lab Test Billing
  ensureSpace(45, false);
  pushText('ITEMIZED LAB TEST DETAILS', 36, y, 9.5, true, [0.08, 0.12, 0.18]);
  y -= 8;
  drawItemizedTableHeader();

  if (rows.length === 0) {
    pushText('No lab test bills found for the selected filters.', 40, y, 9, false, [0.45, 0.5, 0.58]);
    y -= 18;
  } else {
    for (const row of rows) {
      const dateStr = row.date ? new Date(row.date).toLocaleDateString('en-IN') : '-';
      const billRef = row.billNo || (row.labId ? `#LAB${row.labId}` : '-');
      const docLines = wrapText(row.doctorName || 'Doctor', 18);
      const patLines = wrapText(row.patientName || 'Patient', 20);
      const testLines = wrapText(row.testName || '-', 28);
      const maxLines = Math.max(docLines.length, patLines.length, testLines.length, 2);
      const rowH = maxLines * 10 + 6;

      ensureSpace(rowH, true);

      pushText(dateStr, 40, y, 8, false);
      pushText(billRef.slice(0, 14), 40, y - 10, 7.5, true, [0.3, 0.35, 0.42]);

      docLines.forEach((ln, idx) => pushText(ln, 125, y - idx * 10, 8, false));
      patLines.forEach((ln, idx) => pushText(ln, 225, y - idx * 10, 8, false));
      testLines.forEach((ln, idx) => pushText(ln, 340, y - idx * 10, 8, true));

      pushText(`Rs. ${Number(row.totalPrice || 0).toFixed(2)}`, 490, y, 8.5, true);

      y -= rowH;
      pushLine(36, y + 4, 559, y + 4, 0.35, [0.9, 0.92, 0.94]);
    }
  }

  // Grand Total Bar
  ensureSpace(32, false);
  y -= 4;
  pushRect(36, y - 22, 523, 24, [0.95, 0.97, 0.99]);
  pushLine(36, y - 22, 559, y - 22, 0.8, [0.7, 0.74, 0.8]);
  pushText(
    `GRAND TOTAL (${totals.totalTests} Tests):   Total Billed Amount: Rs. ${Number(totals.totalAmount || 0).toFixed(2)}`,
    44,
    y - 14,
    9.5,
    true,
    [0.08, 0.12, 0.18]
  );

  // Page footer on all pages
  pages.push(commands.join('\n'));
  const totalPages = pages.length;
  for (let i = 0; i < totalPages; i++) {
    pages[i] += `\n0.450 0.500 0.560 rg\nBT /F1 8 Tf 1 0 0 1 36.00 24.00 Tm (${sanitizePdfText(hospName)} - Doctor Lab Billing Statement) Tj ET\nBT /F1 8 Tf 1 0 0 1 505.00 24.00 Tm (Page ${i + 1} of ${totalPages}) Tj ET`;
  }

  // Assemble PDF 1.4
  const objects = [];
  const addObj = (body) => {
    objects.push(body);
    return objects.length;
  };

  const fontRegularId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const fontBoldId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
  const pagesPlaceholderId = addObj('');
  const pageIds = [];

  for (const contentStream of pages) {
    const contentId = addObj(`<< /Length ${contentStream.length} >>\nstream\n${contentStream}\nendstream`);
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesPlaceholderId} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  }

  objects[pagesPlaceholderId - 1] = `<< /Type /Pages /Kids [${pageIds.map(id => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;
  const catalogId = addObj(`<< /Type /Catalog /Pages ${pagesPlaceholderId} 0 R >>`);

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((body, idx) => {
    offsets.push(pdf.length);
    pdf += `${idx + 1} 0 obj\n${body}\nendobj\n`;
  });

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  const cleanDoc = String(doctorLabel || 'All_Doctors').replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanPeriod = String(periodLabel || 'Report').replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `Doctor_Lab_Bill_${cleanDoc}_${cleanPeriod}.pdf`;
  const blob = new Blob([pdf], { type: 'application/pdf' });
  const file = typeof File !== 'undefined' ? new File([blob], filename, { type: 'application/pdf' }) : blob;

  return { blob, file, filename };
}
