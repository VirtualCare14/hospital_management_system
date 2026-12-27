import { jsPDF } from 'jspdf';

const formatDmy = (ymd) => {
  if (!ymd) return '';
  const parts = String(ymd).slice(0, 10).split('-');
  if (parts.length !== 3) return String(ymd);
  return `${parts[2]}-${parts[1]}-${parts[0]}`;
};

const getPeriodLabel = (reportPeriod) => {
  if (!reportPeriod || reportPeriod.period === 'all') {
    return 'All Time';
  }
  const nameMap = {
    weekly: 'Weekly Report',
    monthly: 'Monthly Report',
    custom: 'Custom Date Range'
  };
  const label = nameMap[reportPeriod.period] || 'Report';
  const from = formatDmy(reportPeriod.fromDate);
  const to = formatDmy(reportPeriod.toDate);
  if (from && to) return `${label} (${from} to ${to})`;
  if (from) return `${label} (From ${from})`;
  if (to) return `${label} (Until ${to})`;
  return label;
};

/**
 * Generate and download a multi-page A4 Landscape PDF report for All Doctors.
 */
export const generateAllDoctorsReportPdf = ({
  doctors = [],
  summary = {},
  reportPeriod = { period: 'all', isFiltered: false },
  departmentFilter = '',
  searchQuery = '',
  hospitalName = '',
  hospitalInfo = null
}) => {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4'
  });

  const resolvedHospitalName = hospitalInfo?.name || hospitalName || 'Hospital';
  const resolvedAddress = hospitalInfo?.address || '';
  const resolvedPhone = hospitalInfo?.phone || '';

  const pageWidth = doc.internal.pageSize.getWidth(); // 297
  const pageHeight = doc.internal.pageSize.getHeight(); // 210
  const margin = 12;
  const contentWidth = pageWidth - margin * 2;
  const isFiltered = Boolean(reportPeriod?.isFiltered);
  const periodLabel = getPeriodLabel(reportPeriod);
  const generatedAt = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });

  const drawHeader = (isFirstPage) => {
    // Top orange accent strip
    doc.setFillColor(234, 88, 12); // orange-600
    doc.rect(0, 0, pageWidth, 4, 'F');

    doc.setTextColor(17, 24, 39);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isFirstPage ? 17 : 12);
    doc.text(String(resolvedHospitalName).toUpperCase(), margin, 13.5);

    let leftY = isFirstPage ? 18.5 : 18.5;
    if (isFirstPage && (resolvedAddress || resolvedPhone)) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(107, 114, 128);
      const subParts = [resolvedAddress, resolvedPhone ? `Ph: ${resolvedPhone}` : ''].filter(Boolean);
      doc.text(subParts.join('  |  '), margin, leftY);
      leftY += 4.5;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isFirstPage ? 10.5 : 9.5);
    doc.setTextColor(194, 65, 12); // orange-700
    doc.text('All Doctors Performance & Tracking Report', margin, leftY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(75, 85, 99);
    doc.text(`Period: ${periodLabel}`, pageWidth - margin, 13.5, { align: 'right' });
    doc.text(`Generated: ${generatedAt}`, pageWidth - margin, 18.5, { align: 'right' });

    let headerBottom = Math.max(leftY + 3, 23);
    if (isFirstPage) {
      const filters = [];
      if (departmentFilter) filters.push(`Department: ${departmentFilter}`);
      if (searchQuery) filters.push(`Search: "${searchQuery}"`);
      if (filters.length > 0) {
        doc.setFontSize(8);
        doc.setTextColor(107, 114, 128);
        doc.text(`Active Filters: ${filters.join('  |  ')}`, margin, headerBottom + 1.5);
        headerBottom += 4.5;
      }
    }

    doc.setDrawColor(254, 215, 170); // orange-200
    doc.setLineWidth(0.4);
    doc.line(margin, headerBottom + 1, pageWidth - margin, headerBottom + 1);
    return headerBottom + 4;
  };

  let y = drawHeader(true);
  const totalTreatedSum = doctors.reduce(
    (sum, d) => sum + (isFiltered ? (d.stats?.periodPatientsTreated || 0) : (d.stats?.totalPatientsTreated || 0)),
    0
  );
  const totalOpdSum = doctors.reduce(
    (sum, d) => sum + (isFiltered ? (d.stats?.periodVisits || 0) : (d.stats?.totalVisits || 0)),
    0
  );
  const totalOpdCompletedSum = doctors.reduce(
    (sum, d) => sum + (isFiltered ? (d.stats?.periodCompleted || 0) : (d.stats?.totalCompleted || 0)),
    0
  );
  const totalIpdSum = doctors.reduce(
    (sum, d) => sum + (isFiltered ? (d.stats?.periodIpdAdmitted || 0) : (d.stats?.activeIpdCount || 0)),
    0
  );
  const activeDoctorsCount = doctors.filter((d) => d.isActive !== false).length;

  const kpis = [
    {
      label: 'DOCTORS IN REPORT',
      value: `${doctors.length}`,
      sub: `${activeDoctorsCount} Active on duty`,
      bg: [239, 246, 255],
      border: [191, 219, 254],
      accent: [37, 99, 235]
    },
    {
      label: isFiltered ? 'PERIOD OPD VISITS' : 'ALL-TIME OPD VISITS',
      value: `${totalOpdSum}`,
      sub: `${totalOpdCompletedSum} Completed  •  ${Math.max(0, totalOpdSum - totalOpdCompletedSum)} Pending`,
      bg: [255, 247, 237],
      border: [254, 215, 170],
      accent: [234, 88, 12]
    },
    {
      label: isFiltered ? 'PERIOD IPD ADMISSIONS' : 'ACTIVE IPD INPATIENTS',
      value: `${totalIpdSum}`,
      sub: isFiltered ? `Current active IPD: ${summary?.totalActiveIpd ?? 0}` : 'Currently admitted under doctors',
      bg: [245, 243, 255],
      border: [221, 214, 254],
      accent: [124, 58, 237]
    },
    {
      label: isFiltered ? 'PERIOD PATIENTS TREATED' : 'TOTAL PATIENTS TREATED',
      value: `${totalTreatedSum}`,
      sub: 'Sum of unique patients per doctor',
      bg: [236, 253, 245],
      border: [167, 243, 208],
      accent: [5, 150, 105]
    }
  ];

  const boxGap = 4;
  const boxWidth = (contentWidth - boxGap * 3) / 4;
  const boxHeight = 18;
  kpis.forEach((kpi, idx) => {
    const bx = margin + idx * (boxWidth + boxGap);
    doc.setFillColor(...kpi.bg);
    doc.setDrawColor(...kpi.border);
    doc.setLineWidth(0.35);
    doc.roundedRect(bx, y, boxWidth, boxHeight, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...kpi.accent);
    doc.text(kpi.label, bx + 3.5, y + 5.2);

    doc.setFontSize(13);
    doc.setTextColor(17, 24, 39);
    doc.text(kpi.value, bx + 3.5, y + 11.8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(75, 85, 99);
    doc.text(kpi.sub, bx + 3.5, y + 16);
  });

  y += boxHeight + 6;

  // Table columns (total = 273mm)
  const columns = [
    { key: 'idx', label: '#', width: 10, align: 'center' },
    { key: 'name', label: 'Doctor Name', width: 58, align: 'left' },
    { key: 'dept', label: 'Department', width: 38, align: 'left' },
    { key: 'status', label: 'Status', width: 20, align: 'center' },
    { key: 'todayOpd', label: "Today's OPD", width: 30, align: 'center' },
    { key: 'periodOpd', label: isFiltered ? 'Period OPD' : 'All-Time OPD', width: 37, align: 'center' },
    { key: 'ipd', label: isFiltered ? 'Period IPD' : 'Active IPD', width: 28, align: 'center' },
    { key: 'treated', label: 'Patients Treated', width: 30, align: 'center' },
    { key: 'fee', label: 'OPD Fee', width: 22, align: 'right' }
  ];

  const drawTableHeader = (startY) => {
    doc.setFillColor(255, 237, 213); // orange-100
    doc.setDrawColor(251, 146, 60); // orange-400
    doc.setLineWidth(0.3);
    doc.rect(margin, startY, contentWidth, 8.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(124, 45, 18); // orange-950

    let cx = margin;
    columns.forEach((col) => {
      const tx = col.align === 'right'
        ? cx + col.width - 2.5
        : col.align === 'center'
          ? cx + col.width / 2
          : cx + 2.5;
      doc.text(col.label, tx, startY + 5.6, { align: col.align });
      cx += col.width;
    });
    return startY + 8.5;
  };

  y = drawTableHeader(y);

  const rowHeight = 9.5;
  const bottomLimit = pageHeight - 16;

  if (doctors.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9.5);
    doc.setTextColor(107, 114, 128);
    doc.text('No doctors found matching the selected criteria.', pageWidth / 2, y + 12, { align: 'center' });
  } else {
    doctors.forEach((d, idx) => {
      if (y + rowHeight > bottomLimit) {
        doc.addPage();
        const nextY = drawHeader(false);
        y = drawTableHeader(nextY);
      }

      if (idx % 2 === 1) {
        doc.setFillColor(255, 247, 237); // subtle orange-50
        doc.rect(margin, y, contentWidth, rowHeight, 'F');
      }
      doc.setDrawColor(243, 244, 246);
      doc.setLineWidth(0.2);
      doc.line(margin, y + rowHeight, margin + contentWidth, y + rowHeight);

      const prefix = d.role === 'nursing' ? '' : 'Dr. ';
      const displayName = `${prefix}${d.doctorName || d.username || '-'}`;
      const subText = d.specialization ? `@${d.username} • ${d.specialization}` : `@${d.username || ''}`;
      const opdTotal = isFiltered ? (d.stats?.periodVisits || 0) : (d.stats?.totalVisits || 0);
      const opdDone = isFiltered ? (d.stats?.periodCompleted || 0) : (d.stats?.totalCompleted || 0);
      const opdPend = Math.max(0, opdTotal - opdDone);
      const ipdCount = isFiltered ? (d.stats?.periodIpdAdmitted || 0) : (d.stats?.activeIpdCount || 0);
      const treatedCount = isFiltered ? (d.stats?.periodPatientsTreated || 0) : (d.stats?.totalPatientsTreated || 0);

      const cells = {
        idx: String(idx + 1),
        name: displayName,
        dept: String(d.department || 'General'),
        status: d.isActive !== false ? 'ACTIVE' : 'DISABLED',
        todayOpd: `${d.stats?.todayTotal || 0} (${d.stats?.todayCompleted || 0} done)`,
        periodOpd: `${opdTotal} (${opdDone} done / ${opdPend} pend)`,
        ipd: `${ipdCount}`,
        treated: `${treatedCount}`,
        fee: `Rs. ${d.opdFees || 0}`
      };

      let cx = margin;
      columns.forEach((col) => {
        if (col.key === 'name') {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.2);
          doc.setTextColor(17, 24, 39);
          const truncName = doc.splitTextToSize(cells.name, col.width - 5)[0] || cells.name;
          doc.text(truncName, cx + 2.5, y + 4.3);

          doc.setFont('helvetica', 'normal');
          doc.setFontSize(6.6);
          doc.setTextColor(107, 114, 128);
          const truncSub = doc.splitTextToSize(subText, col.width - 5)[0] || subText;
          doc.text(truncSub, cx + 2.5, y + 7.7);
        } else {
          doc.setFont('helvetica', col.key === 'treated' || col.key === 'periodOpd' ? 'bold' : 'normal');
          doc.setFontSize(7.8);
          if (col.key === 'status') {
            doc.setFont('helvetica', 'bold');
            doc.setTextColor(d.isActive !== false ? 21 : 185, d.isActive !== false ? 128 : 28, d.isActive !== false ? 61 : 28);
          } else {
            doc.setTextColor(31, 41, 55);
          }
          const tx = col.align === 'right'
            ? cx + col.width - 2.5
            : col.align === 'center'
              ? cx + col.width / 2
              : cx + 2.5;
          const cellVal = doc.splitTextToSize(cells[col.key], col.width - 4)[0] || cells[col.key];
          doc.text(cellVal, tx, y + 6, { align: col.align });
        }
        cx += col.width;
      });

      y += rowHeight;
    });

    // Totals footer row
    if (y + 9 > bottomLimit) {
      doc.addPage();
      const nextY = drawHeader(false);
      y = drawTableHeader(nextY);
    }

    const todaySum = doctors.reduce((s, d) => s + (d.stats?.todayTotal || 0), 0);
    doc.setFillColor(254, 215, 170);
    doc.rect(margin, y, contentWidth, 8.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(124, 45, 18);

    const totalRow = {
      idx: '',
      name: `TOTAL (${doctors.length} Doctors)`,
      dept: '',
      status: `${activeDoctorsCount} Active`,
      todayOpd: `${todaySum}`,
      periodOpd: `${totalOpdSum} (${totalOpdCompletedSum} done)`,
      ipd: `${totalIpdSum}`,
      treated: `${totalTreatedSum}`,
      fee: ''
    };

    let cx = margin;
    columns.forEach((col) => {
      if (totalRow[col.key]) {
        const tx = col.align === 'right'
          ? cx + col.width - 2.5
          : col.align === 'center'
            ? cx + col.width / 2
            : cx + 2.5;
        doc.text(totalRow[col.key], tx, y + 5.7, { align: col.align });
      }
      cx += col.width;
    });
  }

  // Page numbers on all pages
  const totalPages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(107, 114, 128);
    doc.text('Medora360 Enterprise Hospital Management System', margin, pageHeight - 6);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 6, { align: 'right' });
  }

  const slugPeriod = reportPeriod?.period || 'all';
  const slugDates = reportPeriod?.fromDate && reportPeriod?.toDate
    ? `${reportPeriod.fromDate}_to_${reportPeriod.toDate}`
    : new Date().toISOString().slice(0, 10);
  doc.save(`All_Doctors_Report_${slugPeriod}_${slugDates}.pdf`);
};

