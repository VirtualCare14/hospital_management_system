import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  ShieldAlert,
  User,
  Calendar,
  MapPin,
  Stethoscope,
  Bed,
  AlertTriangle,
  Clock,
  FileText,
  History,
  Loader2,
  Printer,
  Edit3,
  Save,
  X
} from 'lucide-react';
import client from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useHeader } from '../../context/HeaderContext';
import { formatUhid } from '../../utils/uhid';
import { formatDate, formatDateTimeIST } from '../../utils/dateFormat';
import { INCIDENT_TYPES } from '../../components/mlc/mlcConstants';
import MlcExaminationForm from '../../components/mlc/MlcExaminationForm';
import MlcInjuriesPanel from '../../components/mlc/MlcInjuriesPanel';
import MlcSignAndAmendPanel from '../../components/mlc/MlcSignAndAmendPanel';
import MlcPoliceIntimationPanel from '../../components/mlc/MlcPoliceIntimationPanel';
import MlcEvidenceCustodyPanel from '../../components/mlc/MlcEvidenceCustodyPanel';
import MlcClosureModal from '../../components/mlc/MlcClosureModal';
import MlrPrintReport from '../../components/mlc/MlrPrintReport';

const toLocalDatetimeInput = (val) => {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const MlcCaseDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const { setHeaderTitle } = useHeader() || {};

  const userRole = user?.role?.toLowerCase?.().trim?.() || '';
  const canViewAudit = ['admin', 'doctor', 'ipd'].includes(userRole);

  const [mlcCase, setMlcCase] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [showMlrPrintModal, setShowMlrPrintModal] = useState(false);

  // Edit case state
  const [isEditingCase, setIsEditingCase] = useState(false);
  const [savingCase, setSavingCase] = useState(false);
  const [doctors, setDoctors] = useState([]);
  const [editForm, setEditForm] = useState({
    mlcDateTime: '',
    incidentType: 'Other',
    incidentDateTime: '',
    incidentPlace: '',
    isUnknownPatient: false,
    isBroughtDead: false,
    broughtByName: '',
    broughtByRelation: '',
    broughtByMobile: '',
    broughtByAddress: '',
    examiningDoctorId: '',
    briefHistory: '',
    identificationMarksText: ''
  });

  useEffect(() => {
    if (setHeaderTitle) {
      setHeaderTitle(mlcCase ? `MLC Case: ${mlcCase.mlcNumber}` : 'MLC Case Details');
    }
  }, [setHeaderTitle, mlcCase]);

  const loadDetails = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const { data } = await client.get(`/mlc/cases/${id}`);
      setMlcCase(data?.mlcCase || null);

      if (canViewAudit) {
        try {
          const auditRes = await client.get(`/mlc/cases/${id}/audit`);
          setAuditLogs(Array.isArray(auditRes.data?.auditLogs) ? auditRes.data.auditLogs : []);
        } catch {
          setAuditLogs([]);
        }
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to load MLC case details.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [id, canViewAudit]);

  useEffect(() => {
    loadDetails();
  }, [loadDetails]);

  const syncEditFormFromCase = useCallback((c) => {
    if (!c) return;
    setEditForm({
      mlcDateTime: toLocalDatetimeInput(c.mlcDateTime),
      incidentType: c.incidentType || 'Other',
      incidentDateTime: toLocalDatetimeInput(c.incidentDateTime),
      incidentPlace: c.incidentPlace || '',
      isUnknownPatient: Boolean(c.isUnknownPatient),
      isBroughtDead: Boolean(c.isBroughtDead),
      broughtByName: c.broughtByName || '',
      broughtByRelation: c.broughtByRelation || '',
      broughtByMobile: c.broughtByMobile || '',
      broughtByAddress: c.broughtByAddress || '',
      examiningDoctorId: String(c.examiningDoctorId?._id || c.examiningDoctorId || ''),
      briefHistory: c.briefHistory || '',
      identificationMarksText: Array.isArray(c.identificationMarks) ? c.identificationMarks.join(', ') : ''
    });
  }, []);

  useEffect(() => {
    if (mlcCase) {
      syncEditFormFromCase(mlcCase);
      const wantsEdit = searchParams.get('edit') === 'true';
      const editableStatus = !mlcCase.isSigned && ['Draft', 'Registered', 'Under Examination'].includes(mlcCase.status);
      const assignedDoc = Boolean(
        userRole === 'doctor' &&
        (user?._id || user?.id) &&
        mlcCase.examiningDoctorId &&
        String(mlcCase.examiningDoctorId?._id || mlcCase.examiningDoctorId) === String(user?._id || user?.id)
      );
      const roleCanEdit = ['admin', 'ipd'].includes(userRole) || assignedDoc;
      if (wantsEdit && editableStatus && roleCanEdit) {
        setIsEditingCase(true);
      }
    }
  }, [mlcCase, searchParams, syncEditFormFromCase, userRole, user]);

  useEffect(() => {
    if (isEditingCase && ['admin', 'ipd'].includes(userRole) && doctors.length === 0) {
      client.get('/admin/doctors').then(({ data }) => {
        const rawList = Array.isArray(data) ? data : (data?.doctors || []);
        setDoctors(rawList.filter((d) => !d.role || d.role.toLowerCase() === 'doctor'));
      }).catch(() => {});
    }
  }, [isEditingCase, userRole, doctors.length]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3 text-gray-500">
        <Loader2 className="h-8 w-8 animate-spin text-orange-600" />
        <span className="text-xs font-bold">Loading MLC Case Details...</span>
      </div>
    );
  }

  if (errorMsg || !mlcCase) {
    return (
      <div className="bg-white rounded-2xl border border-gray-100 p-10 text-center space-y-3">
        <AlertTriangle className="h-10 w-10 text-red-500 mx-auto" />
        <h2 className="text-base font-bold text-gray-900">{errorMsg || 'MLC case not found'}</h2>
        <button
          type="button"
          onClick={() => navigate('/ipd/mlc')}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-xl cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to MLC Register
        </button>
      </div>
    );
  }

  const pat = mlcCase.patientId || {};
  const adm = mlcCase.admissionId || null;
  const vis = mlcCase.visitId || null;
  const doc = mlcCase.examiningDoctorId || null;
  const isAssignedDoctor = Boolean(
    userRole === 'doctor' &&
    (user?._id || user?.id) &&
    mlcCase.examiningDoctorId &&
    String(mlcCase.examiningDoctorId?._id || mlcCase.examiningDoctorId) === String(user?._id || user?.id)
  );
  const canManagePoliceOrEvidence = Boolean(['admin', 'ipd'].includes(userRole) || isAssignedDoctor);
  const canCloseMlc = Boolean(userRole === 'admin' || isAssignedDoctor);
  const canPrintMlr = Boolean(
    mlcCase.isSigned === true &&
    mlcCase.signedSnapshot &&
    (userRole === 'admin' || isAssignedDoctor)
  );
  const isEditableStatus = Boolean(!mlcCase.isSigned && ['Draft', 'Registered', 'Under Examination'].includes(mlcCase.status));
  const canEditIntake = Boolean(isEditableStatus && ['admin', 'ipd'].includes(userRole));
  const canEditClinicalSummary = Boolean(isEditableStatus && (userRole === 'admin' || isAssignedDoctor));
  const canEditCase = Boolean(canEditIntake || canEditClinicalSummary);

  const handleStartEditCase = () => {
    if (!canEditCase) return;
    syncEditFormFromCase(mlcCase);
    setIsEditingCase(true);
  };

  const handleCancelEditCase = () => {
    syncEditFormFromCase(mlcCase);
    setIsEditingCase(false);
    if (searchParams.get('edit')) {
      const next = new URLSearchParams(searchParams);
      next.delete('edit');
      setSearchParams(next, { replace: true });
    }
  };

  const handleSaveCase = async (e) => {
    if (e) e.preventDefault();
    if (!canEditCase) return;
    setSavingCase(true);
    try {
      const payload = {};
      if (canEditIntake) {
        if (editForm.mlcDateTime) {
          payload.mlcDateTime = new Date(editForm.mlcDateTime).toISOString();
        }
        payload.incidentType = editForm.incidentType;
        payload.incidentDateTime = editForm.incidentDateTime ? new Date(editForm.incidentDateTime).toISOString() : null;
        payload.incidentPlace = editForm.incidentPlace.trim();
        payload.isUnknownPatient = Boolean(editForm.isUnknownPatient);
        payload.isBroughtDead = Boolean(editForm.isBroughtDead);
        payload.broughtByName = editForm.broughtByName.trim();
        payload.broughtByRelation = editForm.broughtByRelation.trim();
        payload.broughtByMobile = editForm.broughtByMobile.trim();
        payload.broughtByAddress = editForm.broughtByAddress.trim();
        payload.examiningDoctorId = editForm.examiningDoctorId || null;
      }
      if (canEditClinicalSummary) {
        payload.briefHistory = editForm.briefHistory.trim();
        payload.identificationMarks = editForm.identificationMarksText
          .split(',')
          .map((m) => m.trim())
          .filter(Boolean);
      }

      const { data } = await client.put(`/mlc/cases/${mlcCase._id}`, payload);
      toast.success(data?.message || 'MLC case updated successfully.');
      setIsEditingCase(false);
      if (searchParams.get('edit')) {
        const next = new URLSearchParams(searchParams);
        next.delete('edit');
        setSearchParams(next, { replace: true });
      }
      await loadDetails();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update MLC case.');
    } finally {
      setSavingCase(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Action & Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-2xl p-5 border border-gray-100 shadow-2xs">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/ipd/mlc')}
            className="p-2 rounded-xl border border-gray-200 hover:bg-orange-50 text-gray-600 hover:text-orange-600 transition-colors cursor-pointer"
            title="Back to MLC Register"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-lg font-black text-red-700">{mlcCase.mlcNumber}</span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-orange-50 text-orange-800 border border-orange-200">
                {mlcCase.status}
              </span>
              {mlcCase.policeIntimation?.intimationStatus && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                  Police: {mlcCase.policeIntimation.intimationStatus}
                </span>
              )}
              {mlcCase.isUnknownPatient && (
                <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-bold">
                  Unknown Patient
                </span>
              )}
              {mlcCase.isBroughtDead && (
                <span className="px-2 py-0.5 rounded bg-red-100 text-red-800 border border-red-200 text-[10px] font-black">
                  Brought Dead
                </span>
              )}
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              Registered: {formatDateTimeIST(mlcCase.mlcDateTime)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {canEditCase && !isEditingCase && (
            <button
              type="button"
              onClick={handleStartEditCase}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs cursor-pointer"
            >
              <Edit3 className="h-4 w-4" />
              <span>Edit Case Details</span>
            </button>
          )}
          {canEditCase && isEditingCase && (
            <>
              <button
                type="button"
                onClick={handleSaveCase}
                disabled={savingCase}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-xs cursor-pointer"
              >
                {savingCase ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                <span>{savingCase ? 'Saving...' : 'Save Case Changes'}</span>
              </button>
              <button
                type="button"
                onClick={handleCancelEditCase}
                disabled={savingCase}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 font-bold text-xs cursor-pointer"
              >
                <X className="h-4 w-4" />
                <span>Cancel</span>
              </button>
            </>
          )}
          {canPrintMlr && (
            <button
              type="button"
              onClick={() => setShowMlrPrintModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span>Print / Download MLR</span>
            </button>
          )}
        </div>
      </div>

      {/* Info Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Patient & Admission Card */}
        <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-2xs space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-gray-100">
            <User className="h-4 w-4 text-orange-600" />
            <h2 className="text-sm font-black text-gray-900">Patient &amp; Encounter Details</h2>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-gray-400 font-semibold">Patient Name</span>
              <div className="font-bold text-gray-900">{pat.patientName || 'Unknown'}</div>
            </div>
            <div>
              <span className="text-gray-400 font-semibold">UHID</span>
              <div className="font-mono font-bold text-orange-700">{formatUhid(pat.uhid)}</div>
            </div>
            {pat.gender && (
              <div>
                <span className="text-gray-400 font-semibold">Gender</span>
                <div className="font-semibold text-gray-800">{pat.gender}</div>
              </div>
            )}
            {pat.dob && (
              <div>
                <span className="text-gray-400 font-semibold">DOB</span>
                <div className="font-semibold text-gray-800">{formatDate(pat.dob)}</div>
              </div>
            )}
            {pat.mobile !== undefined && (
              <div>
                <span className="text-gray-400 font-semibold">Mobile</span>
                <div className="font-mono font-semibold text-gray-800">{pat.mobile || 'N/A'}</div>
              </div>
            )}
            {pat.address !== undefined && (
              <div className="col-span-2">
                <span className="text-gray-400 font-semibold">Address</span>
                <div className="font-medium text-gray-800">{pat.address || 'Not specified'}</div>
              </div>
            )}
          </div>

          {(adm || vis || doc) && (
            <div className="pt-3 border-t border-gray-100 grid grid-cols-2 gap-3 text-xs">
              {vis && (
                <div>
                  <span className="text-gray-400 font-semibold">Visit / Reg #</span>
                  <div className="font-mono font-bold text-blue-700">
                    {vis.registrationNumber || '—'} ({vis.visitType || 'Emergency'})
                  </div>
                </div>
              )}
              {adm && (
                <div>
                  <span className="text-gray-400 font-semibold flex items-center gap-1">
                    <Bed className="h-3 w-3" /> IPD Admission
                  </span>
                  <div className="font-mono font-bold text-gray-900">
                    {adm.ipdNumber} ({adm.status})
                  </div>
                </div>
              )}
              {doc && (
                <div className="col-span-2">
                  <span className="text-gray-400 font-semibold flex items-center gap-1">
                    <Stethoscope className="h-3 w-3" /> Examining Doctor
                  </span>
                  <div className="font-bold text-gray-900">
                    Dr. {doc.doctorName || doc.username}
                    {doc.department ? ` (${doc.department})` : ''}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Incident & Brought By Card */}
        <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-2xs space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-gray-100">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-red-600" />
              <h2 className="text-sm font-black text-gray-900">Incident &amp; Informant Information</h2>
            </div>
            {isEditingCase && canEditIntake && (
              <span className="px-2 py-0.5 rounded bg-orange-50 text-orange-700 border border-orange-200 text-[10px] font-bold">
                Editing Intake Fields
              </span>
            )}
          </div>

          {isEditingCase && canEditIntake ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="block">
                <span className="text-gray-600 font-bold">Incident Type *</span>
                <select
                  value={editForm.incidentType}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, incidentType: e.target.value }))}
                  className="mt-1 input h-9 text-xs bg-white border-gray-300"
                >
                  {INCIDENT_TYPES.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-gray-600 font-bold">MLC Registration Date/Time</span>
                <input
                  type="datetime-local"
                  value={editForm.mlcDateTime}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, mlcDateTime: e.target.value }))}
                  className="mt-1 input h-9 text-xs bg-white border-gray-300"
                />
              </label>
              <label className="block">
                <span className="text-gray-600 font-bold">Incident Date/Time</span>
                <input
                  type="datetime-local"
                  value={editForm.incidentDateTime}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, incidentDateTime: e.target.value }))}
                  className="mt-1 input h-9 text-xs bg-white border-gray-300"
                />
              </label>
              <label className="block">
                <span className="text-gray-600 font-bold">Examining Doctor</span>
                <select
                  value={editForm.examiningDoctorId}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, examiningDoctorId: e.target.value }))}
                  className="mt-1 input h-9 text-xs bg-white border-gray-300"
                >
                  <option value="">Unassigned</option>
                  {doctors.map((d) => (
                    <option key={d._id} value={d._id}>
                      Dr. {d.doctorName || d.username}{d.department ? ` (${d.department})` : ''}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block sm:col-span-2">
                <span className="text-gray-600 font-bold">Incident Place</span>
                <input
                  type="text"
                  value={editForm.incidentPlace}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, incidentPlace: e.target.value }))}
                  placeholder="Location of incident"
                  className="mt-1 input h-9 text-xs bg-white border-gray-300"
                />
              </label>
              <label className="block">
                <span className="text-gray-600 font-bold">Brought By</span>
                <input
                  type="text"
                  value={editForm.broughtByName}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, broughtByName: e.target.value }))}
                  placeholder="Informant / Police / Attendant name"
                  className="mt-1 input h-9 text-xs bg-white border-gray-300"
                />
              </label>
              <label className="block">
                <span className="text-gray-600 font-bold">Relation</span>
                <input
                  type="text"
                  value={editForm.broughtByRelation}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, broughtByRelation: e.target.value }))}
                  placeholder="e.g., Police / Relative / Self"
                  className="mt-1 input h-9 text-xs bg-white border-gray-300"
                />
              </label>
              <label className="block">
                <span className="text-gray-600 font-bold">Brought By Mobile</span>
                <input
                  type="text"
                  value={editForm.broughtByMobile}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, broughtByMobile: e.target.value }))}
                  placeholder="Contact number"
                  className="mt-1 input h-9 text-xs bg-white border-gray-300"
                />
              </label>
              <label className="block">
                <span className="text-gray-600 font-bold">Brought By Address</span>
                <input
                  type="text"
                  value={editForm.broughtByAddress}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, broughtByAddress: e.target.value }))}
                  placeholder="Informant address"
                  className="mt-1 input h-9 text-xs bg-white border-gray-300"
                />
              </label>
              <div className="sm:col-span-2 flex flex-wrap items-center gap-5 pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-gray-700">
                  <input
                    type="checkbox"
                    checked={editForm.isUnknownPatient}
                    onChange={(e) => setEditForm((prev) => ({ ...prev, isUnknownPatient: e.target.checked }))}
                    className="rounded border-gray-300 text-orange-600 focus:ring-orange-500"
                  />
                  <span>Unknown Patient</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-red-700">
                  <input
                    type="checkbox"
                    checked={editForm.isBroughtDead}
                    onChange={(e) => setEditForm((prev) => ({ ...prev, isBroughtDead: e.target.checked }))}
                    className="rounded border-gray-300 text-red-600 focus:ring-red-500"
                  />
                  <span>Brought Dead</span>
                </label>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-gray-400 font-semibold">Incident Type</span>
                <div className="font-bold text-red-700">{mlcCase.incidentType}</div>
              </div>
              {mlcCase.incidentDateTime !== undefined && (
                <div>
                  <span className="text-gray-400 font-semibold flex items-center gap-1">
                    <Calendar className="h-3 w-3" /> Incident Date/Time
                  </span>
                  <div className="font-semibold text-gray-800">
                    {mlcCase.incidentDateTime ? formatDateTimeIST(mlcCase.incidentDateTime) : 'Not recorded'}
                  </div>
                </div>
              )}
              {mlcCase.incidentPlace !== undefined && (
                <div className="col-span-2">
                  <span className="text-gray-400 font-semibold flex items-center gap-1">
                    <MapPin className="h-3 w-3" /> Incident Place
                  </span>
                  <div className="font-semibold text-gray-800">{mlcCase.incidentPlace || 'Not recorded'}</div>
                </div>
              )}

              {mlcCase.broughtByName !== undefined && (
                <div>
                  <span className="text-gray-400 font-semibold">Brought By</span>
                  <div className="font-semibold text-gray-800">{mlcCase.broughtByName || 'Not recorded'}</div>
                </div>
              )}
              {mlcCase.broughtByRelation !== undefined && (
                <div>
                  <span className="text-gray-400 font-semibold">Relation</span>
                  <div className="font-semibold text-gray-800">{mlcCase.broughtByRelation || '—'}</div>
                </div>
              )}
              {mlcCase.broughtByMobile !== undefined && (
                <div>
                  <span className="text-gray-400 font-semibold">Brought By Mobile</span>
                  <div className="font-mono font-semibold text-gray-800">{mlcCase.broughtByMobile || '—'}</div>
                </div>
              )}
              {mlcCase.broughtByAddress !== undefined && (
                <div className="col-span-2">
                  <span className="text-gray-400 font-semibold">Brought By Address</span>
                  <div className="font-medium text-gray-800">{mlcCase.broughtByAddress || '—'}</div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Role-Restricted Clinical Summary (Only rendered when backend returns these fields or when editing clinical summary) */}
      {(mlcCase.briefHistory !== undefined || (Array.isArray(mlcCase.identificationMarks) && mlcCase.identificationMarks.length > 0) || (isEditingCase && canEditClinicalSummary)) && (
        <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-2xs space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-gray-100">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-orange-600" />
              <h2 className="text-sm font-black text-gray-900">Clinical &amp; Identification Notes</h2>
            </div>
            {isEditingCase && canEditClinicalSummary && (
              <span className="px-2 py-0.5 rounded bg-orange-50 text-orange-700 border border-orange-200 text-[10px] font-bold">
                Editing Clinical Summary
              </span>
            )}
          </div>

          {isEditingCase && canEditClinicalSummary ? (
            <div className="space-y-3 text-xs">
              <label className="block">
                <span className="text-gray-600 font-bold">Brief Clinical History</span>
                <textarea
                  rows={3}
                  value={editForm.briefHistory}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, briefHistory: e.target.value }))}
                  placeholder="Brief clinical history of the incident..."
                  className="mt-1 input py-2 text-xs bg-white border-gray-300"
                />
              </label>
              <label className="block">
                <span className="text-gray-600 font-bold">Identification Marks (comma-separated)</span>
                <input
                  type="text"
                  value={editForm.identificationMarksText}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, identificationMarksText: e.target.value }))}
                  placeholder="e.g., Scar on left forehead, Mole on right cheek"
                  className="mt-1 input h-9 text-xs bg-white border-gray-300"
                />
              </label>
            </div>
          ) : (
            <>
              {mlcCase.briefHistory !== undefined && (
                <div className="text-xs space-y-1">
                  <span className="text-gray-400 font-semibold">Brief Clinical History</span>
                  <p className="p-3 rounded-xl bg-gray-50 border border-gray-100 text-gray-800 whitespace-pre-wrap">
                    {mlcCase.briefHistory || 'No clinical history recorded yet.'}
                  </p>
                </div>
              )}

              {Array.isArray(mlcCase.identificationMarks) && mlcCase.identificationMarks.length > 0 && (
                <div className="text-xs space-y-1">
                  <span className="text-gray-400 font-semibold">Identification Marks</span>
                  <ul className="list-disc list-inside text-gray-800 space-y-0.5">
                    {mlcCase.identificationMarks.map((mark, idx) => (
                      <li key={idx}>{mark}</li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Doctor Clinical Examination, Injury Documentation & MLR Sign-Off / Addendum */}
      <MlcExaminationForm
        mlcCase={mlcCase}
        canEditClinical={isAssignedDoctor}
        onSaved={loadDetails}
        onReload={loadDetails}
      />

      <MlcInjuriesPanel
        mlcCase={mlcCase}
        canEditClinical={isAssignedDoctor}
        onSaved={loadDetails}
        onReload={loadDetails}
      />

      <MlcSignAndAmendPanel
        mlcCase={mlcCase}
        canEditClinical={isAssignedDoctor}
        onSaved={loadDetails}
        onReload={loadDetails}
      />

      {/* Police Intimation, Evidence Custody & Case Closure */}
      <MlcPoliceIntimationPanel
        mlcCase={mlcCase}
        canManagePolice={canManagePoliceOrEvidence}
        onSaved={loadDetails}
        onReload={loadDetails}
      />

      <MlcEvidenceCustodyPanel
        mlcCase={mlcCase}
        userRole={userRole}
        canManageEvidence={canManagePoliceOrEvidence}
      />

      <MlcClosureModal
        mlcCase={mlcCase}
        canCloseMlc={canCloseMlc}
        onClosed={loadDetails}
        onReload={loadDetails}
      />

      {/* Chronological Audit Trail (Only for authorized audit roles) */}
      {canViewAudit && auditLogs.length > 0 && (
        <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-2xs space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-gray-100">
            <History className="h-4 w-4 text-gray-600" />
            <h2 className="text-sm font-black text-gray-900">MLC Audit History</h2>
          </div>

          <div className="space-y-2">
            {auditLogs.map((log) => (
              <div key={log._id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 p-3 rounded-xl bg-gray-50 border border-gray-100 text-xs">
                <div>
                  <span className="px-2 py-0.5 rounded bg-gray-200 text-gray-800 font-black text-[10px] mr-2">
                    {log.action}
                  </span>
                  <span className="font-semibold text-gray-800">{log.summary}</span>
                </div>
                <div className="text-[11px] text-gray-500 flex items-center gap-2 shrink-0">
                  <span>{log.actorName} ({log.actorRole})</span>
                  <span>•</span>
                  <span className="flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {formatDateTimeIST(log.createdAt)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {canPrintMlr && showMlrPrintModal && (
        <MlrPrintReport
          mlcCase={mlcCase}
          onClose={() => setShowMlrPrintModal(false)}
        />
      )}
    </div>
  );
};

export default MlcCaseDetails;
