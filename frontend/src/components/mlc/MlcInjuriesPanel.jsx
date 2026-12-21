import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import {
  Activity,
  Plus,
  Trash2,
  Save,
  AlertTriangle,
  RefreshCw,
  Lock,
  Loader2,
  CheckCircle2
} from 'lucide-react';
import client from '../../api/client';
import { INJURY_TYPES, INJURY_NATURES } from './mlcConstants';

const createEmptyInjury = () => ({
  injuryType: 'Abrasion',
  anatomicalSite: '',
  dimensions: '',
  nature: 'Simple',
  weaponOrObject: '',
  ageOfInjury: '',
  remarks: ''
});

const MlcInjuriesPanel = ({ mlcCase, canEditClinical, onSaved, onReload }) => {
  const isLocked = Boolean(mlcCase?.isSigned || ['MLR Signed', 'Closed'].includes(mlcCase?.status));

  const [injuries, setInjuries] = useState([]);
  const [noInjuryIdentified, setNoInjuryIdentified] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [conflictError, setConflictError] = useState(false);

  useEffect(() => {
    const existing = Array.isArray(mlcCase?.injuries) ? mlcCase.injuries : [];
    setInjuries(
      existing.map((inj) => ({
        ...(inj._id ? { _id: inj._id } : {}),
        injuryType: inj.injuryType || 'Abrasion',
        anatomicalSite: inj.anatomicalSite || '',
        dimensions: inj.dimensions || '',
        nature: inj.nature || 'Simple',
        weaponOrObject: inj.weaponOrObject || '',
        ageOfInjury: inj.ageOfInjury || '',
        remarks: inj.remarks || ''
      }))
    );
    setNoInjuryIdentified(Boolean(mlcCase?.noInjuryIdentified));
    setErrorMsg('');
    setConflictError(false);
  }, [mlcCase]);

  const handleAddInjury = () => {
    setNoInjuryIdentified(false); // Adding an injury clears no-injury declaration
    setInjuries((prev) => [...prev, createEmptyInjury()]);
  };

  const handleRemoveInjury = (idx) => {
    setInjuries((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleInjuryChange = (idx, field, value) => {
    setInjuries((prev) => prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item)));
  };

  const handleNoInjuryToggle = (checked) => {
    setNoInjuryIdentified(checked);
    if (checked && injuries.length > 0) {
      setErrorMsg('Remove recorded injuries before declaring no injury identified.');
    } else {
      setErrorMsg('');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canEditClinical || isLocked) return;

    setErrorMsg('');
    setConflictError(false);

    if (noInjuryIdentified && injuries.length > 0) {
      setErrorMsg('No-injury declaration cannot be enabled when injuries are recorded.');
      return;
    }

    if (noInjuryIdentified && !mlcCase?.examination?.clinicalNotes?.trim()) {
      setErrorMsg('Save meaningful examination clinicalNotes first before confirming no injury identified.');
      return;
    }

    for (let i = 0; i < injuries.length; i++) {
      if (!injuries[i].anatomicalSite || !injuries[i].anatomicalSite.trim()) {
        setErrorMsg(`Anatomical Site is required for Injury #${i + 1}.`);
        return;
      }
    }

    const payload = {
      expectedClinicalVersion: mlcCase?.clinicalVersion,
      noInjuryIdentified: Boolean(noInjuryIdentified),
      injuries: noInjuryIdentified
        ? []
        : injuries.map((inj) => ({
            ...(inj._id ? { _id: inj._id } : {}),
            injuryType: inj.injuryType,
            anatomicalSite: inj.anatomicalSite.trim(),
            dimensions: (inj.dimensions || '').trim(),
            nature: inj.nature,
            weaponOrObject: (inj.weaponOrObject || '').trim(),
            ageOfInjury: (inj.ageOfInjury || '').trim(),
            remarks: (inj.remarks || '').trim()
          }))
    };

    setSubmitting(true);
    try {
      const { data } = await client.put(`/mlc/cases/${mlcCase._id}/injuries`, payload);
      toast.success(data?.message || 'Injury documentation saved.');
      if (onSaved) await onSaved();
    } catch (err) {
      const status = err.response?.status;
      const msg = err.response?.data?.message || 'Failed to save injury documentation.';
      setErrorMsg(msg);
      if (status === 409) setConflictError(true);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (mlcCase?.injuries === undefined && !canEditClinical) {
    return null;
  }

  return (
    <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-2xs space-y-4">
      <div className="flex items-center justify-between pb-2 border-b border-gray-100">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-red-600" />
          <h2 className="text-sm font-black text-gray-900">Injury Documentation</h2>
        </div>
        {isLocked && (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold">
            <Lock className="h-3 w-3" /> Locked
          </span>
        )}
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
        <div className="space-y-3 text-xs">
          {mlcCase?.noInjuryIdentified ? (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2 font-bold">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>Explicitly Recorded: No External/Visible Injury Identified on Examination</span>
            </div>
          ) : Array.isArray(mlcCase?.injuries) && mlcCase.injuries.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 text-[11px] font-bold text-gray-500 uppercase">
                    <th className="py-2 px-3">#</th>
                    <th className="py-2 px-3">Type</th>
                    <th className="py-2 px-3">Anatomical Site</th>
                    <th className="py-2 px-3">Dimensions</th>
                    <th className="py-2 px-3">Nature</th>
                    <th className="py-2 px-3">Weapon / Object</th>
                    <th className="py-2 px-3">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {mlcCase.injuries.map((inj, idx) => (
                    <tr key={inj._id || idx}>
                      <td className="py-2 px-3 font-bold">{inj.srNo || idx + 1}</td>
                      <td className="py-2 px-3 font-semibold">{inj.injuryType}</td>
                      <td className="py-2 px-3">{inj.anatomicalSite}</td>
                      <td className="py-2 px-3">{inj.dimensions || '—'}</td>
                      <td className="py-2 px-3 font-bold text-red-700">{inj.nature}</td>
                      <td className="py-2 px-3">{inj.weaponOrObject || '—'}</td>
                      <td className="py-2 px-3">{inj.remarks || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-gray-500">No injuries documented yet.</p>
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 cursor-pointer font-bold text-gray-800 bg-gray-50 px-3 py-2 rounded-xl border border-gray-200">
              <input
                type="checkbox"
                checked={noInjuryIdentified}
                onChange={(e) => handleNoInjuryToggle(e.target.checked)}
                className="h-4 w-4 rounded text-orange-600"
              />
              <span>No External / Visible Injury Identified (Explicit Declaration)</span>
            </label>

            <button
              type="button"
              onClick={handleAddInjury}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-bold cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Add Injury
            </button>
          </div>

          {!noInjuryIdentified && injuries.length === 0 && (
            <p className="text-gray-500 italic">
              Add one or more injuries above, or explicitly check &ldquo;No External / Visible Injury Identified&rdquo; if no injuries were found.
            </p>
          )}

          {injuries.map((inj, idx) => (
            <div key={inj._id || `new-${idx}`} className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-black text-gray-800">Injury #{idx + 1}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveInjury(idx)}
                  className="inline-flex items-center gap-1 text-red-600 hover:text-red-700 font-bold cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <label className="block">
                  <span className="text-gray-600 font-bold">Injury Type *</span>
                  <select
                    value={inj.injuryType}
                    onChange={(e) => handleInjuryChange(idx, 'injuryType', e.target.value)}
                    className="mt-1 w-full h-9 px-2.5 rounded-lg border border-gray-200 bg-white"
                  >
                    {INJURY_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-gray-600 font-bold">Anatomical Site *</span>
                  <input
                    type="text"
                    placeholder="e.g. Left Forearm"
                    value={inj.anatomicalSite}
                    onChange={(e) => handleInjuryChange(idx, 'anatomicalSite', e.target.value)}
                    className="mt-1 w-full h-9 px-2.5 rounded-lg border border-gray-200 bg-white"
                  />
                </label>
                <label className="block">
                  <span className="text-gray-600 font-bold">Nature *</span>
                  <select
                    value={inj.nature}
                    onChange={(e) => handleInjuryChange(idx, 'nature', e.target.value)}
                    className="mt-1 w-full h-9 px-2.5 rounded-lg border border-gray-200 bg-white"
                  >
                    {INJURY_NATURES.map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-gray-600 font-bold">Dimensions</span>
                  <input
                    type="text"
                    placeholder="e.g. 4 x 1.5 cm"
                    value={inj.dimensions}
                    onChange={(e) => handleInjuryChange(idx, 'dimensions', e.target.value)}
                    className="mt-1 w-full h-9 px-2.5 rounded-lg border border-gray-200 bg-white"
                  />
                </label>
                <label className="block">
                  <span className="text-gray-600 font-bold">Weapon / Object</span>
                  <input
                    type="text"
                    placeholder="e.g. Blunt object"
                    value={inj.weaponOrObject}
                    onChange={(e) => handleInjuryChange(idx, 'weaponOrObject', e.target.value)}
                    className="mt-1 w-full h-9 px-2.5 rounded-lg border border-gray-200 bg-white"
                  />
                </label>
                <label className="block">
                  <span className="text-gray-600 font-bold">Age of Injury</span>
                  <input
                    type="text"
                    placeholder="e.g. Fresh (< 6 hours)"
                    value={inj.ageOfInjury}
                    onChange={(e) => handleInjuryChange(idx, 'ageOfInjury', e.target.value)}
                    className="mt-1 w-full h-9 px-2.5 rounded-lg border border-gray-200 bg-white"
                  />
                </label>
                <label className="block sm:col-span-3">
                  <span className="text-gray-600 font-bold">Remarks</span>
                  <input
                    type="text"
                    placeholder="Additional injury details..."
                    value={inj.remarks}
                    onChange={(e) => handleInjuryChange(idx, 'remarks', e.target.value)}
                    className="mt-1 w-full h-9 px-2.5 rounded-lg border border-gray-200 bg-white"
                  />
                </label>
              </div>
            </div>
          ))}

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white font-bold text-xs cursor-pointer"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              <span>{submitting ? 'Saving Injuries...' : 'Save Injury Documentation'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

export default MlcInjuriesPanel;
