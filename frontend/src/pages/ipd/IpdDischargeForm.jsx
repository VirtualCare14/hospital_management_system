import { useEffect, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  Loader2,
  Save,
  Eye,
  Printer,
  Download,
  Edit3,
  CheckCircle,
  FileText,
  Clock,
  User,
  CalendarDays,
  Stethoscope,
  AlertCircle,
  UserCircle,
  Phone,
  Building2,
  Bed,
  X
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import client from '../../api/client';
import { formatUhid } from '../../utils/uhid';

const IpdDischargeForm = () => {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const dischargeId = searchParams.get('dischargeId');
  const viewMode = searchParams.get('view') === 'true';
  const editParam = searchParams.get('edit') === 'true';
  const [isEditingSummary, setIsEditingSummary] = useState(editParam);

  const [admission, setAdmission] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dischargeRecord, setDischargeRecord] = useState(null);
  const [hospitalInfo, setHospitalInfo] = useState(null);
  const [showPreview, setShowPreview] = useState(false);
  const [validationErrors, setValidationErrors] = useState({});
  const [reviewers, setReviewers] = useState([]);
  const [selectedReviewer, setSelectedReviewer] = useState('');
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [letterheadMode, setLetterheadMode] = useState('system'); // 'system' | 'custom' | 'image'
  const [pharmacyMedsList, setPharmacyMedsList] = useState([]);
  const [dischargeMedSearch, setDischargeMedSearch] = useState('');
  const [dischargeMedUnit, setDischargeMedUnit] = useState('');
  const [dischargeMedDuration, setDischargeMedDuration] = useState('');
  const [showDischargeMedDropdown, setShowDischargeMedDropdown] = useState(false);

  useEffect(() => {
    client.get('/pharmacy/inventory?limit=5000')
      .then(({ data }) => {
        const items = Array.isArray(data?.items) ? data.items : [];
        const seen = new Set();
        const unique = [];
        for (const item of items) {
          const name = (item.itemName || '').trim();
          if (name && !seen.has(name.toLowerCase())) {
            seen.add(name.toLowerCase());
            unique.push(item);
          }
        }
        setPharmacyMedsList(unique);
      })
      .catch(() => {});
  }, []);

  const handleSelectPharmacyMedicine = (med) => {
    const labelParts = [med.itemName];
    if (med.strength) labelParts.push(med.strength);
    if (med.dosageForm) labelParts.push(`(${med.dosageForm})`);
    setDischargeMedSearch(labelParts.join(' '));
    setShowDischargeMedDropdown(false);
  };

  const handleAddDischargeMedicine = () => {
    const name = dischargeMedSearch.trim();
    if (!name) return;
    const unit = dischargeMedUnit.trim();
    const duration = dischargeMedDuration.trim();
    const parts = [`• ${name}`];
    if (unit) parts.push(`Unit: ${unit}`);
    if (duration) parts.push(`Duration: ${duration}`);
    const line = parts.join(' — ');
    setForm((prev) => ({
      ...prev,
      dischargeMedicine: prev.dischargeMedicine?.trim()
        ? `${prev.dischargeMedicine.trimEnd()}\n${line}`
        : line
    }));
    setDischargeMedSearch('');
    setDischargeMedUnit('');
    setDischargeMedDuration('');
    setShowDischargeMedDropdown(false);
  };

  useEffect(() => {
    const fetchReviewers = async () => {
      try {
        const { data } = await client.get('/ipd/discharge/reviewers');
        setReviewers(data);
      } catch (err) {
        console.warn('Failed to load discharge reviewers:', err);
      }
    };
    fetchReviewers();
  }, []);

  const [form, setForm] = useState({
    admissionId: id || '',
    patientId: '',
    uhid: '',
    pidNumber: '',
    ipdNumber: '',
    patientName: '',
    patientAge: '',
    patientCategory: '',
    admissionDate: '',
    reason: '',
    diagnosisAtInternment: '',
    chiefComplaint: '',
    examinationOnAdmission: '',
    pastHistory: '',
    investigation: '',
    treatmentGiving: '',
    courseInHospital: '',
    treatmentInHospital: '',
    dischargeMedicine: '',
    followUp: '',
    treatmentSummary: '',
    preparedByName: '',
    dischargeDate: new Date().toISOString().split('T')[0],
    dischargeTime: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false }),
    physicianApproval: '',
    dischargeReason: '',
    otherDischargeReason: '',
    futureTreatmentRequired: '',
    medicationPrescribed: '',
    dischargingPhysicianTitle: '',
    dischargingPhysicianFirstName: '',
    dischargingPhysicianMiddleName: '',
    dischargingPhysicianLastName: '',
    dischargingPhysicianInitials: '',
    status: 'Draft'
  });

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      try {
        const { data: admissionData } = await client.get(`/ipd/patients/${id}`);
        setAdmission(admissionData);
        const defaultDocId = admissionData?.doctorInCharge?._id || (typeof admissionData?.doctorInCharge === 'string' ? admissionData.doctorInCharge : '');
        if (defaultDocId) {
          setSelectedReviewer((prev) => prev || defaultDocId);
        }

        try {
          const { data: hospitalData } = await client.get('/ipd/ot/hospital-info');
          setHospitalInfo(hospitalData);
        } catch (err) {
          console.warn('Could not load hospital info:', err);
        }

        const patient = admissionData.patientId || {};
        const computedAge = patient.dob
          ? `${Math.max(0, Math.floor((Date.now() - new Date(patient.dob).getTime()) / (365.25 * 24 * 60 * 60 * 1000)))} Yrs`
          : '';

        // Build doctor name parts
        const doctorName = admissionData.doctorInCharge?.doctorName || admissionData.doctorInCharge?.username || '';
        const nameParts = doctorName.split(' ');
        const firstName = nameParts[0] || '';
        const lastName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : '';
        const initials = nameParts.map(n => n.charAt(0).toUpperCase()).join('').slice(0, 3);

        let activeDischargeId = dischargeId;
        if (!activeDischargeId) {
          try {
            const { data: disList } = await client.get(`/ipd/discharge/admission/${id}`);
            if (disList && disList.length > 0) {
              activeDischargeId = disList[0]._id;
            }
          } catch (err) {
            console.warn('Could not load existing discharge records', err);
          }
        }

        if (activeDischargeId) {
          const { data: disData } = await client.get(`/ipd/discharge/${activeDischargeId}`);
          setDischargeRecord(disData);
          setForm({
            _id: disData._id,
            admissionId: id,
            patientId: disData.patientId?._id || disData.patientId || patient._id || '',
            uhid: disData.uhid || patient.uhid || '',
            pidNumber: disData.pidNumber || admissionData.pidNumber || '',
            ipdNumber: disData.ipdNumber || admissionData.ipdNumber || '',
            patientName: disData.patientName || patient.patientName || '',
            patientAge: disData.patientAge || computedAge || '',
            patientCategory: disData.patientCategory || patient.category || '',
            admissionDate: disData.admissionDate
              ? new Date(disData.admissionDate).toISOString().split('T')[0]
              : (admissionData.admissionDate ? new Date(admissionData.admissionDate).toISOString().split('T')[0] : ''),
            reason: disData.reason || '',
            diagnosisAtInternment: disData.diagnosisAtInternment || admissionData.provisionalDiagnosis || '',
            chiefComplaint: disData.chiefComplaint || '',
            examinationOnAdmission: disData.examinationOnAdmission || '',
            pastHistory: disData.pastHistory || '',
            investigation: disData.investigation || '',
            treatmentGiving: disData.treatmentGiving || '',
            courseInHospital: disData.courseInHospital || '',
            treatmentInHospital: disData.treatmentInHospital || '',
            dischargeMedicine: disData.dischargeMedicine || '',
            followUp: disData.followUp || '',
            treatmentSummary: disData.treatmentSummary || '',
            preparedByName: disData.preparedByName || '',
            dischargeDate: disData.dischargeDate
              ? new Date(disData.dischargeDate).toISOString().split('T')[0]
              : new Date().toISOString().split('T')[0],
            dischargeTime: disData.dischargeTime || new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false }),
            physicianApproval: disData.physicianApproval || '',
            dischargeReason: disData.dischargeReason || '',
            otherDischargeReason: disData.otherDischargeReason || '',
            futureTreatmentRequired: disData.futureTreatmentRequired || '',
            medicationPrescribed: disData.medicationPrescribed || '',
            dischargingPhysicianTitle: disData.dischargingPhysicianTitle || 'Dr.',
            dischargingPhysicianFirstName: disData.dischargingPhysicianFirstName || firstName,
            dischargingPhysicianMiddleName: disData.dischargingPhysicianMiddleName || '',
            dischargingPhysicianLastName: disData.dischargingPhysicianLastName || lastName,
            dischargingPhysicianInitials: disData.dischargingPhysicianInitials || initials,
            status: disData.status || 'Draft'
          });
        } else {
          setForm(prev => ({
            ...prev,
            admissionId: id,
            patientId: patient._id || admissionData.patientId || '',
            uhid: patient.uhid || '',
            pidNumber: admissionData.pidNumber || '',
            ipdNumber: admissionData.ipdNumber || '',
            patientName: patient.patientName || '',
            patientAge: computedAge || '',
            patientCategory: patient.category || '',
            admissionDate: admissionData.admissionDate ? new Date(admissionData.admissionDate).toISOString().split('T')[0] : '',
            diagnosisAtInternment: admissionData.provisionalDiagnosis || '',
            dischargingPhysicianTitle: 'Dr.',
            dischargingPhysicianFirstName: firstName,
            dischargingPhysicianMiddleName: '',
            dischargingPhysicianLastName: lastName,
            dischargingPhysicianInitials: initials
          }));
        }
      } catch (err) {
        toast.error('Failed to load patient data');
        navigate('/ipd/patients');
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [id, dischargeId, navigate]);

  const handleChange = (field, value) => {
    setForm(prev => ({ ...prev, [field]: value }));
    if (validationErrors[field]) {
      setValidationErrors(prev => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const validate = (isFinalize = false) => {
    const errors = {};
    if (isFinalize) {
      if (!form.physicianApproval) errors.physicianApproval = 'Physician approval is required';
      if (!form.dischargeReason) errors.dischargeReason = 'Discharge reason is required';
      if (form.dischargeReason === 'Other' && !form.otherDischargeReason?.trim())
        errors.otherDischargeReason = 'Please specify the discharge reason';
    }
    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSave = async () => {
    if (!validate(false)) return;
    setSaving(true);
    try {
      const patientId = form.patientId || admission?.patientId?._id || admission?.patientId;
      const isCompletedEdit = form.status === 'Completed';
      const payload = {
        ...form,
        admissionId: id,
        patientId,
        admissionDate: form.admissionDate ? new Date(form.admissionDate) : null,
        dischargeDate: form.dischargeDate ? new Date(form.dischargeDate) : new Date(),
        status: isCompletedEdit ? 'Completed' : 'Draft'
      };

      if (dischargeRecord?._id || form._id) {
        const disId = dischargeRecord?._id || form._id;
        const { data } = await client.put(`/ipd/discharge/${disId}`, payload);
        if (data?.record) setDischargeRecord(data.record);
        if (isCompletedEdit) {
          setIsEditingSummary(false);
          toast.success('Discharge summary updated successfully');
        } else {
          toast.success('Discharge draft saved');
        }
      } else {
        const { data } = await client.post('/ipd/discharge', payload);
        toast.success('Discharge draft saved');
        if (data?.record?._id) {
          setDischargeRecord(data.record);
          navigate(`/ipd/discharge/${id}?dischargeId=${data.record._id}`, { replace: true });
        }
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const handleCompleteDischarge = async () => {
    if (!validate(true)) {
      toast.error('Please complete all required fields');
      return;
    }

    if (!window.confirm('Are you sure you want to discharge this patient? This action will free the bed and change the patient status to Discharged.')) {
      return;
    }

    setSaving(true);
    try {
      const patientId = form.patientId || admission?.patientId?._id || admission?.patientId;
      const payload = {
        ...form,
        admissionId: id,
        patientId,
        admissionDate: form.admissionDate ? new Date(form.admissionDate) : null,
        dischargeDate: form.dischargeDate ? new Date(form.dischargeDate) : new Date(),
        dischargeId: dischargeRecord?._id || form._id || undefined
      };

      await client.post('/ipd/discharge/complete', payload);
      toast.success('Patient discharged successfully');
      navigate(`/ipd/patient/${id}?tab=patient-info`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to complete discharge');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitForReview = async (e) => {
    if (e) e.preventDefault();
    if (!selectedReviewer) {
      toast.error('Please select a doctor to review');
      return;
    }
    
    setSaving(true);
    try {
      const patientId = form.patientId || admission?.patientId?._id || admission?.patientId;
      const payload = {
        ...form,
        admissionId: id,
        patientId,
        admissionDate: form.admissionDate ? new Date(form.admissionDate) : null,
        dischargeDate: form.dischargeDate ? new Date(form.dischargeDate) : new Date()
      };
      
      let currentDischargeId = dischargeRecord?._id || form._id;
      if (!currentDischargeId) {
        const { data } = await client.post('/ipd/discharge', payload);
        currentDischargeId = data.record._id;
        setDischargeRecord(data.record);
      } else {
        const { data } = await client.put(`/ipd/discharge/${currentDischargeId}`, payload);
        if (data?.record) setDischargeRecord(data.record);
      }

      await client.post('/ipd/discharge/submit-review', {
        dischargeId: currentDischargeId,
        reviewerId: selectedReviewer
      });

      toast.success('Discharge summary submitted to doctor for review');
      setShowSubmitModal(false);
      navigate(`/ipd/patient/${id}?tab=discharge-records`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Submission failed');
    } finally {
      setSaving(false);
    }
  };

  const handlePrint = () => {
    if (!dischargeRecord && !form._id) {
      toast.error('Save the record first');
      return;
    }
    if (form.status !== 'Completed') {
      toast.error('Print is enabled only after doctor approves the discharge summary');
      return;
    }
    setShowPrintModal(true);
  };

  const executePrintWithLetterhead = (mode) => {
    setLetterheadMode(mode);
    setShowPrintModal(false);
    setTimeout(() => {
      window.print();
    }, 120);
  };

  const isEffectiveViewMode = !isEditingSummary && (viewMode || form.status === 'Pending Review');
  const isEditable = isEditingSummary || (!viewMode && (form.status === 'Draft' || form.status === 'Rejected' || form.status === 'Completed'));

  const inputClass = (field) =>
    `input py-2.5 text-sm sm:text-[15px] font-medium text-gray-900 ${validationErrors[field] ? 'border-red-400 ring-1 ring-red-200' : ''} ${isEffectiveViewMode ? 'bg-gray-50' : ''}`;

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="flex items-center gap-3 text-gray-500">
          <Loader2 className="h-6 w-6 animate-spin" />
          <span className="font-bold">Loading patient data...</span>
        </div>
      </div>
    );
  }

  if (!admission) return null;

  const patient = admission.patientId || {};
  const isDischarged = admission.status === 'Discharged' || form.status === 'Completed';

  return (
    <div className="space-y-6 print:space-y-0">
      {/* Header - Hidden when printing */}
      <div className="no-print space-y-4">
        {form.status === 'Rejected' && dischargeRecord?.rejectionRemarks && (
          <div className="card p-4 border border-red-200 bg-red-50 flex items-start gap-3">
            <AlertCircle className="text-red-650 h-5 w-5 shrink-0 mt-0.5" />
            <div>
              <h4 className="font-extrabold text-red-800 text-xs uppercase tracking-wider">Sent Back by Doctor</h4>
              <p className="text-xs text-red-700 mt-1 font-semibold">Remark: "{dischargeRecord.rejectionRemarks}"</p>
              <p className="text-[10px] text-red-500 mt-0.5">Please update the discharge summary fields below and re-submit for review.</p>
            </div>
          </div>
        )}

        {form.status === 'Pending Review' && (user?.role === 'doctor' || user?.role === 'admin') && (
          <div className="card p-4 border border-blue-200 bg-blue-50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-3">
              <Clock className="text-blue-600 h-5 w-5 shrink-0 mt-0.5" />
              <div>
                <h4 className="font-extrabold text-blue-900 text-xs uppercase tracking-wider">Pending Doctor Approval</h4>
                <p className="text-xs text-blue-700 mt-0.5 font-medium">
                  This discharge summary is awaiting doctor review. You can edit, approve, or send it back from Clinical Discharge Review.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/doctor/discharge-requests')}
              className="btn text-xs py-2 px-4 bg-blue-600 hover:bg-blue-700 text-white shrink-0 cursor-pointer"
            >
              Review &amp; Approve
            </button>
          </div>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between bg-white p-4 border border-orange-100 rounded-3xl">
          <div className="flex items-center gap-4">
            <button onClick={() => navigate(`/ipd/patient/${id}?tab=discharge-records`)} className="p-2 rounded-xl hover:bg-orange-100 transition-colors">
              <ArrowLeft className="h-5 w-5 text-gray-600" />
            </button>
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-black text-gray-900 tracking-tight">
                  {isEffectiveViewMode ? 'Discharge Summary (Read Only)' : 'Discharge Summary Form'}
                </h1>
                {form.status === 'Completed' ? (
                  <span className="inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-xs font-bold bg-green-100 text-green-800 border border-green-200">
                    <CheckCircle className="h-3 w-3" /> Discharged
                  </span>
                ) : form.status === 'Pending Review' ? (
                  <span className="inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-xs font-bold bg-blue-100 text-blue-800 border border-blue-200">
                    <Clock className="h-3 w-3 animate-pulse" /> Pending Review
                  </span>
                ) : form.status === 'Rejected' ? (
                  <span className="inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-xs font-bold bg-red-100 text-red-800 border border-red-200">
                    <AlertCircle className="h-3 w-3" /> Sent Back
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-xs font-bold bg-yellow-100 text-yellow-800 border border-yellow-200">
                    <Clock className="h-3 w-3" /> Draft
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-400 font-semibold mt-0.5">
                IPD: {form.ipdNumber} | PID: {form.pidNumber}
              </p>
            </div>
          </div>

          <div className="flex flex-col items-end gap-2">
            {/* Top-most right row: Edit Summary / Save / Submit + View Report */}
            <div className="flex flex-wrap items-center justify-end gap-2">
              {isEditable && form.status !== 'Completed' && (
                <>
                  <button onClick={handleSave} disabled={saving} className="btn-secondary text-sm py-2 px-4 flex items-center gap-2 cursor-pointer">
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    Save Draft
                  </button>
                  <button onClick={() => setShowSubmitModal(true)} disabled={saving} className="btn text-sm py-2 px-4 flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 cursor-pointer">
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}
                    Send for Doctor Approval
                  </button>
                </>
              )}

              {form.status === 'Completed' && (
                !isEffectiveViewMode ? (
                  <>
                    <button onClick={handleSave} disabled={saving} className="btn text-sm py-2 px-4 flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white cursor-pointer">
                      {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                      Save Changes
                    </button>
                    {isEditingSummary && (
                      <button onClick={() => setIsEditingSummary(false)} disabled={saving} className="btn-secondary text-sm py-2 px-4 flex items-center gap-2 cursor-pointer">
                        <X className="h-4 w-4" /> Cancel Edit
                      </button>
                    )}
                  </>
                ) : (
                  <button onClick={() => setIsEditingSummary(true)} className="btn text-sm py-2 px-4 flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white cursor-pointer">
                    <Edit3 className="h-4 w-4" /> Edit Summary
                  </button>
                )
              )}

              <button onClick={() => setShowPreview(!showPreview)} className="btn-secondary text-sm py-2 px-4 flex items-center gap-2 cursor-pointer">
                <Eye className="h-4 w-4" /> {showPreview ? 'Hide Preview' : 'View Report'}
              </button>
            </div>
          </div>
        </div>

        {showPreview && letterheadMode === 'image' && !hospitalInfo?.letterheadImageUrl && (
          <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs font-semibold">
            No photo letterhead uploaded in Hospital Settings — showing System Generated Letterhead as fallback.
          </div>
        )}
      </div>

      {/* Report Preview */}
      {showPreview && (dischargeRecord || form._id) && (
        <div className="no-print mb-6">
          <div className="card p-6 border-2 border-blue-200 bg-blue-50/20">
            <div className="flex items-center gap-2 text-blue-600 mb-4">
              <FileText className="h-5 w-5" />
              <h3 className="font-extrabold">Discharge Summary Preview</h3>
            </div>
            <div className="bg-white rounded-xl border border-gray-200 shadow-lg print:shadow-none">
              {renderDischargeReport(form, hospitalInfo, user, dischargeRecord, letterheadMode)}
            </div>
          </div>
        </div>
      )}

      {/* Main Form */}
      <div className="grid gap-6 lg:grid-cols-2 no-print">
        {/* Patient & Admission Information */}
        <div className="card p-5 space-y-4 lg:col-span-2">
          <div className="flex items-center gap-2 border-b border-orange-100 pb-3">
            <UserCircle className="h-5 w-5 text-orange-500" />
            <h3 className="text-base sm:text-lg font-extrabold text-gray-900 tracking-tight">Patient & Admission Information</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-gray-600">Patient Name</label>
              <input type="text" className={inputClass()} value={form.patientName} readOnly={isEffectiveViewMode}
                onChange={(e) => handleChange('patientName', e.target.value)} />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-gray-600">Age</label>
              <input type="text" className="input py-2.5 text-sm" value={form.patientAge} readOnly={isEffectiveViewMode}
                onChange={(e) => handleChange('patientAge', e.target.value)} placeholder="e.g. 42 Yrs" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-gray-600">Category</label>
              <input type="text" className="input py-2.5 text-sm" value={form.patientCategory} readOnly={isEffectiveViewMode}
                onChange={(e) => handleChange('patientCategory', e.target.value)} placeholder="e.g. General / Ayushman / TPA" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-gray-600">UHID</label>
              <input type="text" className="input py-2.5 text-sm font-mono bg-gray-50" value={formatUhid(form.uhid)} readOnly />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-gray-600">Admission Date</label>
              <input type="date" className="input py-2.5 text-sm bg-gray-50" value={form.admissionDate} readOnly />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-gray-600">Reason for Admission</label>
              <textarea className="input py-2.5 text-sm min-h-[60px] resize-y" value={form.reason}
                readOnly={isEffectiveViewMode} onChange={(e) => handleChange('reason', e.target.value)}
                placeholder="Reason for admission..." />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-gray-600">Prepared / Filled By (Name)</label>
              <input type="text" className={inputClass()} value={form.preparedByName}
                readOnly={isEffectiveViewMode} onChange={(e) => handleChange('preparedByName', e.target.value)}
                placeholder="Enter name of person creating discharge summary..." />
            </div>
          </div>
        </div>

        {/* Diagnosis */}
        <div className="card p-5 space-y-4 lg:col-span-2">
          <div className="flex items-center gap-2 border-b border-orange-100 pb-3">
            <Stethoscope className="h-5 w-5 text-orange-500" />
            <h3 className="text-base sm:text-lg font-extrabold text-gray-900 tracking-tight">Diagnosis Information</h3>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-gray-600">Diagnosis at Internment</label>
            <textarea className="input py-2.5 text-sm min-h-[80px] resize-y" value={form.diagnosisAtInternment}
              readOnly={isEffectiveViewMode} onChange={(e) => handleChange('diagnosisAtInternment', e.target.value)}
              placeholder="Diagnosis at time of internment..." />
          </div>
        </div>

        {/* Individual Clinical Sections (one-by-one full-width cards matching Treatment Information) */}
        {[
          { field: 'chiefComplaint', title: 'Chief Complain', placeholder: 'Enter chief complaints...' },
          { field: 'examinationOnAdmission', title: 'Examination on Admission', placeholder: 'Vitals, general & systemic examination on admission...' },
          { field: 'pastHistory', title: 'Past History', placeholder: 'Relevant past medical / surgical history...' },
          { field: 'investigation', title: 'Investigation', placeholder: 'Lab, radiology & diagnostic investigation findings...' },
          { field: 'treatmentGiving', title: 'Treatment Giving', placeholder: 'Initial / ongoing treatment given...' },
          { field: 'courseInHospital', title: 'Course in Hospital', placeholder: 'Clinical progress & course during hospital stay...' },
          { field: 'treatmentInHospital', title: 'Treatment in Hospital', placeholder: 'Procedures, medications & management in hospital...' },
          { field: 'dischargeMedicine', title: 'Discharge Medicine', placeholder: 'Medicines prescribed at discharge...' },
          { field: 'followUp', title: 'Follow Up', placeholder: 'Follow-up date, instructions & warning signs...' }
        ].map((sec) => (
          <div key={sec.field} className="card p-5 space-y-4 lg:col-span-2">
            <div className="flex items-center gap-2 border-b border-orange-100 pb-3">
              <FileText className="h-5 w-5 text-orange-500" />
              <h3 className="text-base sm:text-lg font-extrabold text-gray-900 tracking-tight">{sec.title}</h3>
            </div>
            <div className="space-y-2.5">
              {sec.field === 'dischargeMedicine' && !isEffectiveViewMode && (
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                  <div className="relative sm:col-span-5">
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-orange-700">
                      Medicine Name (Pharmacy Inventory)
                    </label>
                    <input
                      type="text"
                      className="input py-2 text-sm font-medium text-gray-900 border-orange-200 focus:border-orange-500"
                      value={dischargeMedSearch}
                      onFocus={() => setShowDischargeMedDropdown(true)}
                      onBlur={() => setTimeout(() => setShowDischargeMedDropdown(false), 180)}
                      onChange={(e) => {
                        setDischargeMedSearch(e.target.value);
                        setShowDischargeMedDropdown(true);
                      }}
                      placeholder="Type medicine name from pharmacy (e.g. Paracetamol)..."
                    />
                    {showDischargeMedDropdown && dischargeMedSearch.trim() && (() => {
                      const q = dischargeMedSearch.trim().toLowerCase();
                      const matches = pharmacyMedsList
                        .filter((m) =>
                          (m.itemName || '').toLowerCase().includes(q) ||
                          (m.brandName || '').toLowerCase().includes(q)
                        )
                        .slice(0, 12);
                      return (
                        <div className="absolute z-30 left-0 right-0 mt-1 bg-white border border-orange-200 rounded-xl shadow-lg max-h-56 overflow-y-auto divide-y divide-orange-50">
                          {matches.length === 0 ? (
                            <div className="p-3 text-xs text-gray-400 italic">No matching pharmacy medicine found. You can still enter unit and click Add.</div>
                          ) : (
                            matches.map((med) => (
                              <button
                                key={med._id || med.itemName}
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  handleSelectPharmacyMedicine(med);
                                }}
                                className="w-full text-left px-3 py-2 hover:bg-orange-50 flex items-center justify-between gap-2 text-xs cursor-pointer"
                              >
                                <div>
                                  <span className="font-bold text-gray-900">{med.itemName}</span>
                                  {med.strength && <span className="text-gray-600 ml-1">{med.strength}</span>}
                                  {med.dosageForm && <span className="text-orange-600 ml-1 text-[10px] font-semibold">({med.dosageForm})</span>}
                                </div>
                                {med.stockQuantity !== undefined && (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                                    Stock: {med.stockQuantity}
                                  </span>
                                )}
                              </button>
                            ))
                          )}
                        </div>
                      );
                    })()}
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-orange-700">
                      Unit
                    </label>
                    <input
                      type="text"
                      className="input py-2 text-sm font-medium text-gray-900 border-orange-200 focus:border-orange-500"
                      value={dischargeMedUnit}
                      onChange={(e) => setDischargeMedUnit(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddDischargeMedicine();
                        }
                      }}
                      placeholder="e.g. 10 Tab"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-orange-700">
                      Duration
                    </label>
                    <input
                      type="text"
                      className="input py-2 text-sm font-medium text-gray-900 border-orange-200 focus:border-orange-500"
                      value={dischargeMedDuration}
                      onChange={(e) => setDischargeMedDuration(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddDischargeMedicine();
                        }
                      }}
                      placeholder="e.g. 4 days, 1 month"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="button"
                      onClick={handleAddDischargeMedicine}
                      disabled={!dischargeMedSearch.trim()}
                      className="btn-primary w-full py-2 text-xs font-bold disabled:opacity-40"
                    >
                      + Add
                    </button>
                  </div>
                </div>
              )}
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-gray-600">{sec.title}</label>
                <textarea
                  className="input py-2.5 text-sm sm:text-[15px] font-medium text-gray-900 min-h-[100px] resize-y"
                  value={form[sec.field]}
                  readOnly={isEffectiveViewMode}
                  onChange={(e) => handleChange(sec.field, e.target.value)}
                  placeholder={sec.placeholder}
                />
              </div>
            </div>
          </div>
        ))}

        {/* Discharge Information */}
        <div className="card p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-orange-100 pb-3">
            <CalendarDays className="h-5 w-5 text-orange-500" />
            <h3 className="text-base sm:text-lg font-extrabold text-gray-900 tracking-tight">Discharge Information</h3>
          </div>
          <div className="grid grid-cols-1 gap-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-gray-600">Date Discharged</label>
              <input type="date" className="input py-2.5 text-sm" value={form.dischargeDate}
                readOnly={isEffectiveViewMode} onChange={(e) => handleChange('dischargeDate', e.target.value)} />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-gray-600">Time Discharged</label>
              <input type="time" className="input py-2.5 text-sm" value={form.dischargeTime}
                readOnly={isEffectiveViewMode} onChange={(e) => handleChange('dischargeTime', e.target.value)} />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-gray-600">
                Physician Approval <span className="text-red-500">*</span>
              </label>
              <select className={inputClass('physicianApproval')} value={form.physicianApproval}
                disabled={isEffectiveViewMode} onChange={(e) => handleChange('physicianApproval', e.target.value)}>
                <option value="">Select...</option>
                <option value="Yes">Yes</option>
                <option value="No">No</option>
              </select>
              {validationErrors.physicianApproval && <p className="text-xs text-red-500 mt-1">{validationErrors.physicianApproval}</p>}
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-gray-600">
                Reason for Discharge <span className="text-red-500">*</span>
              </label>
              <select className={inputClass('dischargeReason')} value={form.dischargeReason}
                disabled={isEffectiveViewMode} onChange={(e) => handleChange('dischargeReason', e.target.value)}>
                <option value="">Select...</option>
                <option value="Patient Deceased">Patient Deceased</option>
                <option value="Patient Treated">Patient Treated</option>
                <option value="Patient Transferred">Patient Transferred</option>
                <option value="Patient Left Against Advice">Patient Left Against Advice</option>
                <option value="Other">Other</option>
              </select>
              {validationErrors.dischargeReason && <p className="text-xs text-red-500 mt-1">{validationErrors.dischargeReason}</p>}
            </div>
            {form.dischargeReason === 'Other' && (
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-gray-600">
                  Specify Other Reason <span className="text-red-500">*</span>
                </label>
                <input type="text" className={inputClass('otherDischargeReason')} value={form.otherDischargeReason}
                  readOnly={isEffectiveViewMode} onChange={(e) => handleChange('otherDischargeReason', e.target.value)}
                  placeholder="Please specify..." />
                {validationErrors.otherDischargeReason && <p className="text-xs text-red-500 mt-1">{validationErrors.otherDischargeReason}</p>}
              </div>
            )}
          </div>
        </div>

        {/* Additional Info */}
        <div className="card p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-orange-100 pb-3">
            <AlertCircle className="h-5 w-5 text-orange-500" />
            <h3 className="text-base sm:text-lg font-extrabold text-gray-900 tracking-tight">Additional Information</h3>
          </div>
          <div className="grid grid-cols-1 gap-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-gray-600">Future Treatment Needed</label>
              <select className="input py-2.5 text-sm" value={form.futureTreatmentRequired}
                disabled={isEffectiveViewMode} onChange={(e) => handleChange('futureTreatmentRequired', e.target.value)}>
                <option value="">Select...</option>
                <option value="Yes">Yes</option>
                <option value="No">No</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-gray-600">Was Patient Prescribed Medication?</label>
              <select className="input py-2.5 text-sm" value={form.medicationPrescribed}
                disabled={isEffectiveViewMode} onChange={(e) => handleChange('medicationPrescribed', e.target.value)}>
                <option value="">Select...</option>
                <option value="Yes">Yes</option>
                <option value="No">No</option>
              </select>
            </div>
          </div>
        </div>

        {/* Discharging Physician */}
        <div className="card p-5 space-y-4 lg:col-span-2">
          <div className="flex items-center gap-2 border-b border-orange-100 pb-3">
            <User className="h-5 w-5 text-orange-500" />
            <h3 className="text-base sm:text-lg font-extrabold text-gray-900 tracking-tight">Discharging Physician</h3>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-gray-600">Title</label>
              <input type="text" className="input py-2.5 text-sm" value={form.dischargingPhysicianTitle}
                readOnly={isEffectiveViewMode} onChange={(e) => handleChange('dischargingPhysicianTitle', e.target.value)} />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-gray-600">First Name</label>
              <input type="text" className="input py-2.5 text-sm" value={form.dischargingPhysicianFirstName}
                readOnly={isEffectiveViewMode} onChange={(e) => handleChange('dischargingPhysicianFirstName', e.target.value)} />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-gray-600">Middle Name</label>
              <input type="text" className="input py-2.5 text-sm" value={form.dischargingPhysicianMiddleName}
                readOnly={isEffectiveViewMode} onChange={(e) => handleChange('dischargingPhysicianMiddleName', e.target.value)} />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-gray-600">Last Name</label>
              <input type="text" className="input py-2.5 text-sm" value={form.dischargingPhysicianLastName}
                readOnly={isEffectiveViewMode} onChange={(e) => handleChange('dischargingPhysicianLastName', e.target.value)} />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-gray-600">Initials</label>
              <input type="text" className="input py-2.5 text-sm" value={form.dischargingPhysicianInitials}
                readOnly={isEffectiveViewMode} onChange={(e) => handleChange('dischargingPhysicianInitials', e.target.value)} />
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Print Action at the end of Discharge Summary */}
      {(dischargeRecord || form._id) && (
        <div className="no-print flex flex-col sm:flex-row sm:items-center sm:justify-end gap-3 pt-2 pb-4">
          {form.status !== 'Completed' && (
            <span className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2">
              {form.status === 'Pending Review'
                ? 'Waiting for selected doctor approval. Print will be enabled once approved.'
                : form.status === 'Rejected'
                  ? 'Sent back by doctor. Update & re-submit for approval to enable Print.'
                  : 'Send for doctor approval. Print will be enabled once doctor approves.'}
            </span>
          )}
          <button
            type="button"
            onClick={handlePrint}
            disabled={form.status !== 'Completed'}
            className={`btn text-sm py-2.5 px-6 flex items-center justify-center gap-2 shadow-sm ${
              form.status === 'Completed'
                ? 'bg-orange-500 hover:bg-orange-600 text-white cursor-pointer'
                : 'bg-gray-200 text-gray-500 cursor-not-allowed opacity-70'
            }`}
          >
            <Printer className="h-4 w-4" /> Print Discharge Summary
          </button>
        </div>
      )}

      {/* Print Letterhead Choice Modal */}
      {showPrintModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full border border-orange-100 shadow-2xl space-y-4">
            <div className="flex justify-between items-center border-b border-orange-50 pb-3">
              <h2 className="font-extrabold text-gray-900 text-lg flex items-center gap-2">
                <Printer className="text-orange-500 h-5 w-5" />
                Select Letterhead to Print
              </h2>
              <button onClick={() => setShowPrintModal(false)} className="text-gray-400 hover:text-gray-600 p-1 hover:bg-orange-50 rounded-lg cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2.5">
              {[
                { value: 'system', title: 'System Generated Letterhead', desc: 'Hospital logo, name, address & phone header on every page' },
                { value: 'custom', title: 'Pre-Printed Paper', desc: 'Leaves top & bottom blank margins for physical letterhead paper' },
                { value: 'image', title: 'Photo Letterhead', desc: 'Uses uploaded hospital letterhead image on every page' }
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => executePrintWithLetterhead(opt.value)}
                  className={`w-full text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                    letterheadMode === opt.value
                      ? 'border-orange-500 bg-orange-50/70 shadow-xs'
                      : 'border-gray-200 hover:border-orange-300 hover:bg-orange-50/30'
                  }`}
                >
                  <div className="font-bold text-sm text-gray-900">{opt.title}</div>
                  <div className="text-xs text-gray-500 mt-0.5">{opt.desc}</div>
                </button>
              ))}
            </div>

            {!hospitalInfo?.letterheadImageUrl && (
              <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                Note: No photo letterhead is uploaded in Hospital Settings; Photo Letterhead will fall back to System Generated Letterhead.
              </p>
            )}

            <div className="flex justify-end border-t border-orange-50 pt-3">
              <button type="button" onClick={() => setShowPrintModal(false)} className="btn-secondary text-xs py-2 px-4 cursor-pointer">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Submit for Review Modal */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full border border-orange-100 shadow-2xl space-y-5">
            <div className="flex justify-between items-center border-b border-orange-50 pb-3">
              <h2 className="font-extrabold text-gray-900 text-lg flex items-center gap-2">
                <Clock className="text-orange-500 h-5 w-5" />
                Submit for Physician Review
              </h2>
              <button onClick={() => setShowSubmitModal(false)} className="text-gray-400 hover:text-gray-600 p-1 hover:bg-orange-50 rounded-lg cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitForReview} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-500">Select Doctor / SDC Operator</label>
                <select 
                  className="input py-2 text-xs" 
                  value={selectedReviewer}
                  onChange={(e) => setSelectedReviewer(e.target.value)}
                  required
                >
                  <option value="">-- Choose Reviewer --</option>
                  {reviewers.map((rev) => (
                    <option key={rev._id} value={rev._id}>
                      {rev.name} ({rev.role === 'doctor' ? 'Doctor' : rev.role === 'admin' ? 'Admin / Consultant' : 'Nursing'}) {rev.department && `| Dept: ${rev.department}`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 border-t border-orange-50 pt-4">
                <button type="button" onClick={() => setShowSubmitModal(false)} className="btn-secondary text-xs py-2 px-4 cursor-pointer">Cancel</button>
                <button type="submit" className="btn text-xs py-2 px-4 cursor-pointer bg-indigo-600 hover:bg-indigo-700">
                  Send Review Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Dedicated Printable Discharge Summary Container for window.print() */}
      <div id="ipd-discharge-print-container" className="hidden print:block bg-white w-full max-w-[210mm] mx-auto p-2 text-gray-900">
        {renderDischargeReport(form, hospitalInfo, user, dischargeRecord, letterheadMode)}
      </div>
    </div>
  );
};

const renderDischargeReport = (form, hospitalInfo, user, dischargeRecord, letterheadMode = 'system') => {
  const now = new Date();
  const formattedDate = now.toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' });
  const formattedTime = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

  const physicianName = [
    form.dischargingPhysicianFirstName,
    form.dischargingPhysicianMiddleName,
    form.dischargingPhysicianLastName
  ].filter(Boolean).join(' ');

  const physicianDisplay = form.dischargingPhysicianTitle
    ? `${form.dischargingPhysicianTitle}. ${physicianName}${form.dischargingPhysicianInitials ? ` (${form.dischargingPhysicianInitials})` : ''}`
    : physicianName;

  const isCustomPrePrinted = letterheadMode === 'custom';
  const showPhotoLetterhead = letterheadMode === 'image' && Boolean(hospitalInfo?.letterheadImageUrl);
  const rawH = Number(hospitalInfo?.letterheadHeaderHeight || 4.6);
  const photoLhHeightPx = rawH <= 20 ? Math.round(rawH * 28) : rawH;
  const customHeaderHeight = Number(hospitalInfo?.customLetterheadHeaderHeight ?? 45);
  const customFooterHeight = Number(hospitalInfo?.customLetterheadFooterHeight ?? 15);
  const customLeftMargin = Number(hospitalInfo?.customLetterheadLeftMargin ?? 8);
  const customRightMargin = Number(hospitalInfo?.customLetterheadRightMargin ?? 8);

  return (
    <div
      className={isCustomPrePrinted ? 'text-gray-900' : 'p-6 print:p-0 text-gray-900'}
      style={isCustomPrePrinted ? {
        paddingLeft: `${customLeftMargin}mm`,
        paddingRight: `${customRightMargin}mm`
      } : undefined}
    >
      <table className="w-full border-collapse">
        <thead className="table-header-group">
          <tr>
            <td className="p-0 border-0 align-top">
              {isCustomPrePrinted ? (
                <div style={{ height: `${customHeaderHeight}mm` }} />
              ) : showPhotoLetterhead ? (
                <div className="border-b-2 border-gray-800 pb-3 mb-4">
                  <img
                    src={hospitalInfo.letterheadImageUrl}
                    alt="Hospital Letterhead"
                    className="w-full object-contain block"
                    style={{ width: '100%', maxHeight: `${photoLhHeightPx}px`, height: 'auto' }}
                  />
                </div>
              ) : (
                <div className="border-b-2 border-gray-800 pb-4 mb-4">
                  <div className="flex items-center gap-4">
                    {hospitalInfo?.logoUrl && (
                      <img src={hospitalInfo.logoUrl} alt="Hospital Logo" className="h-16 w-16 object-contain"
                        onError={(e) => { e.target.style.display = 'none'; }} />
                    )}
                    <div>
                      <h1 className="text-xl font-black text-gray-900">{hospitalInfo?.hospitalName || 'Hospital Name'}</h1>
                      <p className="text-sm text-gray-600">{hospitalInfo?.address || ''}</p>
                      <p className="text-sm text-gray-600">
                        {hospitalInfo?.phoneNumbers?.length > 0 ? `Phone: ${hospitalInfo.phoneNumbers.join(', ')}` : ''}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </td>
          </tr>
        </thead>
        {isCustomPrePrinted && (
          <tfoot className="table-footer-group">
            <tr>
              <td className="p-0 border-0">
                <div style={{ height: `${customFooterHeight}mm` }} />
              </td>
            </tr>
          </tfoot>
        )}
        <tbody>
          <tr>
            <td className="p-0 border-0 align-top">

      {/* Report Title */}
      <div className="text-center mb-6">
        <h2 className="text-lg font-black uppercase tracking-wide text-gray-900">DISCHARGE SUMMARY</h2>
      </div>

      {/* Patient & Admission */}
      <div className="border border-gray-800 rounded-lg mb-4">
        <div className="bg-gray-100 px-4 py-2 border-b border-gray-800">
          <h3 className="font-bold text-sm uppercase">Patient & Admission Information</h3>
        </div>
        <div className="grid grid-cols-2 gap-x-8 gap-y-2 p-4 text-sm">
          <div className="flex"><span className="font-bold text-gray-600 w-36">Patient Name:</span><span className="text-gray-900">{form.patientName || '_________________________'}</span></div>
          <div className="flex"><span className="font-bold text-gray-600 w-32">UHID:</span><span className="text-gray-900 font-mono">{formatUhid(form.uhid) || '_________________________'}</span></div>
          <div className="flex"><span className="font-bold text-gray-600 w-36">Age:</span><span className="text-gray-900">{form.patientAge || '_________________________'}</span></div>
          <div className="flex"><span className="font-bold text-gray-600 w-32">Category:</span><span className="text-gray-900">{form.patientCategory || '_________________________'}</span></div>
          <div className="flex"><span className="font-bold text-gray-600 w-36">PID Number:</span><span className="text-gray-900 font-mono">{form.pidNumber || '_________________________'}</span></div>
          <div className="flex"><span className="font-bold text-gray-600 w-32">IPD Number:</span><span className="text-gray-900 font-mono">{form.ipdNumber || '_________________________'}</span></div>
          <div className="flex"><span className="font-bold text-gray-600 w-36">Date Admitted:</span><span className="text-gray-900">{form.admissionDate ? new Date(form.admissionDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '_________________________'}</span></div>
          <div className="flex"><span className="font-bold text-gray-600 w-32">Reason:</span><span className="text-gray-900">{form.reason || '_________________________'}</span></div>
        </div>
      </div>

      {/* Diagnosis */}
      <div className="border border-gray-800 rounded-lg mb-4">
        <div className="bg-gray-100 px-4 py-2 border-b border-gray-800">
          <h3 className="font-bold text-sm uppercase">Diagnosis Information</h3>
        </div>
        <div className="p-4 text-sm">
          <span className="font-bold text-gray-600">Diagnosis at Internment:</span>
          <p className="mt-1 text-gray-900 whitespace-pre-wrap">{form.diagnosisAtInternment || '________________________________________'}</p>
        </div>
      </div>

      {/* Individual Clinical Sections */}
      {[
        { label: 'Chief Complain', value: form.chiefComplaint },
        { label: 'Examination on Admission', value: form.examinationOnAdmission },
        { label: 'Past History', value: form.pastHistory },
        { label: 'Investigation', value: form.investigation },
        { label: 'Treatment Giving', value: form.treatmentGiving },
        { label: 'Course in Hospital', value: form.courseInHospital },
        { label: 'Treatment in Hospital', value: form.treatmentInHospital },
        { label: 'Discharge Medicine', value: form.dischargeMedicine },
        { label: 'Follow Up', value: form.followUp }
      ].map((sec) => (
        <div key={sec.label} className="border border-gray-800 rounded-lg mb-4 break-inside-avoid">
          <div className="bg-gray-100 px-4 py-2 border-b border-gray-800">
            <h3 className="font-bold text-sm uppercase">{sec.label}</h3>
          </div>
          <div className="p-4 text-sm">
            <p className="text-gray-900 whitespace-pre-wrap">{sec.value?.trim() ? sec.value : '________________________________________'}</p>
          </div>
        </div>
      ))}

      {/* Legacy Treatment Information (only if populated on older records) */}
      {form.treatmentSummary?.trim() && (
        <div className="border border-gray-800 rounded-lg mb-4">
          <div className="bg-gray-100 px-4 py-2 border-b border-gray-800">
            <h3 className="font-bold text-sm uppercase">Treatment Information</h3>
          </div>
          <div className="p-4 text-sm">
            <span className="font-bold text-gray-600">Treatment Taken / Summary:</span>
            <p className="mt-1 text-gray-900 whitespace-pre-wrap">{form.treatmentSummary}</p>
          </div>
        </div>
      )}

      {/* Discharge Information */}
      <div className="border border-gray-800 rounded-lg mb-4">
        <div className="bg-gray-100 px-4 py-2 border-b border-gray-800">
          <h3 className="font-bold text-sm uppercase">Discharge Information</h3>
        </div>
        <div className="grid grid-cols-2 gap-x-8 gap-y-2 p-4 text-sm">
          <div className="flex"><span className="font-bold text-gray-600 w-36">Date Discharged:</span><span className="text-gray-900">{form.dischargeDate ? new Date(form.dischargeDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '_________________________'}</span></div>
          <div className="flex"><span className="font-bold text-gray-600 w-36">Time Discharged:</span><span className="text-gray-900">{form.dischargeTime || '_________________________'}</span></div>
          <div className="flex"><span className="font-bold text-gray-600 w-36">Physician Approval:</span><span className="text-gray-900">{form.physicianApproval || '_________________________'}</span></div>
          <div className="flex"><span className="font-bold text-gray-600 w-36">Discharge Reason:</span><span className="text-gray-900">{form.dischargeReason === 'Other' ? form.otherDischargeReason : form.dischargeReason || '_________________________'}</span></div>
          <div className="flex"><span className="font-bold text-gray-600 w-36">Future Treatment:</span><span className="text-gray-900">{form.futureTreatmentRequired || '_________________________'}</span></div>
          <div className="flex"><span className="font-bold text-gray-600 w-36">Medication Prescribed:</span><span className="text-gray-900">{form.medicationPrescribed || '_________________________'}</span></div>
        </div>
      </div>

      {/* Discharge Prescription */}
      {dischargeRecord?.dischargePrescription?.length > 0 && (
        <div className="border border-gray-800 rounded-lg mb-4">
          <div className="bg-gray-100 px-4 py-2 border-b border-gray-800">
            <h3 className="font-bold text-sm uppercase">Discharge Prescription</h3>
          </div>
          <div className="p-4 text-xs font-semibold">
            <table className="w-full text-left border-collapse border border-gray-300">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-300 text-[10px] uppercase font-bold text-gray-500">
                  <th className="p-2 border-r border-gray-300">Medicine Name</th>
                  <th className="p-2 border-r border-gray-300">Dosage</th>
                  <th className="p-2 border-r border-gray-300">Frequency</th>
                  <th className="p-2 border-r border-gray-300">Duration</th>
                  <th className="p-2">Instructions</th>
                </tr>
              </thead>
              <tbody>
                {dischargeRecord.dischargePrescription.map((m, idx) => (
                  <tr key={idx} className="border-b border-gray-300 text-gray-700">
                    <td className="p-2 border-r border-gray-300 font-bold">{m.medicineName}</td>
                    <td className="p-2 border-r border-gray-300">{m.dosage || 'N/A'}</td>
                    <td className="p-2 border-r border-gray-300">{m.frequency || 'N/A'}</td>
                    <td className="p-2 border-r border-gray-300">{m.duration || 'N/A'}</td>
                    <td className="p-2 italic">{m.remarks || 'None'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Physician */}
      <div className="border border-gray-800 rounded-lg mb-4">
        <div className="bg-gray-100 px-4 py-2 border-b border-gray-800">
          <h3 className="font-bold text-sm uppercase">Discharging Physician</h3>
        </div>
        <div className="p-4 text-sm">
          <span className="font-bold text-gray-600">Physician:</span>
          <span className="ml-2 text-gray-900">{physicianDisplay || '_________________________'}</span>
        </div>
      </div>

      {/* Footer */}
      <div className="border-t-2 border-gray-800 pt-4 mt-6">
        <div className="grid grid-cols-3 gap-4 text-sm">
          <div>
            <p className="text-xs text-gray-500">Generated Date & Time</p>
            <p className="font-bold text-gray-700">{formattedDate} {formattedTime}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Generated By</p>
            <p className="font-bold text-gray-700">{user?.doctorName || user?.username || '________________'}</p>
          </div>
          <div className="text-center">
            <p className="text-xs text-gray-500 mb-8">Doctor's Signature</p>
            <div className="border-t border-gray-400 pt-1">
              <p className="text-xs text-gray-500">Authorized Signatory</p>
            </div>
          </div>
        </div>
        <div className="text-center mt-4">
          <div className="inline-block border border-gray-400 px-6 py-2">
            <p className="text-xs font-bold text-gray-500">HOSPITAL SEAL</p>
          </div>
        </div>
      </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
};

export default IpdDischargeForm;