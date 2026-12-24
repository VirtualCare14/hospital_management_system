import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import {
  Stethoscope,
  Save,
  Plus,
  Trash2,
  AlertTriangle,
  RefreshCw,
  Lock,
  Loader2
} from 'lucide-react';
import client from '../../api/client';
import { formatDateTimeIST } from '../../utils/dateFormat';
import { PROVISIONAL_OPINIONS } from './mlcConstants';

const toLocalDatetimeInput = (val) => {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const MlcExaminationForm = ({ mlcCase, canEditClinical, onSaved, onReload }) => {
  const isLocked = Boolean(mlcCase?.isSigned || ['MLR Signed', 'Closed'].includes(mlcCase?.status));
  const exam = mlcCase?.examination || {};

  const [examinedAt, setExaminedAt] = useState('');
  const [pulseRate, setPulseRate] = useState('');
  const [bloodPressure, setBloodPressure] = useState('');
  const [temperature, setTemperature] = useState('');
  const [respiratoryRate, setRespiratoryRate] = useState('');
  const [spo2, setSpo2] = useState('');
  const [consciousnessLevel, setConsciousnessLevel] = useState('');
  const [gcsScore, setGcsScore] = useState('');
  const [pupils, setPupils] = useState('');
  const [intoxicationSigns, setIntoxicationSigns] = useState(false);
  const [smellOfAlcohol, setSmellOfAlcohol] = useState(false);
  const [clothingCondition, setClothingCondition] = useState('');
  const [provisionalOpinion, setProvisionalOpinion] = useState('');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [samplesPreserved, setSamplesPreserved] = useState([]);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [conflictError, setConflictError] = useState(false);

  useEffect(() => {
    const e = mlcCase?.examination || {};
    const v = e.vitalsAtArrival || {};
    setExaminedAt(toLocalDatetimeInput(e.examinedAt));
    setPulseRate(v.pulseRate ?? '');
    setBloodPressure(v.bloodPressure || '');
    setTemperature(v.temperature ?? '');
    setRespiratoryRate(v.respiratoryRate ?? '');
    setSpo2(v.spo2 ?? '');
    setConsciousnessLevel(e.consciousnessLevel || '');
    setGcsScore(e.gcsScore ?? '');
    setPupils(e.pupils || '');
    setIntoxicationSigns(Boolean(e.intoxicationSigns));
    setSmellOfAlcohol(Boolean(e.smellOfAlcohol));
    setClothingCondition(e.clothingCondition || '');
    setProvisionalOpinion(e.provisionalOpinion || '');
    setClinicalNotes(e.clinicalNotes || '');
    setSamplesPreserved(
      Array.isArray(e.samplesPreserved)
        ? e.samplesPreserved.map((s) => ({
            sampleType: s.sampleType || '',
            sealed: s.sealed !== false,
            handedOverTo: s.handedOverTo || ''
          }))
        : []
    );
    setErrorMsg('');
    setConflictError(false);
  }, [mlcCase]);

  const handleAddSample = () => {
    setSamplesPreserved((prev) => [...prev, { sampleType: '', sealed: true, handedOverTo: '' }]);
  };

  const handleRemoveSample = (idx) => {
    setSamplesPreserved((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSampleChange = (idx, field, value) => {
    setSamplesPreserved((prev) => prev.map((s, i) => (i === idx ? { ...s, [field]: value } : s)));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canEditClinical || isLocked) return;

    setErrorMsg('');
    setConflictError(false);

    if (!clinicalNotes.trim() && !consciousnessLevel.trim()) {
      setErrorMsg('Meaningful clinical findings (Clinical Notes or Consciousness Level) are required.');
      return;
    }

    if (gcsScore !== '' && gcsScore !== null) {
      const numGcs = Number(gcsScore);
      if (!Number.isFinite(numGcs) || numGcs < 3 || numGcs > 15) {
        setErrorMsg('GCS Score must be between 3 and 15.');
        return;
      }
    }

    for (const s of samplesPreserved) {
      if (!s.sampleType || !s.sampleType.trim()) {
        setErrorMsg('Each preserved sample must include a valid Sample Type.');
        return;
      }
    }

    const payload = {
      expectedClinicalVersion: mlcCase?.clinicalVersion,
      examinedAt: examinedAt ? new Date(examinedAt).toISOString() : undefined,
      vitalsAtArrival: {
        pulseRate: pulseRate === '' ? null : Number(pulseRate),
        bloodPressure: bloodPressure.trim(),
        temperature: temperature === '' ? null : Number(temperature),
        respiratoryRate: respiratoryRate === '' ? null : Number(respiratoryRate),
        spo2: spo2 === '' ? null : Number(spo2)
      },
      consciousnessLevel: consciousnessLevel.trim(),
      gcsScore: gcsScore === '' ? null : Number(gcsScore),
      pupils: pupils.trim(),
      intoxicationSigns: Boolean(intoxicationSigns),
      smellOfAlcohol: Boolean(smellOfAlcohol),
      clothingCondition: clothingCondition.trim(),
      provisionalOpinion: provisionalOpinion || undefined,
      clinicalNotes: clinicalNotes.trim(),
      samplesPreserved: samplesPreserved.map((s) => ({
        sampleType: s.sampleType.trim(),
        sealed: Boolean(s.sealed),
        handedOverTo: (s.handedOverTo || '').trim()
      }))
    };

    setSubmitting(true);
    try {
      const { data } = await client.put(`/mlc/cases/${mlcCase._id}/examination`, payload);
      toast.success(data?.message || 'MLC examination saved.');
      if (onSaved) await onSaved();
    } catch (err) {
      const status = err.response?.status;
      const msg = err.response?.data?.message || 'Failed to save MLC examination.';
      setErrorMsg(msg);
      if (status === 409) {
        setConflictError(true);
      }
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (mlcCase?.examination === undefined && !canEditClinical) {
    return null;
  }

  return (
    <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-2xs space-y-4">
      <div className="flex items-center justify-between pb-2 border-b border-gray-100">
        <div className="flex items-center gap-2">
          <Stethoscope className="h-4 w-4 text-orange-600" />
          <h2 className="text-sm font-black text-gray-900">Doctor Clinical Examination</h2>
        </div>
        {isLocked ? (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold">
            <Lock className="h-3 w-3" /> Locked ({mlcCase?.status})
          </span>
        ) : exam?.examinedAt ? (
          <span className="text-[11px] text-gray-500">
            Last examined: {formatDateTimeIST(exam.examinedAt)}
          </span>
        ) : null}
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          {conflictError && onReload && (
            <button
              type="button"
              onClick={onReload}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-[11px] shrink-0 cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" /> Reload Case
            </button>
          )}
        </div>
      )}

      {!canEditClinical || isLocked ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          <div>
            <span className="text-gray-400 font-semibold">Consciousness Level</span>
            <div className="font-semibold text-gray-800">{exam.consciousnessLevel || 'Not recorded'}</div>
          </div>
          <div>
            <span className="text-gray-400 font-semibold">GCS Score</span>
            <div className="font-semibold text-gray-800">{exam.gcsScore ?? '—'}</div>
          </div>
          <div>
            <span className="text-gray-400 font-semibold">Provisional Opinion</span>
            <div className="font-bold text-orange-700">{exam.provisionalOpinion || '—'}</div>
          </div>
          <div>
            <span className="text-gray-400 font-semibold">Vitals at Arrival</span>
            <div className="font-medium text-gray-800">
              {exam.vitalsAtArrival
                ? `PR: ${exam.vitalsAtArrival.pulseRate ?? '—'}, BP: ${exam.vitalsAtArrival.bloodPressure || '—'}, Temp: ${exam.vitalsAtArrival.temperature ?? '—'}, RR: ${exam.vitalsAtArrival.respiratoryRate ?? '—'}, SpO2: ${exam.vitalsAtArrival.spo2 ?? '—'}`
                : 'Not recorded'}
            </div>
          </div>
          <div>
            <span className="text-gray-400 font-semibold">Pupils</span>
            <div className="font-semibold text-gray-800">{exam.pupils || '—'}</div>
          </div>
          <div>
            <span className="text-gray-400 font-semibold">Intoxication / Alcohol</span>
            <div className="font-semibold text-gray-800">
              Intoxication: {exam.intoxicationSigns ? 'Yes' : 'No'} | Alcohol Smell: {exam.smellOfAlcohol ? 'Yes' : 'No'}
            </div>
          </div>
          {exam.clothingCondition && (
            <div className="sm:col-span-2 lg:col-span-3">
              <span className="text-gray-400 font-semibold">Clothing Condition</span>
              <div className="font-medium text-gray-800">{exam.clothingCondition}</div>
            </div>
          )}
          <div className="sm:col-span-2 lg:col-span-3">
            <span className="text-gray-400 font-semibold">Clinical Notes</span>
            <p className="mt-1 p-3 rounded-xl bg-gray-50 border border-gray-100 text-gray-800 whitespace-pre-wrap">
              {exam.clinicalNotes || 'No clinical examination notes recorded yet.'}
            </p>
          </div>
          {Array.isArray(exam.samplesPreserved) && exam.samplesPreserved.length > 0 && (
            <div className="sm:col-span-2 lg:col-span-3">
              <span className="text-gray-400 font-semibold">Samples Preserved</span>
              <ul className="mt-1 list-disc list-inside text-gray-800 space-y-0.5">
                {exam.samplesPreserved.map((s, idx) => (
                  <li key={idx}>
                    {s.sampleType} ({s.sealed ? 'Sealed' : 'Unsealed'})
                    {s.handedOverTo ? ` — Handed over to: ${s.handedOverTo}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="block">
              <span className="text-gray-600 font-bold">Examined At (Optional)</span>
              <input
                type="datetime-local"
                value={examinedAt}
                onChange={(e) => setExaminedAt(e.target.value)}
                className="mt-1 w-full h-9 px-2.5 rounded-xl border border-gray-200 focus:border-orange-500 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-gray-600 font-bold">Consciousness Level *</span>
              <input
                type="text"
                placeholder="e.g. Conscious, Oriented, Drowsy"
                value={consciousnessLevel}
                onChange={(e) => setConsciousnessLevel(e.target.value)}
                className="mt-1 w-full h-9 px-2.5 rounded-xl border border-gray-200 focus:border-orange-500 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-gray-600 font-bold">GCS Score (3–15)</span>
              <input
                type="number"
                min={3}
                max={15}
                placeholder="3 to 15"
                value={gcsScore}
                onChange={(e) => setGcsScore(e.target.value)}
                className="mt-1 w-full h-9 px-2.5 rounded-xl border border-gray-200 focus:border-orange-500 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-gray-600 font-bold">Provisional Opinion</span>
              <select
                value={provisionalOpinion}
                onChange={(e) => setProvisionalOpinion(e.target.value)}
                className="mt-1 w-full h-9 px-2.5 rounded-xl border border-gray-200 bg-white focus:border-orange-500 focus:outline-none"
              >
                <option value="">Select opinion...</option>
                {PROVISIONAL_OPINIONS.map((op) => (
                  <option key={op} value={op}>{op}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="p-3 rounded-xl bg-gray-50 border border-gray-100 space-y-2">
            <div className="font-bold text-gray-700">Vitals at Arrival (Optional)</div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <input
                type="number"
                placeholder="Pulse (bpm)"
                value={pulseRate}
                onChange={(e) => setPulseRate(e.target.value)}
                className="h-9 px-2.5 rounded-xl border border-gray-200 bg-white focus:border-orange-500 focus:outline-none"
              />
              <input
                type="text"
                placeholder="BP (e.g. 120/80)"
                value={bloodPressure}
                onChange={(e) => setBloodPressure(e.target.value)}
                className="h-9 px-2.5 rounded-xl border border-gray-200 bg-white focus:border-orange-500 focus:outline-none"
              />
              <input
                type="number"
                step="0.1"
                placeholder="Temp (°F)"
                value={temperature}
                onChange={(e) => setTemperature(e.target.value)}
                className="h-9 px-2.5 rounded-xl border border-gray-200 bg-white focus:border-orange-500 focus:outline-none"
              />
              <input
                type="number"
                placeholder="RR (/min)"
                value={respiratoryRate}
                onChange={(e) => setRespiratoryRate(e.target.value)}
                className="h-9 px-2.5 rounded-xl border border-gray-200 bg-white focus:border-orange-500 focus:outline-none"
              />
              <input
                type="number"
                placeholder="SpO2 (%)"
                value={spo2}
                onChange={(e) => setSpo2(e.target.value)}
                className="h-9 px-2.5 rounded-xl border border-gray-200 bg-white focus:border-orange-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
            <label className="block">
              <span className="text-gray-600 font-bold">Pupils</span>
              <input
                type="text"
                placeholder="e.g. B/L Equal & Reactive"
                value={pupils}
                onChange={(e) => setPupils(e.target.value)}
                className="mt-1 w-full h-9 px-2.5 rounded-xl border border-gray-200 focus:border-orange-500 focus:outline-none"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-gray-600 font-bold">Clothing Condition</span>
              <input
                type="text"
                placeholder="e.g. Torn, blood-stained"
                value={clothingCondition}
                onChange={(e) => setClothingCondition(e.target.value)}
                className="mt-1 w-full h-9 px-2.5 rounded-xl border border-gray-200 focus:border-orange-500 focus:outline-none"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-5">
            <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-gray-700">
              <input
                type="checkbox"
                checked={intoxicationSigns}
                onChange={(e) => setIntoxicationSigns(e.target.checked)}
                className="h-4 w-4 rounded text-orange-600"
              />
              <span>Intoxication Signs Present</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-gray-700">
              <input
                type="checkbox"
                checked={smellOfAlcohol}
                onChange={(e) => setSmellOfAlcohol(e.target.checked)}
                className="h-4 w-4 rounded text-orange-600"
              />
              <span>Smell of Alcohol Present</span>
            </label>
          </div>

          <label className="block">
            <span className="text-gray-600 font-bold">Clinical Notes * (Required for Examination &amp; No-Injury Declaration)</span>
            <textarea
              rows={3}
              placeholder="Document clinical examination findings..."
              value={clinicalNotes}
              onChange={(e) => setClinicalNotes(e.target.value)}
              className="mt-1 w-full p-2.5 rounded-xl border border-gray-200 focus:border-orange-500 focus:outline-none"
            />
          </label>

          {/* Samples Preserved */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-gray-700">Samples Preserved (Optional)</span>
              <button
                type="button"
                onClick={handleAddSample}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-700 font-bold text-[11px] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Add Sample
              </button>
            </div>
            {samplesPreserved.map((s, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-gray-50 p-2 rounded-xl border border-gray-100">
                <input
                  type="text"
                  placeholder="Sample Type *"
                  value={s.sampleType}
                  onChange={(e) => handleSampleChange(idx, 'sampleType', e.target.value)}
                  className="sm:col-span-5 h-8 px-2.5 rounded-lg border border-gray-200 bg-white"
                />
                <input
                  type="text"
                  placeholder="Handed Over To"
                  value={s.handedOverTo}
                  onChange={(e) => handleSampleChange(idx, 'handedOverTo', e.target.value)}
                  className="sm:col-span-4 h-8 px-2.5 rounded-lg border border-gray-200 bg-white"
                />
                <label className="sm:col-span-2 inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={s.sealed}
                    onChange={(e) => handleSampleChange(idx, 'sealed', e.target.checked)}
                    className="h-3.5 w-3.5 rounded text-orange-600"
                  />
                  <span>Sealed</span>
                </label>
                <button
                  type="button"
                  onClick={() => handleRemoveSample(idx)}
                  className="sm:col-span-1 p-1.5 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer justify-self-end"
                  title="Remove sample"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white font-bold text-xs cursor-pointer"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              <span>{submitting ? 'Saving Examination...' : 'Save Examination'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

export default MlcExaminationForm;
