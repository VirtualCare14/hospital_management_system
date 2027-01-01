import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Search, Bed, Coins, Printer, RefreshCw, UserCheck, Calendar, Stethoscope, CheckCircle2, Clock, FileText, AlertCircle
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
  const [statusFilter, setStatusFilter] = useState('All'); // 'All' | 'Admitted' | 'Discharged'
  const [selectedAdmission, setSelectedAdmission] = useState(null);

  const [paymentType, setPaymentType] = useState('advance'); // 'advance' | 'final'

  const [advances, setAdvances] = useState([]);
  const [loadingAdvances, setLoadingAdvances] = useState(false);

  // Final Bill State
  const [finalBillLoading, setFinalBillLoading] = useState(false);
  const [generatedBillData, setGeneratedBillData] = useState(null);
  const [existingFinalBill, setExistingFinalBill] = useState(null);
  const [finalPayAmount, setFinalPayAmount] = useState('');
  const [finalPayMode, setFinalPayMode] = useState('Cash');
  const [finalPayRemarks, setFinalPayRemarks] = useState('');
  const [submittingFinal, setSubmittingFinal] = useState(false);

  const [amount, setAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState('Cash');
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [receiptData, setReceiptData] = useState(null);

  const fetchAdmittedPatients = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await client.get('/ipd/patients', { params: { limit: 250 } });
      const list = Array.isArray(data) ? data : (Array.isArray(data?.admissions) ? data.admissions : []);
      setAdmissions(list);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load IPD patients');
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

  const fetchFinalBillDetails = useCallback(async (uhid) => {
    if (!uhid) {
      setGeneratedBillData(null);
      setExistingFinalBill(null);
      return;
    }
    setFinalBillLoading(true);
    try {
      const [genRes, billsRes] = await Promise.all([
        client.get(`/billing/generate/${encodeURIComponent(uhid)}?billType=IPD`),
        client.get(`/billing/patient/${encodeURIComponent(uhid)}`)
      ]);
      const genData = genRes.data || null;
      setGeneratedBillData(genData);

      const billsList = Array.isArray(billsRes.data) ? billsRes.data : [];
      const ipdFinal = billsList.find((b) => b.billType === 'IPD' && b.status === 'Final');
      setExistingFinalBill(ipdFinal || null);

      if (ipdFinal) {
        const due = Math.max(0, Number(ipdFinal.dueAmount || 0));
        setFinalPayAmount(due > 0 ? String(due.toFixed(2)) : '');
      } else if (genData) {
        const sub = Number(genData.subtotal || 0);
        const adv = Number(genData.totalAdvance || 0);
        const net = Math.max(0, sub - adv);
        setFinalPayAmount(net > 0 ? String(net.toFixed(2)) : '0');
      }
      setFinalPayMode('Cash');
      setFinalPayRemarks('');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load final IPD bill details');
      setGeneratedBillData(null);
      setExistingFinalBill(null);
    } finally {
      setFinalBillLoading(false);
    }
  }, []);

  const handleSelectAdmission = (adm) => {
    setSelectedAdmission(adm);
    setAmount('');
    setPaymentMode('Cash');
    setRemarks('');
    const uhid = adm?.patientId?.uhid || adm?.uhid || '';
    fetchPatientAdvances(uhid);
    if (paymentType === 'final') {
      fetchFinalBillDetails(uhid);
    }
  };

  useEffect(() => {
    if (paymentType === 'final' && selectedAdmission) {
      const uhid = selectedAdmission?.patientId?.uhid || selectedAdmission?.uhid || '';
      fetchFinalBillDetails(uhid);
    }
  }, [paymentType, selectedAdmission, fetchFinalBillDetails]);

  const filteredAdmissions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return admissions.filter((a) => {
      const isDischarged = a.status === 'Discharged';
      if (statusFilter === 'Admitted' && isDischarged) return false;
      if (statusFilter === 'Discharged' && !isDischarged) return false;
      if (!q) return true;
      const p = a.patientId || {};
      return (
        (p.patientName || '').toLowerCase().includes(q) ||
        (p.uhid || '').toLowerCase().includes(q) ||
        (p.mobile || '').toLowerCase().includes(q) ||
        (a.ipdNumber || '').toLowerCase().includes(q) ||
        (a.pidNumber || '').toLowerCase().includes(q)
      );
    });
  }, [admissions, search, statusFilter]);

  const totalActiveAdvance = useMemo(
    () => advances.filter((a) => !a.isAdjusted).reduce((sum, a) => sum + (Number(a.amount) || 0), 0),
    [advances]
  );

  const handleCollectAdvance = async (e) => {
    e.preventDefault();
    if (!selectedAdmission) {
      toast.error('Please select an IPD patient first');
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

  const handleSubmitFinalBillPayment = async (e) => {
    e.preventDefault();
    if (!selectedAdmission) return;
    const patient = selectedAdmission.patientId || {};
    const patientId = patient._id || selectedAdmission.patientId;
    const uhid = patient.uhid || selectedAdmission.uhid;
    const payAmt = Number(finalPayAmount || 0);

    if (payAmt < 0) {
      toast.error('Payment amount cannot be negative');
      return;
    }

    setSubmittingFinal(true);
    try {
      if (existingFinalBill) {
        if (payAmt <= 0) {
          toast.error('Please enter a valid positive payment amount');
          setSubmittingFinal(false);
          return;
        }
        const { data } = await client.post('/billing/dues/pay', {
          billId: existingFinalBill._id,
          amountPaid: payAmt,
          paymentMode: finalPayMode,
          remarks: finalPayRemarks.trim() || 'Final Closing Payment (Reception)'
        });
        toast.success(`Final bill payment of ₹${payAmt.toLocaleString('en-IN')} recorded`);
        const updatedBill = data?.bill || existingFinalBill;
        setReceiptData({
          isFinalBill: true,
          grandTotal: Number(updatedBill.grandTotal || 0),
          advanceAdjusted: Number(updatedBill.advanceAdjusted || 0),
          remainingDue: Math.max(0, Number(updatedBill.dueAmount ?? 0)),
          receiptNo: updatedBill.invoiceNo || updatedBill.billNo || 'FINAL-BILL',
          amount: payAmt,
          paymentMode: finalPayMode,
          remarks: finalPayRemarks.trim() || `Final Bill Payment (${updatedBill.invoiceNo || updatedBill.billNo || ''})`,
          date: new Date().toLocaleDateString('en-GB'),
          time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }),
          patient: {
            _id: patient._id,
            patientName: patient.patientName || '',
            uhid: patient.uhid || uhid,
            mobile: patient.mobile || '',
            gender: patient.gender || '',
            ipdNumber: selectedAdmission.ipdNumber || ''
          }
        });
        setReceiptModalOpen(true);
      } else if (generatedBillData?.patient?.dischargeBlocked) {
        if (payAmt <= 0) {
          toast.error('Please enter a valid positive payment amount');
          setSubmittingFinal(false);
          return;
        }
        const { data } = await client.post('/billing/advance', {
          patientId,
          uhid,
          admissionId: selectedAdmission._id,
          ipdNumber: selectedAdmission.ipdNumber || '',
          amount: payAmt,
          paymentMode: finalPayMode,
          paymentType: 'Final',
          remarks: finalPayRemarks.trim() || 'Final Payment (Reception)'
        });
        toast.success(`Final payment of ₹${payAmt.toLocaleString('en-IN')} recorded (${data?.advance?.receiptNo || 'Receipt generated'})`);
        setFinalPayAmount('');
        setFinalPayRemarks('');
        if (data?.advance) {
          setReceiptData({
            ...data.advance,
            isFinalBill: true
          });
          setReceiptModalOpen(true);
        }
      } else {
        const items = generatedBillData?.items || [];
        const totalAdv = Number(generatedBillData?.totalAdvance || 0);
        const { data } = await client.post('/billing', {
          patientId,
          uhid,
          patientName: patient.patientName || '',
          patientMobile: patient.mobile || '',
          patientGender: patient.gender || '',
          patientAge: generatedBillData?.patient?.patientAge,
          doctorName: generatedBillData?.patient?.doctorName || selectedAdmission.doctorInCharge?.doctorName || '',
          billType: 'IPD',
          items,
          gstPercentage: 0,
          discountPercentage: 0,
          status: 'Final',
          paymentMode: finalPayMode,
          remarks: finalPayRemarks.trim() || 'Final IPD Bill (Reception)',
          advanceAdjusted: totalAdv,
          amountPaid: payAmt
        });
        const created = data?.bill || data;
        toast.success(`Final IPD Bill generated (${created?.invoiceNo || created?.billNo || 'Finalized'})`);
        if (payAmt > 0) {
          setReceiptData({
            isFinalBill: true,
            grandTotal: Number(created?.grandTotal || 0),
            advanceAdjusted: Number(created?.advanceAdjusted || totalAdv || 0),
            remainingDue: Math.max(0, Number(created?.dueAmount ?? 0)),
            receiptNo: created?.invoiceNo || created?.billNo || 'FINAL-BILL',
            amount: payAmt,
            paymentMode: finalPayMode,
            remarks: finalPayRemarks.trim() || `Final IPD Bill Payment (${created?.invoiceNo || created?.billNo || ''})`,
            date: new Date().toLocaleDateString('en-GB'),
            time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }),
            patient: {
              _id: patient._id,
              patientName: patient.patientName || '',
              uhid: patient.uhid || uhid,
              mobile: patient.mobile || '',
              gender: patient.gender || '',
              ipdNumber: selectedAdmission.ipdNumber || ''
            }
          });
          setReceiptModalOpen(true);
        }
      }
      await Promise.all([fetchPatientAdvances(uhid), fetchFinalBillDetails(uhid)]);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to process final bill payment');
    } finally {
      setSubmittingFinal(false);
    }
  };

  const handleOpenReceipt = (adv) => {
    const p = selectedAdmission?.patientId || {};
    setReceiptData({
      ...adv,
      isFinalBill: adv.paymentType === 'Final',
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
            IPD Advance &amp; Final Payment (Reception)
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Collect IPD advance payments or process Final IPD Bill settlements. Receipts sync automatically with Billing &amp; Accounts.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchAdmittedPatients}
          className="btn-secondary text-xs py-2 px-3.5 inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh IPD Patients
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Search & Select IPD Patient */}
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

          <div className="flex items-center gap-1.5">
            {['All', 'Admitted', 'Discharged'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                  statusFilter === st
                    ? 'bg-orange-500 text-white border-orange-500'
                    : 'bg-white text-gray-600 border-gray-200 hover:border-orange-300'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="text-xs font-bold text-gray-500 uppercase tracking-wide flex justify-between px-1">
            <span>IPD Patients ({statusFilter})</span>
            <span>{filteredAdmissions.length} found</span>
          </div>

          <div className="overflow-y-auto space-y-2 flex-1 pr-1">
            {loading ? (
              <div className="p-8 text-center text-xs text-gray-400">Loading IPD patients...</div>
            ) : filteredAdmissions.length === 0 ? (
              <div className="p-8 text-center text-xs text-gray-400">No IPD patients match your search.</div>
            ) : (
              filteredAdmissions.map((adm) => {
                const p = adm.patientId || {};
                const isSelected = selectedAdmission?._id === adm._id;
                const isDischarged = adm.status === 'Discharged';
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
                      <div className="flex items-center gap-1.5">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          isDischarged ? 'bg-gray-100 text-gray-700' : 'bg-emerald-100 text-emerald-800'
                        }`}>
                          {adm.status || 'Admitted'}
                        </span>
                        <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-orange-100 text-orange-800">
                          {adm.ipdNumber || 'IPD'}
                        </span>
                      </div>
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

        {/* Right: Admission Summary + Advance / Final Bill Toggle + Form + History */}
        <div className="lg:col-span-7 space-y-5">
          {!selectedAdmission ? (
            <div className="card p-12 text-center text-gray-400">
              <Bed className="h-12 w-12 mx-auto mb-3 opacity-40 text-orange-400" />
              <p className="font-bold text-gray-600">Select an IPD Patient</p>
              <p className="text-xs mt-1">Choose a patient from the left panel to collect an advance payment or process a Final Bill.</p>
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
                        UHID: <span className="font-mono text-gray-800">{formatUhid(selectedAdmission.patientId?.uhid)}</span> • IPD: <span className="font-mono text-orange-700">{selectedAdmission.ipdNumber}</span> • <span className="font-bold">{selectedAdmission.status}</span>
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

              {/* Payment Type Selector: Advance Payment vs Final Bill */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setPaymentType('advance')}
                  className={`p-3.5 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-center gap-3 ${
                    paymentType === 'advance'
                      ? 'border-orange-500 bg-orange-50 shadow-xs'
                      : 'border-gray-200 bg-white hover:border-orange-300'
                  }`}
                >
                  <div className={`p-2 rounded-xl ${paymentType === 'advance' ? 'bg-orange-500 text-white' : 'bg-gray-100 text-gray-600'}`}>
                    <Coins className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-black text-gray-900">Advance Payment</div>
                    <div className="text-[11px] text-gray-500 font-medium">Collect deposit / interim advance</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentType('final')}
                  className={`p-3.5 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-center gap-3 ${
                    paymentType === 'final'
                      ? 'border-indigo-500 bg-indigo-50 shadow-xs'
                      : 'border-gray-200 bg-white hover:border-indigo-300'
                  }`}
                >
                  <div className={`p-2 rounded-xl ${paymentType === 'final' ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-600'}`}>
                    <FileText className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-black text-gray-900">Final Bill</div>
                    <div className="text-[11px] text-gray-500 font-medium">View &amp; pay final IPD closing bill</div>
                  </div>
                </button>
              </div>

              {paymentType === 'advance' ? (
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
              ) : (
                /* Final Bill Section */
                <div className="card p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-indigo-100 pb-2">
                    <h3 className="font-extrabold text-gray-900 text-sm uppercase tracking-wider flex items-center gap-2">
                      <FileText className="h-4 w-4 text-indigo-600" />
                      <span>Final IPD Bill &amp; Settlement</span>
                    </h3>
                    {existingFinalBill && (
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-800">
                          Bill #{existingFinalBill.invoiceNo || existingFinalBill.billNo} • {existingFinalBill.paymentStatus}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const p = selectedAdmission?.patientId || {};
                            setReceiptData({
                              isFinalBill: true,
                              grandTotal: Number(existingFinalBill.grandTotal || 0),
                              advanceAdjusted: Number(existingFinalBill.advanceAdjusted || 0),
                              remainingDue: Math.max(0, Number(existingFinalBill.dueAmount || 0)),
                              receiptNo: existingFinalBill.invoiceNo || existingFinalBill.billNo || 'FINAL-BILL',
                              amount: Number(existingFinalBill.amountPaid || 0),
                              paymentMode: existingFinalBill.paymentMode || 'Cash',
                              remarks: `Final IPD Bill (${existingFinalBill.invoiceNo || existingFinalBill.billNo || ''})`,
                              date: existingFinalBill.billDate ? new Date(existingFinalBill.billDate).toLocaleDateString('en-GB') : new Date().toLocaleDateString('en-GB'),
                              time: existingFinalBill.createdAt ? new Date(existingFinalBill.createdAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }) : '',
                              patient: {
                                _id: p._id,
                                patientName: p.patientName || '',
                                uhid: p.uhid || selectedAdmission?.uhid || '',
                                mobile: p.mobile || '',
                                gender: p.gender || '',
                                ipdNumber: selectedAdmission?.ipdNumber || ''
                              }
                            });
                            setReceiptModalOpen(true);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 text-xs font-bold cursor-pointer"
                        >
                          <Printer className="h-3.5 w-3.5" /> Print Final Receipt
                        </button>
                      </div>
                    )}
                  </div>

                  {finalBillLoading ? (
                    <div className="p-8 text-center text-xs text-gray-400">Loading final IPD bill details...</div>
                  ) : existingFinalBill ? (
                    <>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                          <span className="text-[10px] font-bold uppercase text-slate-500 block">Grand Total</span>
                          <span className="text-base font-black text-slate-900">₹{Number(existingFinalBill.grandTotal || 0).toFixed(2)}</span>
                        </div>
                        <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                          <span className="text-[10px] font-bold uppercase text-blue-700 block">Advance Adjusted</span>
                          <span className="text-base font-black text-blue-900">₹{Number(existingFinalBill.advanceAdjusted || 0).toFixed(2)}</span>
                        </div>
                        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                          <span className="text-[10px] font-bold uppercase text-emerald-700 block">Already Paid</span>
                          <span className="text-base font-black text-emerald-900">₹{Number(existingFinalBill.amountPaid || 0).toFixed(2)}</span>
                        </div>
                        <div className={`p-3 rounded-xl border ${Number(existingFinalBill.dueAmount || 0) > 0 ? 'bg-red-50 border-red-200' : 'bg-emerald-50 border-emerald-200'}`}>
                          <span className={`text-[10px] font-bold uppercase block ${Number(existingFinalBill.dueAmount || 0) > 0 ? 'text-red-700' : 'text-emerald-700'}`}>Remaining Due</span>
                          <span className={`text-base font-black ${Number(existingFinalBill.dueAmount || 0) > 0 ? 'text-red-800' : 'text-emerald-800'}`}>₹{Number(existingFinalBill.dueAmount || 0).toFixed(2)}</span>
                        </div>
                      </div>

                      {Number(existingFinalBill.dueAmount || 0) > 0 ? (
                        <form onSubmit={handleSubmitFinalBillPayment} className="space-y-4 pt-2 border-t border-gray-100">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-gray-600">
                                Final Payment Amount (₹) *
                              </label>
                              <input
                                type="number"
                                min="1"
                                max={Number(existingFinalBill.dueAmount || 0)}
                                step="0.01"
                                required
                                className="input py-2.5 text-sm font-bold text-gray-900"
                                value={finalPayAmount}
                                onChange={(e) => setFinalPayAmount(e.target.value)}
                              />
                            </div>
                            <div>
                              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-gray-600">
                                Payment Mode *
                              </label>
                              <select
                                className="input py-2.5 text-sm font-bold text-gray-900 cursor-pointer"
                                value={finalPayMode}
                                onChange={(e) => setFinalPayMode(e.target.value)}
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
                                placeholder="e.g. Final closing payment at discharge..."
                                value={finalPayRemarks}
                                onChange={(e) => setFinalPayRemarks(e.target.value)}
                              />
                            </div>
                          </div>
                          <div className="flex justify-end">
                            <button
                              type="submit"
                              disabled={submittingFinal}
                              className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              {submittingFinal ? 'Recording Payment...' : 'Collect Final Payment & Print Receipt'}
                            </button>
                          </div>
                        </form>
                      ) : (
                        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          <span>This patient&apos;s Final IPD Bill is already fully settled.</span>
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      {generatedBillData?.patient?.dischargeBlocked && (
                        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold flex items-start gap-2.5">
                          <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                          <span>Patient is still Admitted. You can record a Final Payment Receipt below (it will be adjusted automatically when the discharge invoice is finalized).</span>
                        </div>
                      )}

                      <div className="grid grid-cols-3 gap-3 text-xs">
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                          <span className="text-[10px] font-bold uppercase text-slate-500 block">Total Charges</span>
                          <span className="text-base font-black text-slate-900">₹{Number(generatedBillData?.subtotal || 0).toFixed(2)}</span>
                        </div>
                        <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                          <span className="text-[10px] font-bold uppercase text-blue-700 block">Advance Deducted</span>
                          <span className="text-base font-black text-blue-900">₹{Number(generatedBillData?.totalAdvance || 0).toFixed(2)}</span>
                        </div>
                        <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200">
                          <span className="text-[10px] font-bold uppercase text-indigo-700 block">Net Payable</span>
                          <span className="text-base font-black text-indigo-900">
                            ₹{Math.max(0, Number(generatedBillData?.subtotal || 0) - Number(generatedBillData?.totalAdvance || 0)).toFixed(2)}
                          </span>
                        </div>
                      </div>

                      {Array.isArray(generatedBillData?.items) && generatedBillData.items.length > 0 && (
                        <div className="border border-gray-200 rounded-xl overflow-hidden max-h-52 overflow-y-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-gray-50 text-[10px] font-bold uppercase text-gray-500 border-b border-gray-200 sticky top-0">
                              <tr>
                                <th className="p-2.5">Category</th>
                                <th className="p-2.5">Description</th>
                                <th className="p-2.5 text-center">Qty</th>
                                <th className="p-2.5 text-right">Amount (₹)</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                              {generatedBillData.items.map((it, idx) => (
                                <tr key={idx}>
                                  <td className="p-2.5 font-bold text-gray-700">{it.category}</td>
                                  <td className="p-2.5 text-gray-800">{it.description}</td>
                                  <td className="p-2.5 text-center">{it.quantity || 1}</td>
                                  <td className="p-2.5 text-right font-bold">₹{Number(it.total || 0).toFixed(2)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      <form onSubmit={handleSubmitFinalBillPayment} className="space-y-4 pt-2 border-t border-gray-100">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-gray-600">
                                Final Payment Amount (₹) *
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                required
                                className="input py-2.5 text-sm font-bold text-gray-900"
                                placeholder="e.g. 5000"
                                value={finalPayAmount}
                                onChange={(e) => setFinalPayAmount(e.target.value)}
                              />
                            </div>
                            <div>
                              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-gray-600">
                                Payment Mode *
                              </label>
                              <select
                                className="input py-2.5 text-sm font-bold text-gray-900 cursor-pointer"
                                value={finalPayMode}
                                onChange={(e) => setFinalPayMode(e.target.value)}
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
                                placeholder="e.g. Final closing payment..."
                                value={finalPayRemarks}
                                onChange={(e) => setFinalPayRemarks(e.target.value)}
                              />
                            </div>
                          </div>
                          <div className="flex justify-end">
                            <button
                              type="submit"
                              disabled={submittingFinal}
                              className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              {submittingFinal
                                ? 'Recording...'
                                : (generatedBillData?.patient?.dischargeBlocked
                                  ? 'Save & Generate Final Receipt'
                                  : 'Finalize Bill & Generate Receipt')}
                            </button>
                          </div>
                        </form>
                    </>
                  )}
                </div>
              )}

              {/* Advance Payment History (Always visible for both Advance & Final Bill) */}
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
                            <td className="p-3 font-mono font-bold text-blue-700">
                              {adv.receiptNo || '-'}
                              <span className={`ml-1.5 px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase ${
                                adv.paymentType === 'Final' ? 'bg-indigo-100 text-indigo-800' : 'bg-orange-100 text-orange-800'
                              }`}>
                                {adv.paymentType === 'Final' ? 'Final' : 'Advance'}
                              </span>
                            </td>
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
