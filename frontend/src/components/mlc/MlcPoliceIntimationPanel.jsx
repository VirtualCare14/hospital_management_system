import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import {
  Shield,
  Send,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Loader2,
  Clock
} from 'lucide-react';
import client from '../../api/client';
import { formatDateTimeIST } from '../../utils/dateFormat';
import { INTIMATION_MODES } from './mlcConstants';

const statusPillStyles = {
  'Not Intimated': 'bg-gray-100 text-gray-700 border-gray-200',
  'Intimated': 'bg-amber-50 text-amber-800 border-amber-200',
  'Acknowledged': 'bg-emerald-50 text-emerald-700 border-emerald-200'
};

const MlcPoliceIntimationPanel = ({ mlcCase, canManagePolice, onSaved, onReload }) => {
  const police = mlcCase?.policeIntimation || {};
  const hasRecorded = Boolean(police.recordedAt);
  const intimationStatus = police.intimationStatus || (hasRecorded ? 'Intimated' : 'Not Intimated');

  // Initial intimation state
  const [policeStation, setPoliceStation] = useState('');
  const [intimationDateTime, setIntimationDateTime] = useState('');
  const [intimationMode, setIntimationMode] = useState('Written');
  const [ioName, setIoName] = useState('');
  const [ioBadgeNumber, setIoBadgeNumber] = useState('');
  const [gdOrFirNumber, setGdOrFirNumber] = useState('');
  const [acknowledgmentNumber, setAcknowledgmentNumber] = useState('');
  const [acknowledgmentReceivedAt, setAcknowledgmentReceivedAt] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [conflictError, setConflictError] = useState(false);

  useEffect(() => {
    const p = mlcCase?.policeIntimation || {};
    if (p.recordedAt) {
      setAcknowledgmentNumber(p.acknowledgmentNumber || '');
      setAcknowledgmentReceivedAt('');
      setGdOrFirNumber(p.gdOrFirNumber || '');
      setIoName(p.ioName || '');
      setIoBadgeNumber(p.ioBadgeNumber || '');
    } else {
      setPoliceStation('');
      setIntimationDateTime('');
      setIntimationMode('Written');
      setIoName('');
      setIoBadgeNumber('');
      setGdOrFirNumber('');
      setAcknowledgmentNumber('');
      setAcknowledgmentReceivedAt('');
    }
    setErrorMsg('');
    setConflictError(false);
  }, [mlcCase]);

  if (!canManagePolice) {
    return null;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setConflictError(false);

    const now = new Date();
    let payload = {};

    if (!hasRecorded) {
      if (!policeStation.trim()) {
        setErrorMsg('Police Station is required.');
        return;
      }
      if (!intimationDateTime) {
        setErrorMsg('Intimation Date & Time is required.');
        return;
      }
      const intDate = new Date(intimationDateTime);
      if (Number.isNaN(intDate.getTime())) {
        setErrorMsg('Invalid Intimation Date & Time.');
        return;
      }
      if (intDate > now) {
        setErrorMsg('Intimation Date & Time cannot be in the future.');
        return;
      }
      if (!INTIMATION_MODES.includes(intimationMode)) {
        setErrorMsg('Select a valid Intimation Mode.');
        return;
      }

      if (acknowledgmentReceivedAt) {
        const ackDate = new Date(acknowledgmentReceivedAt);
        if (Number.isNaN(ackDate.getTime())) {
          setErrorMsg('Invalid Acknowledgment Date & Time.');
          return;
        }
        if (ackDate < intDate) {
          setErrorMsg('Acknowledgment Date & Time cannot precede Intimation Date & Time.');
          return;
        }
        if (ackDate > now) {
          setErrorMsg('Acknowledgment Date & Time cannot be in the future.');
          return;
        }
      }

      payload = {
        policeStation: policeStation.trim(),
        intimationDateTime: intDate.toISOString(),
        intimationMode,
        ioName: ioName.trim() || undefined,
        ioBadgeNumber: ioBadgeNumber.trim() || undefined,
        gdOrFirNumber: gdOrFirNumber.trim() || undefined,
        acknowledgmentNumber: acknowledgmentNumber.trim() || undefined,
        acknowledgmentReceivedAt: acknowledgmentReceivedAt ? new Date(acknowledgmentReceivedAt).toISOString() : undefined
      };
    } else {
      if (acknowledgmentReceivedAt) {
        const ackDate = new Date(acknowledgmentReceivedAt);
        if (Number.isNaN(ackDate.getTime())) {
          setErrorMsg('Invalid Acknowledgment Date & Time.');
          return;
        }
        if (police.intimationDateTime && ackDate < new Date(police.intimationDateTime)) {
          setErrorMsg('Acknowledgment Date & Time cannot precede original Intimation Date & Time.');
          return;
        }
        if (ackDate > now) {
          setErrorMsg('Acknowledgment Date & Time cannot be in the future.');
          return;
        }
      }

      if (
        !acknowledgmentNumber.trim() &&
        !acknowledgmentReceivedAt &&
        !gdOrFirNumber.trim() &&
        !ioName.trim() &&
        !ioBadgeNumber.trim()
      ) {
        setErrorMsg('Provide acknowledgment number, acknowledgment date, or GD/FIR details to update.');
        return;
      }

      payload = {
        acknowledgmentNumber: acknowledgmentNumber.trim() || undefined,
        acknowledgmentReceivedAt: acknowledgmentReceivedAt ? new Date(acknowledgmentReceivedAt).toISOString() : undefined,
        gdOrFirNumber: gdOrFirNumber.trim() || undefined,
        ioName: ioName.trim() || undefined,
        ioBadgeNumber: ioBadgeNumber.trim() || undefined
      };
    }

    setSubmitting(true);
    try {
      const { data } = await client.patch(`/mlc/cases/${mlcCase._id}/police-intimation`, payload);
      toast.success(data?.message || 'Police intimation updated.');
      if (onSaved) await onSaved();
    } catch (err) {
      const status = err.response?.status;
      const msg = err.response?.data?.message || 'Failed to update police intimation.';
      setErrorMsg(msg);
      if (status === 409) setConflictError(true);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-2xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-gray-100">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-indigo-600" />
          <h2 className="text-sm font-black text-gray-900">Police Intimation &amp; Acknowledgement</h2>
        </div>

        <span
          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
            statusPillStyles[intimationStatus] || statusPillStyles['Not Intimated']
          }`}
        >
          {intimationStatus === 'Acknowledged' ? (
            <CheckCircle2 className="h-3 w-3" />
          ) : (
            <Clock className="h-3 w-3" />
          )}
          Police Status: {intimationStatus}
        </span>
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

      {hasRecorded && (
        <div className="p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-200 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <span className="text-gray-500 font-semibold">Police Station (Locked)</span>
            <div className="font-bold text-gray-900">{police.policeStation}</div>
          </div>
          <div>
            <span className="text-gray-500 font-semibold">Intimation Date &amp; Mode</span>
            <div className="font-semibold text-gray-800">
              {formatDateTimeIST(police.intimationDateTime)} ({police.intimationMode})
            </div>
          </div>
          <div>
            <span className="text-gray-500 font-semibold">Acknowledgment #</span>
            <div className="font-mono font-bold text-emerald-700">
              {police.acknowledgmentNumber || 'Pending'}
              {police.acknowledgmentReceivedAt ? ` (${formatDateTimeIST(police.acknowledgmentReceivedAt)})` : ''}
            </div>
          </div>
          <div>
            <span className="text-gray-500 font-semibold">Investigating Officer</span>
            <div className="font-semibold text-gray-800">
              {police.ioName || '—'} {police.ioBadgeNumber ? `(Badge: ${police.ioBadgeNumber})` : ''}
            </div>
          </div>
          <div>
            <span className="text-gray-500 font-semibold">GD / FIR Number</span>
            <div className="font-mono font-semibold text-gray-800">{police.gdOrFirNumber || '—'}</div>
          </div>
          <div>
            <span className="text-gray-500 font-semibold">Recorded At</span>
            <div className="text-gray-700">{formatDateTimeIST(police.recordedAt)}</div>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3 text-xs">
        {!hasRecorded ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block">
              <span className="text-gray-600 font-bold">Police Station *</span>
              <input
                type="text"
                placeholder="e.g. Sector 86 Police Station"
                value={policeStation}
                onChange={(e) => setPoliceStation(e.target.value)}
                className="mt-1 w-full h-9 px-2.5 rounded-xl border border-gray-200 focus:border-indigo-500 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-gray-600 font-bold">Intimation Date &amp; Time *</span>
              <input
                type="datetime-local"
                value={intimationDateTime}
                onChange={(e) => setIntimationDateTime(e.target.value)}
                className="mt-1 w-full h-9 px-2.5 rounded-xl border border-gray-200 focus:border-indigo-500 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-gray-600 font-bold">Intimation Mode *</span>
              <select
                value={intimationMode}
                onChange={(e) => setIntimationMode(e.target.value)}
                className="mt-1 w-full h-9 px-2.5 rounded-xl border border-gray-200 bg-white focus:border-indigo-500 focus:outline-none"
              >
                {INTIMATION_MODES.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </label>
          </div>
        ) : (
          <div className="text-[11px] font-bold text-gray-600">
            Update Police Acknowledgement / IO Details (Original intimation details remain preserved)
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <label className="block">
            <span className="text-gray-600 font-bold">IO Name</span>
            <input
              type="text"
              placeholder="Officer name"
              value={ioName}
              onChange={(e) => setIoName(e.target.value)}
              className="mt-1 w-full h-9 px-2.5 rounded-xl border border-gray-200 focus:border-indigo-500 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-gray-600 font-bold">IO Badge #</span>
            <input
              type="text"
              placeholder="Badge / Belt #"
              value={ioBadgeNumber}
              onChange={(e) => setIoBadgeNumber(e.target.value)}
              className="mt-1 w-full h-9 px-2.5 rounded-xl border border-gray-200 focus:border-indigo-500 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-gray-600 font-bold">GD / FIR #</span>
            <input
              type="text"
              placeholder="GD / DD / FIR No."
              value={gdOrFirNumber}
              onChange={(e) => setGdOrFirNumber(e.target.value)}
              className="mt-1 w-full h-9 px-2.5 rounded-xl border border-gray-200 focus:border-indigo-500 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-gray-600 font-bold">Acknowledgment #</span>
            <input
              type="text"
              placeholder="Police Ack #"
              value={acknowledgmentNumber}
              onChange={(e) => setAcknowledgmentNumber(e.target.value)}
              className="mt-1 w-full h-9 px-2.5 rounded-xl border border-gray-200 focus:border-indigo-500 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-gray-600 font-bold">Ack Received At</span>
            <input
              type="datetime-local"
              value={acknowledgmentReceivedAt}
              onChange={(e) => setAcknowledgmentReceivedAt(e.target.value)}
              className="mt-1 w-full h-9 px-2.5 rounded-xl border border-gray-200 focus:border-indigo-500 focus:outline-none"
            />
          </label>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold text-xs cursor-pointer"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            <span>
              {submitting
                ? 'Saving...'
                : hasRecorded
                  ? 'Update Police Acknowledgement'
                  : 'Record Police Intimation'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
};

export default MlcPoliceIntimationPanel;