/**
 * Generate and download a PDF report of a particular doctor's lab tests & prices.
 */
export const generateSingleDoctorLabReportPdf = ({
  doctor = {},
  periodLabel = 'Selected Period',
  topTests = [],
  labTestDetails = [],
  totalLabAmount = 0,
  totalTestsPrescribed = 0,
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
  const contentWidth = pageWidth - margin * 2;
  const docTitle = `${doctor.role === 'nursing' ? '' : 'Dr. '}${doctor.doctorName || doctor.username || 'Doctor'}`;
  let y = 14;

  const drawHeader = (isFirstPage) => {
    y = 14;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(234, 88, 12);
    doc.text(String(hospitalName || 'Hospital').toUpperCase(), margin, y);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`Generated: ${new Date().toLocaleString('en-IN')}`, pageWidth - margin, y, { align: 'right' });

    y += 6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text('DOCTOR LAB TEST & PRICE REPORT', margin, y);

    y += 4;
    doc.setDrawColor(234, 88, 12);
    doc.setLineWidth(0.5);
    doc.line(margin, y, pageWidth - margin, y);
    y += 6;

    if (isFirstPage) {
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(margin, y, contentWidth, 18, 2, 2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      doc.text(`Doctor: ${docTitle}${doctor.department ? ` (${doctor.department})` : ''}`, margin + 4, y + 6.5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      doc.text(`Period: ${periodLabel}`, margin + 4, y + 13);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(21, 128, 61);
      doc.text(`Tests: ${totalTestsPrescribed}   |   Total Price: Rs. ${Number(totalLabAmount || 0).toFixed(2)}`, pageWidth - margin - 4, y + 13, { align: 'right' });
      y += 24;
    }
  };

  drawHeader(true);

  // Section 1: Test-wise Summary with Prices
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('LAB TEST SUMMARY (COUNT & PRICE)', margin, y);
  y += 4;

  const drawSummaryHeader = () => {
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y, contentWidth, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text('#', margin + 2, y + 4.8);
    doc.text('LAB TEST NAME', margin + 12, y + 4.8);
    doc.text('COUNT', margin + 118, y + 4.8, { align: 'right' });
    doc.text('UNIT PRICE (Rs.)', margin + 150, y + 4.8, { align: 'right' });
    doc.text('TOTAL PRICE (Rs.)', pageWidth - margin - 2, y + 4.8, { align: 'right' });
    y += 8.5;
  };

  drawSummaryHeader();

  if (topTests.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('No lab tests prescribed in the selected period.', margin + 2, y + 3);
    y += 10;
  } else {
    topTests.forEach((t, idx) => {
      if (y > pageHeight - 22) {
        doc.addPage();
        drawHeader(false);
        drawSummaryHeader();
      }
      if (idx % 2 === 1) {
        doc.setFillColor(250, 250, 252);
        doc.rect(margin, y - 3.5, contentWidth, 6, 'F');
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text(String(idx + 1), margin + 2, y);
      doc.setFont('helvetica', 'bold');
      doc.text(String(t.testName || '-').slice(0, 52), margin + 12, y);
      doc.setFont('helvetica', 'normal');
      doc.text(String(t.count || 0), margin + 118, y, { align: 'right' });
      doc.text(Number(t.unitPrice || 0).toFixed(2), margin + 150, y, { align: 'right' });
      doc.setFont('helvetica', 'bold');
      doc.text(Number(t.totalPrice || 0).toFixed(2), pageWidth - margin - 2, y, { align: 'right' });
      y += 6;
    });

    y += 1;
    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(167, 243, 208);
    doc.rect(margin, y, contentWidth, 7.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(6, 95, 70);
    doc.text('GRAND TOTAL', margin + 12, y + 5.2);
    doc.text(String(totalTestsPrescribed || 0), margin + 118, y + 5.2, { align: 'right' });
    doc.text(`Rs. ${Number(totalLabAmount || 0).toFixed(2)}`, pageWidth - margin - 2, y + 5.2, { align: 'right' });
    y += 13;
  }

  // Section 2: Patient-wise Lab Orders
  if (labTestDetails.length > 0) {
    if (y > pageHeight - 30) {
      doc.addPage();
      drawHeader(false);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text('PATIENT-WISE LAB TEST DETAILS', margin, y);
    y += 4;

    const drawDetailHeader = () => {
      doc.setFillColor(241, 245, 249);
      doc.rect(margin, y, contentWidth, 7, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(51, 65, 85);
      doc.text('DATE', margin + 2, y + 4.8);
      doc.text('PATIENT & UHID', margin + 26, y + 4.8);
      doc.text('LAB TEST', margin + 88, y + 4.8);
      doc.text('PRICE (Rs.)', margin + 158, y + 4.8, { align: 'right' });
      doc.text('STATUS', pageWidth - margin - 2, y + 4.8, { align: 'right' });
      y += 8.5;
    };

    drawDetailHeader();

    labTestDetails.forEach((item, idx) => {
      if (y > pageHeight - 16) {
        doc.addPage();
        drawHeader(false);
        drawDetailHeader();
      }
      if (idx % 2 === 1) {
        doc.setFillColor(250, 250, 252);
        doc.rect(margin, y - 3.5, contentWidth, 6, 'F');
      }
      const dStr = item.date ? new Date(item.date).toLocaleDateString('en-IN') : '-';
      const patStr = `${String(item.patientName || 'Patient').slice(0, 18)}${item.uhid ? ` (${item.uhid})` : ''}`;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(15, 23, 42);
      doc.text(dStr, margin + 2, y);
      doc.text(patStr.slice(0, 28), margin + 26, y);
      doc.setFont('helvetica', 'bold');
      doc.text(String(item.testName || '-').slice(0, 34), margin + 88, y);
      doc.text(Number(item.price || 0).toFixed(2), margin + 158, y, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      doc.text(String(item.paymentStatus || 'Unpaid'), pageWidth - margin - 2, y, { align: 'right' });
      y += 6;
    });
  }

  const totalPages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(107, 114, 128);
    doc.text('Medora360 Enterprise Hospital Management System', margin, pageHeight - 6);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 6, { align: 'right' });
  }

  const cleanDoc = String(doctor.doctorName || doctor.username || 'Doctor').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Doctor_Lab_Tests_${cleanDoc}.pdf`);
};
