import { useEffect, useRef, useState } from 'react';
import { Download, FileText, Printer, X } from 'lucide-react';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import toast from 'react-hot-toast';
import client from '../api/client';
import { sanitizeClonedDocumentForPdf } from '../utils/pdfUtils';

const fmtAmt = (val) =>
  Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const DoctorWisePrintModal = ({
  isOpen,
  onClose,
  rows = [],
  totals = {},
  periodLabel = '',
  sourceLabel = 'All Sources',
  hospitalName = 'Hospital'
}) => {
  const [hospital, setHospital] = useState(null);
  const [letterheadMode, setLetterheadMode] = useState('system'); // 'system' | 'preprinted' | 'photo'
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const printAreaRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    let mounted = true;
    client.get('/admin/hospital-settings')
      .then(({ data }) => {
        if (!mounted || !data?.data) return;
        const hs = data.data;
        setHospital(hs);
        if (hs.letterheadType === 'custom' && hs.customLetterheadUrl) {
          setLetterheadMode('photo');
        } else if ((hs.letterheadType === 'photo' || hs.useSystemLetterhead === false) && hs.letterheadImageUrl) {
          setLetterheadMode('photo');
        } else {
          setLetterheadMode('system');
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const photoUrl = hospital?.customLetterheadUrl || hospital?.letterheadImageUrl || '';
  const hasPhotoLetterhead = Boolean(photoUrl && hospital?.customLetterheadFileType !== 'pdf');

  const phoneDisplay = Array.isArray(hospital?.phoneNumbers) && hospital.phoneNumbers.length > 0
    ? hospital.phoneNumbers.map((p) => (typeof p === 'object' ? (p.name ? `${p.name}: ${p.number}` : p.number) : p)).filter(Boolean).join(', ')
    : (Array.isArray(hospital?.mobileNumbers) ? hospital.mobileNumbers.join(', ') : (hospital?.mobileNumbers || ''));

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    if (!printAreaRef.current) return;
    setDownloadingPdf(true);
    try {
      const canvas = await html2canvas(printAreaRef.current, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        onclone: (clonedDoc) => sanitizeClonedDocumentForPdf(clonedDoc)
      });
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pdfW = pdf.internal.pageSize.getWidth();
      const pdfH = pdf.internal.pageSize.getHeight();
      const imgH = (canvas.height * pdfW) / canvas.width;

      let heightLeft = imgH;
      let position = 0;
      pdf.addImage(imgData, 'PNG', 0, position, pdfW, imgH);
      heightLeft -= pdfH;
      while (heightLeft > 2) {
        position = heightLeft - imgH;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, position, pdfW, imgH);
        heightLeft -= pdfH;
      }

      const safePeriod = String(periodLabel || 'Report').replace(/[^a-zA-Z0-9_-]/g, '_');
      pdf.save(`Doctor_Payment_Mode_Collection_${safePeriod}.pdf`);
      toast.success('Doctor-Wise Collection PDF downloaded');
    } catch (err) {
      console.error('Doctor-Wise PDF export error:', err);
      toast.error('Failed to generate PDF');
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto print:p-0 print:m-0 print:static print:bg-transparent print:backdrop-blur-none print:overflow-visible print:block print:w-full print:h-auto">
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 0 !important;
          }
          body * {
            visibility: hidden !important;
          }
          .doctor-wise-print-area,
          .doctor-wise-print-area * {
            visibility: visible !important;
          }
          .doctor-wise-print-area {
            display: block !important;
            visibility: visible !important;
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            margin: 0 !important;
            padding: 10mm 12mm !important;
            box-sizing: border-box !important;
            border: none !important;
            box-shadow: none !important;
            background: #ffffff !important;
            color: #000000 !important;
          }
          .no-print,
          .no-print *,
          .print\\:hidden,
          .print\\:hidden * {
            display: none !important;
          }
        }
      `}</style>

      <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full border border-orange-100 flex flex-col max-h-[94vh] overflow-hidden print:border-none print:shadow-none print:rounded-none print:max-h-none print:w-full print:max-w-none print:overflow-visible">
        {/* Top Action Bar */}
        <div className="p-4 border-b border-orange-100 bg-orange-50/40 flex flex-wrap items-center justify-between gap-3 no-print print:hidden">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-orange-100 text-orange-700 rounded-xl">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-gray-900">Doctor / Payment Mode Wise Collection</h3>
              <p className="text-[11px] text-gray-500 font-semibold">{periodLabel} • {sourceLabel}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Letterhead Format Selector */}
            <div className="inline-flex rounded-xl border border-orange-200 bg-white p-0.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => setLetterheadMode('system')}
                className={`px-2.5 py-1.5 rounded-lg cursor-pointer transition-all ${
                  letterheadMode === 'system' ? 'bg-orange-500 text-white' : 'text-gray-700 hover:bg-orange-50'
                }`}
              >
                System Generated
              </button>
              <button
                type="button"
                onClick={() => setLetterheadMode('preprinted')}
                className={`px-2.5 py-1.5 rounded-lg cursor-pointer transition-all ${
                  letterheadMode === 'preprinted' ? 'bg-orange-500 text-white' : 'text-gray-700 hover:bg-orange-50'
                }`}
              >
                Pre-Printed
              </button>
              <button
                type="button"
                disabled={!hasPhotoLetterhead}
                onClick={() => setLetterheadMode('photo')}
                title={hasPhotoLetterhead ? 'Use uploaded hospital letterhead image' : 'No image letterhead uploaded in Hospital Settings'}
                className={`px-2.5 py-1.5 rounded-lg cursor-pointer transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                  letterheadMode === 'photo' ? 'bg-orange-500 text-white' : 'text-gray-700 hover:bg-orange-50'
                }`}
              >
                Photo Letterhead
              </button>
            </div>

            <button
              type="button"
              onClick={handlePrint}
              className="bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-xs py-2 px-3.5 rounded-xl shadow-xs cursor-pointer inline-flex items-center gap-1.5"
            >
              <Printer className="h-4 w-4" /> Print
            </button>

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloadingPdf}
              className="bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-extrabold text-xs py-2 px-3.5 rounded-xl shadow-xs cursor-pointer inline-flex items-center gap-1.5"
            >
              <Download className="h-4 w-4" /> {downloadingPdf ? 'Generating...' : 'Download PDF'}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-full cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable A4 Preview */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-gray-100/70 flex justify-center print:bg-white print:p-0 print:overflow-visible">
          <div
            ref={printAreaRef}
            className="doctor-wise-print-area bg-white w-full max-w-[210mm] min-h-[270mm] p-8 sm:p-10 border border-gray-300 shadow-md text-gray-900 font-sans relative print:w-full print:max-w-none print:shadow-none print:border-none print:m-0"
            style={{ fontFamily: "'Inter', Arial, sans-serif" }}
          >
            {/* Letterhead Header */}
            {letterheadMode === 'photo' && hasPhotoLetterhead ? (
              <div className="mb-4 pb-2 border-b-2 border-black">
                <img
                  src={photoUrl}
                  alt="Hospital Letterhead"
                  crossOrigin="anonymous"
                  className="w-full object-fill block"
                  style={{ maxHeight: `${(hospital?.letterheadHeaderHeight || 4.2) * 28}px` }}
                />
              </div>
            ) : letterheadMode === 'preprinted' ? (
              <div
                style={{
                  height: `${Math.max(24, Number(hospital?.customLetterheadHeaderHeight || 36))}mm`
                }}
              />
            ) : (
              <div className="border-b-2 border-black pb-4 mb-4 flex justify-between items-start gap-4">
                <div className="flex items-center gap-3.5">
                  {hospital?.logoUrl && (
                    <img
                      src={hospital.logoUrl}
                      alt="Hospital Logo"
                      crossOrigin="anonymous"
                      className="h-14 w-14 object-contain"
                    />
                  )}
                  <div>
                    <h1 className="text-xl font-black uppercase tracking-tight text-black">
                      {hospital?.hospitalName || hospitalName || 'HOSPITAL'}
                    </h1>
                    {hospital?.hospitalHeading && (
                      <p className="text-[11px] font-bold text-gray-700 -mt-0.5 uppercase tracking-wide">
                        {hospital.hospitalHeading}
                      </p>
                    )}
                    {hospital?.address && (
                      <p className="text-[10px] text-gray-600 mt-0.5 max-w-sm leading-tight">
                        {hospital.address}
                      </p>
                    )}
                  </div>
                </div>
                <div className="text-right text-[10px] text-gray-800 space-y-0.5 font-semibold shrink-0">
                  {phoneDisplay && <p>Phone: {phoneDisplay}</p>}
                  {hospital?.emailAddress && <p>Email: {hospital.emailAddress}</p>}
                  {hospital?.dlNumber && <p>DL No: {hospital.dlNumber}</p>}
                  {hospital?.website && <p>Website: {hospital.website}</p>}
                  {hospital?.gstNumber && <p>GSTIN: {hospital.gstNumber}</p>}
                </div>
              </div>
            )}

            {/* Report Title */}
            <div className="text-center my-4">
              <h2 className="text-sm font-black uppercase tracking-wider text-black">
                DOCTOR / PAYMENT MODE WISE COLLECTION
              </h2>
              <p className="text-xs text-gray-600 font-semibold mt-1">
                Period: {periodLabel} &nbsp;|&nbsp; Source: {sourceLabel}
              </p>
            </div>

            {/* Table */}
            <table className="w-full border-collapse border border-black text-xs mt-4">
              <thead>
                <tr className="bg-gray-100 font-extrabold text-black border-b border-black">
                  <th className="border border-black p-2 text-left">Doctor</th>
                  <th className="border border-black p-2 text-right">Cash (₹)</th>
                  <th className="border border-black p-2 text-right">Credit Card (₹)</th>
                  <th className="border border-black p-2 text-right">Debit Card (₹)</th>
                  <th className="border border-black p-2 text-right">UPI (₹)</th>
                  <th className="border border-black p-2 text-right">Net Banking (₹)</th>
                  <th className="border border-black p-2 text-right">Total (₹)</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.doctorName}>
                    <td className="border border-black p-2 font-bold text-black">{r.doctorName}</td>
                    <td className="border border-black p-2 text-right">{fmtAmt(r.cash)}</td>
                    <td className="border border-black p-2 text-right">{fmtAmt(r.creditCard)}</td>
                    <td className="border border-black p-2 text-right">{fmtAmt(r.debitCard)}</td>
                    <td className="border border-black p-2 text-right">{fmtAmt(r.upi)}</td>
                    <td className="border border-black p-2 text-right">{fmtAmt(r.netBanking)}</td>
                    <td className="border border-black p-2 text-right font-black text-black">{fmtAmt(r.total)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-emerald-50 font-black border-t-2 border-black">
                  <td className="border border-black p-2 uppercase text-black">Total</td>
                  <td className="border border-black p-2 text-right text-black">{fmtAmt(totals.cash)}</td>
                  <td className="border border-black p-2 text-right text-black">{fmtAmt(totals.creditCard)}</td>
                  <td className="border border-black p-2 text-right text-black">{fmtAmt(totals.debitCard)}</td>
                  <td className="border border-black p-2 text-right text-black">{fmtAmt(totals.upi)}</td>
                  <td className="border border-black p-2 text-right text-black">{fmtAmt(totals.netBanking)}</td>
                  <td className="border border-black p-2 text-right text-black">{fmtAmt(totals.total)}</td>
                </tr>
              </tfoot>
            </table>

            <div className="mt-8 pt-4 border-t border-gray-300 flex justify-between items-center text-[10px] text-gray-500 font-semibold">
              <span>Generated on: {new Date().toLocaleString('en-GB')}</span>
              <span>Authorized Signatory</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DoctorWisePrintModal;
