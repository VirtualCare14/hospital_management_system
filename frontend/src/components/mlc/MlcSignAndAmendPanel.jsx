import { useState } from 'react';
import toast from 'react-hot-toast';
import {
  FileCheck2,
  Lock,
  AlertTriangle,
  Plus,
  History,
  Loader2,
  RefreshCw,
  X
} from 'lucide-react';
import client from '../../api/client';
import { formatDateTimeIST } from '../../utils/dateFormat';
import { AMENDABLE_FIELDS } from './mlcConstants';

const formatValue = (val) => {
  if (val === null || val === undefined || val === '') return '—';
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (Array.isArray(val)) return val.join(', ') || '—';
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
};

const MlcSignAndAmendPanel = ({ mlcCase, canEditClinical, onSaved, onReload }) => {
  const [showSignModal, setShowSignModal] = useState(false);
  const [signing, setSigning] = useState(false);
  const [signError, setSignError] = useState('');
  const [conflictError, setConflictError] = useState(false);

  // Addendum state
  const [fieldChanged, setFieldChanged] = useState(AMENDABLE_FIELDS[0].key);
  const [newValueInput, setNewValueInput] = useState('');
  const [newBoolValue, setNewBoolValue] = useState(false);
  const [reason, setReason] = useState('');
  const [amending, setAmending] = useState(false);
  const [amendError, setAmendError] = useState('');

  const isSigned = Boolean(mlcCase?.isSigned);
  const isClosed = mlcCase?.status === 'Closed';
  const hasExam = Boolean(mlcCase?.examination?.clinicalNotes?.trim() || mlcCase?.examination?.consciousnessLevel?.trim());
  const hasInjuriesOrNoInjury = Boolean(
    (Array.isArray(mlcCase?.injuries) && mlcCase.injuries.length > 0) || mlcCase?.noInjuryIdentified === true
  );
  const canSignNow = canEditClinical && !isSigned && !isClosed && hasExam && hasInjuriesOrNoInjury;

  const selectedFieldSpec = AMENDABLE_FIELDS.find((f) => f.key === fieldChanged) || AMENDABLE_FIELDS[0];

  const handleConfirmSign = async () => {
    if (!canEditClinical || isSigned || isClosed) return;
    setSigning(true);
    setSignError('');
    setConflictError(false);
    try {
      const { data } = await client.post(`/mlc/cases/${mlcCase._id}/sign`, {
        confirmSign: true,
        expectedClinicalVersion: mlcCase?.clinicalVersion
      });
      toast.success(data?.message || 'MLR signed and locked.');
      setShowSignModal(false);
      if (onSaved) await onSaved();
    } catch (err) {
      const status = err.response?.status;
      const msg = err.response?.data?.message || 'Failed to sign MLR.';
      setSignError(msg);
      if (status === 409) setConflictError(true);
      toast.error(msg);
    } finally {
      setSigning(false);
    }
  };

  const handleFieldSelect = (nextKey) => {
    setFieldChanged(nextKey);
    setNewValueInput('');
    setNewBoolValue(false);
    setAmendError('');
  };

  const handleSubmitAmend = async (e) => {
    e.preventDefault();
    if (!canEditClinical || !isSigned) return;

    setAmendError('');
    const spec = AMENDABLE_FIELDS.find((f) => f.key === fieldChanged);
    if (!spec) {
      setAmendError('Selected field is not in the backend amendable allowlist.');
      return;
    }

    if (!reason.trim()) {
      setAmendError('A mandatory reason is required for any post-signature addendum.');
      return;
    }

    let parsedValue = newValueInput;
    if (spec.type === 'boolean') {
      parsedValue = Boolean(newBoolValue);
    } else if (spec.type === 'number') {
      const num = Number(newValueInput);
      if (!Number.isFinite(num) || (spec.min !== undefined && num < spec.min) || (spec.max !== undefined && num > spec.max)) {
        setAmendError(`${spec.label} must be a valid number between ${spec.min} and ${spec.max}.`);
        return;
      }
      parsedValue = num;
    } else if (spec.type === 'stringArray') {
      parsedValue = newValueInput.split(',').map((s) => s.trim()).filter(Boolean);
      if (parsedValue.length === 0) {
        setAmendError('Enter at least one non-empty item.');
        return;
      }
    } else if (spec.type === 'date') {
      const d = new Date(newValueInput);
      if (!newValueInput || Number.isNaN(d.getTime())) {
        setAmendError('Enter a valid date and time.');
        return;
      }
      parsedValue = d.toISOString();
    } else if (spec.type === 'enum') {
      if (!spec.values.includes(newValueInput)) {
        setAmendError(`Select a valid value for ${spec.label}.`);
        return;
      }
      parsedValue = newValueInput;
    } else {
      if (!newValueInput.trim()) {
        setAmendError('New value is required.');
        return;
      }
      parsedValue = newValueInput.trim();
    }

    setAmending(true);
    try {
      const { data } = await client.post(`/mlc/cases/${mlcCase._id}/amend`, {
        fieldChanged: spec.key,
        newValue: parsedValue,
        reason: reason.trim()
      });
      toast.success(data?.message || 'Addendum recorded.');
      setNewValueInput('');
      setReason('');
      if (onSaved) await onSaved();
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to submit addendum.';
      setAmendError(msg);
      toast.error(msg);
    } finally {
      setAmending(false);
    }
  };

  // Non-clinical projections (e.g. reception, nursing, ipd) do not have signedSnapshot/isSigned
  if (!canEditClinical && !isSigned && mlcCase?.isSigned === undefined) {
    return null;
  }

  const snapshot = mlcCase?.signedSnapshot || null;
  const amendments = Array.isArray(mlcCase?.amendments) ? mlcCase.amendments : [];
  const signedByDoc = mlcCase?.signedBy;

  return (
    <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-2xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-gray-100">
        <div className="flex items-center gap-2">
          <FileCheck2 className="h-4 w-4 text-blue-600" />
          <h2 className="text-sm font-black text-gray-900">MLR Sign-Off &amp; Post-Signature Addendum</h2>
        </div>

        {canEditClinical && !isSigned && !isClosed && (
          <button
            type="button"
            disabled={!canSignNow}
            onClick={() => setShowSignModal(true)}
            title={!canSignNow ? 'Complete clinical examination and injury/no-injury documentation first' : 'Sign and lock MLR'}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-xs cursor-pointer"
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Sign &amp; Lock MLR</span>
          </button>
        )}
      </div>

      {!isSigned && canEditClinical && !canSignNow && !isClosed && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
          <span>
            Complete and save both <strong>Doctor Clinical Examination</strong> and <strong>Injury Documentation</strong> (or explicit No-Injury Declaration) before signing the MLR.
          </span>
        </div>
      )}

      {isSigned && (
        <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-black text-blue-900">
              <Lock className="h-4 w-4 text-blue-700" />
              <span>MLR SIGNED &amp; IMMUTABLE</span>
            </div>
            <div className="text-blue-800 font-semibold">
              Signed by: {signedByDoc ? `Dr. ${signedByDoc.doctorName || signedByDoc.username}` : 'Assigned Doctor'}
              {mlcCase.signedAt ? ` • ${formatDateTimeIST(mlcCase.signedAt)}` : ''}
            </div>
          </div>
          <p className="text-blue-800">
            The signed clinical snapshot below is permanently locked. Any subsequent corrections must be appended as a formal addendum with a mandatory reason.
          </p>
        </div>
      )}

      {/* Read-only Signed Snapshot */}
      {isSigned && snapshot && (
        <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-2 text-xs">
          <div className="font-black text-gray-800 uppercase tracking-wider text-[11px]">
            Immutable Signed Snapshot (Read-Only)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <span className="text-gray-400 font-semibold">Provisional Opinion:</span>{' '}
              <span className="font-bold text-gray-900">{snapshot.examination?.provisionalOpinion || '—'}</span>
            </div>
            <div>
              <span className="text-gray-400 font-semibold">Consciousness / GCS:</span>{' '}
              <span className="font-semibold text-gray-900">
                {snapshot.examination?.consciousnessLevel || '—'} ({snapshot.examination?.gcsScore ?? '—'})
              </span>
            </div>
            <div>
              <span className="text-gray-400 font-semibold">Injuries / No-Injury:</span>{' '}
              <span className="font-semibold text-gray-900">
                {snapshot.noInjuryIdentified
                  ? 'No Injury Identified'
                  : `${Array.isArray(snapshot.injuries) ? snapshot.injuries.length : 0} Injury Record(s)`}
              </span>
            </div>
            <div className="sm:col-span-3">
              <span className="text-gray-400 font-semibold">Signed Clinical Notes:</span>{' '}
              <span className="text-gray-800">{snapshot.examination?.clinicalNotes || '—'}</span>
            </div>
          </div>
        </div>
      )}

      {/* Append-Only Amendments Timeline */}
      {isSigned && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-black text-gray-800">
            <History className="h-3.5 w-3.5 text-gray-600" />
            <span>Post-Signature Addenda ({amendments.length})</span>
          </div>
          {amendments.length === 0 ? (
            <p className="text-xs text-gray-500">No addenda recorded.</p>
          ) : (
            <div className="space-y-2">
              {amendments.map((am) => (
                <div key={am._id || am.version} className="p-3 rounded-xl bg-amber-50/60 border border-amber-200 text-xs space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-black text-amber-900">
                      Addendum v{am.version} — {am.fieldChanged}
                    </span>
                    <span className="text-[11px] text-gray-600">
                      {am.amendedByName} • {formatDateTimeIST(am.amendedAt)}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                    <div><span className="text-gray-500 font-semibold">Previous:</span> {formatValue(am.previousValue)}</div>
                    <div><span className="text-gray-500 font-semibold">New:</span> <span className="font-bold text-gray-900">{formatValue(am.newValue)}</span></div>
                  </div>
                  <div className="text-[11px] text-gray-700">
                    <span className="font-semibold">Reason:</span> {am.reason}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Assigned Doctor Addendum Form (hidden when Closed) */}
      {isSigned && !isClosed && canEditClinical && (
        <form onSubmit={handleSubmitAmend} className="p-4 rounded-xl border border-gray-200 bg-gray-50/60 space-y-3 text-xs">
          <div className="font-black text-gray-900 flex items-center gap-1.5">
            <Plus className="h-3.5 w-3.5 text-orange-600" />
            <span>Append Post-Signature Addendum</span>
          </div>

          {amendError && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{amendError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-gray-600 font-bold">Field to Amend *</span>
              <select
                value={fieldChanged}
                onChange={(e) => handleFieldSelect(e.target.value)}
                className="mt-1 w-full h-9 px-2.5 rounded-lg border border-gray-200 bg-white"
              >
                {AMENDABLE_FIELDS.map((f) => (
                  <option key={f.key} value={f.key}>{f.label}</option>
                ))}
              </select>
            </label>

            <div className="block">
              <span className="text-gray-600 font-bold">New Value *</span>
              {selectedFieldSpec.type === 'boolean' ? (
                <label className="mt-2 flex items-center gap-2 cursor-pointer font-semibold text-gray-800">
                  <input
                    type="checkbox"
                    checked={newBoolValue}
                    onChange={(e) => setNewBoolValue(e.target.checked)}
                    className="h-4 w-4 rounded text-orange-600"
                  />
                  <span>{newBoolValue ? 'Yes (True)' : 'No (False)'}</span>
                </label>
              ) : selectedFieldSpec.type === 'enum' ? (
                <select
                  value={newValueInput}
                  onChange={(e) => setNewValueInput(e.target.value)}
                  className="mt-1 w-full h-9 px-2.5 rounded-lg border border-gray-200 bg-white"
                >
                  <option value="">Select value...</option>
                  {selectedFieldSpec.values.map((v) => (
                    <option key={v} value={v}>{v}</option>
                  ))}
                </select>
              ) : selectedFieldSpec.type === 'number' ? (
                <input
                  type="number"
                  min={selectedFieldSpec.min}
                  max={selectedFieldSpec.max}
                  value={newValueInput}
                  onChange={(e) => setNewValueInput(e.target.value)}
                  className="mt-1 w-full h-9 px-2.5 rounded-lg border border-gray-200 bg-white"
                />
              ) : selectedFieldSpec.type === 'date' ? (
                <input
                  type="datetime-local"
                  value={newValueInput}
                  onChange={(e) => setNewValueInput(e.target.value)}
                  className="mt-1 w-full h-9 px-2.5 rounded-lg border border-gray-200 bg-white"
                />
              ) : (
                <input
                  type="text"
                  placeholder={selectedFieldSpec.type === 'stringArray' ? 'Mark 1, Mark 2' : 'Enter new value'}
                  value={newValueInput}
                  onChange={(e) => setNewValueInput(e.target.value)}
                  className="mt-1 w-full h-9 px-2.5 rounded-lg border border-gray-200 bg-white"
                />
              )}
            </div>

            <label className="block sm:col-span-2">
              <span className="text-gray-600 font-bold">Mandatory Reason for Addendum *</span>
              <input
                type="text"
                placeholder="Explain why this post-signature addendum is required..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="mt-1 w-full h-9 px-2.5 rounded-lg border border-gray-200 bg-white"
              />
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={amending}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-bold text-xs cursor-pointer"
            >
              {amending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              <span>{amending ? 'Recording Addendum...' : 'Submit Addendum'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Explicit Sign Confirmation Modal */}
      {showSignModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-blue-700 font-black text-base">
                <Lock className="h-5 w-5" />
                <span>Confirm MLR Sign-Off</span>
              </div>
              <button
                type="button"
                onClick={() => setShowSignModal(false)}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-xs text-gray-700 leading-relaxed">
              Signing this Medico-Legal Report permanently locks clinical examination and injury records into an immutable snapshot. Any future changes can only be recorded as formal post-signature addenda with a mandatory reason.
            </p>

            {signError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center justify-between gap-2">
                <span>{signError}</span>
                {conflictError && onReload && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowSignModal(false);
                      onReload();
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-red-600 text-white font-bold text-[11px] shrink-0 cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" /> Reload
                  </button>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowSignModal(false)}
                disabled={signing}
                className="px-4 py-2 rounded-xl border border-gray-200 text-gray-700 font-bold text-xs hover:bg-gray-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmSign}
                disabled={signing}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-xs cursor-pointer"
              >
                {signing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                <span>{signing ? 'Signing...' : 'Confirm & Lock MLR'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MlcSignAndAmendPanel;
