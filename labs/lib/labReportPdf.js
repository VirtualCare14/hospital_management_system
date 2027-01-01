/**
 * Lightweight zero-dependency PDF 1.4 generator for Lab Reports (A4 Portrait: 595 x 842 pt).
 * Produces a valid downloadable PDF Blob/File without requiring external npm packages.
 */

const sanitizePdfText = (str) => {
  return String(str ?? '')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2265/g, '>=')
    .replace(/\u2264/g, '<=')
    .replace(/\u00B0/g, ' deg ')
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

export function generateLabReportPdf({ reportReq, hospitalSettings, user }) {
  const p = reportReq?.patientId || {};
  const hospName = hospitalSettings?.hospitalName || user?.hospitalName || user?.hospital?.name || 'Hospital Laboratory';
  const hospAddress = hospitalSettings?.address || '';
  const hospPhone = Array.isArray(hospitalSettings?.mobileNumbers)
    ? hospitalSettings.mobileNumbers.filter(Boolean).join(', ')
    : (hospitalSettings?.mobile || '');

  const testsArr = Array.isArray(reportReq?.tests)
    ? reportReq.tests
    : (typeof reportReq?.tests === 'string' ? reportReq.tests.split(',').map(t => t.trim()).filter(Boolean) : []);
  const params = (Array.isArray(reportReq?.report?.parameters) ? reportReq.report.parameters : [])
    .filter((pr) => pr && pr.value !== undefined && pr.value !== null && String(pr.value).trim() !== '' && String(pr.value).trim() !== '-');
  const reportDate = reportReq?.report?.reportedDate || new Date(reportReq?.report?.completionDate || reportReq?.createdAt || Date.now()).toLocaleDateString('en-IN');

  let ageSex = '-';
  const ageVal = p.age ? `${p.age} YRS` : '';
  const sexVal = p.gender ? String(p.gender).charAt(0).toUpperCase() : '';
  if (ageVal || sexVal) ageSex = [ageVal, sexVal].filter(Boolean).join(' / ');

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

  const startNewPage = (isFirst = false) => {
    if (commands.length > 0) {
      pages.push(commands.join('\n'));
      commands = [];
    }
    // Top orange accent bar
    pushRect(0, 834, 595, 8, [0.918, 0.345, 0.047]);
    y = 812;

    pushText(String(hospName).toUpperCase(), 36, y, isFirst ? 15 : 12, true, [0.07, 0.09, 0.15]);
    y -= 14;
    if (isFirst && (hospAddress || hospPhone)) {
      const sub = [hospAddress, hospPhone ? `Ph: ${hospPhone}` : ''].filter(Boolean).join(' | ');
      for (const ln of wrapText(sub, 92)) {
        pushText(ln, 36, y, 8.5, false, [0.39, 0.45, 0.55]);
        y -= 11;
      }
    }
    pushText('LABORATORY DIAGNOSTIC REPORT', 36, y, 10.5, true, [0.76, 0.25, 0.05]);
    pushText(`Lab ID: #LAB${reportReq?.labId || '-'}`, 430, y, 9.5, true, [0.12, 0.16, 0.23]);
    y -= 8;
    pushLine(36, y, 559, y, 1.0, [0.98, 0.75, 0.55]);
    y -= 14;
  };

  const ensureSpace = (neededHeight) => {
    if (y - neededHeight < 56) {
      startNewPage(false);
      // Re-draw table header on continuation page
      pushRect(36, y - 16, 523, 18, [1.0, 0.93, 0.83]);
      pushText('TEST / PARAMETER', 42, y - 11, 8.5, true, [0.49, 0.18, 0.07]);
      pushText('RESULT', 270, y - 11, 8.5, true, [0.49, 0.18, 0.07]);
      pushText('UNIT', 365, y - 11, 8.5, true, [0.49, 0.18, 0.07]);
      pushText('REFERENCE RANGE', 430, y - 11, 8.5, true, [0.49, 0.18, 0.07]);
      y -= 24;
    }
  };

  startNewPage(true);

  // Patient details box
  pushRect(36, y - 48, 523, 52, [0.97, 0.98, 0.99]);
  pushLine(36, y + 4, 559, y + 4, 0.5);
  pushLine(36, y - 48, 559, y - 48, 0.5);

  pushText(`Patient Name: ${p.patientName || 'Patient'}`, 44, y - 10, 9.5, true);
  pushText(`UHID: ${p.uhid || '-'}`, 340, y - 10, 9, false);
  pushText(`Age / Sex: ${ageSex}`, 44, y - 24, 9, false);
  pushText(`Report Date: ${reportDate}`, 340, y - 24, 9, false);
  pushText(`Mobile: ${p.mobile || '-'}`, 44, y - 38, 9, false);
  pushText(`Tests: ${wrapText(testsArr.join(', ') || 'Lab Investigation', 42)[0]}`, 340, y - 38, 9, false);
  y -= 64;

  // Table header
  pushRect(36, y - 16, 523, 18, [1.0, 0.93, 0.83]);
  pushText('TEST / PARAMETER', 42, y - 11, 8.5, true, [0.49, 0.18, 0.07]);
  pushText('RESULT', 270, y - 11, 8.5, true, [0.49, 0.18, 0.07]);
  pushText('UNIT', 365, y - 11, 8.5, true, [0.49, 0.18, 0.07]);
  pushText('REFERENCE RANGE', 430, y - 11, 8.5, true, [0.49, 0.18, 0.07]);
  y -= 24;

  if (params.length === 0) {
    pushText('No test parameters recorded.', 42, y, 9.5, false, [0.45, 0.5, 0.58]);
    y -= 18;
  } else {
    let lastGroup = '';
    params.forEach((pr, idx) => {
      const grp = String(pr.group || '').trim();
      if (grp && grp !== lastGroup) {
        lastGroup = grp;
        ensureSpace(20);
        pushRect(36, y - 13, 523, 16, [0.94, 0.95, 0.97]);
        pushText(grp.toUpperCase(), 42, y - 9, 8.8, true, [0.08, 0.12, 0.18]);
        y -= 18;
      }

      const nameLines = wrapText(pr.displayName || pr.name || '-', 38);
      const valLines = wrapText(pr.value ?? '-', 16);
      const unitLines = wrapText(pr.unit || '-', 10);
      const refLines = wrapText(pr.referenceRange || '-', 22);
      const rowLines = Math.max(nameLines.length, valLines.length, unitLines.length, refLines.length);
      const rowH = rowLines * 12 + 6;

      ensureSpace(rowH);

      if (idx % 2 === 1) {
        pushRect(36, y - rowH + 8, 523, rowH, [0.99, 0.98, 0.96]);
      }

      const nameX = grp ? 52 : 42;
      for (let i = 0; i < rowLines; i++) {
        const ly = y - i * 12;
        if (nameLines[i]) pushText(nameLines[i], nameX, ly, 8.8, i === 0);
        if (valLines[i]) pushText(valLines[i], 270, ly, 8.8, true, pr.isAbnormal ? [0.75, 0.11, 0.11] : [0.07, 0.09, 0.15]);
        if (unitLines[i]) pushText(unitLines[i], 365, ly, 8.5, false, [0.35, 0.4, 0.48]);
        if (refLines[i]) pushText(refLines[i], 430, ly, 8.5, false, [0.35, 0.4, 0.48]);
      }

      y -= rowH;
      pushLine(36, y + 6, 559, y + 6, 0.3, [0.91, 0.93, 0.95]);
    });
  }

  // Custom Sections / Remarks & Advice
  const hasCustomSecs = Array.isArray(reportReq?.report?.customSections);
  const notesBlock = hasCustomSecs
    ? reportReq.report.customSections
        .filter((s) => s.print !== false && String(s?.text || '').trim() !== '')
        .map((s) => {
          const h = String(s.heading || 'NOTE:').trim();
          const tLabel = s.testName ? ` [${s.testName}]` : '';
          return `${h}${tLabel} ${String(s.text).trim()}`;
        })
    : [
        reportReq?.report?.remarks ? `Remarks: ${reportReq.report.remarks}` : '',
        reportReq?.report?.notes ? `Notes: ${reportReq.report.notes}` : '',
        reportReq?.report?.advice ? `Advice: ${reportReq.report.advice}` : ''
      ].filter(Boolean);

  if (reportReq?.report?.printInterpretation && reportReq?.report?.interpretation) {
    notesBlock.push(`Interpretation: ${String(reportReq.report.interpretation).replace(/<[^>]+>/g, ' ').trim()}`);
  }

  if (notesBlock.length > 0) {
    y -= 8;
    for (const block of notesBlock) {
      for (const ln of wrapText(block, 92)) {
        ensureSpace(14);
        pushText(ln, 36, y, 8.8, false, [0.25, 0.3, 0.38]);
        y -= 12;
      }
    }
  }

  // Signatory footer
  ensureSpace(40);
  y -= 16;
  const sigName = reportReq?.report?.signatoryId?.name || 'Authorized Signatory';
  const sigDesig = reportReq?.report?.signatoryId?.designation || '';
  pushText(sigName, 400, y, 9.5, true);
  if (sigDesig) {
    pushText(sigDesig, 400, y - 12, 8, false, [0.4, 0.45, 0.52]);
  }

  if (commands.length > 0) {
    pages.push(commands.join('\n'));
  }

  // Assemble valid PDF 1.4 binary
  const objects = [];
  const addObj = (body) => {
    objects.push(body);
    return objects.length;
  };

  const fontRegularId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const fontBoldId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
  const pagesPlaceholderId = addObj(''); // reserved for /Pages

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

  const cleanPatient = String(p.patientName || 'Patient').replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanLabId = String(reportReq?.labId || 'Report').replace(/[^a-zA-Z0-9_-]/g, '');
  const filename = `Lab_Report_${cleanLabId}_${cleanPatient}.pdf`;
  const blob = new Blob([pdf], { type: 'application/pdf' });
  const file = typeof File !== 'undefined' ? new File([blob], filename, { type: 'application/pdf' }) : blob;

  return { blob, file, filename };
}

export function triggerPdfDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
