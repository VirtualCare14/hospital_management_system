import React, { useState, useEffect, useRef } from 'react';
import { Printer, X, Loader2 } from 'lucide-react';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { useAuth } from '../context/AuthContext';
import client from '../api/client';
import { openPdfPrintWindow, sanitizeClonedDocumentForPdf } from '../utils/pdfUtils';

// Trims empty top whitespace rows from html2canvas output before placing on PDF
function trimCanvasTopWhitespace(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const width = canvas.width;
  const height = canvas.height;
  const maxScanHeight = Math.min(height, Math.round(height * 0.35));
  const imgData = ctx.getImageData(0, 0, width, maxScanHeight);
  const data = imgData.data;

  let firstContentY = 0;
  for (let y = 0; y < maxScanHeight; y++) {
    let rowHasContent = false;
    const rowOffset = y * width * 4;
    for (let x = 0; x < width; x++) {
      const idx = rowOffset + x * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const a = data[idx + 3];

      // If pixel is not white and not transparent, it's content
      if (a > 20 && (r < 240 || g < 240 || b < 240)) {
        rowHasContent = true;
        break;
      }
    }
    if (rowHasContent) {
      firstContentY = y;
      break;
    }
  }

  // If there's top whitespace (more than 2px), crop it out flush
  if (firstContentY > 2) {
    const trimmedCanvas = document.createElement('canvas');
    trimmedCanvas.width = width;
    trimmedCanvas.height = height - firstContentY;
    const trimmedCtx = trimmedCanvas.getContext('2d');
    if (trimmedCtx) {
      trimmedCtx.fillStyle = '#ffffff';
      trimmedCtx.fillRect(0, 0, trimmedCanvas.width, trimmedCanvas.height);
      trimmedCtx.drawImage(
        canvas,
        0, firstContentY, width, height - firstContentY,
        0, 0, width, height - firstContentY
      );
      return trimmedCanvas;
    }
  }
  return canvas;
}

// Utility to convert number to words
function amountInWords(num) {
  const n = Math.round(num || 0);
  if (n === 0) return 'Zero rupees only';
  const a = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'
  ];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const inWords = (val) => {
    if (val < 20) return a[val];
    if (val < 100) return b[Math.floor(val / 10)] + (val % 10 !== 0 ? ' ' + a[val % 10] : '');
    if (val < 1000) return a[Math.floor(val / 100)] + ' Hundred' + (val % 100 !== 0 ? ' ' + inWords(val % 100) : '');
    if (val < 100000) return inWords(Math.floor(val / 1000)) + ' Thousand' + (val % 1000 !== 0 ? ' ' + inWords(val % 1000) : '');
    if (val < 10000000) return inWords(Math.floor(val / 100000)) + ' Lakh' + (val % 100000 !== 0 ? ' ' + inWords(val % 100000) : '');
    return inWords(Math.floor(val / 10000000)) + ' Crore' + (val % 10000000 !== 0 ? ' ' + inWords(val % 10000000) : '');
  };

  const words = inWords(n);
  return `${words.charAt(0).toUpperCase() + words.slice(1).toLowerCase()} rupees only`;
}

