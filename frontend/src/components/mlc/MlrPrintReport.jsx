import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { Printer, Download, X, Loader2, Lock, AlertTriangle } from 'lucide-react';
import client from '../../api/client';
import { formatDate, formatDateTimeIST } from '../../utils/dateFormat';
import { formatUhid } from '../../utils/uhid';
import { openPdfPrintWindow, sanitizeClonedDocumentForPdf } from '../../utils/pdfUtils';

const NOT_RECORDED = 'Not Recorded';

const valOrNotRecorded = (v) => {
  if (v === null || v === undefined || v === '') return NOT_RECORDED;
  return String(v);
};

const formatBool = (v) => (v === true ? 'Yes' : v === false ? 'No' : NOT_RECORDED);

const formatAddendumValue = (val) => {
  if (val === null || val === undefined || val === '') return NOT_RECORDED;
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (Array.isArray(val)) return val.join(', ') || NOT_RECORDED;
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
};

const calcAge = (dob) => {
  if (!dob) return null;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  const diff = Date.now() - d.getTime();
  return Math.abs(new Date(diff).getUTCFullYear() - 1970);
};

const convertImgToBase64 = (url) =>
  new Promise((resolve) => {
    if (!url) return resolve('');
    if (url.startsWith('data:image/')) return resolve(url);
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(url);
      }
    };
    img.onerror = () => resolve(url);
    img.src = url;
  });

const resolveCustomPdfOrImageUrl = (url, fileType) => {
  if (!url) return '';
  if (fileType === 'pdf' && url.includes('/upload/') && /\.pdf(\?.*)?$/i.test(url)) {
    return url.replace(/\.pdf(\?.*)?$/i, '.png$1').replace('/upload/', '/upload/pg_1,f_png,q_auto/');
  }
  return url;
};

const formatPhoneList = (hospital) => {
  if (!hospital) return NOT_RECORDED;
  if (Array.isArray(hospital.phoneNumbers) && hospital.phoneNumbers.length > 0) {
    const valid = hospital.phoneNumbers.filter((p) => p && p.number && String(p.number).trim());
    if (valid.length > 0) {
      return valid.map((p) => (p.name ? `${p.name}: ${p.number}` : p.number)).join(' | ');
    }
  }
  if (Array.isArray(hospital.mobileNumbers) && hospital.mobileNumbers.length > 0) {
    const valid = hospital.mobileNumbers.filter((n) => n && String(n).trim());
    if (valid.length > 0) return valid.join(' | ');
  }
  return hospital.alternateMobileNumber || NOT_RECORDED;
};

