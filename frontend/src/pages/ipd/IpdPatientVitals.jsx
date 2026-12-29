import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Activity, Search, Calendar, RefreshCw, HeartPulse, Save, X, User, Phone, Stethoscope, CheckCircle2, Clock
} from 'lucide-react';
import toast from 'react-hot-toast';
import client from '../../api/client';
import { formatUhid } from '../../utils/uhid';
import { formatDate } from '../../utils/dateFormat';
import SkeletonTable from '../../components/Skeleton/SkeletonTable';
import {
  formatBp,
  handleNumericIntegerKeyDown
} from '../reception/PatientRegistration';

const getTodayLocalDate = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const hasAnyVitals = (demographics) => {
  if (!demographics) return false;
  return Boolean(
    demographics.weight !== undefined && demographics.weight !== null && demographics.weight !== '' ||
    demographics.height !== undefined && demographics.height !== null && demographics.height !== '' ||
    demographics.bloodPressure ||
    demographics.temperature !== undefined && demographics.temperature !== null && demographics.temperature !== '' ||
    demographics.pulseRate !== undefined && demographics.pulseRate !== null && demographics.pulseRate !== '' ||
    demographics.pulse !== undefined && demographics.pulse !== null && demographics.pulse !== '' ||
    demographics.respiratoryRate !== undefined && demographics.respiratoryRate !== null && demographics.respiratoryRate !== '' ||
    demographics.spo2 !== undefined && demographics.spo2 !== null && demographics.spo2 !== '' ||
    demographics.rbs !== undefined && demographics.rbs !== null && demographics.rbs !== '' ||
    demographics.cvs ||
    demographics.bilateralChest ||
    demographics.perAbdomen
  );
};

const emptyVitalsForm = {
  weight: '',
  height: '',
  bloodPressure: '',
  temperature: '',
  pulseRate: '',
  respiratoryRate: '',
  spo2: '',
  rbs: '',
  cvs: '',
  bilateralChest: '',
  perAbdomen: ''
};

