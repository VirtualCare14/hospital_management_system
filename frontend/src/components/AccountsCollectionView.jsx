import { useEffect, useState, useCallback } from 'react';
import {
  BadgeIndianRupee,
  Download,
  FlaskConical,
  History,
  Pill,
  Stethoscope
} from 'lucide-react';
import toast from 'react-hot-toast';
import client from '../api/client';
import SkeletonCard from './Skeleton/SkeletonCard';
import PatientPaymentTrailModal from './PatientPaymentTrailModal';
import DoctorWisePrintModal from './DoctorWisePrintModal';
import { generatePaymentDetailsPdf } from '../utils/paymentDetailsPdf';

const to24HourTime = (timeStr, amPm) => {
  if (!timeStr || !/^\d{2}:\d{2}$/.test(timeStr)) return '';
  const [hh, mm] = timeStr.split(':').map(Number);
  const h12 = hh % 12;
  const finalH = amPm === 'PM' ? (h12 === 0 ? 12 : h12 + 12) : (h12 === 0 ? 0 : h12);
  return `${String(finalH).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
};

const AccountsCollectionView = ({
  endpoint = '/admin/payment-details',
  hospitalName = '',
  refreshKey = 0
}) => {
  const [paymentPeriod, setPaymentPeriod] = useState('today'); // 'today' | 'yesterday' | 'single' | 'weekly' | 'monthly' | 'custom' | 'all'
  const [paymentSingleDate, setPaymentSingleDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [paymentFromDate, setPaymentFromDate] = useState('');
  const [paymentToDate, setPaymentToDate] = useState('');
  const [paymentFromTime, setPaymentFromTime] = useState('00:00');
  const [paymentFromAmPm, setPaymentFromAmPm] = useState('AM');
  const [paymentToTime, setPaymentToTime] = useState('23:59');
  const [paymentToAmPm, setPaymentToAmPm] = useState('PM');
  const [paymentSource, setPaymentSource] = useState('all'); // 'all' | 'lab' | 'opd' | 'pharmacy' | 'billing' | 'credit'
  const [ledgerSourceFilter, setLedgerSourceFilter] = useState('all');
  const [ledgerLabCatFilter, setLedgerLabCatFilter] = useState('all');
  const [ledgerDoctorFilter, setLedgerDoctorFilter] = useState('all');
  const [ledgerModeFilter, setLedgerModeFilter] = useState('all');
  const [paymentDetailsData, setPaymentDetailsData] = useState(null);
  const [paymentDetailsLoading, setPaymentDetailsLoading] = useState(false);
  const [trailModalOpen, setTrailModalOpen] = useState(false);
  const [trailInitialUhid, setTrailInitialUhid] = useState('');
  const [doctorWisePrintOpen, setDoctorWisePrintOpen] = useState(false);
  const [doctorWisePrintPayload, setDoctorWisePrintPayload] = useState({ rows: [], totals: {}, sourceLabel: 'All Sources' });

  const trailEndpoint = endpoint.includes('/patients/')
    ? '/patients/payment-trail'
    : '/admin/patient-payment-trail';

  const openPatientTrail = (uhidVal = '') => {
    setTrailInitialUhid(uhidVal || '');
    setTrailModalOpen(true);
  };

  const fetchPaymentDetails = useCallback(async (
    periodVal = paymentPeriod,
    singleVal = paymentSingleDate,
    fromVal = paymentFromDate,
    toVal = paymentToDate,
    sourceVal = paymentSource,
    fromTimeVal = paymentFromTime,
    toTimeVal = paymentToTime
  ) => {
    setPaymentDetailsLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('period', periodVal);
      if (periodVal === 'single' && singleVal) params.set('date', singleVal);
      if (periodVal === 'custom') {
        if (fromVal) params.set('startDate', fromVal);
        if (toVal) params.set('endDate', toVal);
      }
      if (['today', 'yesterday', 'single', 'custom'].includes(periodVal)) {
        if (fromTimeVal) params.set('startTime', fromTimeVal);
        if (toTimeVal) params.set('endTime', toTimeVal);
      }

      if (periodVal !== 'all') {
        const toLocalBoundaryIso = (dateStr, timeStr, isEnd) => {
          if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return '';
          const [y, m, d] = dateStr.split('-').map(Number);
          const [hh, mm] = (timeStr && /^\d{1,2}:\d{2}$/.test(timeStr) ? timeStr : (isEnd ? '23:59' : '00:00')).split(':').map(Number);
          return new Date(y, m - 1, d, hh, mm, isEnd ? 59 : 0, isEnd ? 999 : 0).toISOString();
        };
        const toYmd = (dObj) => `${dObj.getFullYear()}-${String(dObj.getMonth() + 1).padStart(2, '0')}-${String(dObj.getDate()).padStart(2, '0')}`;
        const nowD = new Date();
        const todayYmd = toYmd(nowD);
        const yD = new Date(nowD);
        yD.setDate(yD.getDate() - 1);
        const yestYmd = toYmd(yD);
        const wD = new Date(nowD);
        wD.setDate(wD.getDate() - 6);
        const weekYmd = toYmd(wD);
        const monthStartYmd = toYmd(new Date(nowD.getFullYear(), nowD.getMonth(), 1));

        let sDate = '';
        let eDate = '';
        let sTime = fromTimeVal;
        let eTime = toTimeVal;
        if (periodVal === 'today') { sDate = todayYmd; eDate = todayYmd; }
        else if (periodVal === 'yesterday') { sDate = yestYmd; eDate = yestYmd; }
        else if (periodVal === 'single') { sDate = singleVal; eDate = singleVal; }
        else if (periodVal === 'weekly') { sDate = weekYmd; eDate = todayYmd; sTime = '00:00'; eTime = '23:59'; }
        else if (periodVal === 'monthly') { sDate = monthStartYmd; eDate = todayYmd; sTime = '00:00'; eTime = '23:59'; }
        else if (periodVal === 'custom') { sDate = fromVal; eDate = toVal || todayYmd; }

        const sIso = toLocalBoundaryIso(sDate, sTime, false);
        const eIso = toLocalBoundaryIso(eDate, eTime, true);
        if (sIso) params.set('startIso', sIso);
        if (eIso) params.set('endIso', eIso);
      }
      if (sourceVal) params.set('source', sourceVal);
      const { data } = await client.get(`${endpoint}?${params.toString()}`);
      setPaymentDetailsData(data);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load payment details');
    } finally {
      setPaymentDetailsLoading(false);
    }
  }, [endpoint, paymentPeriod, paymentSingleDate, paymentFromDate, paymentToDate, paymentSource, paymentFromTime, paymentToTime]);

  useEffect(() => {
    const f24 = to24HourTime(paymentFromTime, paymentFromAmPm) || paymentFromTime;
    const t24 = to24HourTime(paymentToTime, paymentToAmPm) || paymentToTime;
    fetchPaymentDetails(paymentPeriod, paymentSingleDate, paymentFromDate, paymentToDate, paymentSource, f24, t24);
  }, [endpoint, refreshKey, paymentPeriod, paymentSingleDate, paymentFromDate, paymentToDate, paymentSource, paymentFromTime, paymentFromAmPm, paymentToTime, paymentToAmPm, fetchPaymentDetails]);

  const getPaymentPeriodLabel = () => {
    const formatDmySlash = (val) => {
      if (!val) return '';
      const m = String(val).match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (m) return `${m[3]}/${m[2]}/${m[1]}`;
      const d = new Date(val);
      return isNaN(d.getTime()) ? String(val) : d.toLocaleDateString('en-GB');
    };
    const f24 = to24HourTime(paymentFromTime, paymentFromAmPm) || paymentFromTime || '00:00';
    const t24 = to24HourTime(paymentToTime, paymentToAmPm) || paymentToTime || '23:59';
    const timeSuffix = ['today', 'yesterday', 'single', 'custom'].includes(paymentPeriod)
      ? ` (${f24} - ${t24})`
      : '';
    if (paymentPeriod === 'today') return `Today (${formatDmySlash(new Date())})${timeSuffix}`;
    if (paymentPeriod === 'yesterday') {
      const y = new Date();
      y.setDate(y.getDate() - 1);
      return `Yesterday (${formatDmySlash(y)})${timeSuffix}`;
    }
    if (paymentPeriod === 'single') return `Date (${formatDmySlash(paymentSingleDate) || '-'})${timeSuffix}`;
    if (paymentPeriod === 'weekly') return 'Weekly (Last 7 Days)';
    if (paymentPeriod === 'monthly') return 'Monthly (Current Month)';
    if (paymentPeriod === 'custom') return `Custom (${formatDmySlash(paymentFromDate) || 'Start'} ${f24} to ${formatDmySlash(paymentToDate) || 'Today'} ${t24})`;
    return 'All Time';
  };

  const resolveHospitalName = () => {
    if (hospitalName) return hospitalName;
    try {
      const userObj = JSON.parse(localStorage.getItem('user') || '{}');
      return userObj?.hospitalName || 'Hospital';
    } catch {
      return 'Hospital';
    }
  };

  const handleDownloadPaymentDetailsPdf = () => {
    if (!paymentDetailsData) {
      toast.error('Payment details not loaded yet');
      return;
    }
    try {
      const sourceNames = {
        all: 'All Sources (Lab, OPD, Pharmacy & Billing)',
        lab: 'Lab Collection Only',
        opd: 'OPD Collection Only',
        pharmacy: 'Pharmacy Billing Only',
        billing: 'IPD / General Billing Only',
        credit: 'Credit Bill Collection Only'
      };
      generatePaymentDetailsPdf({
        summary: paymentDetailsData.summary || {},
        transactions: paymentDetailsData.transactions || [],
        pharmacyMedicinesSummary: paymentDetailsData.pharmacyMedicinesSummary || [],
        periodLabel: getPaymentPeriodLabel(),
        sourceLabel: sourceNames[paymentSource] || 'All Sources',
        hospitalName: resolveHospitalName()
      });
      toast.success('Payment Details PDF downloaded');
    } catch (err) {
      console.error('Payment PDF export error:', err);
      toast.error('Failed to generate Payment Details PDF');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-orange-100 shadow-xs">
        <div>
          <h2 className="text-base font-black text-gray-900 flex items-center gap-2">
            <BadgeIndianRupee className="h-5 w-5 text-orange-500" />
            <span>Accounts — Payment Collection (Lab, OPD, Cash &amp; UPI)</span>
          </h2>
          <p className="text-xs text-gray-500 font-medium mt-0.5">
            Track money collected from Lab &amp; OPD split by Cash and UPI for any date, yesterday, today, weekly, monthly, or custom range.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openPatientTrail('')}
            className="px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-extrabold flex items-center gap-2 shadow-xs cursor-pointer"
          >
            <History className="h-4 w-4" />
            <span>Patient Payment Trail</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPaymentDetailsPdf}
            disabled={paymentDetailsLoading || !paymentDetailsData}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-extrabold flex items-center gap-2 shadow-xs cursor-pointer"
          >
            <Download className="h-4 w-4" />
            <span>Download Payment PDF</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-orange-100 p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-gray-500 mr-1">Date Filter:</span>
          {[
            { id: 'today', label: 'Today' },
            { id: 'yesterday', label: 'Yesterday' },
            { id: 'single', label: 'Any Day' },
            { id: 'weekly', label: 'Weekly (7 Days)' },
            { id: 'monthly', label: 'Monthly' },
            { id: 'custom', label: 'Custom Range' },
            { id: 'all', label: 'All Time' }
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setPaymentPeriod(p.id);
                if (p.id !== 'custom') {
                  setPaymentFromDate('');
                  setPaymentToDate('');
                }
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                paymentPeriod === p.id
                  ? 'bg-orange-500 text-white border-orange-500 shadow-xs'
                  : 'bg-white text-gray-700 border-gray-200 hover:border-orange-300 hover:text-orange-600'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-bold text-gray-600 mb-1">Payment Source</label>
            <select
              value={paymentSource}
              onChange={(e) => setPaymentSource(e.target.value)}
              className="w-full h-10 px-3 py-1.5 rounded-xl border border-gray-300 text-xs font-bold leading-normal text-gray-800 bg-white focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 cursor-pointer"
            >
              <option value="all">All Sources (Lab, OPD, Pharmacy &amp; Billing)</option>
              <option value="lab">Lab Collection Only</option>
              <option value="opd">OPD Collection Only</option>
              <option value="pharmacy">Pharmacy Billing Only</option>
              <option value="billing">IPD / General Billing Only</option>
              <option value="credit">Credit Bill Collection Only</option>
            </select>
          </div>

          {paymentPeriod === 'single' && (
            <div>
              <label className="block text-[11px] font-bold text-gray-600 mb-1">Select Any Date</label>
              <input
                type="date"
                value={paymentSingleDate}
                onChange={(e) => setPaymentSingleDate(e.target.value)}
                className="w-full h-10 px-3 py-1.5 rounded-xl border border-gray-300 text-xs font-bold leading-normal text-gray-800 bg-white focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
              />
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold text-gray-600 mb-1">Start Date</label>
            <input
              type="date"
              value={paymentFromDate}
              onChange={(e) => {
                setPaymentFromDate(e.target.value);
                setPaymentPeriod('custom');
              }}
              className="w-full h-10 px-3 py-1.5 rounded-xl border border-gray-300 text-xs font-bold leading-normal text-gray-800 bg-white focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-gray-600 mb-1">End Date</label>
            <input
              type="date"
              value={paymentToDate}
              onChange={(e) => {
                setPaymentToDate(e.target.value);
                setPaymentPeriod('custom');
              }}
              className="w-full h-10 px-3 py-1.5 rounded-xl border border-gray-300 text-xs font-bold leading-normal text-gray-800 bg-white focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
            />
          </div>

          {['today', 'yesterday', 'single', 'custom'].includes(paymentPeriod) && (
            <>
              <div>
                <label className="block text-[11px] font-bold text-gray-600 mb-1">From Time (Closing Start)</label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="time"
                    value={paymentFromTime}
                    onChange={(e) => setPaymentFromTime(e.target.value)}
                    className="w-full h-10 px-3 py-1.5 rounded-xl border border-gray-300 text-xs font-bold leading-normal text-gray-800 bg-white focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
                  />
                  <select
                    value={paymentFromAmPm}
                    onChange={(e) => setPaymentFromAmPm(e.target.value)}
                    className="h-10 px-2 rounded-xl border border-gray-300 text-xs font-bold text-gray-800 bg-white focus:outline-none focus:border-orange-500 cursor-pointer"
                  >
                    <option value="AM">AM</option>
                    <option value="PM">PM</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-gray-600 mb-1">To Time (Closing End)</label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="time"
                    value={paymentToTime}
                    onChange={(e) => setPaymentToTime(e.target.value)}
                    className="w-full h-10 px-3 py-1.5 rounded-xl border border-gray-300 text-xs font-bold leading-normal text-gray-800 bg-white focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
                  />
                  <select
                    value={paymentToAmPm}
                    onChange={(e) => setPaymentToAmPm(e.target.value)}
                    className="h-10 px-2 rounded-xl border border-gray-300 text-xs font-bold text-gray-800 bg-white focus:outline-none focus:border-orange-500 cursor-pointer"
                  >
                    <option value="AM">AM</option>
                    <option value="PM">PM</option>
                  </select>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {paymentDetailsLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SkeletonCard className="w-full h-32" headerHeight="1.5rem" bodyLines={2} />
          <SkeletonCard className="w-full h-32" headerHeight="1.5rem" bodyLines={2} />
          <SkeletonCard className="w-full h-32" headerHeight="1.5rem" bodyLines={2} />
          <SkeletonCard className="w-full h-32" headerHeight="1.5rem" bodyLines={2} />
        </div>
      ) : (() => {
        const s = paymentDetailsData?.summary || {};
        const txs = paymentDetailsData?.transactions || [];
        const pharmacyMeds = paymentDetailsData?.pharmacyMedicinesSummary || [];
        const opd = s.opd || {};
        const lab = s.lab || {};
        const pharm = s.pharmacy || {};
        return (
          <>
            {/* Cash, UPI & Cash + UPI KPIs */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="p-5 bg-gradient-to-br from-emerald-500 to-green-600 text-white rounded-2xl shadow-md">
                <p className="text-xs uppercase font-extrabold tracking-wider text-emerald-100">Total Cash</p>
                <p className="text-3xl font-black mt-2">₹{Number(s.cashTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                <p className="text-xs text-emerald-100 mt-2 font-bold">Cash payments received</p>
              </div>

              <div className="p-5 bg-gradient-to-br from-indigo-500 to-blue-600 text-white rounded-2xl shadow-md">
                <p className="text-xs uppercase font-extrabold tracking-wider text-indigo-100">Total UPI</p>
                <p className="text-3xl font-black mt-2">₹{Number(s.upiTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                <p className="text-xs text-indigo-100 mt-2 font-bold">UPI payments received</p>
              </div>

              <div className="p-5 bg-gradient-to-br from-orange-500 to-amber-600 text-white rounded-2xl shadow-md">
                <p className="text-xs uppercase font-extrabold tracking-wider text-orange-100">Cash + UPI Total</p>
                <p className="text-3xl font-black mt-2">₹{Number(s.cashPlusUpiTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                <p className="text-xs text-orange-100 mt-2 font-bold">Addition of Cash &amp; UPI</p>
              </div>

              <div className="p-5 bg-gradient-to-br from-slate-800 to-slate-900 text-white rounded-2xl shadow-md">
                <p className="text-xs uppercase font-extrabold tracking-wider text-slate-300">Grand Total Collection</p>
                <p className="text-3xl font-black mt-2">₹{Number(s.grandTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                <p className="text-xs text-slate-300 mt-2 font-bold">{s.totalCount || 0} Payment(s) • {getPaymentPeriodLabel()}</p>
              </div>
            </div>

            {/* IPD Credit Bills (Pending / Excluded from Cash Closing) */}
            <div className="bg-white rounded-2xl border border-red-200 p-5 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-red-100 pb-3">
                <div>
                  <h3 className="text-sm font-black text-red-900">
                    IPD Credit Bills (Pending / Excluded from Actual Cash Collection)
                  </h3>
                  <p className="text-xs text-red-700 font-medium">
                    Unpaid Lab credit bills, IPD medicines, and IPD services appear here until collected or settled at discharge.
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-bold uppercase text-red-600 block">Total Credit Pending</span>
                  <span className="text-xl font-black text-red-800">
                    ₹{Number(s.creditPendingTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
              {(paymentDetailsData?.ipdCreditBills || []).length === 0 ? (
                <p className="text-xs text-gray-400 italic">No pending IPD credit bills for this period.</p>
              ) : (
                <div className="overflow-x-auto max-h-64">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-red-50/70 text-[10px] font-bold uppercase text-red-800 border-b border-red-100">
                        <th className="p-2.5">Source</th>
                        <th className="p-2.5">Patient</th>
                        <th className="p-2.5">Reference / Item</th>
                        <th className="p-2.5 text-right">Total</th>
                        <th className="p-2.5 text-right">Paid</th>
                        <th className="p-2.5 text-right">Credit Due</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-red-50">
                      {(paymentDetailsData?.ipdCreditBills || []).map((cb) => (
                        <tr key={cb.id} className="hover:bg-red-50/20">
                          <td className="p-2.5 font-bold text-red-700">{cb.source}</td>
                          <td className="p-2.5 font-semibold text-gray-800">
                            {cb.uhid ? (
                              <button
                                type="button"
                                onClick={() => openPatientTrail(cb.uhid)}
                                className="text-left hover:text-orange-600 underline decoration-dotted cursor-pointer"
                                title="View Patient Payment Trail"
                              >
                                {cb.patientName} <span className="text-[10px] text-gray-500 font-mono">({cb.uhid})</span>
                              </button>
                            ) : cb.patientName}
                          </td>
                          <td className="p-2.5 text-gray-600">{cb.referenceNo}</td>
                          <td className="p-2.5 text-right">₹{Number(cb.totalAmount || 0).toFixed(2)}</td>
                          <td className="p-2.5 text-right text-emerald-700 font-bold">₹{Number(cb.paidAmount || 0).toFixed(2)}</td>
                          <td className="p-2.5 text-right font-black text-red-700">₹{Number(cb.dueAmount || 0).toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Lab, OPD & Pharmacy Source Breakdown */}
            <div className="grid gap-4 md:grid-cols-3">
              <button
                type="button"
                onClick={() => setPaymentSource(paymentSource === 'lab' ? 'all' : 'lab')}
                className={`text-left bg-white rounded-2xl border p-5 shadow-xs space-y-3 transition-all cursor-pointer ${
                  paymentSource === 'lab' ? 'border-orange-500 ring-2 ring-orange-500/20' : 'border-orange-100 hover:border-orange-300'
                }`}
              >
                <div className="flex items-center justify-between border-b border-orange-50 pb-2.5">
                  <h3 className="text-sm font-black text-gray-900 flex items-center gap-2">
                    <FlaskConical className="h-4 w-4 text-orange-600" />
                    <span>Lab Collection</span>
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full bg-orange-50 text-orange-700 text-xs font-extrabold">{lab.count || 0} Bills</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-100">
                    <p className="text-[10px] font-bold uppercase text-emerald-700">Cash</p>
                    <p className="text-xs font-black text-emerald-900 mt-0.5">₹{Number(lab.cash || 0).toFixed(2)}</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-100">
                    <p className="text-[10px] font-bold uppercase text-blue-700">UPI</p>
                    <p className="text-xs font-black text-blue-900 mt-0.5">₹{Number(lab.upi || 0).toFixed(2)}</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-orange-50 border border-orange-200">
                    <p className="text-[10px] font-bold uppercase text-orange-800">Total</p>
                    <p className="text-xs font-black text-orange-900 mt-0.5">₹{Number(lab.total || 0).toFixed(2)}</p>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setPaymentSource(paymentSource === 'opd' ? 'all' : 'opd')}
                className={`text-left bg-white rounded-2xl border p-5 shadow-xs space-y-3 transition-all cursor-pointer ${
                  paymentSource === 'opd' ? 'border-indigo-500 ring-2 ring-indigo-500/20' : 'border-indigo-100 hover:border-indigo-300'
                }`}
              >
                <div className="flex items-center justify-between border-b border-indigo-50 pb-2.5">
                  <h3 className="text-sm font-black text-gray-900 flex items-center gap-2">
                    <Stethoscope className="h-4 w-4 text-indigo-600" />
                    <span>OPD Collection</span>
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-xs font-extrabold">{opd.count || 0} Visits</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-100">
                    <p className="text-[10px] font-bold uppercase text-emerald-700">Cash</p>
                    <p className="text-xs font-black text-emerald-900 mt-0.5">₹{Number(opd.cash || 0).toFixed(2)}</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-100">
                    <p className="text-[10px] font-bold uppercase text-blue-700">UPI</p>
                    <p className="text-xs font-black text-blue-900 mt-0.5">₹{Number(opd.upi || 0).toFixed(2)}</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200">
                    <p className="text-[10px] font-bold uppercase text-indigo-800">Total</p>
                    <p className="text-xs font-black text-indigo-900 mt-0.5">₹{Number(opd.total || 0).toFixed(2)}</p>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setPaymentSource(paymentSource === 'pharmacy' ? 'all' : 'pharmacy')}
                className={`text-left bg-white rounded-2xl border p-5 shadow-xs space-y-3 transition-all cursor-pointer ${
                  paymentSource === 'pharmacy' ? 'border-purple-500 ring-2 ring-purple-500/20' : 'border-purple-100 hover:border-purple-300'
                }`}
              >
                <div className="flex items-center justify-between border-b border-purple-50 pb-2.5">
                  <h3 className="text-sm font-black text-gray-900 flex items-center gap-2">
                    <Pill className="h-4 w-4 text-purple-600" />
                    <span>Pharmacy Billing</span>
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full bg-purple-50 text-purple-700 text-xs font-extrabold">
                    {pharm.count || 0} Bills • {pharm.totalMedicinesQty || 0} Qty
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-100">
                    <p className="text-[10px] font-bold uppercase text-emerald-700">Cash</p>
                    <p className="text-xs font-black text-emerald-900 mt-0.5">₹{Number(pharm.cash || 0).toFixed(2)}</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-100">
                    <p className="text-[10px] font-bold uppercase text-blue-700">UPI</p>
                    <p className="text-xs font-black text-blue-900 mt-0.5">₹{Number(pharm.upi || 0).toFixed(2)}</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-purple-50 border border-purple-200">
                    <p className="text-[10px] font-bold uppercase text-purple-800">Total</p>
                    <p className="text-xs font-black text-purple-900 mt-0.5">₹{Number(pharm.total || 0).toFixed(2)}</p>
                  </div>
                </div>
              </button>
            </div>

            {/* Pharmacy Medicine-wise Details (shown when Pharmacy is selected or has medicines) */}
            {(paymentSource === 'pharmacy' || pharmacyMeds.length > 0) && (paymentSource === 'all' || paymentSource === 'pharmacy') && (
              <div className="bg-white rounded-2xl border border-purple-200 shadow-xs overflow-hidden">
                <div className="px-5 py-3 bg-purple-50/70 border-b border-purple-100 flex items-center justify-between">
                  <h3 className="text-xs font-black uppercase tracking-wider text-purple-950 flex items-center gap-2">
                    <Pill className="h-4 w-4 text-purple-600" />
                    <span>Pharmacy Medicines Sold ({pharmacyMeds.length} Medicines • {pharm.totalMedicinesQty || 0} Total Qty)</span>
                  </h3>
                  <span className="text-xs font-extrabold text-purple-800">
                    Total: ₹{pharmacyMeds.reduce((acc, m) => acc + Number(m.totalAmount || 0), 0).toFixed(2)}
                  </span>
                </div>
                {pharmacyMeds.length === 0 ? (
                  <div className="p-8 text-center text-xs font-semibold text-gray-500">
                    No pharmacy medicines billed for {getPaymentPeriodLabel()}.
                  </div>
                ) : (
                  <div className="overflow-x-auto max-h-72 overflow-y-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-purple-50/50 border-b border-purple-100 sticky top-0 text-[11px] font-extrabold text-purple-900 uppercase">
                        <tr>
                          <th className="py-2.5 px-4">#</th>
                          <th className="py-2.5 px-4">Medicine Name</th>
                          <th className="py-2.5 px-4 text-center">Bills Count</th>
                          <th className="py-2.5 px-4 text-center">Total Qty</th>
                          <th className="py-2.5 px-4 text-right">Total Price (₹)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-purple-50">
                        {pharmacyMeds.map((m, idx) => (
                          <tr key={m.medicineName} className="hover:bg-purple-50/30">
                            <td className="py-2 px-4 font-mono text-gray-400">{idx + 1}</td>
                            <td className="py-2 px-4 font-bold text-gray-900">{m.medicineName}</td>
                            <td className="py-2 px-4 text-center font-semibold text-gray-700">{m.billsCount}</td>
                            <td className="py-2 px-4 text-center font-extrabold text-purple-700">{m.totalQty}</td>
                            <td className="py-2 px-4 text-right font-extrabold text-emerald-800">₹{Number(m.totalAmount || 0).toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-purple-50/80 border-t-2 border-purple-200">
                        <tr>
                          <td colSpan={3} className="py-2.5 px-4 text-right font-extrabold text-purple-950 uppercase">
                            Total Pharmacy Medicines:
                          </td>
                          <td className="py-2.5 px-4 text-center font-extrabold text-purple-800">
                            {pharmacyMeds.reduce((acc, m) => acc + Number(m.totalQty || 0), 0)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-extrabold text-emerald-800 text-sm">
                            ₹{pharmacyMeds.reduce((acc, m) => acc + Number(m.totalAmount || 0), 0).toFixed(2)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Transactions Table */}
            {(() => {
              const uniqueSources = Array.from(new Set(txs.map(t => String(t.source || '').trim()).filter(Boolean)));
              const standardLabCats = [
                'LAB', 'USG', 'DIGITAL XRAY', 'XRAY', 'OUTSOURCE LAB', 'ECG',
                'CT SCAN', 'MRI', 'EPS', 'OPG', 'CARDIOLOGY', 'EEG',
                'MAMMOGRAPHY', 'DIAGNOSIS', 'INJECTION', 'PROCEDURE',
                'PROCEDURE CHARGES', 'SERVICES (AMBULANCE)'
              ];
              const txLabCats = txs
                .flatMap(t => Array.isArray(t.serviceCategories) ? t.serviceCategories : [])
                .map(c => String(c || '').trim().toUpperCase())
                .filter(Boolean);
              const uniqueLabCats = Array.from(new Set([...standardLabCats, ...txLabCats]));
              const uniqueDoctors = Array.from(new Set([
                ...(Array.isArray(paymentDetailsData?.doctors) ? paymentDetailsData.doctors : []),
                ...txs.map(t => String(t.doctorName || '').trim()).filter(d => d && d !== '-')
              ])).sort();
              const uniqueModes = Array.from(new Set([
                'Cash',
                'UPI',
                'Debit Card',
                'Credit Card',
                'Net Banking',
                ...txs.map(t => String(t.paymentMode || '').trim()).filter(Boolean)
              ])).sort();

              const filteredTxs = txs.filter(tx => {
                if (ledgerSourceFilter !== 'all' && String(tx.source || '').toLowerCase() !== ledgerSourceFilter.toLowerCase()) return false;
                if (ledgerLabCatFilter !== 'all') {
                  const cats = Array.isArray(tx.serviceCategories) ? tx.serviceCategories.map(c => String(c).toUpperCase()) : [];
                  if (tx.source !== 'Lab' || !cats.includes(ledgerLabCatFilter.toUpperCase())) return false;
                }
                if (ledgerDoctorFilter !== 'all' && String(tx.doctorName || '').trim() !== ledgerDoctorFilter) return false;
                if (ledgerModeFilter !== 'all' && String(tx.paymentMode || '').trim().toLowerCase() !== ledgerModeFilter.toLowerCase()) return false;
                return true;
              });

              const hasLedgerFilter = ledgerSourceFilter !== 'all' || ledgerLabCatFilter !== 'all' || ledgerDoctorFilter !== 'all' || ledgerModeFilter !== 'all';
              const filteredCash = filteredTxs.reduce((sum, t) => sum + Number(t.cashAmount || 0), 0);
              const filteredUpi = filteredTxs.reduce((sum, t) => sum + Number(t.upiAmount || 0), 0);
              const filteredDebitCard = filteredTxs.reduce((sum, t) => sum + Number(t.debitCardAmount || 0), 0);
              const filteredCreditCard = filteredTxs.reduce((sum, t) => sum + Number(t.creditCardAmount || 0), 0);
              const filteredTotal = filteredTxs.reduce((sum, t) => sum + Number(t.totalAmount || 0), 0);

              return (
                <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
                  <div className="px-5 py-3 bg-gray-50 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-xs font-black uppercase tracking-wider text-gray-800">
                      Payment Collection Ledger ({filteredTxs.length})
                    </h3>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={ledgerSourceFilter}
                        onChange={(e) => {
                          setLedgerSourceFilter(e.target.value);
                          if (e.target.value !== 'all' && e.target.value !== 'Lab') setLedgerLabCatFilter('all');
                        }}
                        className="h-8 px-2.5 bg-white border border-gray-200 rounded-lg text-xs font-bold text-gray-700 outline-none focus:border-orange-500"
                      >
                        <option value="all">All Sources</option>
                        {uniqueSources.map(src => <option key={src} value={src}>{src}</option>)}
                      </select>
                      <select
                        value={ledgerLabCatFilter}
                        onChange={(e) => {
                          setLedgerLabCatFilter(e.target.value);
                          if (e.target.value !== 'all') setLedgerSourceFilter('Lab');
                        }}
                        className="h-8 px-2.5 bg-white border border-gray-200 rounded-lg text-xs font-bold text-gray-700 outline-none focus:border-orange-500"
                      >
                        <option value="all">All Lab Service Categories</option>
                        {uniqueLabCats.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                      </select>
                      <select
                        value={ledgerDoctorFilter}
                        onChange={(e) => setLedgerDoctorFilter(e.target.value)}
                        className="h-8 px-2.5 bg-white border border-gray-200 rounded-lg text-xs font-bold text-gray-700 outline-none focus:border-orange-500 max-w-[180px]"
                      >
                        <option value="all">All Doctors</option>
                        {uniqueDoctors.map(doc => <option key={doc} value={doc}>{doc}</option>)}
                      </select>
                      <select
                        value={ledgerModeFilter}
                        onChange={(e) => setLedgerModeFilter(e.target.value)}
                        className="h-8 px-2.5 bg-white border border-gray-200 rounded-lg text-xs font-bold text-gray-700 outline-none focus:border-orange-500"
                      >
                        <option value="all">All Modes</option>
                        {uniqueModes.map(m => <option key={m} value={m}>{m}</option>)}
                      </select>
                      {hasLedgerFilter && (
                        <button
                          type="button"
                          onClick={() => {
                            setLedgerSourceFilter('all');
                            setLedgerLabCatFilter('all');
                            setLedgerDoctorFilter('all');
                            setLedgerModeFilter('all');
                          }}
                          className="h-8 px-2.5 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-lg text-xs font-bold cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                      <span className="text-xs font-semibold text-gray-500 ml-1">{getPaymentPeriodLabel()}</span>
                    </div>
                  </div>
                  {filteredTxs.length === 0 ? (
                    <div className="p-10 text-center text-xs font-semibold text-gray-500">
                      No payment records found for the selected filter.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-gray-50/70 border-b border-gray-200 text-[11px] font-extrabold text-gray-500 uppercase">
                          <tr>
                            <th className="py-2.5 px-3">Date</th>
                            <th className="py-2.5 px-3">Source</th>
                            <th className="py-2.5 px-3">Bill / Reg #</th>
                            <th className="py-2.5 px-3">Patient</th>
                            <th className="py-2.5 px-3">Doctor</th>
                            <th className="py-2.5 px-3">Mode</th>
                            <th className="py-2.5 px-3 text-right">Cash (₹)</th>
                            <th className="py-2.5 px-3 text-right">UPI (₹)</th>
                            <th className="py-2.5 px-3 text-right">Debit Card (₹)</th>
                            <th className="py-2.5 px-3 text-right">Credit Card (₹)</th>
                            <th className="py-2.5 px-3 text-right">Total (₹)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {filteredTxs.map((tx) => (
                            <tr key={tx.id} className="hover:bg-orange-50/30">
                              <td className="py-2.5 px-3 font-semibold text-gray-800 whitespace-nowrap">
                                {tx.date ? new Date(tx.date).toLocaleDateString('en-IN') : '-'}
                              </td>
                              <td className="py-2.5 px-3">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                  tx.source === 'Lab'
                                    ? 'bg-orange-100 text-orange-800'
                                    : tx.source === 'OPD'
                                    ? 'bg-indigo-100 text-indigo-800'
                                    : tx.source === 'Pharmacy'
                                    ? 'bg-purple-100 text-purple-800'
                                    : 'bg-slate-100 text-slate-800'
                                }`}>
                                  {tx.source}
                                </span>
                                {tx.source === 'Lab' && Array.isArray(tx.serviceCategories) && tx.serviceCategories.length > 0 && (
                                  <div className="flex flex-wrap gap-1 mt-1">
                                    {tx.serviceCategories.map((cat) => (
                                      <span key={cat} className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[9px] font-bold uppercase">
                                        {cat}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-3 font-mono font-bold text-gray-700">{tx.referenceNo}</td>
                              <td className="py-2.5 px-3">
                                {tx.uhid ? (
                                  <button
                                    type="button"
                                    onClick={() => openPatientTrail(tx.uhid)}
                                    className="text-left group cursor-pointer"
                                    title="View Patient Payment Trail"
                                  >
                                    <div className="font-bold text-gray-900 group-hover:text-orange-600 underline decoration-dotted">{tx.patientName}</div>
                                    <div className="text-[10px] font-mono text-orange-700">{tx.uhid}</div>
                                  </button>
                                ) : (
                                  <div className="font-bold text-gray-900">{tx.patientName}</div>
                                )}
                                {tx.source === 'Pharmacy' && Array.isArray(tx.items) && tx.items.length > 0 && (
                                  <div className="flex flex-wrap gap-1 mt-1">
                                    {tx.items.map((it, iIdx) => (
                                      <span key={iIdx} className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-800 border border-purple-100 text-[10px] font-semibold">
                                        {it.medicineName} ×{it.quantity} (₹{Number(it.amount || 0).toFixed(2)})
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-gray-700">{tx.doctorName}</td>
                              <td className="py-2.5 px-3 font-bold text-gray-700">{tx.paymentMode}</td>
                              <td className="py-2.5 px-3 text-right font-bold text-emerald-700">₹{Number(tx.cashAmount || 0).toFixed(2)}</td>
                              <td className="py-2.5 px-3 text-right font-bold text-blue-700">₹{Number(tx.upiAmount || 0).toFixed(2)}</td>
                              <td className="py-2.5 px-3 text-right font-bold text-purple-700">₹{Number(tx.debitCardAmount || 0).toFixed(2)}</td>
                              <td className="py-2.5 px-3 text-right font-bold text-amber-700">₹{Number(tx.creditCardAmount || 0).toFixed(2)}</td>
                              <td className="py-2.5 px-3 text-right font-extrabold text-gray-900">₹{Number(tx.totalAmount || 0).toFixed(2)}</td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot className="bg-emerald-50/80 border-t-2 border-emerald-200">
                          <tr>
                            <td colSpan={6} className="py-3 px-3 text-right font-extrabold text-gray-900 uppercase">
                              {hasLedgerFilter
                                ? `Filtered Total (${filteredTxs.length}):`
                                : `Grand Total (Cash + UPI: ₹${Number(s.cashPlusUpiTotal || 0).toFixed(2)}):`}
                            </td>
                            <td className="py-3 px-3 text-right font-extrabold text-emerald-800">₹{(hasLedgerFilter ? filteredCash : Number(s.cashTotal || 0)).toFixed(2)}</td>
                            <td className="py-3 px-3 text-right font-extrabold text-blue-800">₹{(hasLedgerFilter ? filteredUpi : Number(s.upiTotal || 0)).toFixed(2)}</td>
                            <td className="py-3 px-3 text-right font-extrabold text-purple-800">₹{(hasLedgerFilter ? filteredDebitCard : Number(s.debitCardTotal || 0)).toFixed(2)}</td>
                            <td className="py-3 px-3 text-right font-extrabold text-amber-800">₹{(hasLedgerFilter ? filteredCreditCard : Number(s.creditCardTotal || 0)).toFixed(2)}</td>
                            <td className="py-3 px-3 text-right font-extrabold text-emerald-900 text-sm">₹{(hasLedgerFilter ? filteredTotal : Number(s.grandTotal || 0)).toFixed(2)}</td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Doctor / Payment Mode Wise Collection Summary + PDF */}
            {(() => {
              const filteredForDocWise = txs.filter(tx => {
                if (ledgerSourceFilter !== 'all' && String(tx.source || '').toLowerCase() !== ledgerSourceFilter.toLowerCase()) return false;
                if (ledgerLabCatFilter !== 'all') {
                  const cats = Array.isArray(tx.serviceCategories) ? tx.serviceCategories.map(c => String(c).toUpperCase()) : [];
                  if (tx.source !== 'Lab' || !cats.includes(ledgerLabCatFilter.toUpperCase())) return false;
                }
                if (ledgerDoctorFilter !== 'all' && String(tx.doctorName || '').trim() !== ledgerDoctorFilter) return false;
                if (ledgerModeFilter !== 'all' && String(tx.paymentMode || '').trim().toLowerCase() !== ledgerModeFilter.toLowerCase()) return false;
                return true;
              });

              const docMap = new Map();
              filteredForDocWise.forEach((tx) => {
                const rawDoc = String(tx.doctorName || '').trim();
                const docName = (!rawDoc || rawDoc === '-') ? 'SELF' : rawDoc;
                const entry = docMap.get(docName) || {
                  doctorName: docName,
                  cash: 0,
                  creditCard: 0,
                  debitCard: 0,
                  upi: 0,
                  netBanking: 0,
                  total: 0
                };
                entry.cash += Number(tx.cashAmount || 0);
                entry.creditCard += Number(tx.creditCardAmount || 0);
                entry.debitCard += Number(tx.debitCardAmount || 0);
                entry.upi += Number(tx.upiAmount || 0);
                entry.netBanking += Number(tx.otherAmount || 0);
                entry.total += Number(tx.totalAmount || 0);
                docMap.set(docName, entry);
              });

              const doctorWiseRows = Array.from(docMap.values()).sort((a, b) => {
                if (a.doctorName === 'SELF') return -1;
                if (b.doctorName === 'SELF') return 1;
                return a.doctorName.localeCompare(b.doctorName);
              });

              const doctorWiseTotals = doctorWiseRows.reduce((acc, r) => ({
                cash: acc.cash + r.cash,
                creditCard: acc.creditCard + r.creditCard,
                debitCard: acc.debitCard + r.debitCard,
                upi: acc.upi + r.upi,
                netBanking: acc.netBanking + r.netBanking,
                total: acc.total + r.total
              }), { cash: 0, creditCard: 0, debitCard: 0, upi: 0, netBanking: 0, total: 0 });

              return (
                <div className="bg-white rounded-2xl border border-orange-200 shadow-xs overflow-hidden">
                  <div className="px-5 py-3.5 bg-orange-50/70 border-b border-orange-200 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-xs font-black uppercase tracking-wider text-gray-900">
                        Doctor / Payment Mode Wise Collection ({doctorWiseRows.length})
                      </h3>
                      <p className="text-[11px] font-semibold text-gray-500 mt-0.5">
                        {getPaymentPeriodLabel()} {ledgerDoctorFilter !== 'all' ? `• ${ledgerDoctorFilter}` : '• All Doctors'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={doctorWiseRows.length === 0}
                      onClick={() => {
                        const sourceNames = {
                          all: 'All Sources',
                          lab: 'Lab Collection Only',
                          opd: 'OPD Collection Only',
                          pharmacy: 'Pharmacy Billing Only',
                          billing: 'IPD / General Billing Only',
                          credit: 'Credit Bill Collection Only'
                        };
                        setDoctorWisePrintPayload({
                          rows: doctorWiseRows,
                          totals: doctorWiseTotals,
                          sourceLabel: sourceNames[paymentSource] || 'All Sources'
                        });
                        setDoctorWisePrintOpen(true);
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-40 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download Doctor-Wise PDF
                    </button>
                  </div>

                  {doctorWiseRows.length === 0 ? (
                    <p className="p-6 text-center text-xs text-gray-400 italic">No doctor collection records for the selected filters.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="bg-gray-50 text-[10px] font-bold uppercase text-gray-600 border-b border-gray-200">
                            <th className="py-2.5 px-4">Doctor</th>
                            <th className="py-2.5 px-3 text-right">Cash (₹)</th>
                            <th className="py-2.5 px-3 text-right">Credit Card (₹)</th>
                            <th className="py-2.5 px-3 text-right">Debit Card (₹)</th>
                            <th className="py-2.5 px-3 text-right">UPI (₹)</th>
                            <th className="py-2.5 px-3 text-right">Net Banking (₹)</th>
                            <th className="py-2.5 px-4 text-right">Total (₹)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {doctorWiseRows.map((r) => (
                            <tr key={r.doctorName} className="hover:bg-orange-50/20">
                              <td className="py-2.5 px-4 font-bold text-gray-900">{r.doctorName}</td>
                              <td className="py-2.5 px-3 text-right font-semibold text-emerald-700">₹{r.cash.toFixed(2)}</td>
                              <td className="py-2.5 px-3 text-right font-semibold text-amber-700">₹{r.creditCard.toFixed(2)}</td>
                              <td className="py-2.5 px-3 text-right font-semibold text-purple-700">₹{r.debitCard.toFixed(2)}</td>
                              <td className="py-2.5 px-3 text-right font-semibold text-blue-700">₹{r.upi.toFixed(2)}</td>
                              <td className="py-2.5 px-3 text-right font-semibold text-gray-700">₹{r.netBanking.toFixed(2)}</td>
                              <td className="py-2.5 px-4 text-right font-black text-gray-900">₹{r.total.toFixed(2)}</td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot className="bg-emerald-50/80 border-t-2 border-emerald-200 font-extrabold">
                          <tr>
                            <td className="py-3 px-4 text-gray-900 uppercase">Total</td>
                            <td className="py-3 px-3 text-right text-emerald-800">₹{doctorWiseTotals.cash.toFixed(2)}</td>
                            <td className="py-3 px-3 text-right text-amber-800">₹{doctorWiseTotals.creditCard.toFixed(2)}</td>
                            <td className="py-3 px-3 text-right text-purple-800">₹{doctorWiseTotals.debitCard.toFixed(2)}</td>
                            <td className="py-3 px-3 text-right text-blue-800">₹{doctorWiseTotals.upi.toFixed(2)}</td>
                            <td className="py-3 px-3 text-right text-gray-800">₹{doctorWiseTotals.netBanking.toFixed(2)}</td>
                            <td className="py-3 px-4 text-right text-emerald-900 text-sm">₹{doctorWiseTotals.total.toFixed(2)}</td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  )}
                </div>
              );
            })()}
          </>
        );
      })()}

      <PatientPaymentTrailModal
        isOpen={trailModalOpen}
        onClose={() => setTrailModalOpen(false)}
        trailEndpoint={trailEndpoint}
        initialUhid={trailInitialUhid}
        hospitalName={resolveHospitalName()}
      />

      <DoctorWisePrintModal
        isOpen={doctorWisePrintOpen}
        onClose={() => setDoctorWisePrintOpen(false)}
        rows={doctorWisePrintPayload.rows}
        totals={doctorWisePrintPayload.totals}
        periodLabel={getPaymentPeriodLabel()}
        sourceLabel={doctorWisePrintPayload.sourceLabel}
        hospitalName={resolveHospitalName()}
      />
    </div>
  );
};

export default AccountsCollectionView;