const MlrPrintReport = ({ mlcCase, onClose }) => {
  const reportRef = useRef(null);
  const [hospital, setHospital] = useState(null);
  const [resolvedLogo, setResolvedLogo] = useState('');
  const [resolvedLetterhead, setResolvedLetterhead] = useState('');
  const [resolvedCustomLh, setResolvedCustomLh] = useState('');
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState('');

  useEffect(() => {
    let isMounted = true;
    const loadSettings = async () => {
      setLoadingSettings(true);
      try {
        const res = await client.get('/admin/hospital-settings');
        const data = res.data?.exists && res.data?.data ? res.data.data : null;
        if (data && isMounted) {
          setHospital(data);
          if (data.logoUrl) {
            const b64Logo = await convertImgToBase64(data.logoUrl);
            if (isMounted) setResolvedLogo(b64Logo || data.logoUrl);
          }
          if (data.letterheadImageUrl) {
            const b64Photo = await convertImgToBase64(data.letterheadImageUrl);
            if (isMounted) setResolvedLetterhead(b64Photo || data.letterheadImageUrl);
          }
          if (data.customLetterheadUrl) {
            const renderableCustom = resolveCustomPdfOrImageUrl(
              data.customLetterheadUrl,
              data.customLetterheadFileType
            );
            const b64Custom = await convertImgToBase64(renderableCustom);
            if (isMounted) setResolvedCustomLh(b64Custom || renderableCustom);
          }
        }
      } catch {
        // Fallback cleanly to basic header if settings cannot load
      } finally {
        if (isMounted) setLoadingSettings(false);
      }
    };
    loadSettings();
    return () => {
      isMounted = false;
    };
  }, []);

  // Report MUST come from immutable signedSnapshot
  const snapshot = mlcCase?.signedSnapshot;
  if (!mlcCase?.isSigned || !snapshot) {
    return null;
  }

  // Populated patient/encounter references for display only (never mutate signedSnapshot)
  const pat = mlcCase.patientId && typeof mlcCase.patientId === 'object' ? mlcCase.patientId : {};
  const adm = mlcCase.admissionId && typeof mlcCase.admissionId === 'object' ? mlcCase.admissionId : null;
  const vis = mlcCase.visitId && typeof mlcCase.visitId === 'object' ? mlcCase.visitId : null;

  const exam = snapshot.examination || {};
  const vitals = exam.vitalsAtArrival || {};
  const injuries = Array.isArray(snapshot.injuries) ? snapshot.injuries : [];
  const samples = Array.isArray(exam.samplesPreserved) ? exam.samplesPreserved : [];
  const idMarks = Array.isArray(snapshot.identificationMarks) ? snapshot.identificationMarks : [];
  const amendments = Array.isArray(mlcCase.amendments) ? mlcCase.amendments : [];

  const isCustomLetterhead = hospital?.letterheadType === 'custom' && Boolean(resolvedCustomLh);
  const isPhotoLetterhead =
    !isCustomLetterhead &&
    (hospital?.letterheadType === 'photo' || hospital?.useSystemLetterhead === false) &&
    Boolean(resolvedLetterhead);

  const customHeaderMm = Number(hospital?.customLetterheadHeaderHeight ?? 45);
  const customFooterMm = Number(hospital?.customLetterheadFooterHeight ?? 30);
  const customLeftMm = Number(hospital?.customLetterheadLeftMargin ?? 12);
  const customRightMm = Number(hospital?.customLetterheadRightMargin ?? 12);

  const sanitizedMlcNo = String(snapshot.mlcNumber || mlcCase.mlcNumber || 'Report').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const pdfFileName = `MLR_${sanitizedMlcNo}.pdf`;

  const buildMultiPagePdf = async () => {
    const element = reportRef.current;
    if (!element) throw new Error('Report container not ready.');

    const canvas = await html2canvas(element, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      logging: false,
      onclone: (clonedDoc) => sanitizeClonedDocumentForPdf(clonedDoc)
    });

    const pdf = new jsPDF('p', 'mm', 'a4');
    const pageWidthMm = 210;
    const pageHeightMm = 297;

    const topMarginMm = isCustomLetterhead ? customHeaderMm : 10;
    const bottomMarginMm = isCustomLetterhead ? customFooterMm : 10;
    const leftMarginMm = isCustomLetterhead ? customLeftMm : 8;
    const rightMarginMm = isCustomLetterhead ? customRightMm : 8;

    const printableWidthMm = pageWidthMm - leftMarginMm - rightMarginMm;
    const printableHeightMm = pageHeightMm - topMarginMm - bottomMarginMm;

    const pxPerMm = canvas.width / printableWidthMm;
    const sliceHeightPx = Math.max(100, Math.floor(printableHeightMm * pxPerMm));

    let yOffsetPx = 0;
    let pageIndex = 0;

    while (yOffsetPx < canvas.height) {
      if (pageIndex > 0) pdf.addPage();

      if (isCustomLetterhead && resolvedCustomLh && resolvedCustomLh.startsWith('data:image/')) {
        pdf.addImage(resolvedCustomLh, 'PNG', 0, 0, pageWidthMm, pageHeightMm);
      }

      const currentSlicePx = Math.min(sliceHeightPx, canvas.height - yOffsetPx);
      const pageCanvas = document.createElement('canvas');
      pageCanvas.width = canvas.width;
      pageCanvas.height = currentSlicePx;
      const ctx = pageCanvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
      ctx.drawImage(canvas, 0, yOffsetPx, canvas.width, currentSlicePx, 0, 0, canvas.width, currentSlicePx);

      const imgData = pageCanvas.toDataURL('image/png');
      const sliceHeightMm = currentSlicePx / pxPerMm;
      pdf.addImage(imgData, 'PNG', leftMarginMm, topMarginMm, printableWidthMm, sliceHeightMm);

      yOffsetPx += currentSlicePx;
      pageIndex += 1;
    }

    return pdf;
  };

  const handlePrint = async () => {
    if (generating) return;
    setGenerating(true);
    setGenError('');
    try {
      const pdf = await buildMultiPagePdf();
      openPdfPrintWindow(pdf, `MLR_${sanitizedMlcNo}`);
    } catch (err) {
      const msg = err?.message || 'Failed to generate MLR for printing.';
      setGenError(msg);
      toast.error(msg);
    } finally {
      setGenerating(false);
    }
  };

  const handleDownload = async () => {
    if (generating) return;
    setGenerating(true);
    setGenError('');
    try {
      const pdf = await buildMultiPagePdf();
      pdf.save(pdfFileName);
      toast.success(`Downloaded ${pdfFileName}`);
    } catch (err) {
      const msg = err?.message || 'Failed to download MLR PDF.';
      setGenError(msg);
      toast.error(msg);
    } finally {
      setGenerating(false);
    }
  };

  const age = calcAge(pat.dob);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="bg-gray-100 rounded-2xl max-w-5xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Modal Toolbar */}
        <div className="bg-white px-5 py-3.5 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-blue-700" />
            <div>
              <h2 className="text-sm font-black text-gray-900">
                Medico-Legal Report (MLR) Preview — {snapshot.mlcNumber}
              </h2>
              <p className="text-[11px] text-gray-500">
                Generated strictly from immutable signed snapshot ({pdfFileName})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              disabled={generating || loadingSettings}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-xs cursor-pointer"
            >
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
              <span>Print MLR</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={generating || loadingSettings}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-xs cursor-pointer"
            >
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl border border-gray-200 hover:bg-gray-100 text-gray-600 cursor-pointer"
              title="Close Preview"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {genError && (
          <div className="mx-5 mt-3 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
            <span>{genError}</span>
          </div>
        )}

        {/* Scrollable A4 Preview Canvas */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div
            className="mx-auto bg-white shadow-md relative"
            style={{
              width: '210mm',
              minHeight: '297mm',
              paddingTop: isCustomLetterhead ? `${customHeaderMm}mm` : '8mm',
              paddingBottom: isCustomLetterhead ? `${customFooterMm}mm` : '8mm',
              paddingLeft: isCustomLetterhead ? `${customLeftMm}mm` : '8mm',
              paddingRight: isCustomLetterhead ? `${customRightMm}mm` : '8mm',
              boxSizing: 'border-box'
            }}
          >
            {isCustomLetterhead && (
              <img
                src={resolvedCustomLh}
                crossOrigin="anonymous"
                alt="Custom Hospital Letterhead"
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'fill',
                  pointerEvents: 'none',
                  zIndex: 0
                }}
              />
            )}

            {/* Printable Report Body (captured by html2canvas) */}
            <div
              ref={reportRef}
              style={{
                position: 'relative',
                zIndex: 1,
                color: '#111827',
                fontFamily: 'Arial, Helvetica, sans-serif',
                fontSize: '11px',
                lineHeight: '1.45',
                backgroundColor: isCustomLetterhead ? 'transparent' : '#ffffff'
              }}
            >
              {/* System or Photo Letterhead Header */}
              {!isCustomLetterhead && isPhotoLetterhead && (
                <div style={{ marginBottom: '10px', height: `${hospital?.letterheadHeaderHeight || 4.6}cm`, overflow: 'hidden' }}>
                  <img
                    src={resolvedLetterhead}
                    crossOrigin="anonymous"
                    alt="Hospital Letterhead"
                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                  />
                </div>
              )}

              {!isCustomLetterhead && !isPhotoLetterhead && (
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    borderBottom: '2px solid #111827',
                    paddingBottom: '8px',
                    marginBottom: '10px'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    {resolvedLogo && (
                      <img
                        src={resolvedLogo}
                        crossOrigin="anonymous"
                        alt="Hospital Logo"
                        style={{ height: '48px', width: '48px', objectFit: 'contain' }}
                      />
                    )}
                    <div>
                      <div style={{ fontSize: '16px', fontWeight: 'bold', textTransform: 'uppercase' }}>
                        {hospital?.hospitalName || 'Hospital'}
                      </div>
                      {hospital?.hospitalHeading && (
                        <div style={{ fontSize: '10px', color: '#4b5563' }}>{hospital.hospitalHeading}</div>
                      )}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', fontSize: '10px', color: '#374151', maxWidth: '55%' }}>
                    <div>{hospital?.address || ''}</div>
                    <div>Phone: {formatPhoneList(hospital)}</div>
                    {hospital?.emailAddress && <div>Email: {hospital.emailAddress}</div>}
                    {hospital?.website && <div>Web: {hospital.website}</div>}
                  </div>
                </div>
              )}

              {/* B. Report Heading */}
              <div
                style={{
                  textAlign: 'center',
                  borderTop: '1px solid #d1d5db',
                  borderBottom: '1px solid #d1d5db',
                  padding: '6px 0',
                  marginBottom: '10px'
                }}
              >
                <div style={{ fontSize: '14px', fontWeight: 'bold', letterSpacing: '0.06em' }}>
                  MEDICO-LEGAL REPORT (MLR)
                </div>
                <div style={{ fontSize: '10px', color: '#374151', marginTop: '2px' }}>
                  <strong>MLC Number:</strong> {snapshot.mlcNumber} &nbsp;|&nbsp;{' '}
                  <strong>MLC Date/Time:</strong> {formatDateTimeIST(snapshot.mlcDateTime)} &nbsp;|&nbsp;{' '}
                  <strong>Status:</strong> SIGNED &amp; LOCKED
                </div>
              </div>

              {/* C. Patient & Encounter Details */}
              <div style={{ border: '1px solid #d1d5db', padding: '8px', marginBottom: '10px' }}>
                <div style={{ fontWeight: 'bold', textDecoration: 'underline', marginBottom: '4px' }}>
                  1. Patient &amp; Encounter Details
                </div>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10.5px' }}>
                  <tbody>
                    <tr>
                      <td style={{ padding: '2px 4px', width: '50%' }}>
                        <strong>Patient Name:</strong> {pat.patientName || (snapshot.isUnknownPatient ? 'Unknown' : NOT_RECORDED)}
                      </td>
                      <td style={{ padding: '2px 4px', width: '50%' }}>
                        <strong>UHID:</strong> {pat.uhid ? formatUhid(pat.uhid) : NOT_RECORDED}
                      </td>
                    </tr>
                    <tr>
                      <td style={{ padding: '2px 4px' }}>
                        <strong>Gender:</strong> {pat.gender || NOT_RECORDED}
                      </td>
                      <td style={{ padding: '2px 4px' }}>
                        <strong>DOB / Age:</strong>{' '}
                        {pat.dob ? `${formatDate(pat.dob)}${age !== null ? ` (${age} yrs)` : ''}` : NOT_RECORDED}
                      </td>
                    </tr>
                    <tr>
                      <td style={{ padding: '2px 4px' }}>
                        <strong>IPD Admission #:</strong> {adm?.ipdNumber || NOT_RECORDED}
                      </td>
                      <td style={{ padding: '2px 4px' }}>
                        <strong>Visit / Reg #:</strong> {vis?.registrationNumber || NOT_RECORDED}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* D. Incident & Informant Details (from signedSnapshot) */}
              <div style={{ border: '1px solid #d1d5db', padding: '8px', marginBottom: '10px' }}>
                <div style={{ fontWeight: 'bold', textDecoration: 'underline', marginBottom: '4px' }}>
                  2. Incident &amp; Informant Details
                </div>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10.5px' }}>
                  <tbody>
                    <tr>
                      <td style={{ padding: '2px 4px', width: '50%' }}>
                        <strong>Incident Type:</strong> {valOrNotRecorded(snapshot.incidentType)}
                      </td>
                      <td style={{ padding: '2px 4px', width: '50%' }}>
                        <strong>Incident Date/Time:</strong>{' '}
                        {snapshot.incidentDateTime ? formatDateTimeIST(snapshot.incidentDateTime) : NOT_RECORDED}
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={2} style={{ padding: '2px 4px' }}>
                        <strong>Incident Place:</strong> {valOrNotRecorded(snapshot.incidentPlace)}
                      </td>
                    </tr>
                    <tr>
                      <td style={{ padding: '2px 4px' }}>
                        <strong>Unknown Patient:</strong> {formatBool(snapshot.isUnknownPatient)}
                      </td>
                      <td style={{ padding: '2px 4px' }}>
                        <strong>Brought Dead:</strong> {formatBool(snapshot.isBroughtDead)}
                      </td>
                    </tr>
                    <tr>
                      <td style={{ padding: '2px 4px' }}>
                        <strong>Brought By:</strong> {valOrNotRecorded(snapshot.broughtByName)} (
                        {valOrNotRecorded(snapshot.broughtByRelation)})
                      </td>
                      <td style={{ padding: '2px 4px' }}>
                        <strong>Brought By Mobile:</strong> {valOrNotRecorded(snapshot.broughtByMobile)}
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={2} style={{ padding: '2px 4px' }}>
                        <strong>Brought By Address:</strong> {valOrNotRecorded(snapshot.broughtByAddress)}
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={2} style={{ padding: '2px 4px' }}>
                        <strong>Identification Marks:</strong> {idMarks.length > 0 ? idMarks.join('; ') : NOT_RECORDED}
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={2} style={{ padding: '2px 4px' }}>
                        <strong>Brief History:</strong> {valOrNotRecorded(snapshot.briefHistory)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* E. Clinical Examination (from signedSnapshot.examination) */}
              <div style={{ border: '1px solid #d1d5db', padding: '8px', marginBottom: '10px' }}>
                <div style={{ fontWeight: 'bold', textDecoration: 'underline', marginBottom: '4px' }}>
                  3. Clinical Examination
                </div>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10.5px' }}>
                  <tbody>
                    <tr>
                      <td style={{ padding: '2px 4px', width: '50%' }}>
                        <strong>Examined At:</strong>{' '}
                        {exam.examinedAt ? formatDateTimeIST(exam.examinedAt) : NOT_RECORDED}
                      </td>
                      <td style={{ padding: '2px 4px', width: '50%' }}>
                        <strong>Provisional Opinion:</strong> {valOrNotRecorded(exam.provisionalOpinion)}
                      </td>
                    </tr>
                    <tr>
                      <td style={{ padding: '2px 4px' }}>
                        <strong>Consciousness Level:</strong> {valOrNotRecorded(exam.consciousnessLevel)}
                      </td>
                      <td style={{ padding: '2px 4px' }}>
                        <strong>GCS Score:</strong> {valOrNotRecorded(exam.gcsScore)}
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={2} style={{ padding: '2px 4px' }}>
                        <strong>Arrival Vitals:</strong>{' '}
                        Pulse: {valOrNotRecorded(vitals.pulseRate)} | BP: {valOrNotRecorded(vitals.bloodPressure)} |
                        Temp: {valOrNotRecorded(vitals.temperature)} | RR: {valOrNotRecorded(vitals.respiratoryRate)} |
                        SpO2: {valOrNotRecorded(vitals.spo2)}
                      </td>
                    </tr>
                    <tr>
                      <td style={{ padding: '2px 4px' }}>
                        <strong>Pupils:</strong> {valOrNotRecorded(exam.pupils)}
                      </td>
                      <td style={{ padding: '2px 4px' }}>
                        <strong>Intoxication / Alcohol Smell:</strong> {formatBool(exam.intoxicationSigns)} /{' '}
                        {formatBool(exam.smellOfAlcohol)}
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={2} style={{ padding: '2px 4px' }}>
                        <strong>Clothing Condition:</strong> {valOrNotRecorded(exam.clothingCondition)}
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={2} style={{ padding: '2px 4px' }}>
                        <strong>Clinical Notes:</strong> {valOrNotRecorded(exam.clinicalNotes)}
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={2} style={{ padding: '2px 4px' }}>
                        <strong>Samples Preserved:</strong>{' '}
                        {samples.length > 0
                          ? samples
                              .map(
                                (s) =>
                                  `${s.sampleType} (${s.sealed ? 'Sealed' : 'Unsealed'}${
                                    s.handedOverTo ? `, Handed to: ${s.handedOverTo}` : ''
                                  })`
                              )
                              .join('; ')
                          : NOT_RECORDED}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* F. Injury Details (from signedSnapshot.injuries / noInjuryIdentified) */}
              <div style={{ border: '1px solid #d1d5db', padding: '8px', marginBottom: '10px' }}>
                <div style={{ fontWeight: 'bold', textDecoration: 'underline', marginBottom: '4px' }}>
                  4. Injury Documentation
                </div>
                {snapshot.noInjuryIdentified === true ? (
                  <div
                    style={{
                      padding: '8px',
                      border: '1px solid #059669',
                      backgroundColor: '#ecfdf5',
                      fontWeight: 'bold',
                      color: '#065f46'
                    }}
                  >
                    NO INJURY IDENTIFIED — Explicitly declared by the examining doctor upon clinical examination.
                  </div>
                ) : injuries.length === 0 ? (
                  <div>{NOT_RECORDED}</div>
                ) : (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10px' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#f3f4f6' }}>
                        <th style={{ border: '1px solid #d1d5db', padding: '4px', textAlign: 'left' }}>#</th>
                        <th style={{ border: '1px solid #d1d5db', padding: '4px', textAlign: 'left' }}>Type</th>
                        <th style={{ border: '1px solid #d1d5db', padding: '4px', textAlign: 'left' }}>Anatomical Site</th>
                        <th style={{ border: '1px solid #d1d5db', padding: '4px', textAlign: 'left' }}>Dimensions</th>
                        <th style={{ border: '1px solid #d1d5db', padding: '4px', textAlign: 'left' }}>Nature</th>
                        <th style={{ border: '1px solid #d1d5db', padding: '4px', textAlign: 'left' }}>Weapon / Object</th>
                        <th style={{ border: '1px solid #d1d5db', padding: '4px', textAlign: 'left' }}>Age</th>
                        <th style={{ border: '1px solid #d1d5db', padding: '4px', textAlign: 'left' }}>Remarks</th>
                      </tr>
                    </thead>
                    <tbody>
                      {injuries.map((inj, idx) => (
                        <tr key={inj._id || idx}>
                          <td style={{ border: '1px solid #d1d5db', padding: '4px' }}>{inj.srNo || idx + 1}</td>
                          <td style={{ border: '1px solid #d1d5db', padding: '4px' }}>{valOrNotRecorded(inj.injuryType)}</td>
                          <td style={{ border: '1px solid #d1d5db', padding: '4px' }}>{valOrNotRecorded(inj.anatomicalSite)}</td>
                          <td style={{ border: '1px solid #d1d5db', padding: '4px' }}>{valOrNotRecorded(inj.dimensions)}</td>
                          <td style={{ border: '1px solid #d1d5db', padding: '4px', fontWeight: 'bold' }}>{valOrNotRecorded(inj.nature)}</td>
                          <td style={{ border: '1px solid #d1d5db', padding: '4px' }}>{valOrNotRecorded(inj.weaponOrObject)}</td>
                          <td style={{ border: '1px solid #d1d5db', padding: '4px' }}>{valOrNotRecorded(inj.ageOfInjury)}</td>
                          <td style={{ border: '1px solid #d1d5db', padding: '4px' }}>{valOrNotRecorded(inj.remarks)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* G. Doctor Signature (from signedSnapshot metadata only) */}
              <div
                style={{
                  border: '1px solid #1e3a8a',
                  backgroundColor: '#eff6ff',
                  padding: '8px',
                  marginBottom: '12px',
                  pageBreakInside: 'avoid',
                  breakInside: 'avoid'
                }}
              >
                <div style={{ fontWeight: 'bold', marginBottom: '4px', color: '#1e3a8a' }}>
                  5. Examining Doctor Electronic Sign-Off
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', fontSize: '10.5px' }}>
                  <div>
                    <strong>Signed By:</strong> {valOrNotRecorded(snapshot.signedByName)}
                  </div>
                  <div>
                    <strong>Signed At:</strong> {snapshot.signedAt ? formatDateTimeIST(snapshot.signedAt) : NOT_RECORDED}
                  </div>
                  <div>
                    <strong>MLC Number:</strong> {snapshot.mlcNumber}
                  </div>
                </div>
              </div>

              {/* 3. Post-Signature Addenda (Strictly Separate from Signed Report) */}
              <div style={{ borderTop: '2px dashed #9ca3af', paddingTop: '8px' }}>
                <div style={{ fontWeight: 'bold', fontSize: '11.5px', marginBottom: '6px', color: '#92400e' }}>
                  POST-SIGNATURE ADDENDA (Separate Post-Signoff Records)
                </div>
                {amendments.length === 0 ? (
                  <div style={{ fontSize: '10.5px', color: '#4b5563' }}>No post-signature addenda</div>
                ) : (
                  amendments.map((am) => (
                    <div
                      key={am._id || am.version}
                      style={{
                        border: '1px solid #fcd34d',
                        backgroundColor: '#fffbeb',
                        padding: '6px 8px',
                        marginBottom: '6px',
                        fontSize: '10px',
                        pageBreakInside: 'avoid',
                        breakInside: 'avoid'
                      }}
                    >
                      <div style={{ fontWeight: 'bold', marginBottom: '2px' }}>
                        Addendum v{am.version} — Field: {am.fieldChanged}
                      </div>
                      <div>
                        <strong>Previous Value:</strong> {formatAddendumValue(am.previousValue)} &nbsp;|&nbsp;{' '}
                        <strong>New Value:</strong> {formatAddendumValue(am.newValue)}
                      </div>
                      <div>
                        <strong>Reason:</strong> {valOrNotRecorded(am.reason)}
                      </div>
                      <div style={{ color: '#4b5563', marginTop: '2px' }}>
                        <strong>Amended By:</strong> {valOrNotRecorded(am.amendedByName)} &nbsp;|&nbsp;{' '}
                        <strong>Amended At:</strong> {am.amendedAt ? formatDateTimeIST(am.amendedAt) : NOT_RECORDED}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MlrPrintReport;