const IpdPatientVitals = () => {
  const todayStr = getTodayLocalDate();

  const [registrations, setRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [quickFilter, setQuickFilter] = useState('today'); // 'today' | 'all' | 'custom'
  const [fromDate, setFromDate] = useState(todayStr);
  const [toDate, setToDate] = useState(todayStr);
  const [searchTerm, setSearchTerm] = useState('');
  const [vitalsFilter, setVitalsFilter] = useState('all'); // 'all' | 'pending' | 'recorded'
  const [doctorFilter, setDoctorFilter] = useState('');
  const [doctors, setDoctors] = useState([]);

  const [vitalsModal, setVitalsModal] = useState(null);
  const [vitalsForm, setVitalsForm] = useState(emptyVitalsForm);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    client.get('/admin/doctors')
      .then(({ data }) => setDoctors(Array.isArray(data) ? data : []))
      .catch(() => {});
  }, []);

  const fetchRegistrations = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page: 1, limit: 200 };
      if (quickFilter === 'today') {
        params.fromDate = todayStr;
        params.toDate = todayStr;
      } else if (quickFilter === 'custom') {
        if (fromDate) params.fromDate = fromDate;
        if (toDate) params.toDate = toDate;
      }
      if (searchTerm.trim()) params.search = searchTerm.trim();
      if (doctorFilter) params.doctorId = doctorFilter;

      const { data } = await client.get('/patients/registrations/list', { params });
      const rows = Array.isArray(data?.registrations) ? data.registrations : (Array.isArray(data) ? data : []);
      setRegistrations(rows);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load patients');
      setRegistrations([]);
    } finally {
      setLoading(false);
    }
  }, [quickFilter, fromDate, toDate, searchTerm, doctorFilter, todayStr]);

  useEffect(() => {
    fetchRegistrations();
  }, [fetchRegistrations]);

  const filteredRegistrations = useMemo(() => {
    return registrations.filter((reg) => {
      if (vitalsFilter === 'pending') return !hasAnyVitals(reg.demographics);
      if (vitalsFilter === 'recorded') return hasAnyVitals(reg.demographics);
      return true;
    });
  }, [registrations, vitalsFilter]);

  const counts = useMemo(() => {
    let recorded = 0;
    let pending = 0;
    registrations.forEach((r) => {
      if (hasAnyVitals(r.demographics)) recorded += 1;
      else pending += 1;
    });
    return { total: registrations.length, recorded, pending };
  }, [registrations]);

  const openVitalsModal = (reg) => {
    const v = reg.demographics || {};
    setVitalsModal(reg);
    setVitalsForm({
      weight: v.weight !== undefined && v.weight !== null ? String(v.weight) : '',
      height: v.height !== undefined && v.height !== null ? String(v.height) : '',
      bloodPressure: v.bloodPressure || '',
      temperature: v.temperature !== undefined && v.temperature !== null ? String(v.temperature) : '',
      pulseRate: (v.pulseRate ?? v.pulse ?? v.pr) !== undefined && (v.pulseRate ?? v.pulse ?? v.pr) !== null ? String(v.pulseRate ?? v.pulse ?? v.pr) : '',
      respiratoryRate: (v.respiratoryRate ?? v.rr) !== undefined && (v.respiratoryRate ?? v.rr) !== null ? String(v.respiratoryRate ?? v.rr) : '',
      spo2: v.spo2 !== undefined && v.spo2 !== null ? String(v.spo2) : '',
      rbs: v.rbs !== undefined && v.rbs !== null ? String(v.rbs) : '',
      cvs: v.cvs || '',
      bilateralChest: v.bilateralChest || '',
      perAbdomen: v.perAbdomen || v.pa || ''
    });
  };

  const handleSaveVitals = async (e) => {
    e.preventDefault();
    if (!vitalsModal) return;
    setSaving(true);
    try {
      const payload = {
        visitId: vitalsModal._id,
        weight: vitalsForm.weight !== '' ? Number(vitalsForm.weight) : '',
        height: vitalsForm.height !== '' ? Number(vitalsForm.height) : '',
        bloodPressure: vitalsForm.bloodPressure ? vitalsForm.bloodPressure.replace(/[^0-9/]/g, '').trim() : '',
        temperature: vitalsForm.temperature !== '' ? Number(vitalsForm.temperature) : '',
        pulseRate: vitalsForm.pulseRate !== '' ? Number(vitalsForm.pulseRate) : '',
        pulse: vitalsForm.pulseRate !== '' ? Number(vitalsForm.pulseRate) : '',
        respiratoryRate: vitalsForm.respiratoryRate !== '' ? Number(vitalsForm.respiratoryRate) : '',
        spo2: vitalsForm.spo2 !== '' ? Number(vitalsForm.spo2) : '',
        rbs: vitalsForm.rbs !== '' ? Number(vitalsForm.rbs) : '',
        cvs: vitalsForm.cvs ? vitalsForm.cvs.trim() : '',
        bilateralChest: vitalsForm.bilateralChest ? vitalsForm.bilateralChest.trim() : '',
        perAbdomen: vitalsForm.perAbdomen ? vitalsForm.perAbdomen.trim() : ''
      };

      await client.put(`/patients/${vitalsModal.patientId}`, payload);
      toast.success(`Vitals saved for ${vitalsModal.patientName}`);
      setVitalsModal(null);
      await fetchRegistrations();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save vitals');
    } finally {
      setSaving(false);
    }
  };

  const getAgeLabel = (dob) => {
    if (!dob) return '-';
    const birth = new Date(dob);
    if (Number.isNaN(birth.getTime())) return '-';
    const age = new Date().getFullYear() - birth.getFullYear();
    return age >= 0 && age <= 150 ? `${age} yrs` : '-';
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-orange-100 text-orange-600">
              <HeartPulse className="h-6 w-6" />
            </span>
            Patient Vitals Station
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Record vitals after reception receipt; saved vitals automatically sync to Reception and Doctor Consultation.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchRegistrations}
          className="btn-secondary text-xs py-2 px-3.5 inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Summary Cards + Filters */}
      <div className="card p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Quick Date Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setQuickFilter('today');
                setFromDate(todayStr);
                setToDate(todayStr);
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                quickFilter === 'today'
                  ? 'bg-orange-600 text-white shadow-sm'
                  : 'bg-orange-50 text-orange-700 hover:bg-orange-100'
              }`}
            >
              Today&apos;s Patients
            </button>
            <button
              type="button"
              onClick={() => setQuickFilter('all')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                quickFilter === 'all'
                  ? 'bg-orange-600 text-white shadow-sm'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              All Patients
            </button>
            <button
              type="button"
              onClick={() => setQuickFilter('custom')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                quickFilter === 'custom'
                  ? 'bg-orange-600 text-white shadow-sm'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" /> Date Filter
            </button>
          </div>

          {/* Counts */}
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <span className="px-2.5 py-1 rounded-lg bg-gray-100 text-gray-700">
              Total: {counts.total}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800">
              Pending: {counts.pending}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800">
              Recorded: {counts.recorded}
            </span>
          </div>
        </div>

        {/* Filter Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by Name, UHID, Mobile, or Reg #..."
              className="input pl-9 py-2 text-xs"
            />
          </div>

          <select
            value={vitalsFilter}
            onChange={(e) => setVitalsFilter(e.target.value)}
            className="input py-2 text-xs font-semibold"
          >
            <option value="all">All Vitals Status</option>
            <option value="pending">Vitals Pending</option>
            <option value="recorded">Vitals Recorded</option>
          </select>

          <select
            value={doctorFilter}
            onChange={(e) => setDoctorFilter(e.target.value)}
            className="input py-2 text-xs font-semibold"
          >
            <option value="">All Doctors</option>
            {doctors.map((doc) => (
              <option key={doc._id} value={doc._id}>
                {doc.role === 'nursing' ? '' : 'Dr. '}{doc.doctorName || doc.username}
              </option>
            ))}
          </select>

          {quickFilter === 'custom' ? (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="input py-2 text-xs"
              />
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="input py-2 text-xs"
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setVitalsFilter('all');
                setDoctorFilter('');
                setQuickFilter('today');
                setFromDate(todayStr);
                setToDate(todayStr);
              }}
              className="btn-secondary text-xs py-2 px-3"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* Patient Vitals Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="bg-orange-50/70 text-[11px] font-extrabold uppercase text-orange-900 border-b border-orange-100">
                <th className="p-3.5">Reg # / UHID</th>
                <th className="p-3.5">Patient</th>
                <th className="p-3.5">Reg. Date</th>
                <th className="p-3.5">Doctor & Dept</th>
                <th className="p-3.5">Vitals</th>
                <th className="p-3.5 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-orange-50">
              {loading ? (
                <tr>
                  <td colSpan="6" className="p-6">
                    <SkeletonTable rows={6} columns={6} className="w-full" />
                  </td>
                </tr>
              ) : filteredRegistrations.length === 0 ? (
                <tr>
                  <td colSpan="6" className="p-10 text-center text-gray-400">
                    <Activity className="h-9 w-9 mx-auto mb-2 opacity-40" />
                    <p className="font-bold text-sm">No patients found for selected filters</p>
                  </td>
                </tr>
              ) : (
                filteredRegistrations.map((reg) => {
                  const v = reg.demographics || {};
                  const recorded = hasAnyVitals(v);
                  return (
                    <tr key={reg._id} className="hover:bg-orange-50/30 transition-colors">
                      <td className="p-3.5">
                        <div className="font-bold text-blue-700 text-xs">{reg.registrationNumber || '-'}</div>
                        <div className="text-[11px] font-semibold text-orange-700">{formatUhid(reg.uhid)}</div>
                      </td>
                      <td className="p-3.5">
                        <div className="font-bold text-gray-900 flex items-center gap-1.5">
                          <User className="h-3.5 w-3.5 text-gray-400" />
                          {reg.patientName}
                        </div>
                        <div className="text-xs text-gray-500 flex items-center gap-2 mt-0.5">
                          <span className="inline-flex items-center gap-1"><Phone className="h-3 w-3" /> {reg.mobile}</span>
                          <span>• {reg.gender || '-'} / {getAgeLabel(reg.dob)}</span>
                        </div>
                      </td>
                      <td className="p-3.5 text-xs text-gray-700">
                        <div>{formatDate(reg.registrationDate)}</div>
                        <div className="text-[11px] text-gray-400">
                          {reg.registrationDate ? new Date(reg.registrationDate).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : ''}
                        </div>
                      </td>
                      <td className="p-3.5 text-xs">
                        <div className="font-semibold text-gray-800 flex items-center gap-1">
                          <Stethoscope className="h-3.5 w-3.5 text-orange-500" />
                          {reg.doctorName || 'OPD Doctor'}
                        </div>
                        <div className="text-[11px] text-gray-500">{reg.department || 'OPD'}</div>
                      </td>
                      <td className="p-3.5">
                        {recorded ? (
                          <div className="flex flex-wrap gap-1.5">
                            {v.bloodPressure && <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-semibold">BP: {v.bloodPressure}</span>}
                            {(v.temperature !== undefined && v.temperature !== null && v.temperature !== '') && <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-semibold">Temp: {v.temperature}°F</span>}
                            {((v.pulseRate ?? v.pulse) !== undefined && (v.pulseRate ?? v.pulse) !== null && (v.pulseRate ?? v.pulse) !== '') && <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-semibold">PR: {v.pulseRate ?? v.pulse}</span>}
                            {(v.spo2 !== undefined && v.spo2 !== null && v.spo2 !== '') && <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-semibold">SpO2: {v.spo2}%</span>}
                            {(v.rbs !== undefined && v.rbs !== null && v.rbs !== '') && <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-semibold">RBS: {v.rbs} mg/dL</span>}
                            {(v.weight !== undefined && v.weight !== null && v.weight !== '') && <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-semibold">Wt: {v.weight}kg</span>}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[11px] font-bold">
                            <Clock className="h-3 w-3" /> Vitals Pending
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 text-center">
                        <button
                          type="button"
                          onClick={() => openVitalsModal(reg)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                            recorded
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                              : 'bg-orange-600 text-white hover:bg-orange-700 shadow-xs'
                          }`}
                        >
                          {recorded ? <CheckCircle2 className="h-3.5 w-3.5" /> : <HeartPulse className="h-3.5 w-3.5" />}
                          {recorded ? 'Edit Vitals' : 'Add Vitals'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Vitals Modal */}
      {vitalsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-orange-100 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-orange-100 bg-orange-50/50">
              <div>
                <h2 className="text-lg font-extrabold text-gray-900 flex items-center gap-2">
                  <HeartPulse className="h-5 w-5 text-orange-600" /> Record Patient Vitals
                </h2>
                <p className="text-xs text-gray-600 mt-0.5">
                  <strong>{vitalsModal.patientName}</strong> • {formatUhid(vitalsModal.uhid)} • {vitalsModal.registrationNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVitalsModal(null)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-orange-100/60"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveVitals} className="p-5 overflow-y-auto space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-[10px] font-bold uppercase text-gray-500">Weight (kg)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    className="input text-xs py-2"
                    placeholder="kg"
                    value={vitalsForm.weight}
                    onChange={(e) => setVitalsForm((p) => ({ ...p, weight: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-gray-500">Height (cm)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    className="input text-xs py-2"
                    placeholder="cm"
                    value={vitalsForm.height}
                    onChange={(e) => setVitalsForm((p) => ({ ...p, height: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-gray-500">BP (mmHg)</label>
                  <input
                    type="text"
                    className="input text-xs py-2"
                    placeholder="120/80"
                    value={vitalsForm.bloodPressure}
                    onChange={(e) => setVitalsForm((p) => ({ ...p, bloodPressure: formatBp(e.target.value) }))}
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-gray-500">Temp (°F)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="80"
                    max="115"
                    className="input text-xs py-2"
                    placeholder="98.6"
                    value={vitalsForm.temperature}
                    onChange={(e) => setVitalsForm((p) => ({ ...p, temperature: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-gray-500">Pulse Rate (bpm)</label>
                  <input
                    type="number"
                    min="20"
                    max="250"
                    onKeyDown={handleNumericIntegerKeyDown}
                    className="input text-xs py-2"
                    placeholder="80"
                    value={vitalsForm.pulseRate}
                    onChange={(e) => setVitalsForm((p) => ({ ...p, pulseRate: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-gray-500">Resp. Rate (bpm)</label>
                  <input
                    type="number"
                    min="5"
                    max="80"
                    onKeyDown={handleNumericIntegerKeyDown}
                    className="input text-xs py-2"
                    placeholder="18"
                    value={vitalsForm.respiratoryRate}
                    onChange={(e) => setVitalsForm((p) => ({ ...p, respiratoryRate: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-gray-500">SpO2 (%)</label>
                  <input
                    type="number"
                    min="50"
                    max="100"
                    onKeyDown={handleNumericIntegerKeyDown}
                    className="input text-xs py-2"
                    placeholder="98"
                    value={vitalsForm.spo2}
                    onChange={(e) => setVitalsForm((p) => ({ ...p, spo2: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-gray-500">RBS (mg/dL)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    className="input text-xs py-2"
                    placeholder="110"
                    value={vitalsForm.rbs}
                    onChange={(e) => setVitalsForm((p) => ({ ...p, rbs: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-gray-500">CVS</label>
                  <input
                    type="text"
                    className="input text-xs py-2"
                    placeholder="CVS findings"
                    value={vitalsForm.cvs}
                    onChange={(e) => setVitalsForm((p) => ({ ...p, cvs: e.target.value }))}
                  />
                </div>
                <div className="col-span-2">
                  <label className="text-[10px] font-bold uppercase text-gray-500">Bilateral Chest</label>
                  <input
                    type="text"
                    className="input text-xs py-2"
                    placeholder="Bilateral chest findings"
                    value={vitalsForm.bilateralChest}
                    onChange={(e) => setVitalsForm((p) => ({ ...p, bilateralChest: e.target.value }))}
                  />
                </div>
                <div className="col-span-2">
                  <label className="text-[10px] font-bold uppercase text-gray-500">Per Abdomen (PA)</label>
                  <input
                    type="text"
                    className="input text-xs py-2"
                    placeholder="Abdominal examination findings"
                    value={vitalsForm.perAbdomen}
                    onChange={(e) => setVitalsForm((p) => ({ ...p, perAbdomen: e.target.value }))}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-orange-100">
                <button
                  type="button"
                  onClick={() => setVitalsModal(null)}
                  className="btn-secondary text-xs py-2 px-4"
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn text-xs py-2 px-4 inline-flex items-center gap-1.5"
                  disabled={saving}
                >
                  <Save className="h-3.5 w-3.5" /> {saving ? 'Saving...' : 'Save Vitals'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default IpdPatientVitals;
