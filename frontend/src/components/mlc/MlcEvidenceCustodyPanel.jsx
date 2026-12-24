import { useEffect, useState, useCallback, useRef } from 'react';
import toast from 'react-hot-toast';
import {
  Paperclip,
  Upload,
  FileText,
  ExternalLink,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  Loader2,
  Clock,
  Plus
} from 'lucide-react';
import client from '../../api/client';
import { formatDateTimeIST } from '../../utils/dateFormat';
import {
  DOCUMENT_CATEGORIES,
  CUSTODY_EVENTS,
  ALLOWED_EVIDENCE_MIMES,
  MAX_EVIDENCE_BYTES
} from './mlcConstants';

const readFileAsDataUri = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });

const MlcEvidenceCustodyPanel = ({ mlcCase, userRole, canManageEvidence }) => {
  const [documents, setDocuments] = useState([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [docsError, setDocsError] = useState('');

  // Upload state
  const [category, setCategory] = useState(DOCUMENT_CATEGORIES[0]);
  const [title, setTitle] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const fileInputRef = useRef(null);
  const [remarks, setRemarks] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [ambiguousUploadWarning, setAmbiguousUploadWarning] = useState('');

  // Per-document custody form state
  const [custodyForms, setCustodyForms] = useState({});
  const [custodyBusyDoc, setCustodyBusyDoc] = useState('');
  const [custodyErrorByDoc, setCustodyErrorByDoc] = useState({});
  const [custodyAmbiguousByDoc, setCustodyAmbiguousByDoc] = useState({});

  const isAdmin = userRole === 'admin';
  const canArchive = isAdmin && !mlcCase?.isSigned && mlcCase?.status !== 'Closed';

  const fetchDocuments = useCallback(async () => {
    if (!canManageEvidence || !mlcCase?._id) return;
    setLoadingDocs(true);
    setDocsError('');
    try {
      const { data } = await client.get(`/mlc/cases/${mlcCase._id}/documents`);
      setDocuments(Array.isArray(data?.documents) ? data.documents : []);
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to load MLC evidence documents.';
      setDocsError(msg);
    } finally {
      setLoadingDocs(false);
    }
  }, [canManageEvidence, mlcCase?._id]);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  if (!canManageEvidence) {
    return null;
  }

  const handleFileChange = (e) => {
    setUploadError('');
    setAmbiguousUploadWarning('');
    const file = e.target.files?.[0];
    if (!file) {
      setSelectedFile(null);
      return;
    }

    // Validate MIME type and 5 MB limit BEFORE FileReader
    if (!ALLOWED_EVIDENCE_MIMES.includes(file.type)) {
      setUploadError('Unsupported file type. Only JPEG, PNG, and PDF files are allowed.');
      setSelectedFile(null);
      e.target.value = '';
      return;
    }

    if (file.size > MAX_EVIDENCE_BYTES) {
      setUploadError('File exceeds the 5 MB maximum upload limit.');
      setSelectedFile(null);
      e.target.value = '';
      return;
    }

    setSelectedFile(file);
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    setUploadError('');
    setAmbiguousUploadWarning('');

    if (!title.trim()) {
      setUploadError('Document title is required.');
      return;
    }
    if (!selectedFile) {
      setUploadError('Select a valid JPEG, PNG, or PDF file (max 5 MB).');
      return;
    }

    // Re-verify before FileReader
    if (!ALLOWED_EVIDENCE_MIMES.includes(selectedFile.type) || selectedFile.size > MAX_EVIDENCE_BYTES) {
      setUploadError('Invalid file type or size exceeds 5 MB.');
      return;
    }

    setUploading(true);
    try {
      const fileData = await readFileAsDataUri(selectedFile);
      const { data } = await client.post(`/mlc/cases/${mlcCase._id}/documents`, {
        category,
        title: title.trim(),
        originalFileName: selectedFile.name,
        mimeType: selectedFile.type,
        fileData,
        remarks: remarks.trim() || undefined
      });
      toast.success(data?.message || 'Evidence document uploaded.');
      setTitle('');
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      setRemarks('');
      setUploadError('');
      setAmbiguousUploadWarning('');
      await fetchDocuments();
    } catch (err) {
      const status = err.response?.status;
      const msg = err.response?.data?.message || 'Failed to upload evidence document.';
      if (status === 500) {
        setAmbiguousUploadWarning(
          'Server returned 500. The document may already have been persisted before audit logging failed. Click "Refresh Documents" to verify before retrying—do not blindly re-upload.'
        );
      } else {
        setUploadError(msg);
      }
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  const handlePreviewDocument = async (doc) => {
    try {
      const response = await client.get(`/mlc/cases/${mlcCase._id}/documents/${doc._id}/preview`, {
        responseType: 'blob'
      });
      const blob = new Blob([response.data], { type: doc.mimeType || 'application/pdf' });
      const blobUrl = URL.createObjectURL(blob);
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to open document preview.');
    }
  };

  const getCustodyForm = (docId) =>
    custodyForms[docId] || { eventType: 'SEALED', recipient: '', remarks: '', reason: '' };

  const updateCustodyForm = (docId, field, value) => {
    setCustodyForms((prev) => ({
      ...prev,
      [docId]: { ...getCustodyForm(docId), [field]: value }
    }));
  };

  const handleCustodySubmit = async (e, docId) => {
    e.preventDefault();
    const form = getCustodyForm(docId);

    setCustodyErrorByDoc((prev) => ({ ...prev, [docId]: '' }));
    setCustodyAmbiguousByDoc((prev) => ({ ...prev, [docId]: '' }));

    if (!CUSTODY_EVENTS.includes(form.eventType)) {
      setCustodyErrorByDoc((prev) => ({ ...prev, [docId]: 'Invalid custody event type.' }));
      return;
    }

    if (['TRANSFERRED_TO_IO', 'LAB_SUBMITTED'].includes(form.eventType) && !form.recipient.trim()) {
      setCustodyErrorByDoc((prev) => ({
        ...prev,
        [docId]: `Recipient details are required for ${form.eventType}.`
      }));
      return;
    }

    if (form.eventType === 'ARCHIVED') {
      if (!canArchive) {
        setCustodyErrorByDoc((prev) => ({
          ...prev,
          [docId]: 'Only admin can archive evidence before MLR sign-off or case closure.'
        }));
        return;
      }
      if (!form.reason.trim()) {
        setCustodyErrorByDoc((prev) => ({
          ...prev,
          [docId]: 'Mandatory archive reason is required.'
        }));
        return;
      }
    }

    setCustodyBusyDoc(docId);
    try {
      const { data } = await client.post(`/mlc/cases/${mlcCase._id}/documents/${docId}/custody`, {
        eventType: form.eventType,
        recipient: form.recipient.trim() || undefined,
        remarks: form.remarks.trim() || undefined,
        reason: form.eventType === 'ARCHIVED' ? form.reason.trim() : undefined
      });
      toast.success(data?.message || 'Custody event recorded.');
      setCustodyForms((prev) => ({
        ...prev,
        [docId]: { eventType: 'SEALED', recipient: '', remarks: '', reason: '' }
      }));
      await fetchDocuments();
    } catch (err) {
      const status = err.response?.status;
      const msg = err.response?.data?.message || 'Failed to record custody event.';
      if (status === 409) {
        setCustodyErrorByDoc((prev) => ({
          ...prev,
          [docId]: `${msg} Click "Refresh Documents" below before retrying.`
        }));
      } else if (status === 500) {
        setCustodyAmbiguousByDoc((prev) => ({
          ...prev,
          [docId]:
            'Server returned 500. This custody event may already have been appended before audit logging failed. Refresh Documents and verify the timeline before retrying.'
        }));
      } else {
        setCustodyErrorByDoc((prev) => ({ ...prev, [docId]: msg }));
      }
      toast.error(msg);
    } finally {
      setCustodyBusyDoc('');
    }
  };

  const availableCustodyEvents = CUSTODY_EVENTS.filter((ev) => ev !== 'ARCHIVED' || canArchive);

  return (
    <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-2xs space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-gray-100">
        <div className="flex items-center gap-2">
          <Paperclip className="h-4 w-4 text-orange-600" />
          <h2 className="text-sm font-black text-gray-900">
            Evidence Documents &amp; Chain of Custody ({documents.length})
          </h2>
        </div>

        <button
          type="button"
          onClick={fetchDocuments}
          disabled={loadingDocs}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-700 font-bold text-xs cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loadingDocs ? 'animate-spin' : ''}`} />
          <span>Refresh Documents</span>
        </button>
      </div>

      {/* Evidence Upload Form */}
      <form onSubmit={handleUploadSubmit} className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-3 text-xs">
        <div className="font-black text-gray-900 flex items-center gap-1.5">
          <Upload className="h-3.5 w-3.5 text-orange-600" />
          <span>Upload Evidence Document (JPEG, PNG, PDF • Max 5 MB)</span>
        </div>

        {uploadError && (
          <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{uploadError}</span>
          </div>
        )}

        {ambiguousUploadWarning && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
              <span>{ambiguousUploadWarning}</span>
            </div>
            <button
              type="button"
              onClick={fetchDocuments}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-amber-600 text-white font-bold text-[11px] shrink-0 cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" /> Refresh
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="block">
            <span className="text-gray-600 font-bold">Category *</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1 w-full h-9 px-2.5 rounded-lg border border-gray-200 bg-white"
            >
              {DOCUMENT_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-gray-600 font-bold">Document Title *</span>
            <input
              type="text"
              placeholder="e.g. Forearm Wound Photo"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full h-9 px-2.5 rounded-lg border border-gray-200 bg-white"
            />
          </label>
          <label className="block">
            <span className="text-gray-600 font-bold">File (JPEG/PNG/PDF, max 5 MB) *</span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,application/pdf"
              onChange={handleFileChange}
              className="mt-1 w-full text-[11px] file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-orange-50 file:text-orange-700 file:font-bold"
            />
          </label>
          <label className="block">
            <span className="text-gray-600 font-bold">Remarks (Optional)</span>
            <input
              type="text"
              placeholder="Collection / sealing remarks"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              className="mt-1 w-full h-9 px-2.5 rounded-lg border border-gray-200 bg-white"
            />
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={uploading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white font-bold text-xs cursor-pointer"
          >
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            <span>{uploading ? 'Uploading Evidence...' : 'Upload Evidence'}</span>
          </button>
        </div>
      </form>

      {/* Documents & Chain of Custody List */}
      {docsError && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{docsError}</div>
      )}

      {loadingDocs && documents.length === 0 ? (
        <div className="py-6 flex items-center justify-center gap-2 text-xs text-gray-500">
          <Loader2 className="h-4 w-4 animate-spin text-orange-600" />
          <span>Loading evidence documents...</span>
        </div>
      ) : documents.length === 0 ? (
        <p className="text-xs text-gray-500 italic">No evidence documents uploaded for this MLC case yet.</p>
      ) : (
        <div className="space-y-4">
          {documents.map((doc) => {
            const cForm = getCustodyForm(doc._id);
            const cErr = custodyErrorByDoc[doc._id];
            const cAmb = custodyAmbiguousByDoc[doc._id];
            const isImage = doc.mimeType?.startsWith('image/');
            const custodyLog = Array.isArray(doc.custodyLog) ? doc.custodyLog : [];

            return (
              <div key={doc._id} className="p-4 rounded-xl border border-gray-200 space-y-3 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <FileText className="h-4 w-4 text-orange-600 shrink-0" />
                      <span className="font-black text-gray-900 text-sm">{doc.title}</span>
                      <span className="px-2 py-0.5 rounded bg-orange-50 text-orange-800 border border-orange-200 text-[10px] font-bold">
                        {doc.category}
                      </span>
                      {doc.isArchived && (
                        <span className="px-2 py-0.5 rounded bg-gray-200 text-gray-700 text-[10px] font-black">
                          ARCHIVED
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-gray-500 flex flex-wrap gap-x-3 gap-y-0.5">
                      <span>File: {doc.originalFileName}</span>
                      <span>Uploaded: {formatDateTimeIST(doc.uploadedAt || doc.createdAt)}</span>
                      {doc.sha256Checksum && (
                        <span className="font-mono">SHA-256: {doc.sha256Checksum.slice(0, 16)}…</span>
                      )}
                    </div>
                  </div>

                  {doc.secureUrl && (
                    <button
                      type="button"
                      onClick={() => handlePreviewDocument(doc)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold text-[11px] cursor-pointer"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>{isImage ? 'Preview Image' : 'Open PDF'}</span>
                    </button>
                  )}
                </div>

                {/* Chronological Chain of Custody Timeline */}
                <div className="p-3 rounded-xl bg-gray-50 border border-gray-100 space-y-2">
                  <div className="font-bold text-gray-700 flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Chain of Custody Timeline ({custodyLog.length})</span>
                  </div>
                  <div className="space-y-1.5">
                    {custodyLog.map((entry, idx) => (
                      <div key={entry._id || idx} className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg bg-white border border-gray-100 text-[11px]">
                        <div className="space-x-2">
                          <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-black text-[10px]">
                            {entry.event || entry.eventType}
                          </span>
                          {entry.recipient && (
                            <span className="font-bold text-gray-800">Recipient: {entry.recipient}</span>
                          )}
                          {entry.remarks && <span className="text-gray-600">— {entry.remarks}</span>}
                        </div>
                        <div className="text-gray-500 flex items-center gap-1.5">
                          <span>{entry.actorName} ({entry.actorRole})</span>
                          <span>•</span>
                          <Clock className="h-3 w-3" />
                          <span>{formatDateTimeIST(entry.timestamp)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Append Custody Event Form */}
                <form onSubmit={(e) => handleCustodySubmit(e, doc._id)} className="pt-2 border-t border-gray-100 space-y-2">
                  {cErr && (
                    <div className="p-2 rounded-lg bg-red-50 border border-red-200 text-red-700 text-[11px]">
                      {cErr}
                    </div>
                  )}
                  {cAmb && (
                    <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-[11px] flex items-center justify-between gap-2">
                      <span>{cAmb}</span>
                      <button
                        type="button"
                        onClick={fetchDocuments}
                        className="px-2.5 py-1 rounded bg-amber-600 text-white font-bold shrink-0 cursor-pointer"
                      >
                        Refresh
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <select
                      value={cForm.eventType}
                      onChange={(e) => updateCustodyForm(doc._id, 'eventType', e.target.value)}
                      className="sm:col-span-3 h-8 px-2 rounded-lg border border-gray-200 bg-white text-[11px]"
                    >
                      {availableCustodyEvents.map((ev) => (
                        <option key={ev} value={ev}>{ev}</option>
                      ))}
                    </select>

                    {['TRANSFERRED_TO_IO', 'LAB_SUBMITTED'].includes(cForm.eventType) && (
                      <input
                        type="text"
                        placeholder="Recipient (Name / Badge / Lab) *"
                        value={cForm.recipient}
                        onChange={(e) => updateCustodyForm(doc._id, 'recipient', e.target.value)}
                        className="sm:col-span-3 h-8 px-2 rounded-lg border border-gray-200 bg-white text-[11px]"
                      />
                    )}

                    {cForm.eventType === 'ARCHIVED' ? (
                      <input
                        type="text"
                        placeholder="Mandatory archive reason *"
                        value={cForm.reason}
                        onChange={(e) => updateCustodyForm(doc._id, 'reason', e.target.value)}
                        className="sm:col-span-6 h-8 px-2 rounded-lg border border-gray-200 bg-white text-[11px]"
                      />
                    ) : (
                      <input
                        type="text"
                        placeholder="Custody remarks (optional)"
                        value={cForm.remarks}
                        onChange={(e) => updateCustodyForm(doc._id, 'remarks', e.target.value)}
                        className={`${
                          ['TRANSFERRED_TO_IO', 'LAB_SUBMITTED'].includes(cForm.eventType) ? 'sm:col-span-4' : 'sm:col-span-7'
                        } h-8 px-2 rounded-lg border border-gray-200 bg-white text-[11px]`}
                      />
                    )}

                    <button
                      type="submit"
                      disabled={custodyBusyDoc === doc._id}
                      className="sm:col-span-2 inline-flex items-center justify-center gap-1 h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-[11px] cursor-pointer"
                    >
                      {custodyBusyDoc === doc._id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" />
                      )}
                      <span>Log Custody</span>
                    </button>
                  </div>
                </form>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default MlcEvidenceCustodyPanel;
