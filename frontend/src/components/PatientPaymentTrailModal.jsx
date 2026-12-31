import { useEffect, useState } from 'react';
import { Download, History, Loader2, Search, User, X } from 'lucide-react';
import jsPDF from 'jspdf';
import toast from 'react-hot-toast';
import client from '../api/client';

const formatDateTime = (val) => {
  if (!val) return '-';
  const d = new Date(val);
  if (isNaN(d.getTime())) return '-';
  const datePart = d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
  const timePart = d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
  return `${datePart} • ${timePart}`;
};

const PatientPaymentTrailModal = ({
  isOpen,
  onClose,
  trailEndpoint = '/admin/patient-payment-trail',
  initialUhid = '',
  hospitalName = 'Hospital'
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState([]);
  const [loadingTrail, setLoadingTrail] = useState(false);
  const [trailData, setTrailData] = useState(null);

  const loadTrailByPatient = async ({ patientId = '', uhid = '' }) => {
    if (!patientId && !uhid) return;
    setLoadingTrail(true);
    try {
      const params = new URLSearchParams();
      if (patientId) params.set('patientId', patientId);
      else if (uhid) params.set('uhid', uhid);
      const { data } = await client.get(`${trailEndpoint}?${params.toString()}`);
      setTrailData(data);
      setSearchResults([]);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load patient payment trail');
    } finally {
      setLoadingTrail(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    if (initialUhid) {
      setSearchQuery(initialUhid);
      loadTrailByPatient({ uhid: initialUhid });
    } else {
      setSearchQuery('');
      setSearchResults([]);
      setTrailData(null);
    }
  }, [isOpen, initialUhid]);

  useEffect(() => {
    if (!isOpen) return;
    const q = searchQuery.trim();
    if (!q || (trailData?.patient?.uhid && q === trailData.patient.uhid)) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const { data } = await client.get(`${trailEndpoint}?query=${encodeURIComponent(q)}`);
        setSearchResults(data?.patients || []);
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [isOpen, searchQuery, trailEndpoint, trailData?.patient?.uhid]);

  if (!isOpen) return null;

  const pat = trailData?.patient;
  const summary = trailData?.summary || {};
  const trail = trailData?.trail || [];
  const latestAdm = Array.isArray(trailData?.admissions) && trailData.admissions.length > 0 ? trailData.admissions[0] : null;

  const handleDownloadPdf = () => {
    if (!pat) return;
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      doc.setFontSize(14);
      doc.setFont('helvetica', 'bold');
      doc.text(hospitalName || 'Hospital', 14, 15);
      doc.setFontSize(11);
      doc.text('Patient Payment Trail', 14, 22);

      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.text(`Patient: ${pat.patientName}   |   UHID: ${pat.uhid || '-'}   |   Mobile: ${pat.mobile || '-'}`, 14, 29);
      if (latestAdm?.ipdNumber) {
        doc.text(`IPD No: ${latestAdm.ipdNumber} (${latestAdm.status || '-'})`, 14, 34);
      }
      const sumY = latestAdm?.ipdNumber ? 40 : 35;
      doc.setFont('helvetica', 'bold');
      doc.text(
        `Total Billed: Rs. ${Number(summary.totalBilled || 0).toFixed(2)}   |   Total Paid: Rs. ${Number(summary.totalPaid || 0).toFixed(2)}   |   Remaining Due: Rs. ${Number(summary.remainingDue || 0).toFixed(2)}`,
        14,
        sumY
      );

      let y = sumY + 6;
      const colX = [14, 52, 92, 120, 140, 162, 184];
      const headers = ['Date & Time', 'Stage', 'Ref #', 'Mode', 'Billed', 'Paid', 'Balance'];

      const drawHeader = (posY) => {
        doc.setFillColor(234, 88, 12);
        doc.rect(14, posY - 4, 182, 6.5, 'F');
        doc.setFontSize(8);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(255, 255, 255);
        headers.forEach((h, i) => {
          doc.text(h, colX[i], posY, i >= 4 ? { align: 'right' } : undefined);
        });
        doc.setTextColor(0, 0, 0);
        return posY + 6;
      };

      // Adjust right-aligned columns to end of their column
      const drawRow = (posY, row) => {
        doc.setFontSize(7.5);
        doc.setFont('helvetica', 'normal');
        doc.text(String(formatDateTime(row.date)).slice(0, 22), 14, posY);
        doc.text(String(row.stage || '-').slice(0, 24), 52, posY);
        doc.text(String(row.referenceNo || '-').slice(0, 16), 92, posY);
        doc.text(String(row.paymentMode || '-').slice(0, 12), 120, posY);
        doc.text(Number(row.billedAmount || 0) > 0 ? Number(row.billedAmount).toFixed(2) : '-', 156, posY, { align: 'right' });
        doc.text(Number(row.paidAmount || 0) > 0 ? Number(row.paidAmount).toFixed(2) : '-', 176, posY, { align: 'right' });
        doc.setFont('helvetica', 'bold');
        doc.text(Number(row.runningBalance || 0).toFixed(2), 196, posY, { align: 'right' });
        doc.setDrawColor(230, 230, 230);
        doc.line(14, posY + 1.8, 196, posY + 1.8);
      };

      doc.setFillColor(234, 88, 12);
      doc.rect(14, y - 4, 182, 6.5, 'F');
      doc.setFontSize(8);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(255, 255, 255);
      doc.text('Date & Time', 14, y);
      doc.text('Stage', 52, y);
      doc.text('Ref #', 92, y);
      doc.text('Mode', 120, y);
      doc.text('Billed', 156, y, { align: 'right' });
      doc.text('Paid', 176, y, { align: 'right' });
      doc.text('Balance', 196, y, { align: 'right' });
      doc.setTextColor(0, 0, 0);
      y += 6;

      trail.forEach((r) => {
        if (y > 280) {
          doc.addPage();
          y = drawHeader(15);
        }
        drawRow(y, r);
        y += 5.5;
      });

      doc.save(`Payment_Trail_${pat.uhid || pat.patientName || 'Patient'}.pdf`);
      toast.success('Payment Trail PDF downloaded');
    } catch (err) {
      console.error(err);
      toast.error('Failed to generate Payment Trail PDF');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-2xl shadow-2xl border border-orange-100 w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-orange-50/70 border-b border-orange-100 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-black text-gray-900 flex items-center gap-2">
              <History className="h-5 w-5 text-orange-600" />
              <span>Patient Payment Trail</span>
            </h3>
            <p className="text-xs text-gray-500 font-medium">
              Search any patient by Name, UHID, Mobile, or IPD No to view every advance, payment, charge, and remaining balance.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {pat && (
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download PDF</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-white border border-gray-200 hover:bg-gray-100 text-gray-600 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Search Bar */}
        <div className="p-4 border-b border-gray-100 bg-white relative">
          <div className="relative">
            <Search className="h-4 w-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search patient by Name, UHID, Mobile, or IPD Number..."
              className="w-full h-10 pl-10 pr-10 rounded-xl border border-gray-300 text-xs font-bold text-gray-800 focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
            />
            {searching && <Loader2 className="h-4 w-4 text-orange-500 animate-spin absolute right-3.5 top-1/2 -translate-y-1/2" />}
          </div>

          {searchResults.length > 0 && (
            <div className="mt-2 border border-orange-200 rounded-xl bg-white shadow-lg max-h-56 overflow-y-auto divide-y divide-gray-100">
              {searchResults.map((p) => (
                <button
                  key={p._id}
                  type="button"
                  onClick={() => {
                    setSearchQuery(p.uhid || p.patientName);
                    loadTrailByPatient({ patientId: p._id });
                  }}
                  className="w-full text-left px-4 py-2.5 hover:bg-orange-50 flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div>
                    <p className="text-xs font-bold text-gray-900">{p.patientName}</p>
                    <p className="text-[11px] text-gray-500">
                      {p.gender || '-'} • {p.age ? `${p.age} yrs` : '-'} • {p.mobile || '-'}
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded-lg bg-orange-100 text-orange-800 font-mono text-[11px] font-bold">
                    {p.uhid || 'No UHID'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
          {loadingTrail ? (
            <div className="py-12 flex flex-col items-center justify-center text-gray-500 gap-2">
              <Loader2 className="h-6 w-6 animate-spin text-orange-500" />
              <span className="text-xs font-bold">Loading patient payment trail...</span>
            </div>
          ) : !pat ? (
            <div className="py-12 text-center text-xs font-semibold text-gray-400">
              Search and select a patient above to view their complete payment trail.
            </div>
          ) : (
            <>
              {/* Patient Info */}
              <div className="bg-gray-50 border border-gray-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center">
                    <User className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-black text-gray-900">{pat.patientName}</h4>
                      {pat.uhid && (
                        <span className="px-2 py-0.5 rounded bg-orange-100 text-orange-800 font-mono text-[11px] font-bold">
                          {pat.uhid}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 font-medium">
                      Mobile: {pat.mobile || '-'} • {pat.gender || '-'} {pat.age ? `(${pat.age} yrs)` : ''}
                    </p>
                  </div>
                </div>
                {latestAdm && (
                  <div className="text-right">
                    <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-800 text-xs font-extrabold border border-indigo-200">
                      IPD: {latestAdm.ipdNumber} • {latestAdm.status}
                    </span>
                  </div>
                )}
              </div>

              {/* Financial KPIs */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-[10px] font-extrabold uppercase text-slate-500">Total Billed / Charges</p>
                  <p className="text-lg font-black text-slate-900 mt-1">₹{Number(summary.totalBilled || 0).toFixed(2)}</p>
                </div>
                <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200">
                  <p className="text-[10px] font-extrabold uppercase text-blue-700">Total Advance Given</p>
                  <p className="text-lg font-black text-blue-900 mt-1">₹{Number(summary.totalAdvance || 0).toFixed(2)}</p>
                </div>
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
                  <p className="text-[10px] font-extrabold uppercase text-emerald-700">Total Paid (Received)</p>
                  <p className="text-lg font-black text-emerald-900 mt-1">₹{Number(summary.totalPaid || 0).toFixed(2)}</p>
                </div>
                <div className={`p-3.5 rounded-xl border ${Number(summary.remainingDue || 0) > 0 ? 'bg-red-50 border-red-200' : 'bg-emerald-50 border-emerald-200'}`}>
                  <p className={`text-[10px] font-extrabold uppercase ${Number(summary.remainingDue || 0) > 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                    {Number(summary.remainingDue || 0) < 0 ? 'Excess / Advance Credit' : 'Remaining Due'}
                  </p>
                  <p className={`text-lg font-black mt-1 ${Number(summary.remainingDue || 0) > 0 ? 'text-red-800' : 'text-emerald-800'}`}>
                    ₹{Math.abs(Number(summary.remainingDue || 0)).toFixed(2)}
                  </p>
                </div>
              </div>

              {/* Chronological Trail Table */}
              <div className="border border-gray-200 rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
                  <span className="text-xs font-black uppercase tracking-wider text-gray-800">
                    Chronological Payment &amp; Billing Trail ({trail.length})
                  </span>
                </div>
                {trail.length === 0 ? (
                  <div className="p-8 text-center text-xs text-gray-400 italic">
                    No billing or payment transactions recorded for this patient yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-gray-50/70 border-b border-gray-200 text-[10px] font-extrabold uppercase text-gray-500">
                        <tr>
                          <th className="py-2.5 px-3">Date &amp; Time</th>
                          <th className="py-2.5 px-3">Stage / Event</th>
                          <th className="py-2.5 px-3">Reference #</th>
                          <th className="py-2.5 px-3">Mode</th>
                          <th className="py-2.5 px-3 text-right">Billed (₹)</th>
                          <th className="py-2.5 px-3 text-right">Paid (₹)</th>
                          <th className="py-2.5 px-3 text-right">Remaining (₹)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {trail.map((row) => (
                          <tr key={row.id} className="hover:bg-orange-50/20">
                            <td className="py-2.5 px-3 font-semibold text-gray-700 whitespace-nowrap">
                              {formatDateTime(row.date)}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-bold text-gray-900">{row.stage}</div>
                              {row.remarks && <div className="text-[10px] text-gray-500">{row.remarks}</div>}
                            </td>
                            <td className="py-2.5 px-3 font-mono font-bold text-gray-700">{row.referenceNo}</td>
                            <td className="py-2.5 px-3 font-semibold text-gray-700">{row.paymentMode}</td>
                            <td className="py-2.5 px-3 text-right font-bold text-slate-800">
                              {Number(row.billedAmount || 0) > 0 ? `₹${Number(row.billedAmount).toFixed(2)}` : '-'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-extrabold text-emerald-700">
                              {Number(row.paidAmount || 0) > 0 ? `₹${Number(row.paidAmount).toFixed(2)}` : '-'}
                            </td>
                            <td className={`py-2.5 px-3 text-right font-black ${Number(row.runningBalance || 0) > 0 ? 'text-red-700' : 'text-emerald-800'}`}>
                              ₹{Number(row.runningBalance || 0).toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default PatientPaymentTrailModal;