export default function LabBillReceipt({ billData, hospitalSettings: initialHospital, onClose }) {
  const { user } = useAuth();
  const [hospital, setHospital] = useState(initialHospital || null);
  const [letterheadMode, setLetterheadMode] = useState('system');
  const [isPrintingPdf, setIsPrintingPdf] = useState(false);
  const printAreaRef = useRef(null);

  useEffect(() => {
    if (hospital) {
      const hasPhoto = Boolean(hospital.letterheadImageUrl);
      const preferPhoto = hasPhoto && (hospital.letterheadType === 'photo' || hospital.letterheadType === 'image' || !hospital.useSystemLetterhead);
      setLetterheadMode(preferPhoto ? 'photo' : 'system');
    }
  }, [hospital]);

  useEffect(() => {
    if (!hospital) {
      // Fetch Hospital Settings from Admin module
      client.get('/admin/hospital-settings')
        .then((res) => {
          if (res && res.data) {
            const hospData = res.data.data || res.data;
            setHospital(hospData);
          }
        })
        .catch(() => {});
    }
  }, [hospital]);

  if (!billData) return null;

  const {
    billNo = '1072',
    categoryBadge = 'L1',
    patientName = 'Mr. Ravi Shukla',
    ageSex = '25 YRS / M',
    mobileNumber = '8949895216',
    referredBy = 'Self',
    date = new Date().toLocaleDateString('en-GB'),
    time,
    receivedBy: rawReceivedBy,
    paymentMode,
    investigations = [
      { sno: 1, name: 'Dengue IgG', amount: 100 }
    ],
    totalAmount = 100,
    amountPaid = 100,
    balanceDue = 0
  } = billData;

  const receivedBy = rawReceivedBy || user?.doctorName || user?.name || user?.username || 'Staff';

  const hospitalName = hospital?.hospitalName || user?.hospitalName || 'Prayascare Hospital';
  
  // Format hospital contact numbers
  const getHospitalPhone = () => {
    const phones = [];
    if (Array.isArray(hospital?.mobileNumbers) && hospital.mobileNumbers.length > 0) {
      phones.push(...hospital.mobileNumbers.filter(Boolean));
    }
    if (Array.isArray(hospital?.phoneNumbers) && hospital.phoneNumbers.length > 0) {
      hospital.phoneNumbers.forEach(p => {
        const num = typeof p === 'object' ? p.number : p;
        if (num && !phones.includes(num)) phones.push(num);
      });
    }
    if (hospital?.phone && !phones.includes(hospital.phone)) {
      phones.push(hospital.phone);
    }
    if (hospital?.alternateMobileNumber && !phones.includes(hospital.alternateMobileNumber)) {
      phones.push(hospital.alternateMobileNumber);
    }
    return phones.length > 0 ? phones.join(', ') : (hospital?.phone || '');
  };

  const hospitalPhone = getHospitalPhone();
  const logoUrl = hospital?.logoUrl || '';

  const handlePrint = async () => {
    if (isPrintingPdf) return;
    setIsPrintingPdf(true);
    try {
      if (printAreaRef.current) {
        const rawCanvas = await html2canvas(printAreaRef.current, {
          scale: 2.5,
          useCORS: true,
          logging: false,
          backgroundColor: '#ffffff',
          imageTimeout: 15000,
          scrollX: 0,
          scrollY: 0,
          onclone: (clonedDoc) => {
            if (typeof sanitizeClonedDocumentForPdf === 'function') {
              sanitizeClonedDocumentForPdf(clonedDoc);
            }
            const clonedPrintArea = clonedDoc.querySelector('.lab-receipt-print-area');
            if (clonedPrintArea) {
              clonedPrintArea.style.border = 'none';
              clonedPrintArea.style.borderTop = 'none';
              clonedPrintArea.style.paddingTop = '0px';
              clonedPrintArea.style.marginTop = '0px';
              clonedPrintArea.style.boxShadow = 'none';
            }
            const wrappers = clonedDoc.querySelectorAll('.fixed, [class*="animate-in"]');
            wrappers.forEach((el) => {
              el.style.transform = 'none';
              el.style.animation = 'none';
              el.style.marginTop = '0px';
              el.style.paddingTop = '0px';
            });
          }
        });

        // Auto-trim any blank canvas rows above header to eliminate top gap
        const canvas = trimCanvasTopWhitespace(rawCanvas);

        const imgData = canvas.toDataURL('image/png');
        const pdf = new jsPDF('p', 'mm', 'a4');
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
        pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
        pdf.autoPrint();
        openPdfPrintWindow(pdf, `Lab Bill Receipt - ${billNo}`);
        setIsPrintingPdf(false);
        return;
      }
    } catch (err) {
      console.warn('PDF print error, falling back to window.print():', err);
    } finally {
      setIsPrintingPdf(false);
    }
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto print:p-0 print:m-0 print:static print:bg-transparent print:backdrop-blur-none print:overflow-visible print:block print:w-full print:h-auto">
      {/* Dynamic isolated print styles */}
      <style>{`
        @media print {
          @page {
            margin: 0;
            size: portrait;
          }

          html, body {
            background: #ffffff !important;
            color: #000000 !important;
            margin: 0 !important;
            padding: 0 !important;
            width: 100% !important;
            height: auto !important;
            min-height: 100% !important;
            overflow: visible !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }

          body * {
            visibility: hidden !important;
          }

          .lab-receipt-print-area,
          .lab-receipt-print-area *,
          .print-area,
          .print-area * {
            visibility: visible !important;
          }

          .lab-receipt-print-area {
            display: block !important;
            visibility: visible !important;
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            right: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            padding: 6mm 10mm 8mm 10mm !important;
            margin: 0 !important;
            border: none !important;
            border-top: none !important;
            box-shadow: none !important;
            background: #ffffff !important;
            color: #000000 !important;
            font-size: 11px !important;
            line-height: 1.35 !important;
            page-break-after: avoid !important;
            page-break-inside: avoid !important;
          }

          .no-print,
          .no-print *,
          .print\\:hidden,
          .print\\:hidden * {
            display: none !important;
          }
        }
      `}</style>

      <div className="bg-white border border-slate-200 rounded-xl shadow-2xl max-w-3xl w-full p-6 space-y-6 animate-in fade-in zoom-in-95 my-8 print:p-0 print:m-0 print:border-none print:shadow-none print:rounded-none print:w-full print:max-w-none print:space-y-0 print:static print:bg-transparent">
        
        {/* ACTION BAR (Hidden when printing) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 no-print print:hidden">
          <h3 className="text-base font-bold text-slate-800">Lab Bill Receipt</h3>
          <div className="flex items-center gap-2">
            <select
              value={letterheadMode}
              onChange={(e) => setLetterheadMode(e.target.value)}
              className="text-xs font-bold border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 text-slate-800 cursor-pointer"
              title="Select Header Style"
            >
              <option value="system">System Letterhead</option>
              <option value="photo">Photo Letterhead</option>
            </select>
            <button
              onClick={() => window.print()}
              className="px-3.5 py-1.5 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-xs font-bold cursor-pointer transition-colors flex items-center gap-1.5 shadow-xs"
              title="Print Receipt"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print</span>
            </button>
            <button
              onClick={onClose}
              className="px-3.5 py-1.5 border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-lg text-xs font-bold cursor-pointer transition-colors"
            >
              Close
            </button>
          </div>
        </div>

        {/* PRINTABLE RECEIPT CONTENT CONTAINER */}
        <div 
          ref={printAreaRef}
          className="lab-receipt-print-area print-area bg-white text-slate-900 font-sans px-4 py-2 space-y-3 border-0 rounded-lg print:border-none print:p-0 print:m-0 print:w-full"
        >
          
          {/* HEADER: Hospital details / Photo Letterhead from Admin module */}
          {(() => {
            const rawH = Number(hospital?.letterheadHeaderHeight || 4.2);
            const photoLhHeightPx = rawH <= 20 ? Math.round(rawH * 28) : rawH;
            if (letterheadMode === 'photo' && hospital?.letterheadImageUrl) {
              return (
                <div className="border-b-2 border-slate-800 pb-3">
                  <img
                    src={hospital.letterheadImageUrl}
                    alt="Hospital Letterhead"
                    crossOrigin="anonymous"
                    className="w-full object-contain block"
                    style={{ width: '100%', maxHeight: `${photoLhHeightPx}px`, height: 'auto' }}
                  />
                </div>
              );
            }
            return (
              <div className="flex items-start justify-between gap-4 border-b-2 border-slate-800 pb-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  {logoUrl && (
                    <img
                      src={logoUrl}
                      alt="Hospital Logo"
                      crossOrigin="anonymous"
                      className="h-14 w-14 object-contain shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <h1 className="text-xl font-black text-slate-900 uppercase tracking-tight leading-tight">
                      {hospitalName}
                    </h1>
                    {hospital?.hospitalHeading && (
                      <p className="text-[11px] font-bold text-slate-600 mt-0.5">{hospital.hospitalHeading}</p>
                    )}
                    {hospital?.address && (
                      <p className="text-[11px] text-slate-600 mt-0.5 max-w-sm leading-snug">{hospital.address}</p>
                    )}
                  </div>
                </div>
                <div className="text-right text-[11px] text-slate-700 space-y-0.5 font-semibold shrink-0">
                  {hospitalPhone && <p>Phone: {hospitalPhone}</p>}
                  {hospital?.emailAddress && <p>Email: {hospital.emailAddress}</p>}
                  {hospital?.website && <p>Website: {hospital.website}</p>}
                  {hospital?.gstNumber && <p>GSTIN: {hospital.gstNumber}</p>}
                </div>
              </div>
            );
          })()}

          {/* BILL NO */}
          <div className="py-1 flex items-center justify-between">
            <p className="text-xs font-bold text-slate-900">
              Bill / Reg. No. {billNo}
            </p>
            {time && (
              <p className="text-[11px] text-slate-500 font-medium">
                Time: {time}
              </p>
            )}
          </div>

          {/* PATIENT DETAILS GRID */}
          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 border-t border-b border-slate-300 py-2.5 text-xs font-semibold text-slate-800">
            <div>
              <span className="text-slate-900">Name : </span>
              <span className="font-extrabold">{patientName}</span>
            </div>
            <div>
              <span className="text-slate-900">Referred by : </span>
              <span className="font-extrabold">{referredBy}</span>
            </div>

            <div>
              <span className="text-slate-900">Age / Sex : </span>
              <span className="font-extrabold">{ageSex}</span>
            </div>
            <div>
              <span className="text-slate-900">Date : </span>
              <span className="font-extrabold">{date}</span>
            </div>

            <div>
              <span className="text-slate-900">Mobile number : </span>
              <span className="font-extrabold">{mobileNumber}</span>
            </div>
            <div>
              <span className="text-slate-900">Received by : </span>
              <span className="font-extrabold">{receivedBy}</span>
            </div>
          </div>

          {/* INVESTIGATIONS TABLE */}
          <div className="pt-1">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b-2 border-slate-900 text-slate-900 font-extrabold">
                  <th className="py-1.5 w-14">S. NO.</th>
                  <th className="py-1.5">INVESTIGATIONS</th>
                  <th className="py-1.5 text-right w-24">AMOUNT</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-slate-800 font-semibold">
                {investigations.map((item, idx) => (
                  <tr key={idx}>
                    <td className="py-1.5">{item.sno || idx + 1}.</td>
                    <td className="py-1.5">{item.name}</td>
                    <td className="py-1.5 text-right font-extrabold text-slate-900">
                      Rs.{item.amount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* SUMMARY TOTALS ON RIGHT */}
          <div className="pt-2 border-t border-slate-300 flex justify-end">
            <div className="w-72 space-y-1.5 text-xs font-semibold text-slate-800">
              <div className="flex justify-between py-0.5 border-b border-slate-200">
                <span>Total amount</span>
                <span className="font-extrabold text-slate-900">Rs.{totalAmount}</span>
              </div>
              <div className="flex justify-between py-0.5 border-b border-slate-200">
                <span>Amount paid</span>
                <span className="font-extrabold text-slate-900">Rs.{amountPaid}</span>
              </div>
              {Number(balanceDue) > 0 && (
                <div className="flex justify-between py-0.5 border-b border-slate-200 text-red-600 font-bold">
                  <span>Balance Due</span>
                  <span>Rs.{balanceDue}</span>
                </div>
              )}
              {paymentMode && (
                <div className="flex justify-between py-0.5 border-b border-slate-200">
                  <span>Payment Mode</span>
                  <span className="font-extrabold text-slate-900">{paymentMode}</span>
                </div>
              )}
              <div className="flex justify-between py-0.5 border-b border-slate-200">
                <span>Amount Paid (in words):</span>
                <span className="font-bold text-slate-900 text-[11px] text-right pl-2">
                  {amountInWords(amountPaid)}
                </span>
              </div>
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}
