import { useEffect, useRef, useState } from 'react';
import { Printer, Search, X, Loader2, Stethoscope } from 'lucide-react';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import toast from 'react-hot-toast';
import client from '../../api/client';
import { formatDate } from '../../utils/dateFormat';
import { formatUhid } from '../../utils/uhid';
import { openPdfPrintWindow, sanitizeClonedDocumentForPdf } from '../../utils/pdfUtils';
import PatientReceipt from '../../components/PatientReceipt';
import SkeletonTable from '../../components/Skeleton/SkeletonTable';
import PaginationFooter from '../../components/PaginationFooter';

const ReceptionPrintPrescription = () => {
  const [consultations, setConsultations] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [selectedDoctorId, setSelectedDoctorId] = useState('all');
  const [dateFilter, setDateFilter] = useState('all'); // 'all' | 'today'
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [totalRecords, setTotalRecords] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Print modal state
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [receiptPatient, setReceiptPatient] = useState(null);
  const [receiptPrescription, setReceiptPrescription] = useState(null);
  const [letterheadMode, setLetterheadMode] = useState('system'); // 'system' | 'image' | 'custom'
  const [language, setLanguage] = useState('English');
  const [hospitalSettings, setHospitalSettings] = useState(null);
  const receiptRef = useRef(null);

  useEffect(() => {
    client.get('/admin/doctors')
      .then(({ data }) => setDoctors(Array.isArray(data) ? data : (data?.doctors || [])))
      .catch(() => setDoctors([]));

    client.get('/admin/hospital-settings')
      .then(({ data }) => {
        if (data?.exists && data?.data) {
          setHospitalSettings(data.data);
        }
      })
      .catch(() => {});
  }, []);

  const fetchPrescriptions = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        search: search.trim(),
        doctorId: selectedDoctorId,
        dateFilter,
        page: String(currentPage),
        limit: String(pageSize)
      });
      const { data } = await client.get(`/consultation/completed?${params.toString()}`);
      if (Array.isArray(data)) {
        setConsultations(data);
        setTotalRecords(data.length);
        setTotalPages(1);
      } else {
        setConsultations(data.consultations || []);
        setTotalRecords(data.totalRecords || 0);
        setTotalPages(data.totalPages || 1);
      }
    } catch (err) {
      console.error('Failed to load prescriptions:', err);
      toast.error('Failed to load prescriptions');
      setConsultations([]);
      setTotalRecords(0);
      setTotalPages(1);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setCurrentPage(1);
  }, [search, selectedDoctorId, dateFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchPrescriptions();
    }, 250);
    return () => clearTimeout(timer);
  }, [search, selectedDoctorId, dateFilter, currentPage, pageSize]);

  const handleOpenPrintModal = async (consultationId) => {
    setLoadingDetails(true);
    try {
      const { data } = await client.get(`/consultation/completed/${consultationId}`);
      const c = data?.consultation;
      const p = data?.patient;
      const rx = data?.prescription;

      if (!p || !c) {
        toast.error('Prescription details not found');
        return;
      }

      const formattedPatient = {
        ...p,
        patientName: p.patientName || 'Patient',
        uhid: p.uhid || '-',
        mobile: p.mobile || '-',
        gender: p.gender || '-',
        dob: p.dob || null,
        department: p.department || c.doctorId?.department || 'OPD',
        doctorName: p.doctorName || (c.isVisitingDoctor ? c.visitingDoctorName : (c.doctorId?.doctorName || c.doctorId?.username || '')),
        appointmentDate: p.appointmentDate || c.consultationCompletedDate || c.createdAt,
        registrationNumber: p.registrationNumber || c.visitId?.registrationNumber || '-',
        demographics: p.demographics || c.vitals || null
      };

      const formattedPrescription = rx ? {
        ...rx,
        symptoms: rx.symptoms?.length ? rx.symptoms : (c.symptoms || []),
        diagnosisRemark: rx.diagnosisRemark || c.diagnosisRemark || '',
        patientAdvice: rx.patientAdvice || c.patientAdvice || '',
        pastHistory: rx.pastHistory || c.generalPastHistory || '',
        tests: rx.tests?.length ? rx.tests : (c.tests || []),
        followUpDate: rx.followUpDate || c.followUpDate || null
      } : {
        symptoms: c.symptoms || [],
        diagnosisRemark: c.diagnosisRemark || '',
        patientAdvice: c.patientAdvice || '',
        pastHistory: c.generalPastHistory || '',
        tests: c.tests || [],
        medicines: [],
        followUpDate: c.followUpDate || null
      };

      setReceiptPatient(formattedPatient);
      setReceiptPrescription(formattedPrescription);
      setLanguage(rx?.language || 'English');
      setShowPrintModal(true);
    } catch (err) {
      console.error('Error loading prescription:', err);
      toast.error(err.response?.data?.message || 'Failed to load prescription details');
    } finally {
      setLoadingDetails(false);
    }
  };

  const handlePrintPrescription = async () => {
    if (!receiptRef.current) return;
    setPrinting(true);
    try {
      const canvas = await html2canvas(receiptRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        onclone: sanitizeClonedDocumentForPdf
      });
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
      pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
      pdf.autoPrint();
      openPdfPrintWindow(pdf, `Prescription - ${receiptPatient?.patientName || 'Patient'}`);
    } catch (err) {
      console.error('Prescription print error:', err);
      toast.error('Failed to generate prescription printout');
    } finally {
      setPrinting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900">Print Prescription</h1>
          <p className="text-sm text-gray-500">
            Search saved doctor prescriptions by patient name, mobile/UHID, or filter by doctor
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 w-full md:w-auto">
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              className="input pl-10 pr-8"
              placeholder="Search name, mobile, UHID, or Reg#..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex items-center bg-white border border-orange-200 rounded-xl p-1 shrink-0">
            <button
              type="button"
              onClick={() => setDateFilter('today')}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                dateFilter === 'today'
                  ? 'bg-orange-600 text-white shadow-xs'
                  : 'text-gray-600 hover:bg-orange-50 hover:text-orange-700'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setDateFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                dateFilter === 'all'
                  ? 'bg-orange-600 text-white shadow-xs'
                  : 'text-gray-600 hover:bg-orange-50 hover:text-orange-700'
              }`}
            >
              All
            </button>
          </div>

          <div className="relative w-full sm:w-64">
            <Stethoscope className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-orange-500" />
            <select
              className="input pl-9 cursor-pointer"
              value={selectedDoctorId}
              onChange={(e) => setSelectedDoctorId(e.target.value)}
            >
              <option value="all">All Doctors</option>
              {doctors.map((doc) => (
                <option key={doc._id} value={doc._id}>
                  {doc.doctorName || doc.username}
                  {doc.department ? ` (${doc.department})` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-orange-100/70 text-xs uppercase text-orange-900">
              <tr>
                <th className="p-3">UHID</th>
                <th className="p-3">Patient & Mobile</th>
                <th className="p-3">Doctor</th>
                <th className="p-3">Diagnosis</th>
                <th className="p-3">Date</th>
                <th className="p-3 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-orange-50">
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-8">
                    <SkeletonTable rows={pageSize > 10 ? 10 : pageSize} columns={6} className="w-full" />
                  </td>
                </tr>
              ) : consultations.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-gray-500 font-semibold">
                    No saved prescriptions found for the selected search / doctor.
                  </td>
                </tr>
              ) : (
                consultations.map((c) => {
                  const docName = c.isVisitingDoctor
                    ? (c.visitingDoctorName || 'Visiting Specialist')
                    : (c.doctorId?.doctorName || c.doctorId?.username || '-');
                  return (
                    <tr key={c._id} className="hover:bg-orange-50/40 transition-colors">
                      <td className="p-3 font-mono font-bold text-orange-700 text-xs">
                        <div>{formatUhid(c.patientId?.uhid) || '-'}</div>
                        {c.visitId?.registrationNumber && (
                          <div className="text-[10px] text-gray-500 font-semibold mt-0.5">
                            {c.visitId.registrationNumber}
                          </div>
                        )}
                      </td>
                      <td className="p-3">
                        <div className="font-bold text-gray-900">{c.patientId?.patientName || '-'}</div>
                        <div className="text-xs text-gray-500">Mob: {c.patientId?.mobile || '-'}</div>
                      </td>
                      <td className="p-3 font-semibold text-gray-800">{docName}</td>
                      <td className="p-3 text-xs text-gray-700 max-w-xs truncate" title={c.diagnosisRemark || ''}>
                        {c.diagnosisRemark || (c.symptoms?.map(s => s.symptom).filter(Boolean).join(', ')) || '-'}
                      </td>
                      <td className="p-3 text-xs font-semibold text-emerald-700">
                        {formatDate(c.consultationCompletedDate || c.updatedAt || c.createdAt)}
                      </td>
                      <td className="p-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleOpenPrintModal(c._id)}
                          disabled={loadingDetails}
                          className="btn py-1.5 px-3 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {loadingDetails ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5" />}
                          <span>Print Prescription</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <PaginationFooter
          currentPage={currentPage}
          pageSize={pageSize}
          totalRecords={totalRecords}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          onPageSizeChange={(s) => {
            setPageSize(s);
            setCurrentPage(1);
          }}
        />
      </div>

      {/* Print Preview Modal */}
      {showPrintModal && receiptPatient && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-gray-200">
            {/* Modal Header */}
            <div className="p-4 bg-gray-900 text-white flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Printer className="h-5 w-5 text-orange-400" />
                <h3 className="text-sm sm:text-base font-extrabold">
                  Prescription Printout — {receiptPatient.patientName} ({formatUhid(receiptPatient.uhid)})
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <label className="text-gray-300">Letterhead:</label>
                  <select
                    value={letterheadMode}
                    onChange={(e) => setLetterheadMode(e.target.value)}
                    className="input bg-gray-800 text-white border-gray-700 text-xs py-1 px-2.5 font-bold cursor-pointer"
                  >
                    <option value="system">System Generated Letterhead</option>
                    <option value="image">With Letterhead (Photo)</option>
                    <option value="custom">Without Letterhead</option>
                  </select>
                </div>

                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <label className="text-gray-300">Language:</label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="input bg-gray-800 text-white border-gray-700 text-xs py-1 px-2 font-bold cursor-pointer"
                  >
                    <option value="English">English</option>
                    <option value="Hindi">Hindi</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => setShowPrintModal(false)}
                  className="p-1.5 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {letterheadMode === 'image' && !hospitalSettings?.letterheadImageUrl && (
              <div className="px-4 py-2 bg-amber-50 border-b border-amber-200 text-amber-800 text-xs font-bold">
                No photo letterhead uploaded in Hospital Settings — showing System Generated Letterhead as fallback.
              </div>
            )}

            {/* Preview Body */}
            <div className="p-4 sm:p-6 overflow-y-auto bg-slate-200/90 flex-1 flex justify-center items-start">
              <div className="bg-white shadow-2xl w-full max-w-[210mm]">
                <PatientReceipt
                  ref={receiptRef}
                  patient={receiptPatient}
                  prescription={receiptPrescription}
                  hospitalSettings={hospitalSettings}
                  mode="prescription"
                  letterheadMode={letterheadMode}
                  language={language}
                  printOptions={{
                    ...(receiptPrescription?.printOptions || {}),
                    reuseReceptionPaper: false
                  }}
                />
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={handlePrintPrescription}
                disabled={printing}
                className="btn py-2 px-4 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {printing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
                <span>{printing ? 'Generating...' : 'Print Prescription'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowPrintModal(false)}
                className="btn-secondary py-2 px-4 text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ReceptionPrintPrescription;
