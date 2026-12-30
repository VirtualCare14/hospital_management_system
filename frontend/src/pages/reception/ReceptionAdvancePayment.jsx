import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Search, Bed, Coins, Printer, RefreshCw, UserCheck, Calendar, Stethoscope, CheckCircle2, Clock
} from 'lucide-react';
import toast from 'react-hot-toast';
import client from '../../api/client';
import { formatUhid } from '../../utils/uhid';
import AdvanceReceiptModal from '../../components/AdvanceReceiptModal';

const PAYMENT_MODES = ['Cash', 'UPI', 'Credit Card', 'Debit Card', 'Net Banking', 'Cheque'];

const ReceptionAdvancePayment = () => {
  const [admissions, setAdmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedAdmission, setSelectedAdmission] = useState(null);

  const [advances, setAdvances] = useState([]);
  const [loadingAdvances, setLoadingAdvances] = useState(false);

  const [amount, setAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState('Cash');
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [receiptData, setReceiptData] = useState(null);

  const fetchAdmittedPatients = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await client.get('/ipd/patients', { params: { status: 'Admitted', limit: 200 } });
      const list = Array.isArray(data) ? data : (Array.isArray(data?.admissions) ? data.admissions : []);
      const admitted = list.filter((a) => a.status !== 'Discharged');
      setAdmissions(admitted);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load admitted IPD patients');
      setAdmissions([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAdmittedPatients();
  }, [fetchAdmittedPatients]);

  const fetchPatientAdvances = useCallback(async (uhid) => {
    if (!uhid) {
      setAdvances([]);
      return;
    }
    setLoadingAdvances(true);
    try {
      const { data } = await client.get(`/billing/advance/${encodeURIComponent(uhid)}`);
      setAdvances(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load advance history');
      setAdvances([]);
    } finally {
      setLoadingAdvances(false);
    }
  }, []);

  const handleSelectAdmission = (adm) => {
    setSelectedAdmission(adm);
    setAmount('');
    setPaymentMode('Cash');
    setRemarks('');
    const uhid = adm?.patientId?.uhid || adm?.uhid || '';
    fetchPatientAdvances(uhid);
  };

  const filteredAdmissions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return admissions;
    return admissions.filter((a) => {
      const p = a.patientId || {};
      return (
        (p.patientName || '').toLowerCase().includes(q) ||
        (p.uhid || '').toLowerCase().includes(q) ||
        (p.mobile || '').toLowerCase().includes(q) ||
        (a.ipdNumber || '').toLowerCase().includes(q) ||
        (a.pidNumber || '').toLowerCase().includes(q)
      );
    });
  }, [admissions, search]);

  const totalActiveAdvance = useMemo(
    () => advances.filter((a) => !a.isAdjusted).reduce((sum, a) => sum + (Number(a.amount) || 0), 0),
    [advances]
  );

  const handleCollectAdvance = async (e) => {
    e.preventDefault();
    if (!selectedAdmission) {
      toast.error('Please select an admitted IPD patient first');
      return;
    }
    const numAmount = Number(amount);
    if (!numAmount || numAmount <= 0) {
      toast.error('Please enter a valid positive advance amount');
      return;
    }
    const patient = selectedAdmission.patientId || {};
    const patientId = patient._id || selectedAdmission.patientId;
    const uhid = patient.uhid || selectedAdmission.uhid;
    if (!patientId || !uhid) {
      toast.error('Selected admission is missing patient UHID/ID');
      return;
    }

    setSubmitting(true);
    try {
      const { data } = await client.post('/billing/advance', {
        patientId,
        uhid,
        admissionId: selectedAdmission._id,
        ipdNumber: selectedAdmission.ipdNumber || '',
        amount: numAmount,
        paymentMode,
        remarks: remarks.trim()
      });

      toast.success(`Advance of ₹${numAmount.toLocaleString('en-IN')} recorded (${data?.advance?.receiptNo || 'Receipt generated'})`);
      setAmount('');
      setRemarks('');
      await fetchPatientAdvances(uhid);

      if (data?.advance) {
        setReceiptData(data.advance);
        setReceiptModalOpen(true);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to record advance payment');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenReceipt = (adv) => {
    const p = selectedAdmission?.patientId || {};
    setReceiptData({
      ...adv,
      patient: {
        _id: p._id,
        patientName: p.patientName || '',
        uhid: p.uhid || adv.uhid,
        mobile: p.mobile || '',
        gender: p.gender || '',
        ipdNumber: selectedAdmission?.ipdNumber || adv.ipdNumber || ''
      }
    });
    setReceiptModalOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-orange-100 text-orange-600">
              <Coins className="h-6 w-6" />
            </span>
            IPD Advance Payment (Reception)
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Collect IPD advance payments from admitted patients. Receipts sync automatically with Billing and deduct once at discharge.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchAdmittedPatients}
          className="btn-secondary text-xs py-2 px-3.5 inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Admitted Patients
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Search & Select Admitted IPD Patient */}
        <div className="lg:col-span-5 card p-4 space-y-3 flex flex-col max-h-[680px]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              className="input pl-9 py-2 text-sm"
              placeholder="Search by Name, UHID, IPD No, or Mobile..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="text-xs font-bold text-gray-500 uppercase tracking-wide flex justify-between px-1">
            <span>Admitted IPD Patients</span>
            <span>{filteredAdmissions.length} found</span>
          </div>

          <div className="overflow-y-auto space-y-2 flex-1 pr-1">
            {loading ? (
              <div className="p-8 text-center text-xs text-gray-400">Loading admitted IPD patients...</div>
            ) : filteredAdmissions.length === 0 ? (
              <div className="p-8 text-center text-xs text-gray-400">No admitted IPD patients match your search.</div>
            ) : (
              filteredAdmissions.map((adm) => {
                const p = adm.patientId || {};
                const isSelected = selectedAdmission?._id === adm._id;
                return (
                  <button
                    key={adm._id}
                    type="button"
                    onClick={() => handleSelectAdmission(adm)}
                    className={`w-full text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'border-orange-500 bg-orange-50/80 shadow-xs'
                        : 'border-gray-200 bg-white hover:border-orange-300 hover:bg-orange-50/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-sm text-gray-900">{p.patientName || 'Unknown'}</span>
                      <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-orange-100 text-orange-800">
                        {adm.ipdNumber || 'IPD'}
                      </span>
                    </div>
                    <div className="text-xs text-gray-500 mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                      <span className="font-mono font-semibold text-gray-700">{formatUhid(p.uhid)}</span>
                      <span>Mob: {p.mobile || 'N/A'}</span>
                    </div>
                    <div className="text-[11px] text-gray-500 mt-1 flex flex-wrap gap-x-3">
                      <span>{adm.roomId?.roomType || 'Ward'} / Bed {adm.bedId?.bedNumber || '-'}</span>
                      {adm.doctorInCharge && (
                        <span>• Dr. {adm.doctorInCharge.doctorName || adm.doctorInCharge.username}</span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Admission Summary + Advance Entry Form + History */}
        <div className="lg:col-span-7 space-y-5">
          {!selectedAdmission ? (
            <div className="card p-12 text-center text-gray-400">
              <Bed className="h-12 w-12 mx-auto mb-3 opacity-40 text-orange-400" />
              <p className="font-bold text-gray-600">Select an Admitted IPD Patient</p>
              <p className="text-xs mt-1">Choose a patient from the left panel to collect an advance payment and print a receipt.</p>
            </div>
          ) : (
            <>
              {/* Patient & Admission Summary Card */}
              <div className="card p-5 bg-gradient-to-br from-orange-50/60 to-white border-orange-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-orange-100 pb-3">
                  <div className="flex items-center gap-2.5">
                    <UserCheck className="h-5 w-5 text-orange-600" />
                    <div>
                      <h2 className="font-black text-gray-900 text-base">
                        {selectedAdmission.patientId?.patientName}
                      </h2>
                      <p className="text-xs text-gray-500 font-semibold">
                        UHID: <span className="font-mono text-gray-800">{formatUhid(selectedAdmission.patientId?.uhid)}</span> • IPD: <span className="font-mono text-orange-700">{selectedAdmission.ipdNumber}</span>
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] font-bold uppercase text-gray-500 block">Unadjusted Advance</span>
                    <span className="text-lg font-black text-emerald-700">
                      ₹{totalActiveAdvance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <span className="text-gray-400 block font-bold uppercase text-[10px]">Mobile</span>
                    <span className="font-bold text-gray-800">{selectedAdmission.patientId?.mobile || '-'}</span>
                  </div>
                  <div>
                    <span className="text-gray-400 block font-bold uppercase text-[10px]">Room / Bed</span>
                    <span className="font-bold text-gray-800">
                      {selectedAdmission.roomId?.roomType || '-'} / {selectedAdmission.bedId?.bedNumber || '-'}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-400 block font-bold uppercase text-[10px]">Admitted On</span>
                    <span className="font-bold text-gray-800 inline-flex items-center gap-1">
                      <Calendar className="h-3 w-3 text-orange-500" />
                      {selectedAdmission.admissionDate ? new Date(selectedAdmission.admissionDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-'}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-400 block font-bold uppercase text-[10px]">Consultant</span>
                    <span className="font-bold text-gray-800 inline-flex items-center gap-1">
                      <Stethoscope className="h-3 w-3 text-orange-500" />
                      {selectedAdmission.doctorInCharge?.doctorName || selectedAdmission.doctorInCharge?.username || '-'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Collect Advance Form */}
              <form onSubmit={handleCollectAdvance} className="card p-5 space-y-4">
                <h3 className="font-extrabold text-gray-900 text-sm uppercase tracking-wider border-b border-orange-100 pb-2">
                  Collect Advance Payment
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-gray-600">
                      Advance Amount (₹) *
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="0.01"
                      required
                      className="input py-2.5 text-sm font-bold text-gray-900"
                      placeholder="e.g. 5000"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-gray-600">
                      Payment Mode *
                    </label>
                    <select
                      className="input py-2.5 text-sm font-bold text-gray-900 cursor-pointer"
                      value={paymentMode}
                      onChange={(e) => setPaymentMode(e.target.value)}
                    >
                      {PAYMENT_MODES.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-gray-600">
                      Remarks
                    </label>
                    <input
                      type="text"
                      className="input py-2.5 text-sm text-gray-900"
                      placeholder="e.g. Admission deposit / Room & treatment advance..."
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                    />
                  </div>
                </div>
                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn py-2.5 px-6 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Coins className="h-4 w-4" />
                    {submitting ? 'Recording Advance...' : 'Save & Generate Receipt'}
                  </button>
                </div>
              </form>

              {/* Advance Payment History */}
              <div className="card overflow-hidden">
                <div className="p-4 border-b border-orange-100 flex items-center justify-between bg-orange-50/30">
                  <h3 className="font-extrabold text-gray-900 text-sm">Advance Payment History</h3>
                  <span className="text-xs font-bold text-gray-500">{advances.length} record(s)</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-gray-50 text-[10px] font-bold uppercase text-gray-500 border-b border-orange-100">
                        <th className="p-3">Receipt No</th>
                        <th className="p-3">Date &amp; Time</th>
                        <th className="p-3">Mode</th>
                        <th className="p-3">Amount</th>
                        <th className="p-3">Status</th>
                        <th className="p-3 text-center">Receipt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-orange-50">
                      {loadingAdvances ? (
                        <tr><td colSpan="6" className="p-6 text-center text-gray-400">Loading advances...</td></tr>
                      ) : advances.length === 0 ? (
                        <tr><td colSpan="6" className="p-6 text-center text-gray-400">No advance payments recorded for this patient yet.</td></tr>
                      ) : (
                        advances.map((adv) => (
                          <tr key={adv._id} className="hover:bg-orange-50/20">
                            <td className="p-3 font-mono font-bold text-blue-700">{adv.receiptNo || '-'}</td>
                            <td className="p-3 text-gray-600">{adv.date} {adv.time}</td>
                            <td className="p-3 font-bold text-gray-800">{adv.paymentMode}</td>
                            <td className="p-3 font-black text-emerald-700">₹{Number(adv.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                            <td className="p-3">
                              {adv.isAdjusted ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-700">
                                  <CheckCircle2 className="h-3 w-3" /> Adjusted
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                  <Clock className="h-3 w-3" /> Active
                                </span>
                              )}
                            </td>
                            <td className="p-3 text-center">
                              <button
                                type="button"
                                onClick={() => handleOpenReceipt(adv)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-50 text-orange-700 border border-orange-200 hover:bg-orange-100 font-bold cursor-pointer"
                              >
                                <Printer className="h-3 w-3" /> Receipt
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <AdvanceReceiptModal
        isOpen={receiptModalOpen}
        onClose={() => setReceiptModalOpen(false)}
        advanceData={receiptData}
      />
    </div>
  );
};

export default ReceptionAdvancePayment;
