import { useState } from 'react';
import toast from 'react-hot-toast';
import {
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Loader2,
  X,
  Lock
} from 'lucide-react';
import client from '../../api/client';
import { formatDateTimeIST } from '../../utils/dateFormat';
import { CLOSURE_REASONS } from './mlcConstants';

const MlcClosureModal = ({ mlcCase, canCloseMlc, onClosed, onReload }) => {
  const [open, setOpen] = useState(false);
  const [closureReason, setClosureReason] = useState(CLOSURE_REASONS[0]);
  const [closureRemarks, setClosureRemarks] = useState('');
  const [noAckJustification, setNoAckJustification] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [conflictError, setConflictError] = useState(false);

  const isClosed = mlcCase?.status === 'Closed';
  const hasPoliceAck = Boolean(
    mlcCase?.policeIntimation?.acknowledgmentNumber ||
    mlcCase?.policeIntimation?.acknowledgmentReceivedAt
  );

  const handleCloseSubmit = async (e) => {
    e.preventDefault();
    if (!canCloseMlc || isClosed) return;

    setErrorMsg('');
    setConflictError(false);

    if (!CLOSURE_REASONS.includes(closureReason)) {
      setErrorMsg('Select a valid closure reason.');
      return;
    }
    if (closureRemarks.trim().length < 5) {
      setErrorMsg('Closure remarks must contain at least 5 meaningful characters.');
      return;
    }
    if (!hasPoliceAck && noAckJustification.trim().length < 5) {
      setErrorMsg('Police acknowledgment is missing. Provide a justification (at least 5 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const { data } = await client.patch(`/mlc/cases/${mlcCase._id}/close`, {
        closureReason,
        closureRemarks: closureRemarks.trim(),
        noAckJustification: !hasPoliceAck ? noAckJustification.trim() : undefined
      });
      toast.success(data?.message || 'MLC case closed.');
      setOpen(false);
      if (onClosed) await onClosed();
    } catch (err) {
      const status = err.response?.status;
      const msg = err.response?.data?.message || 'Failed to close MLC case.';
      setErrorMsg(msg);
      if (status === 409) setConflictError(true);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (!isClosed && !canCloseMlc) {
    return null;
  }

  return (
    <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-2xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CheckCircle2 className={`h-4 w-4 ${isClosed ? 'text-emerald-600' : 'text-gray-600'}`} />
          <h2 className="text-sm font-black text-gray-900">MLC Case Closure</h2>
        </div>

        {!isClosed && canCloseMlc && (
          <button
            type="button"
            onClick={() => {
              setErrorMsg('');
              setConflictError(false);
              setOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer"
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Close MLC Case</span>
          </button>
        )}
      </div>

      {isClosed ? (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 font-black text-emerald-900">
            <span>MLC CASE CLOSED</span>
            {mlcCase.closedAt && <span>Closed At: {formatDateTimeIST(mlcCase.closedAt)}</span>}
          </div>
          <div>
            <span className="text-emerald-800 font-semibold">Reason:</span>{' '}
            <span className="font-bold text-emerald-950">{mlcCase.closureReason || '—'}</span>
          </div>
          <div>
            <span className="text-emerald-800 font-semibold">Remarks:</span>{' '}
            <span className="text-emerald-950">{mlcCase.closureRemarks || '—'}</span>
          </div>
          {mlcCase.noAckJustification && (
            <div>
              <span className="text-emerald-800 font-semibold">No-Acknowledgment Justification:</span>{' '}
              <span className="text-emerald-950">{mlcCase.noAckJustification}</span>
            </div>
          )}
        </div>
      ) : (
        <p className="text-xs text-gray-500">
          Closing an MLC case is independent of IPD medical discharge and does not alter patient admission or treatment status.
        </p>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleCloseSubmit}
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl text-xs"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-emerald-700 font-black text-base">
                <CheckCircle2 className="h-5 w-5" />
                <span>Confirm MLC Case Closure</span>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 space-y-1">
              <div><span className="font-semibold text-gray-500">MLC #:</span> <span className="font-mono font-bold">{mlcCase.mlcNumber}</span></div>
              <div><span className="font-semibold text-gray-500">Current Status:</span> <span className="font-bold">{mlcCase.status}</span></div>
              <div>
                <span className="font-semibold text-gray-500">Police Acknowledgment:</span>{' '}
                <span className={`font-bold ${hasPoliceAck ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {hasPoliceAck ? `Recorded (${mlcCase.policeIntimation.acknowledgmentNumber || 'Dated'})` : 'Missing'}
                </span>
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
                {conflictError && onReload && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onReload();
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-red-600 text-white font-bold text-[11px] shrink-0 cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" /> Reload
                  </button>
                )}
              </div>
            )}

            <label className="block">
              <span className="text-gray-700 font-bold">Closure Reason *</span>
              <select
                value={closureReason}
                onChange={(e) => setClosureReason(e.target.value)}
                className="mt-1 w-full h-9 px-2.5 rounded-xl border border-gray-200 bg-white"
              >
                {CLOSURE_REASONS.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-gray-700 font-bold">Closure Remarks * (min 5 characters)</span>
              <textarea
                rows={3}
                placeholder="Summarize MLC closure details..."
                value={closureRemarks}
                onChange={(e) => setClosureRemarks(e.target.value)}
                className="mt-1 w-full p-2.5 rounded-xl border border-gray-200"
              />
            </label>

            {!hasPoliceAck && (
              <label className="block">
                <span className="text-amber-800 font-bold">
                  Justification for Closing Without Police Acknowledgment * (min 5 characters)
                </span>
                <textarea
                  rows={2}
                  placeholder="Explain why this case is being closed without police acknowledgment..."
                  value={noAckJustification}
                  onChange={(e) => setNoAckJustification(e.target.value)}
                  className="mt-1 w-full p-2.5 rounded-xl border border-amber-300 bg-amber-50/40"
                />
              </label>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={submitting}
                className="px-4 py-2 rounded-xl border border-gray-200 text-gray-700 font-bold hover:bg-gray-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold cursor-pointer"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                <span>{submitting ? 'Closing Case...' : 'Confirm & Close MLC'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default MlcClosureModal;
