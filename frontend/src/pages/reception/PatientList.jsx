import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, Printer, Search, Trash2, X, Calendar, Hash, Users, FileText, Clock, Filter, ChevronDown, ChevronLeft, ChevronRight, Copy, Pencil, Save, MoreVertical, CalendarCheck, CheckCircle, History, FlaskConical, Activity, ShieldCheck, RotateCcw, IndianRupee, Coins } from 'lucide-react';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import toast from 'react-hot-toast';
import client from '../../api/client';
import { useHeader } from '../../context/HeaderContext';
import PatientReceipt from '../../components/PatientReceipt';
import LabBillReceipt from '../../components/LabBillReceipt';
import SkeletonTable from '../../components/Skeleton/SkeletonTable';
import { formatUhid } from '../../utils/uhid';
import { openPdfPrintWindow } from '../../utils/pdfUtils';

// Helper to generate pagination page numbers with ellipsis
const getPaginationRange = (currentPage, totalPages) => {
  const delta = 1;
  const range = [];
  const rangeWithDots = [];

  for (let i = 1; i <= totalPages; i++) {
    if (
      i === 1 ||
      i === totalPages ||
      (i >= currentPage - delta && i <= currentPage + delta)
    ) {
      range.push(i);
    }
  }

  let l;
  for (let i of range) {
    if (l) {
      if (i - l === 2) {
        rangeWithDots.push(l + 1);
      } else if (i - l !== 1) {
        rangeWithDots.push('...');
      }
    }
    rangeWithDots.push(i);
    l = i;
  }

  return rangeWithDots;
};

// Helper to generate today's date string (YYYY-MM-DD)
const getTodayStr = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getFirstDayOfMonthStr = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}-01`;
};

const PatientList = () => {
  const navigate = useNavigate();
  const [registrations, setRegistrations] = useState([]);
  const [stats, setStats] = useState({ totalToday: 0, totalMonth: 0, totalFiltered: 0 });
  const [loading, setLoading] = useState(false);
  const [quickFilter, setQuickFilter] = useState('all'); // all | previous | today | upcoming | completed

  // Server-Side Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [totalRecords, setTotalRecords] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Doctors list for filter
  const [doctorsList, setDoctorsList] = useState([]);
  const PAYMENT_MODES = ['Cash', 'UPI', 'Credit Card', 'Debit Card', 'Net Banking', 'Split'];
  const REFERRAL_SOURCES = [
    'Google Search',
    'Social Media',
    'Doctor Reference',
    'Patient Reference',
    'Hospital Website',
    'Online Advertisement',
    'Newspaper',
    'Hoarding / Banner',
    'Hospital Staff',
    'Walk-in',
    'Previous Patient',
    'Camp / Health Checkup'
  ];
  const [filterDoctorId, setFilterDoctorId] = useState('');
  const [filterPaymentMode, setFilterPaymentMode] = useState('');
  const [filterVisitType, setFilterVisitType] = useState('');
  const [filterServiceCategory, setFilterServiceCategory] = useState('');
  const [serviceCategoriesList, setServiceCategoriesList] = useState([
    'LAB', 'USG', 'DIGITAL XRAY', 'XRAY', 'OUTSOURCE LAB', 'ECG', 'CT SCAN', 'MRI', 'EPS', 'OPG', 'CARDIOLOGY', 'EEG', 'MAMMOGRAPHY', 'DIAGNOSIS', 'INJECTION', 'PROCEDURE', 'PROCEDURE CHARGES'
  ]);
  const [filterReferralSource, setFilterReferralSource] = useState('');

  // Hospital settings (for payment due display permission and letterhead configuration)
  const [hospitalSettings, setHospitalSettings] = useState(null);
  const [receptionSeePatientDue, setReceptionSeePatientDue] = useState(false);
  const [letterheadOption, setLetterheadOption] = useState('system'); // 'system' | 'image'

  useEffect(() => {
    client.get('/admin/hospital-settings')
      .then(({ data }) => {
        if (data?.exists && data?.data) {
          setHospitalSettings(data.data);
          setReceptionSeePatientDue(Boolean(data.data.receptionSeePatientDue));
          if (data.data.letterheadType === 'custom') {
            setLetterheadOption('custom');
          } else if (data.data.letterheadType === 'photo' || (data.data.useSystemLetterhead === false && data.data.letterheadImageUrl)) {
            setLetterheadOption('image');
          } else {
            setLetterheadOption('system');
          }
        }
      })
      .catch((err) => {
        console.error('Error fetching hospital settings in PatientList:', err);
      });

    client.get('/admin/doctors')
      .then(({ data }) => {
        setDoctorsList(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        console.error('Error fetching doctors in PatientList:', err);
      });

    client.get('/lab/test-categories')
      .then(({ data }) => {
        if (Array.isArray(data) && data.length > 0) {
          const names = Array.from(new Set(data.map(c => String(c.name || c).trim().toUpperCase()).filter(Boolean)));
          if (names.length > 0) setServiceCategoriesList(names);
        }
      })
      .catch(() => {});
  }, []);

  // Combine doctors from API and any distinct doctors present in registrations
  const allAvailableDoctors = useMemo(() => {
    const map = new Map();
    (doctorsList || []).forEach((doc) => {
      if (doc && doc._id) {
        map.set(doc._id.toString(), {
          _id: doc._id.toString(),
          doctorName: doc.doctorName || doc.username || 'Doctor',
          department: doc.department || '',
          role: doc.role
        });
      }
    });

    (registrations || []).forEach((reg) => {
      const docId = reg.doctorId?._id ? reg.doctorId._id.toString() : (reg.doctorId ? reg.doctorId.toString() : null);
      const name = reg.doctorName || reg.doctorId?.doctorName || reg.doctorId?.username;
      if (docId && name && !map.has(docId)) {
        map.set(docId, {
          _id: docId,
          doctorName: name,
          department: reg.department || '',
          role: 'doctor'
        });
      }
    });

    return Array.from(map.values()).sort((a, b) => (a.doctorName || '').localeCompare(b.doctorName || ''));
  }, [doctorsList, registrations]);

  // Active Action Menu
  const [activeMenuId, setActiveMenuId] = useState(null);
  const [menuPosition, setMenuPosition] = useState({ top: null, bottom: null, right: 0 });
  const [creditFilter, setCreditFilter] = useState('all'); // 'all' | 'collections' | 'credit' | 'partial' | 'settled'
  const [collectCreditModal, setCollectCreditModal] = useState(null);
  const [collectAmount, setCollectAmount] = useState('');
  const [collectMode, setCollectMode] = useState('Cash');
  const [collectRemarks, setCollectRemarks] = useState('');
  const [collectingCredit, setCollectingCredit] = useState(false);
  const [closingModalOpen, setClosingModalOpen] = useState(false);
  const [closingFromDate, setClosingFromDate] = useState(() => getTodayStr());
  const [closingFromTime, setClosingFromTime] = useState('00:00');
  const [closingFromAmPm, setClosingFromAmPm] = useState('AM');
  const [closingToDate, setClosingToDate] = useState(() => getTodayStr());
  const [closingToTime, setClosingToTime] = useState('23:59');
  const [closingToAmPm, setClosingToAmPm] = useState('PM');

  const closingTo24Hour = (timeStr, amPm) => {
    if (!timeStr || !/^\d{2}:\d{2}$/.test(timeStr)) return timeStr;
    const [hh, mm] = timeStr.split(':').map(Number);
    const h12 = hh % 12;
    const finalH = amPm === 'PM' ? (h12 === 0 ? 12 : h12 + 12) : (h12 === 0 ? 0 : h12);
    return `${String(finalH).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  };
  const [closingData, setClosingData] = useState(null);
  const [loadingClosing, setLoadingClosing] = useState(false);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (!e.target.closest('.action-menu-container')) {
        setActiveMenuId(null);
      }
    };
    const handleScrollOrResize = () => {
      setActiveMenuId(null);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, []);

  // Filters (fromDate defaults to today's date)
  const todayStr = useMemo(() => getTodayStr(), []);
  const firstDayStr = useMemo(() => getFirstDayOfMonthStr(), []);

  const [fromDate, setFromDate] = useState(() => getTodayStr());
  const [toDate, setToDate] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  const hasActiveFilters = Boolean(
    (fromDate && fromDate !== todayStr) || toDate || searchTerm || filterDoctorId || filterPaymentMode || filterVisitType || filterServiceCategory || filterReferralSource
  );

  // Visit history modal
  const [historyModal, setHistoryModal] = useState(null); // null = closed, { uhid, patientName } = open
  const [visitHistory, setVisitHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Edit patient modal
  const [editModal, setEditModal] = useState(null);
  const [editForm, setEditForm] = useState({
    patientName: '',
    mobile: '',
    aadhaar: '',
    age: '',
    gender: 'Male',
    address: '',
    category: 'General',
    paymentStatus: 'Paid',
    paymentMode: 'Cash',
    netOpdFee: '',
    splitMode1: 'Cash',
    splitAmount1: '',
    splitMode2: 'UPI',
    splitAmount2: '',
    weight: '',
    height: '',
    bloodPressure: '',
    temperature: '',
    pulseRate: '',
    respiratoryRate: '',
    spo2: '',
    rbs: '',
    cvs: '',
    bilateralChest: '',
    perAbdomen: ''
  });
  const [savingEdit, setSavingEdit] = useState(false);
  const [loadingEdit, setLoadingEdit] = useState(false);

  // Follow Up modal
  const [followUpModal, setFollowUpModal] = useState(null);
  const [followUpDateInput, setFollowUpDateInput] = useState('');
  const [followUpRemarksInput, setFollowUpRemarksInput] = useState('');
  const [noFollowUpCheck, setNoFollowUpCheck] = useState(false);
  const [savingFollowUp, setSavingFollowUp] = useState(false);

  // Receipt
  const [patientDetails, setPatientDetails] = useState(null);
  const [showReceipt, setShowReceipt] = useState(false);
  const [labBillReceiptData, setLabBillReceiptData] = useState(null);
  const receiptRef = useRef(null);

  // Refund modal & processing states
  const [refundModal, setRefundModal] = useState(null);
  const [refundRemark, setRefundRemark] = useState('');
  const [refundAmount, setRefundAmount] = useState('');
  const [refundMode, setRefundMode] = useState('Cash');
  const [processingRefund, setProcessingRefund] = useState(false);

  const fetchRegistrations = async () => {
    setLoading(true);
    try {
      const params = {
        page: currentPage,
        limit: pageSize
      };
      if (quickFilter && quickFilter !== 'all') {
        params.filter = quickFilter;
      }
      if (fromDate) params.fromDate = fromDate;
      if (toDate) params.toDate = toDate;
      if (searchTerm) params.search = searchTerm.trim();
      if (filterDoctorId) params.doctorId = filterDoctorId;
      if (filterPaymentMode) params.paymentMode = filterPaymentMode;
      if (filterVisitType) params.visitType = filterVisitType;
      if (filterServiceCategory) params.serviceCategory = filterServiceCategory;
      if (filterReferralSource) params.referralSource = filterReferralSource;
      if (creditFilter && creditFilter !== 'all') params.creditFilter = creditFilter;

      const { data } = await client.get('/patients/registrations/list', { params });
      setRegistrations(data.registrations || []);
      setStats(data.stats || { totalToday: 0, totalMonth: 0, totalFiltered: 0 });
      setTotalRecords(data.totalRecords ?? data.total ?? 0);
      setTotalPages(data.totalPages || 1);
    } catch (error) {
      console.error('Fetch registrations error:', error);
      setRegistrations([]);
    } finally {
      setLoading(false);
    }
  };

  // Reset to page 1 whenever search filters or quickFilter change
  useEffect(() => {
    setCurrentPage(1);
  }, [quickFilter, fromDate, toDate, searchTerm, filterDoctorId, filterPaymentMode, filterVisitType, filterServiceCategory, filterReferralSource, creditFilter]);

  // Fetch registrations on filter, page or page size change
  useEffect(() => {
    const timeout = setTimeout(() => {
      fetchRegistrations();
    }, 300);
    return () => clearTimeout(timeout);
  }, [currentPage, pageSize, quickFilter, fromDate, toDate, searchTerm, filterDoctorId, filterPaymentMode, filterVisitType, filterServiceCategory, filterReferralSource, creditFilter]);

  const clearFilters = () => {
    setFromDate(todayStr);
    setToDate('');
    setSearchTerm('');
    setFilterDoctorId('');
    setFilterPaymentMode('');
    setFilterVisitType('');
    setFilterServiceCategory('');
    setFilterReferralSource('');
    setCreditFilter('all');
  };

  const handleOpenCollectCredit = (reg) => {
    setCollectCreditModal(reg);
    setCollectAmount(String(Number(reg.billDueAmount || 0).toFixed(2)));
    setCollectMode('Cash');
    setCollectRemarks('');
  };

  const handleCollectCreditSubmit = async (e) => {
    e.preventDefault();
    if (!collectCreditModal?.labBillId) return;
    const amt = Number(collectAmount);
    const maxDue = Number(collectCreditModal.billDueAmount || 0);
    if (!amt || amt <= 0 || amt > maxDue + 0.01) {
      toast.error(`Enter a valid amount between ₹1 and ₹${maxDue.toFixed(2)}`);
      return;
    }
    setCollectingCredit(true);
    try {
      await client.post(`/lab/bills/${collectCreditModal.labBillId}/payments`, {
        amount: amt,
        paymentMethod: collectMode,
        remarks: collectRemarks.trim() || 'Pending credit collected at Reception'
      });
      toast.success(`Collected ₹${amt.toLocaleString('en-IN', { minimumFractionDigits: 2 })} via ${collectMode}`);
      setCollectCreditModal(null);
      await fetchRegistrations();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to collect pending credit');
    } finally {
      setCollectingCredit(false);
    }
  };

  const fetchDailyClosing = async (
    fDate = closingFromDate,
    fTime = closingFromTime,
    tDate = closingToDate,
    tTime = closingToTime
  ) => {
    setLoadingClosing(true);
    try {
      const buildLocalIso = (dateStr, timeStr, isEnd) => {
        if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return undefined;
        const [y, m, d] = dateStr.split('-').map(Number);
        const [hh, mm] = (timeStr && /^\d{1,2}:\d{2}$/.test(timeStr) ? timeStr : (isEnd ? '23:59' : '00:00')).split(':').map(Number);
        return new Date(y, m - 1, d, hh, mm, isEnd ? 59 : 0, isEnd ? 999 : 0).toISOString();
      };
      const { data } = await client.get('/patients/daily-cash-closing', {
        params: {
          fromDate: fDate,
          fromTime: fTime,
          toDate: tDate,
          toTime: tTime,
          startIso: buildLocalIso(fDate, fTime, false),
          endIso: buildLocalIso(tDate, tTime, true)
        }
      });
      setClosingData(data);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load daily cash closing');
    } finally {
      setLoadingClosing(false);
    }
  };

  const handleOpenDailyClosing = () => {
    setClosingModalOpen(true);
    fetchDailyClosing(
      closingFromDate,
      closingTo24Hour(closingFromTime, closingFromAmPm),
      closingToDate,
      closingTo24Hour(closingToTime, closingToAmPm)
    );
  };

  const handleDeletePatient = async (patientId) => {
    const ok = window.confirm('Delete patient and all related records? This cannot be undone.');
    if (!ok) return;
    try {
      await client.delete(`/patients/${patientId}`);
      toast.success('Patient deleted successfully');
      fetchRegistrations();
    } catch (error) {
      toast.error('Error deleting patient');
    }
  };

  const openVisitHistory = async (uhid, patientName) => {
    setHistoryModal({ uhid, patientName });
    setLoadingHistory(true);
    try {
      const { data } = await client.get(`/patients/registrations/history/${encodeURIComponent(uhid)}`);
      setVisitHistory(data.visits || data || []);
    } catch (error) {
      console.error('Visit history error:', error);
      setVisitHistory([]);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleOpenEditModal = async (reg) => {
    setEditModal(reg);
    setLoadingEdit(true);
    try {
      const { data } = await client.get(`/patients/${reg.patientId}`);
      const splitAgeFromDob = (dobVal) => {
        if (!dobVal) return { years: '', months: '' };
        const d = new Date(dobVal);
        if (isNaN(d.getTime())) return { years: '', months: '' };
        const now = new Date();
        let yrs = now.getFullYear() - d.getFullYear();
        let mos = now.getMonth() - d.getMonth();
        if (now.getDate() < d.getDate()) mos -= 1;
        if (mos < 0) {
          yrs -= 1;
          mos += 12;
        }
        return {
          years: yrs >= 0 && yrs <= 150 ? String(yrs) : '0',
          months: mos >= 0 && mos < 12 ? String(mos) : '0'
        };
      };

      const vitals = data.demographics || reg.demographics || {};
      let calculatedAge = '';
      let calculatedMonths = '';
      if (data.dob || reg.dob) {
        const parts = splitAgeFromDob(data.dob || reg.dob);
        calculatedAge = parts.years;
        calculatedMonths = parts.months;
      } else if (data.age !== undefined && data.age !== null && data.age !== '') {
        calculatedAge = String(data.age);
        calculatedMonths = '0';
      }

      setEditForm({
        patientName: data.patientName || reg.patientName || '',
        mobile: data.mobile || reg.mobile || '',
        aadhaar: data.aadhaar || reg.aadhaar || '',
        age: calculatedAge,
        ageMonths: calculatedMonths,
        gender: data.gender || reg.gender || 'Male',
        address: data.address || '',
        category: data.category || 'General',
        paymentStatus: reg.paymentStatus || 'Paid',
        paymentMode: (reg.paymentMode && reg.paymentMode !== 'Pending') ? reg.paymentMode : 'Cash',
        netOpdFee: reg.netOpdFee !== undefined && reg.netOpdFee !== null
          ? String(reg.netOpdFee)
          : (reg.opdFee !== undefined && reg.opdFee !== null ? String(reg.opdFee) : ''),
        splitMode1: reg.splitPayments?.mode1 || 'Cash',
        splitAmount1: reg.splitPayments?.amount1 !== undefined && reg.splitPayments?.amount1 !== null ? String(reg.splitPayments.amount1) : '',
        splitMode2: reg.splitPayments?.mode2 || 'UPI',
        splitAmount2: reg.splitPayments?.amount2 !== undefined && reg.splitPayments?.amount2 !== null ? String(reg.splitPayments.amount2) : '',
        weight: vitals.weight !== undefined && vitals.weight !== null ? String(vitals.weight) : '',
        height: vitals.height !== undefined && vitals.height !== null ? String(vitals.height) : '',
        bloodPressure: vitals.bloodPressure || '',
        temperature: vitals.temperature !== undefined && vitals.temperature !== null ? String(vitals.temperature) : '',
        pulseRate: (vitals.pulseRate ?? vitals.pulse ?? vitals.pr) !== undefined && (vitals.pulseRate ?? vitals.pulse ?? vitals.pr) !== null ? String(vitals.pulseRate ?? vitals.pulse ?? vitals.pr) : '',
        respiratoryRate: (vitals.respiratoryRate ?? vitals.rr) !== undefined && (vitals.respiratoryRate ?? vitals.rr) !== null ? String(vitals.respiratoryRate ?? vitals.rr) : '',
        spo2: vitals.spo2 !== undefined && vitals.spo2 !== null ? String(vitals.spo2) : '',
        rbs: vitals.rbs !== undefined && vitals.rbs !== null ? String(vitals.rbs) : '',
        cvs: vitals.cvs || '',
        bilateralChest: vitals.bilateralChest || '',
        perAbdomen: vitals.perAbdomen || vitals.pa || ''
      });
    } catch (err) {
      const vitals = reg.demographics || {};
      let calculatedAge = '';
      let calculatedMonths = '';
      if (reg.dob) {
        const d = new Date(reg.dob);
        if (!isNaN(d.getTime())) {
          const now = new Date();
          let yrs = now.getFullYear() - d.getFullYear();
          let mos = now.getMonth() - d.getMonth();
          if (now.getDate() < d.getDate()) mos -= 1;
          if (mos < 0) {
            yrs -= 1;
            mos += 12;
          }
          if (yrs >= 0 && yrs <= 150) {
            calculatedAge = String(yrs);
            calculatedMonths = String(Math.max(0, mos));
          }
        }
      }

      setEditForm({
        patientName: reg.patientName || '',
        mobile: reg.mobile || '',
        aadhaar: reg.aadhaar || '',
        age: calculatedAge,
        ageMonths: calculatedMonths,
        gender: reg.gender || 'Male',
        address: '',
        category: 'General',
        paymentStatus: reg.paymentStatus || 'Paid',
        paymentMode: (reg.paymentMode && reg.paymentMode !== 'Pending') ? reg.paymentMode : 'Cash',
        netOpdFee: reg.netOpdFee !== undefined && reg.netOpdFee !== null
          ? String(reg.netOpdFee)
          : (reg.opdFee !== undefined && reg.opdFee !== null ? String(reg.opdFee) : ''),
        splitMode1: reg.splitPayments?.mode1 || 'Cash',
        splitAmount1: reg.splitPayments?.amount1 !== undefined && reg.splitPayments?.amount1 !== null ? String(reg.splitPayments.amount1) : '',
        splitMode2: reg.splitPayments?.mode2 || 'UPI',
        splitAmount2: reg.splitPayments?.amount2 !== undefined && reg.splitPayments?.amount2 !== null ? String(reg.splitPayments.amount2) : '',
        weight: vitals.weight !== undefined && vitals.weight !== null ? String(vitals.weight) : '',
        height: vitals.height !== undefined && vitals.height !== null ? String(vitals.height) : '',
        bloodPressure: vitals.bloodPressure || '',
        temperature: vitals.temperature !== undefined && vitals.temperature !== null ? String(vitals.temperature) : '',
        pulseRate: (vitals.pulseRate ?? vitals.pulse ?? vitals.pr) !== undefined && (vitals.pulseRate ?? vitals.pulse ?? vitals.pr) !== null ? String(vitals.pulseRate ?? vitals.pulse ?? vitals.pr) : '',
        respiratoryRate: (vitals.respiratoryRate ?? vitals.rr) !== undefined && (vitals.respiratoryRate ?? vitals.rr) !== null ? String(vitals.respiratoryRate ?? vitals.rr) : '',
        spo2: vitals.spo2 !== undefined && vitals.spo2 !== null ? String(vitals.spo2) : '',
        rbs: vitals.rbs !== undefined && vitals.rbs !== null ? String(vitals.rbs) : '',
        cvs: vitals.cvs || '',
        bilateralChest: vitals.bilateralChest || '',
        perAbdomen: vitals.perAbdomen || vitals.pa || ''
      });
    } finally {
      setLoadingEdit(false);
    }
  };

  const handleSaveEdit = async (andPrint = false) => {
    if (!editForm.patientName || !editForm.mobile || !editForm.gender) {
      toast.error('Please fill all required patient details.');
      return;
    }
    setSavingEdit(true);
    try {
      const parsedAge = parseInt(editForm.age, 10);
      const parsedMonths = parseInt(editForm.ageMonths, 10) || 0;
      let calculatedDob;
      if (!isNaN(parsedAge) || (editForm.ageMonths !== '' && !isNaN(parsedMonths))) {
        const d = new Date();
        d.setFullYear(d.getFullYear() - (isNaN(parsedAge) ? 0 : parsedAge));
        d.setMonth(d.getMonth() - parsedMonths);
        calculatedDob = d.toISOString().split('T')[0];
      }
      const resolvedPaymentMode = editForm.paymentStatus === 'Not Paid' ? 'Pending' : (editForm.paymentMode || 'Cash');
      const parsedNetOpdFee = editForm.netOpdFee !== '' && !isNaN(Number(editForm.netOpdFee)) ? Number(editForm.netOpdFee) : undefined;
      const splitPaymentsPayload = resolvedPaymentMode === 'Split'
        ? {
            mode1: editForm.splitMode1 || 'Cash',
            amount1: Number(editForm.splitAmount1 || 0),
            mode2: editForm.splitMode2 || 'UPI',
            amount2: Number(editForm.splitAmount2 || 0)
          }
        : undefined;

      await client.put(`/patients/${editModal.patientId}`, {
        ...editForm,
        age: !isNaN(parsedAge) ? parsedAge : undefined,
        dob: calculatedDob,
        visitId: editModal._id,
        paymentStatus: editForm.paymentStatus,
        paymentMode: resolvedPaymentMode,
        netOpdFee: parsedNetOpdFee,
        splitPayments: splitPaymentsPayload
      });
      toast.success('Patient details updated successfully!');
      const updatedReg = {
        ...editModal,
        patientName: editForm.patientName,
        mobile: editForm.mobile,
        aadhaar: editForm.aadhaar,
        gender: editForm.gender,
        dob: calculatedDob || editModal.dob,
        paymentStatus: editForm.paymentStatus,
        paymentMode: resolvedPaymentMode,
        netOpdFee: parsedNetOpdFee !== undefined ? parsedNetOpdFee : editModal.netOpdFee,
        splitPayments: splitPaymentsPayload || editModal.splitPayments,
        demographics: {
          weight: editForm.weight !== '' ? Number(editForm.weight) : undefined,
          height: editForm.height !== '' ? Number(editForm.height) : undefined,
          bloodPressure: editForm.bloodPressure ? editForm.bloodPressure.replace(/[^0-9/]/g, '').trim() : undefined,
          temperature: editForm.temperature !== '' ? Number(editForm.temperature) : undefined,
          pulseRate: editForm.pulseRate !== '' ? Number(editForm.pulseRate) : undefined,
          pulse: editForm.pulseRate !== '' ? Number(editForm.pulseRate) : undefined,
          respiratoryRate: editForm.respiratoryRate !== '' ? Number(editForm.respiratoryRate) : undefined,
          spo2: editForm.spo2 !== '' ? Number(editForm.spo2) : undefined,
          rbs: editForm.rbs !== '' ? Number(editForm.rbs) : undefined,
          cvs: editForm.cvs ? editForm.cvs.trim() : undefined,
          bilateralChest: editForm.bilateralChest ? editForm.bilateralChest.trim() : undefined,
          perAbdomen: editForm.perAbdomen ? editForm.perAbdomen.trim() : undefined
        }
      };
      await fetchRegistrations();
      setEditModal(null);

      if (andPrint) {
        openPrintModal(updatedReg);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update patient details');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleOpenFollowUpModal = (reg) => {
    setFollowUpModal(reg);
    setFollowUpDateInput(reg.followUpDate ? new Date(reg.followUpDate).toISOString().split('T')[0] : '');
    setFollowUpRemarksInput(reg.followUpRemarks || '');
    setNoFollowUpCheck(!reg.followUpDate);
  };

  const handleSaveFollowUpDate = async () => {
    if (!noFollowUpCheck && !followUpDateInput) {
      toast.error('Please select a follow-up date or check "No Follow Up"');
      return;
    }
    setSavingFollowUp(true);
    try {
      await client.put(`/patients/registrations/${followUpModal._id}/follow-up`, {
        followUpDate: noFollowUpCheck ? null : followUpDateInput,
        followUpRemarks: noFollowUpCheck ? '' : followUpRemarksInput,
        noFollowUp: noFollowUpCheck
      });
      toast.success('Follow-up date updated successfully');
      setFollowUpModal(null);
      fetchRegistrations();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update follow-up date');
    } finally {
      setSavingFollowUp(false);
    }
  };

  const [printMode, setPrintMode] = useState('patient_slip');

  const openPrintModal = async (reg) => {
    try {
      const { data } = await client.get(`/patients/${reg.patientId}`);
      // Merge specific registration/visit details from reg onto patient object
      const fullDetails = {
        ...data,
        doctorId: typeof reg.doctorId === 'object' && reg.doctorId !== null
          ? { ...reg.doctorId, doctorName: reg.doctorName || reg.doctorId?.doctorName || reg.doctorId?.username }
          : { doctorName: reg.doctorName, username: reg.doctorName, opdFees: reg.opdFee || data.opdFee },
        department: reg.department || data.department,
        visitType: reg.visitType || data.visitType,
        investigations: reg.investigations || [],
        labBillData: reg.labBillData || null,
        age: reg.age ?? data.age,
        dob: reg.dob || data.dob,
        registrationNumber: reg.registrationNumber || data.registrationNumber,
        appointmentNumber: reg.appointmentNumber || data.appointmentNumber,
        appointmentDate: reg.appointmentDate || data.appointmentDate,
        slot: reg.slot || data.slot,
        opdFee: reg.opdFee !== undefined ? reg.opdFee : (data.opdFee || 0),
        discountType: reg.discountType || data.discountType || 'none',
        discountValue: reg.discountValue !== undefined ? reg.discountValue : (data.discountValue || 0),
        discountAmount: reg.discountAmount !== undefined ? reg.discountAmount : (data.discountAmount || 0),
        netOpdFee: reg.netOpdFee !== undefined ? reg.netOpdFee : (data.netOpdFee || 0),
        paymentStatus: reg.paymentStatus || data.paymentStatus || 'Paid',
        paymentMode: reg.paymentMode || data.paymentMode || 'Cash',
        splitPayments: reg.splitPayments || data.splitPayments || null,
        mixedPayments: reg.mixedPayments || data.mixedPayments || null,
        billNumber: reg.billNumber || data.billNumber || null,
        isRefunded: Boolean(reg.isRefunded || reg.paymentStatus === 'Refunded'),
        refundAmount: reg.refundAmount !== undefined ? reg.refundAmount : (reg.netOpdFee || 0),
        refundRemarks: reg.refundRemarks || '',
        refundDate: reg.refundDate || null,
        refundReceiptNo: reg.refundReceiptNo || null,
        refundMode: reg.refundMode || null,
        refundedByName: reg.refundedByName || null
      };
      setPatientDetails(fullDetails);
      setPrintMode(fullDetails.isRefunded ? 'refund_slip' : 'patient_slip');
      setShowReceipt(true);
    } catch (error) {
      toast.error('Error loading patient documents');
    }
  };

  const handleOpenLabBillPrint = async (target) => {
    if (!target) return;
    let lb = target.labBillData || null;
    if (!lb || !Array.isArray(lb.tests) || lb.tests.length === 0) {
      try {
        const q = target.billNumber || target.uhid || target.mobile || '';
        if (q) {
          const { data } = await client.get(`/lab/bills?q=${encodeURIComponent(q)}`);
          const billsList = Array.isArray(data) ? data : (data?.bills || []);
          const matched = billsList.find(b =>
            (target.billNumber && (b.billNo === target.billNumber || b.labId === target.billNumber)) ||
            (target.uhid && b.patientId?.uhid === target.uhid)
          ) || billsList[0];
          if (matched) {
            const rawTests = Array.isArray(matched.tests) ? matched.tests : [];
            lb = {
              billNo: matched.billNo || matched.labId || target.billNumber,
              tests: rawTests.map((t, idx) => ({
                sno: idx + 1,
                name: typeof t === 'string' ? t : (t.testName || t.title || t.name || 'Investigation'),
                amount: Number(t.finalPrice ?? t.price ?? t.amount ?? 0)
              })),
              totalAmount: Number(matched.grandTotal ?? matched.totalAmount ?? target.netOpdFee ?? 0),
              amountPaid: Number(matched.amountPaid ?? matched.grandTotal ?? matched.totalAmount ?? target.netOpdFee ?? 0),
              balanceDue: Number(matched.dueAmount ?? 0),
              paymentMode: matched.paymentMode || target.paymentMode || 'Cash',
              referredBy: matched.referredBy || target.doctorName || 'Self',
              receivedBy: matched.receivedByName || matched.createdByName || '',
              billDate: matched.createdAt || target.registrationDate
            };
          }
        }
      } catch {
        // Fallback below
      }
    }

    let ageLabel = '-';
    if (target.dob) {
      const d = new Date(target.dob);
      if (!isNaN(d.getTime())) {
        const now = new Date();
        let yrs = now.getFullYear() - d.getFullYear();
        let mos = now.getMonth() - d.getMonth();
        if (now.getDate() < d.getDate()) mos -= 1;
        if (mos < 0) { yrs -= 1; mos += 12; }
        ageLabel = yrs <= 0 ? `${Math.max(0, mos)} MOS` : `${yrs} YRS`;
      }
    } else if (target.age !== undefined && target.age !== null && target.age !== '') {
      ageLabel = `${target.age} YRS`;
    }
    const gChar = String(target.gender || 'M').trim().charAt(0).toUpperCase() || 'M';
    const ageSex = `${ageLabel} / ${gChar}`;

    const billDt = lb?.billDate ? new Date(lb.billDate) : (target.registrationDate ? new Date(target.registrationDate) : new Date());
    const fallbackTests = Array.isArray(target.investigations) && target.investigations.length > 0
      ? target.investigations.map((name, idx) => ({ sno: idx + 1, name, amount: idx === 0 ? Number(target.netOpdFee || target.labFee || 0) : 0 }))
      : [{ sno: 1, name: 'Laboratory Investigations', amount: Number(target.netOpdFee || target.labFee || 0) }];

    const totalAmt = Number(lb?.totalAmount ?? target.netOpdFee ?? target.labFee ?? 0);
    setLabBillReceiptData({
      billNo: lb?.billNo || target.billNumber || target.registrationNumber || 'LAB',
      categoryBadge: 'LAB',
      patientName: target.patientName || 'Patient',
      ageSex,
      mobileNumber: target.mobile || '-',
      referredBy: lb?.referredBy || target.doctorName || 'Self',
      date: billDt.toLocaleDateString('en-GB'),
      time: billDt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }),
      receivedBy: lb?.receivedBy || '',
      paymentMode: lb?.paymentMode || target.paymentMode || 'Cash',
      investigations: (lb?.tests && lb.tests.length > 0) ? lb.tests : fallbackTests,
      totalAmount: totalAmt,
      amountPaid: Number(lb?.amountPaid ?? totalAmt),
      balanceDue: Number(lb?.balanceDue ?? 0)
    });
  };

  const handleOpenRefundModal = (reg) => {
    const defaultFee = reg.netOpdFee !== undefined && reg.netOpdFee !== null ? reg.netOpdFee : (reg.opdFee || 0);
    setRefundModal(reg);
    setRefundAmount(defaultFee > 0 ? String(defaultFee) : '0');
    setRefundRemark('');
    setRefundMode(reg.paymentMode && reg.paymentMode !== 'Pending' && reg.paymentMode !== 'Split' ? reg.paymentMode : 'Cash');
  };

  const handleProcessRefund = async () => {
    if (!refundRemark.trim()) {
      toast.error('Please enter a remark explaining the reason for the refund.');
      return;
    }
    const parsedAmt = parseFloat(refundAmount);
    if (isNaN(parsedAmt) || parsedAmt < 0) {
      toast.error('Please enter a valid refund amount.');
      return;
    }
    const maxPaid = refundModal.netOpdFee !== undefined && refundModal.netOpdFee !== null ? refundModal.netOpdFee : (refundModal.opdFee || 0);
    if (maxPaid > 0 && parsedAmt > maxPaid) {
      toast.error(`Refund amount cannot exceed the paid OPD fee of ₹${maxPaid}.`);
      return;
    }

    setProcessingRefund(true);
    try {
      const { data } = await client.post(`/patients/registrations/${refundModal._id}/refund`, {
        remark: refundRemark.trim(),
        refundAmount: parsedAmt,
        refundMode
      });

      toast.success(data.message || 'Refund processed successfully!');

      const docName = refundModal.doctorName || refundModal.doctorId?.doctorName || refundModal.doctorId?.username || 'Doctor';
      const refundPatientDetails = {
        ...refundModal,
        patientName: refundModal.patientName,
        uhid: refundModal.uhid,
        mobile: refundModal.mobile,
        gender: refundModal.gender,
        dob: refundModal.dob,
        address: refundModal.address,
        department: refundModal.department,
        doctorId: typeof refundModal.doctorId === 'object' && refundModal.doctorId !== null
          ? { ...refundModal.doctorId, doctorName: docName }
          : { doctorName: docName, username: docName, opdFees: refundModal.opdFee },
        registrationNumber: refundModal.registrationNumber,
        billNumber: refundModal.billNumber,
        opdFee: refundModal.opdFee,
        discountType: refundModal.discountType,
        discountValue: refundModal.discountValue,
        discountAmount: refundModal.discountAmount,
        netOpdFee: refundModal.netOpdFee,
        paymentStatus: 'Refunded',
        isRefunded: true,
        refundAmount: data.refundDetails?.refundAmount !== undefined ? data.refundDetails.refundAmount : parsedAmt,
        refundRemarks: data.refundDetails?.refundRemarks || refundRemark.trim(),
        refundDate: data.refundDetails?.refundDate || new Date(),
        refundReceiptNo: data.refundDetails?.refundReceiptNo || `REF-${Date.now().toString().slice(-6)}`,
        refundMode: data.refundDetails?.refundMode || refundMode,
        refundedByName: data.refundDetails?.refundedByName || 'Receptionist'
      };

      setRefundModal(null);
      await fetchRegistrations();

      // Automatically open and print the Refund Slip!
      setPatientDetails(refundPatientDetails);
      setPrintMode('refund_slip');
      setShowReceipt(true);

      setTimeout(() => {
        handlePrintDocument('refund_slip');
      }, 350);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to process refund');
    } finally {
      setProcessingRefund(false);
    }
  };

  const handlePrintRefundSlip = async (reg) => {
    try {
      const { data } = await client.get(`/patients/${reg.patientId}`);
      const docName = reg.doctorName || reg.doctorId?.doctorName || reg.doctorId?.username || 'Doctor';
      const fullDetails = {
        ...data,
        patientName: reg.patientName || data.patientName,
        uhid: reg.uhid || data.uhid,
        mobile: reg.mobile || data.mobile,
        gender: reg.gender || data.gender,
        dob: reg.dob || data.dob,
        address: reg.address || data.address,
        department: reg.department || data.department,
        doctorId: typeof reg.doctorId === 'object' && reg.doctorId !== null
          ? { ...reg.doctorId, doctorName: docName }
          : { doctorName: docName, username: docName, opdFees: reg.opdFee || data.opdFee },
        registrationNumber: reg.registrationNumber || data.registrationNumber,
        appointmentNumber: reg.appointmentNumber || data.appointmentNumber,
        appointmentDate: reg.appointmentDate || data.appointmentDate,
        slot: reg.slot || data.slot,
        opdFee: reg.opdFee !== undefined ? reg.opdFee : (data.opdFee || 0),
        discountType: reg.discountType || data.discountType || 'none',
        discountValue: reg.discountValue !== undefined ? reg.discountValue : (data.discountValue || 0),
        discountAmount: reg.discountAmount !== undefined ? reg.discountAmount : (data.discountAmount || 0),
        netOpdFee: reg.netOpdFee !== undefined ? reg.netOpdFee : (data.netOpdFee || 0),
        billNumber: reg.billNumber || data.billNumber || null,
        paymentStatus: 'Refunded',
        isRefunded: true,
        refundAmount: reg.refundAmount !== undefined ? reg.refundAmount : (reg.netOpdFee || 0),
        refundRemarks: reg.refundRemarks || 'Patient refund processed at reception',
        refundDate: reg.refundDate || reg.registrationDate,
        refundReceiptNo: reg.refundReceiptNo || `REF-${reg.registrationNumber || ''}`,
        refundMode: reg.refundMode || reg.paymentMode || 'Cash',
        refundedByName: reg.refundedByName || 'Receptionist'
      };
      setPatientDetails(fullDetails);
      setPrintMode('refund_slip');
      setShowReceipt(true);
      setTimeout(() => {
        handlePrintDocument('refund_slip');
      }, 350);
    } catch (error) {
      toast.error('Error loading patient documents for refund slip');
    }
  };

  const handlePrintDocument = async (modeToPrint) => {
    setPrintMode(modeToPrint);
    setTimeout(async () => {
      if (receiptRef.current) {
        try {
          const canvas = await html2canvas(receiptRef.current, {
            scale: 2, useCORS: true, backgroundColor: '#ffffff', imageTimeout: 20000
          });
          const imgData = canvas.toDataURL('image/png');
          const pdf = new jsPDF('p', 'mm', 'a4');
          const pdfWidth = pdf.internal.pageSize.getWidth();
          const drawHeight = (canvas.height * pdfWidth) / canvas.width;
          pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, drawHeight);
          pdf.autoPrint();
          const docTitle = modeToPrint === 'bill_receipt' ? 'Payment Receipt' : (modeToPrint === 'refund_slip' ? 'Refund Voucher' : 'Prescription Slip');
          openPdfPrintWindow(pdf, docTitle);
        } catch (error) {
          toast.error('Error printing document. Please try again.');
        }
      }
    }, 150);
  };

  const filterByToday = () => {
    setFromDate(todayStr);
    setToDate(todayStr);
  };

  const filterByMonth = () => {
    setFromDate(firstDayStr);
    setToDate(todayStr);
  };

  const filterByAll = () => {
    setFromDate('');
    setToDate('');
  };

  const [hoveredBox, setHoveredBox] = useState(null);

  const isTodayActive = fromDate === todayStr && (toDate === todayStr || !toDate);
  const isMonthActive = fromDate === firstDayStr && (toDate === todayStr || !toDate);
  const isAllActive = !fromDate && !toDate;

  useHeader({ onRefresh: fetchRegistrations });

  return (
    <>
      <div className={`space-y-5 ${showReceipt ? 'no-print print:hidden' : ''}`}>
      {/* Statistics Cards with Interactive Quick Filters */}
      <div className="grid gap-4 grid-cols-1 sm:grid-cols-3">
        {/* Today's Patients Box */}
        <div
          onClick={filterByToday}
          onMouseEnter={() => setHoveredBox('today')}
          onMouseLeave={() => setHoveredBox(null)}
          style={{
            backgroundColor: (hoveredBox === 'today' || isTodayActive) ? '#f97316' : '#ffffff',
            color: (hoveredBox === 'today' || isTodayActive) ? '#ffffff' : '#111827',
            borderColor: (hoveredBox === 'today' || isTodayActive) ? '#ea580c' : '#e5e7eb'
          }}
          className="rounded-2xl p-4 flex items-center gap-3.5 cursor-pointer transition-all duration-200 shadow-2xs hover:shadow-xl hover:scale-[1.02] active:scale-[0.98] border"
        >
          <div
            style={{
              backgroundColor: (hoveredBox === 'today' || isTodayActive) ? 'rgba(255,255,255,0.25)' : '#ffedd5',
              color: (hoveredBox === 'today' || isTodayActive) ? '#ffffff' : '#ea580c'
            }}
            className="p-3 rounded-xl transition-colors"
          >
            <Calendar className="h-5 w-5" />
          </div>
          <div>
            <p
              style={{ color: (hoveredBox === 'today' || isTodayActive) ? '#ffedd5' : '#6b7280' }}
              className="text-xs font-extrabold uppercase tracking-wider transition-colors"
            >
              Today's Patients
            </p>
            <p
              style={{ color: (hoveredBox === 'today' || isTodayActive) ? '#ffffff' : '#111827' }}
              className="text-2xl font-black transition-colors"
            >
              {stats.totalToday || 0}
            </p>
          </div>
        </div>

        {/* This Month's Patients Box */}
        <div
          onClick={filterByMonth}
          onMouseEnter={() => setHoveredBox('month')}
          onMouseLeave={() => setHoveredBox(null)}
          style={{
            backgroundColor: (hoveredBox === 'month' || isMonthActive) ? '#2563eb' : '#ffffff',
            color: (hoveredBox === 'month' || isMonthActive) ? '#ffffff' : '#111827',
            borderColor: (hoveredBox === 'month' || isMonthActive) ? '#1d4ed8' : '#e5e7eb'
          }}
          className="rounded-2xl p-4 flex items-center gap-3.5 cursor-pointer transition-all duration-200 shadow-2xs hover:shadow-xl hover:scale-[1.02] active:scale-[0.98] border"
        >
          <div
            style={{
              backgroundColor: (hoveredBox === 'month' || isMonthActive) ? 'rgba(255,255,255,0.25)' : '#dbeafe',
              color: (hoveredBox === 'month' || isMonthActive) ? '#ffffff' : '#2563eb'
            }}
            className="p-3 rounded-xl transition-colors"
          >
            <FileText className="h-5 w-5" />
          </div>
          <div>
            <p
              style={{ color: (hoveredBox === 'month' || isMonthActive) ? '#dbeafe' : '#6b7280' }}
              className="text-xs font-extrabold uppercase tracking-wider transition-colors"
            >
              This Month
            </p>
            <p
              style={{ color: (hoveredBox === 'month' || isMonthActive) ? '#ffffff' : '#111827' }}
              className="text-2xl font-black transition-colors"
            >
              {stats.totalMonth || 0}
            </p>
          </div>
        </div>

        {/* Total Registrations Box */}
        <div
          onClick={filterByAll}
          onMouseEnter={() => setHoveredBox('all')}
          onMouseLeave={() => setHoveredBox(null)}
          style={{
            backgroundColor: (hoveredBox === 'all' || isAllActive) ? '#059669' : '#ffffff',
            color: (hoveredBox === 'all' || isAllActive) ? '#ffffff' : '#111827',
            borderColor: (hoveredBox === 'all' || isAllActive) ? '#047857' : '#e5e7eb'
          }}
          className="rounded-2xl p-4 flex items-center gap-3.5 cursor-pointer transition-all duration-200 shadow-2xs hover:shadow-xl hover:scale-[1.02] active:scale-[0.98] border"
        >
          <div
            style={{
              backgroundColor: (hoveredBox === 'all' || isAllActive) ? 'rgba(255,255,255,0.25)' : '#d1fae5',
              color: (hoveredBox === 'all' || isAllActive) ? '#ffffff' : '#059669'
            }}
            className="p-3 rounded-xl transition-colors"
          >
            <Users className="h-5 w-5" />
          </div>
          <div>
            <p
              style={{ color: (hoveredBox === 'all' || isAllActive) ? '#d1fae5' : '#6b7280' }}
              className="text-xs font-extrabold uppercase tracking-wider transition-colors"
            >
              Total Registrations
            </p>
            <p
              style={{ color: (hoveredBox === 'all' || isAllActive) ? '#ffffff' : '#111827' }}
              className="text-2xl font-black transition-colors"
            >
              {stats.totalFiltered || totalRecords || 0}
            </p>
            {(stats.revisitFreeTotal > 0 || stats.revisitBilledTotal > 0) && (
              <p className="text-[10px] font-bold mt-0.5" style={{ color: (hoveredBox === 'all' || isAllActive) ? '#d1fae5' : '#6b7280' }}>
                Free Revisit: {stats.revisitFreeTotal || 0} | Revisit Billed: {stats.revisitBilledTotal || 0}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Collection vs Credit Separation Tabs + Daily Cash Closing Button */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-2 rounded-2xl border border-orange-100 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'all', label: 'All Visits' },
            { id: 'collections', label: 'Actual Collections' },
            { id: 'credit', label: 'Credit Bills (Unpaid)' },
            { id: 'partial', label: 'Partially Paid Bills' },
            { id: 'settled', label: 'Settled Bills' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCreditFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
                creditFilter === tab.id
                  ? 'bg-orange-500 text-white shadow-xs'
                  : 'text-gray-600 hover:bg-orange-50 hover:text-orange-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={handleOpenDailyClosing}
          className="px-3.5 py-1.5 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
        >
          <IndianRupee className="h-3.5 w-3.5" /> Daily Cash Closing
        </button>
      </div>

      {/* Filters Bar */}
      <div className="card p-3 sm:p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8 gap-3 items-end">
          {/* Unified Search Bar */}
          <div className="sm:col-span-2">
            <label className="text-[10px] font-bold uppercase text-gray-500 mb-1 block">
              Search Patient (UHID / Reg# / Name)
            </label>
            <div className="relative">
              <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
              <input
                type="text"
                className="input py-1.5 pl-9 pr-8 text-xs font-medium w-full"
                placeholder="Search UHID, Reg#, Patient Name..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
                  title="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* From Date */}
          <div>
            <label className="text-[10px] font-bold uppercase text-gray-500 mb-1 block">From Date</label>
            <input
              type="date"
              className="input py-1.5 text-xs font-medium w-full"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
          </div>

          {/* To Date */}
          <div>
            <label className="text-[10px] font-bold uppercase text-gray-500 mb-1 block">To Date</label>
            <input
              type="date"
              className="input py-1.5 text-xs font-medium w-full"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
          </div>

          {/* Doctor */}
          <div>
            <label className="text-[10px] font-bold uppercase text-gray-500 mb-1 block">Doctor</label>
            <select
              className="input py-1.5 text-xs font-medium w-full"
              value={filterDoctorId}
              onChange={(e) => setFilterDoctorId(e.target.value)}
            >
              <option value="">All Doctors</option>
              {allAvailableDoctors.map((doc) => (
                <option key={doc._id} value={doc._id}>
                  {doc.role === 'nursing' ? '' : 'Dr. '}{doc.doctorName || doc.username}{doc.department ? ` (${doc.department})` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Payment Mode */}
          <div>
            <label className="text-[10px] font-bold uppercase text-gray-500 mb-1 block">Payment Mode</label>
            <select
              className="input py-1.5 text-xs font-medium w-full"
              value={filterPaymentMode}
              onChange={(e) => setFilterPaymentMode(e.target.value)}
            >
              <option value="">All Payments</option>
              {PAYMENT_MODES.map((mode) => (
                <option key={mode} value={mode}>{mode}</option>
              ))}
            </select>
          </div>

          {/* Visit Type (OPD / Lab) */}
          <div>
            <label className="text-[10px] font-bold uppercase text-gray-500 mb-1 block">Type (OPD / Lab)</label>
            <select
              className="input py-1.5 text-xs font-medium w-full"
              value={filterVisitType}
              onChange={(e) => setFilterVisitType(e.target.value)}
            >
              <option value="">All Types</option>
              <option value="OPD">OPD</option>
              <option value="Lab">Lab</option>
            </select>
          </div>

          {/* Service Category */}
          <div>
            <label className="text-[10px] font-bold uppercase text-gray-500 mb-1 block">Service Category</label>
            <select
              className="input py-1.5 text-xs font-medium w-full"
              value={filterServiceCategory}
              onChange={(e) => setFilterServiceCategory(e.target.value)}
            >
              <option value="">All Categories</option>
              {serviceCategoriesList.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          {/* How Did You Hear About Us? */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[10px] font-bold uppercase text-gray-500 block truncate">How Did You Hear?</label>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-[10px] font-bold text-red-500 hover:text-red-700 cursor-pointer ml-auto shrink-0"
                >
                  Clear All
                </button>
              )}
            </div>
            <select
              className="input py-1.5 text-xs font-medium w-full"
              value={filterReferralSource}
              onChange={(e) => setFilterReferralSource(e.target.value)}
            >
              <option value="">All Sources</option>
              {REFERRAL_SOURCES.map((src) => (
                <option key={src} value={src}>{src}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Registrations Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[950px] text-left text-sm">
            <thead className="bg-orange-100/70 text-xs uppercase text-orange-900">
              <tr>
                <th className="p-3">Registration #</th>
                <th className="p-3">UHID</th>
                <th className="p-3">Patient Name</th>
                <th className="p-3">Reg. Date</th>
                <th className="p-3">Follow Up Date</th>
                <th className="p-3">Department</th>
                <th className="p-3">Doctor</th>
                <th className="p-3">Payment Mode</th>
                <th className="p-3">Status</th>
                <th className="p-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={10} className="p-8">
                    <SkeletonTable rows={pageSize > 10 ? 10 : pageSize} columns={10} className="w-full" />
                  </td>
                </tr>
              ) : registrations.length === 0 ? (
                <tr>
                  <td colSpan={10} className="p-12 text-center">
                    <div className="flex flex-col items-center justify-center gap-2 text-gray-400">
                      <Users className="h-10 w-10 text-gray-300" />
                      <p className="font-bold text-gray-600 text-sm">No patients found</p>
                      <p className="text-xs text-gray-400">Try adjusting your search or filters.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                registrations.map((reg, idx) => (
                  <tr key={reg._id} className="border-t border-orange-50">
                    <td className="p-3 font-mono font-bold text-xs text-blue-700">{reg.registrationNumber}</td>
                    <td className="p-3 font-bold text-orange-700 text-xs">{formatUhid(reg.uhid)}</td>
                    <td className="p-3">
                      <div className="font-bold text-gray-800 flex flex-wrap items-center gap-1.5">
                        <span>{reg.patientName}</span>
                        {reg.revisitType === 'Free Revisit' ? (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200 text-[9px] font-black uppercase">
                            Free Revisit{reg.visitNumber ? ` • Visit #${reg.visitNumber}` : ''}
                          </span>
                        ) : reg.revisitType === 'Revisit Billed' ? (
                          <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 border border-purple-200 text-[9px] font-black uppercase">
                            Revisit Billed{reg.visitNumber ? ` • Visit #${reg.visitNumber}` : ''}
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[9px] font-black uppercase">
                            First Visit
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-gray-500 flex flex-wrap items-center gap-2 mt-1">
                        <span className="font-mono font-semibold">Mob: {reg.mobile || 'N/A'}</span>
                        {reg.aadhaar && (
                          <>
                            <span className="text-gray-300">•</span>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(reg.aadhaar);
                                toast.success('Aadhaar copied to clipboard!');
                              }}
                              className="text-blue-600 hover:text-blue-800 hover:bg-blue-50 p-1 rounded-md transition-colors flex items-center cursor-pointer border-none bg-transparent"
                              title={`Copy Aadhaar Number (${reg.aadhaar})`}
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                    <td className="p-3 text-xs">
                      {reg.registrationDate ? new Date(reg.registrationDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-'}
                      <br />
                      <span className="text-gray-400 text-[10px]">
                        {reg.registrationDate ? new Date(reg.registrationDate).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : ''}
                      </span>
                      {reg.visitNumber > 1 && reg.firstVisitDate && (() => {
                        const firstD = new Date(reg.firstVisitDate);
                        const curD = reg.registrationDate ? new Date(reg.registrationDate) : new Date();
                        const fDay = new Date(firstD.getFullYear(), firstD.getMonth(), firstD.getDate());
                        const cDay = new Date(curD.getFullYear(), curD.getMonth(), curD.getDate());
                        const diffDays = Math.max(0, Math.floor((cDay - fDay) / (1000 * 60 * 60 * 24)));
                        return (
                          <div className="text-[10px] font-semibold text-indigo-600 mt-0.5">
                            First Visit: {firstD.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })} ({diffDays === 0 ? 'Same Day' : `${diffDays} day${diffDays === 1 ? '' : 's'} gap`})
                          </div>
                        );
                      })()}
                    </td>
                    <td className="p-3 text-xs">
                      {reg.followUpDate ? (
                        <div className="flex flex-col items-start gap-0.5">
                          <span className="font-bold text-gray-800">
                            {new Date(reg.followUpDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                          </span>
                          <span className={`inline-block px-1.5 py-0.2 rounded text-[9px] font-extrabold uppercase ${
                            reg.followUpSource === 'doctor' ? 'bg-blue-100 text-blue-700' : 'bg-orange-100 text-orange-700'
                          }`}>
                            {reg.followUpSource === 'doctor' ? 'Doc' : 'Recp'}
                          </span>
                        </div>
                      ) : (
                        <span className="text-gray-400 text-xs italic font-medium">No Follow Up</span>
                      )}
                    </td>
                    <td className="p-3 text-xs">
                      {reg.visitType === 'Lab' || reg.slot === 'Lab Walk-in' || (reg.department && reg.department.toLowerCase().includes('lab')) ? (
                        <div className="flex flex-col">
                          <span className="font-semibold text-gray-800">Laboratory</span>
                          {Array.isArray(reg.investigations) && reg.investigations.length > 0 && (
                            <span className="text-[11px] text-indigo-700 font-semibold mt-0.5 leading-snug">
                              {reg.investigations.join(', ')}
                            </span>
                          )}
                        </div>
                      ) : (
                        reg.department || 'General'
                      )}
                    </td>
                    <td className="p-3 text-xs">
                      {reg.doctorName
                        ? (
                          <div className="flex flex-col">
                            <span className="font-medium text-gray-900">
                              {reg.doctorName.toLowerCase().startsWith('dr') ? reg.doctorName : `Dr. ${reg.doctorName}`}
                            </span>
                            {reg.isVisitingDoctor && (
                              <span className="text-[10px] text-orange-600 font-bold mt-0.5">
                                Visiting Specialist
                              </span>
                            )}
                          </div>
                        )
                        : (reg.visitType === 'Lab' || reg.department === 'Laboratory' || (reg.department && reg.department.toLowerCase().includes('lab')) ? 'Self / Lab' : 'Self')}
                    </td>
                     <td className="p-3 text-xs">
                       <div className="flex flex-col gap-0.5">
                         {reg.billPaymentStatus === 'Unpaid' ? (
                           <>
                             <span className="inline-flex w-fit px-1.5 py-0.5 rounded bg-red-100 text-red-800 border border-red-200 text-[10px] font-black uppercase">
                               Credit (Unpaid)
                             </span>
                             <span className="text-[10px] text-red-700 font-bold">
                               Due: ₹{Number(reg.billDueAmount || reg.netOpdFee || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                             </span>
                           </>
                         ) : reg.billPaymentStatus === 'Partial' ? (
                           <>
                             <span className="font-bold text-gray-800">{reg.paymentMode || 'Cash'} (Partial)</span>
                             <span className="text-[10px] text-green-700 font-bold">
                               Paid: ₹{Number(reg.paidAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                             </span>
                             <span className="text-[10px] text-amber-700 font-bold">
                               Due: ₹{Number(reg.billDueAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                             </span>
                           </>
                         ) : (
                           <>
                             <span className="font-bold text-gray-800">{reg.paymentMode || 'Cash'}</span>
                             <span className="text-[10px] text-green-700 font-bold">
                               ₹{Number(reg.paidAmount !== undefined ? reg.paidAmount : (reg.netOpdFee || reg.labFee || reg.billAmount || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                             </span>
                           </>
                         )}
                       </div>
                     </td>
                    <td className="p-3">
                      <div className="flex flex-col items-start gap-1">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          reg.consultationStatus === 'completed' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'
                        }`}>
                          {reg.consultationStatus === 'completed' ? 'Completed' : 'Pending'}
                        </span>
                        {(reg.paymentStatus === 'Refunded' || reg.isRefunded) && (
                          <span 
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-red-100 text-red-700 border border-red-200 shadow-2xs"
                            title={`Refunded: ₹${Number(reg.refundAmount || reg.netOpdFee || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}${reg.refundRemarks ? ` • ${reg.refundRemarks}` : ''}`}
                          >
                            <RotateCcw className="h-2.5 w-2.5 stroke-[2.5]" /> Refunded
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="p-3 relative action-menu-container">
                      <button
                        onClick={(e) => {
                          if (activeMenuId === reg._id) {
                            setActiveMenuId(null);
                            return;
                          }
                          const rect = e.currentTarget.getBoundingClientRect();
                          const menuHeight = 290;
                          const spaceBelow = window.innerHeight - rect.bottom;
                          const openUpwards = spaceBelow < menuHeight && rect.top > spaceBelow;
                          setMenuPosition({
                            top: openUpwards ? null : rect.bottom + 6,
                            bottom: openUpwards ? window.innerHeight - rect.top + 6 : null,
                            right: Math.max(12, window.innerWidth - rect.right)
                          });
                          setActiveMenuId(reg._id);
                        }}
                        className="p-1.5 hover:bg-orange-100/70 text-gray-700 hover:text-orange-700 rounded-lg transition-colors border border-orange-200/80 bg-white shadow-sm flex items-center justify-center"
                        title="Actions"
                      >
                        <MoreVertical className="h-4 w-4" />
                      </button>

                      {activeMenuId === reg._id && (
                        <div
                          style={{
                            top: menuPosition.top !== null ? `${menuPosition.top}px` : 'auto',
                            bottom: menuPosition.bottom !== null ? `${menuPosition.bottom}px` : 'auto',
                            right: `${menuPosition.right}px`
                          }}
                          className="fixed z-[9999] w-48 max-h-[80vh] overflow-y-auto bg-white rounded-xl shadow-2xl border border-orange-100 py-1.5 space-y-0.5 animate-in fade-in zoom-in-95 duration-100"
                        >
                          <button
                            onClick={() => {
                              setActiveMenuId(null);
                              handleOpenEditModal(reg);
                            }}
                            className="w-full px-3 py-1.5 text-xs font-bold text-gray-700 hover:bg-orange-50 hover:text-orange-600 flex items-center gap-2 text-left transition-colors"
                          >
                            <Pencil className="h-3.5 w-3.5 text-blue-600" /> Edit
                          </button>
                          <button
                            onClick={() => {
                              setActiveMenuId(null);
                              handleOpenFollowUpModal(reg);
                            }}
                            className="w-full px-3 py-1.5 text-xs font-bold text-gray-700 hover:bg-orange-50 hover:text-orange-600 flex items-center gap-2 text-left transition-colors"
                          >
                            <CalendarCheck className="h-3.5 w-3.5 text-orange-600" /> Follow Up Date
                          </button>
                          <button
                            onClick={() => {
                              setActiveMenuId(null);
                              openVisitHistory(reg.uhid, reg.patientName);
                            }}
                            className="w-full px-3 py-1.5 text-xs font-bold text-gray-700 hover:bg-orange-50 hover:text-orange-600 flex items-center gap-2 text-left transition-colors"
                          >
                            <Clock className="h-3.5 w-3.5 text-gray-500" /> History
                          </button>
                          <button
                            onClick={() => {
                              setActiveMenuId(null);
                              openPrintModal(reg);
                            }}
                            className="w-full px-3 py-1.5 text-xs font-bold text-gray-700 hover:bg-orange-50 hover:text-orange-600 flex items-center gap-2 text-left transition-colors cursor-pointer"
                          >
                            <Printer className="h-3.5 w-3.5 text-green-600" /> Print Documents
                          </button>
                          {reg.billDueAmount > 0 && reg.labBillId && (
                            <button
                              onClick={() => {
                                setActiveMenuId(null);
                                handleOpenCollectCredit(reg);
                              }}
                              className="w-full px-3 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-50 flex items-center gap-2 text-left transition-colors cursor-pointer"
                            >
                              <Coins className="h-3.5 w-3.5 text-emerald-600" /> Collect Credit (₹{Number(reg.billDueAmount).toFixed(0)})
                            </button>
                          )}
                          {(reg.visitType === 'Lab' || reg.department === 'Laboratory' || (reg.department && reg.department.toLowerCase().includes('lab')) || reg.labBillData) && (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveMenuId(null);
                                handleOpenLabBillPrint(reg);
                              }}
                              className="w-full px-3 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-50 flex items-center gap-2 text-left transition-colors cursor-pointer"
                            >
                              <Printer className="h-3.5 w-3.5 text-emerald-600" /> Print Lab Bill
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setActiveMenuId(null);
                              const fName = reg.patientName?.split(' ')[0] || '';
                              const lName = reg.patientName?.split(' ').slice(1).join(' ') || '';
                              let resolvedAge = reg.age ?? reg.patientAge ?? reg.ageYears ?? '';
                              if (reg.dob) {
                                const d = new Date(reg.dob);
                                if (!isNaN(d.getTime())) {
                                  const now = new Date();
                                  let yrs = now.getFullYear() - d.getFullYear();
                                  let mos = now.getMonth() - d.getMonth();
                                  if (now.getDate() < d.getDate()) mos -= 1;
                                  if (mos < 0) yrs -= 1;
                                  if (yrs >= 0 && yrs <= 150) resolvedAge = String(yrs);
                                }
                              }
                              const params = new URLSearchParams({
                                patientId: reg.patientId || reg._id || '',
                                uhid: reg.uhid || '',
                                firstName: fName,
                                lastName: lName,
                                mobile: reg.mobile || reg.phone || reg.contactNumber || '',
                                gender: reg.gender || '',
                                age: resolvedAge ? String(resolvedAge) : '',
                                ref: reg.doctorName ? (String(reg.doctorName).trim().toLowerCase().startsWith('dr.') ? reg.doctorName : `Dr. ${reg.doctorName}`) : '',
                                autoDoctorLab: '1'
                              });
                              navigate(`/reception/lab-billing?${params.toString()}`);
                            }}
                            className="w-full px-3 py-1.5 text-xs font-bold text-gray-700 hover:bg-orange-50 hover:text-orange-600 flex items-center gap-2 text-left transition-colors cursor-pointer"
                          >
                            <FlaskConical className="h-3.5 w-3.5 text-orange-600" /> Create Lab Bill
                          </button>
                          <div className="border-t border-orange-50 my-1"></div>
                          {reg.paymentStatus === 'Refunded' || reg.isRefunded ? (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveMenuId(null);
                                handlePrintRefundSlip(reg);
                              }}
                              className="w-full px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50 flex items-center gap-2 text-left transition-colors cursor-pointer"
                            >
                              <Printer className="h-3.5 w-3.5 text-red-600" /> Print Refund Slip
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveMenuId(null);
                                handleOpenRefundModal(reg);
                              }}
                              className="w-full px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50 flex items-center gap-2 text-left transition-colors cursor-pointer"
                            >
                              <RotateCcw className="h-3.5 w-3.5 text-red-600" /> Refund
                            </button>
                          )}
                          <button
                            onClick={() => {
                              setActiveMenuId(null);
                              handleDeletePatient(reg.patientId);
                            }}
                            className="w-full px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50 flex items-center gap-2 text-left transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-red-600" /> Delete
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Enterprise Server-Side Pagination Footer */}
        <div className="px-5 py-3.5 bg-white border-t border-orange-100 flex flex-col sm:flex-row items-center justify-between gap-4 select-none">
          {/* Left: Rows Per Page Dropdown */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-gray-500">Rows per page:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="input py-1 px-2.5 text-xs font-bold w-auto border-orange-200 focus:ring-orange-500 bg-orange-50/30 rounded-lg cursor-pointer"
            >
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>

          {/* Center: Showing X–Y of Z patients */}
          <div className="text-xs font-bold text-gray-700 text-center">
            {totalRecords === 0 ? (
              <span>Showing 0 of 0 patients</span>
            ) : (
              <span>
                Showing <span className="text-gray-900 font-extrabold">{((currentPage - 1) * pageSize + 1).toLocaleString()}</span>–
                <span className="text-gray-900 font-extrabold">{Math.min(currentPage * pageSize, totalRecords).toLocaleString()}</span> of{' '}
                <span className="text-orange-600 font-extrabold">{totalRecords.toLocaleString()}</span> patients
              </span>
            )}
          </div>

          {/* Right: Modern Pagination Controls */}
          <div className="flex items-center gap-1.5">
            {/* Previous Button */}
            <button
              type="button"
              onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
              disabled={currentPage === 1 || loading}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold border border-orange-200/80 bg-white text-gray-700 hover:bg-orange-50 hover:text-orange-600 hover:border-orange-300 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-white disabled:hover:text-gray-700 disabled:hover:border-orange-200/80 transition-all duration-200 shadow-xs cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Previous</span>
            </button>

            {/* Page Numbers */}
            <div className="flex items-center gap-1">
              {getPaginationRange(currentPage, totalPages).map((p, idx) => {
                if (p === '...') {
                  return (
                    <span key={`dots-${idx}`} className="px-2 py-1 text-xs font-bold text-gray-400 select-none">
                      ...
                    </span>
                  );
                }
                const isActive = p === currentPage;
                return (
                  <button
                    key={`page-${p}`}
                    type="button"
                    onClick={() => setCurrentPage(p)}
                    disabled={loading}
                    className={`min-w-[32px] h-8 px-2 rounded-lg text-xs font-bold transition-all duration-200 flex items-center justify-center cursor-pointer ${
                      isActive
                        ? 'bg-orange-500 text-white shadow-md shadow-orange-500/25 border border-orange-500'
                        : 'bg-white text-gray-700 border border-orange-200/60 hover:bg-orange-50 hover:text-orange-600 hover:border-orange-300'
                    }`}
                  >
                    {p}
                  </button>
                );
              })}
            </div>

            {/* Next Button */}
            <button
              type="button"
              onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
              disabled={currentPage >= totalPages || totalPages === 0 || loading}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold border border-orange-200/80 bg-white text-gray-700 hover:bg-orange-50 hover:text-orange-600 hover:border-orange-300 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-white disabled:hover:text-gray-700 disabled:hover:border-orange-200/80 transition-all duration-200 shadow-xs cursor-pointer"
            >
              <span className="hidden sm:inline">Next</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Edit Patient Modal */}
      {editModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-xl w-full max-h-[90vh] overflow-y-auto border border-orange-100 shadow-2xl space-y-4">
            <div className="flex justify-between items-center border-b border-orange-100 pb-3">
              <div>
                <h2 className="font-extrabold text-gray-900 text-lg">Edit Patient Details</h2>
                <p className="text-xs text-gray-500">
                  UHID: {formatUhid(editModal.uhid)} | Reg#: {editModal.registrationNumber}
                </p>
              </div>
              <button
                onClick={() => setEditModal(null)}
                className="text-gray-400 hover:text-gray-600 p-1 hover:bg-orange-50 rounded-lg"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {loadingEdit ? (
              <div className="p-8 text-center text-gray-400">Loading patient details...</div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-bold uppercase text-gray-500">Patient Name *</label>
                    <input
                      className="input text-xs py-2"
                      value={editForm.patientName}
                      onChange={(e) => setEditForm({ ...editForm, patientName: e.target.value })}
                      placeholder="Patient Name"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase text-gray-500">Mobile Number *</label>
                    <input
                      className="input text-xs py-2"
                      value={editForm.mobile}
                      onChange={(e) => setEditForm({ ...editForm, mobile: e.target.value })}
                      placeholder="10-digit mobile number"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase text-gray-500">Aadhaar Number (Optional)</label>
                    <input
                      className="input text-xs py-2"
                      value={editForm.aadhaar}
                      onChange={(e) => setEditForm({ ...editForm, aadhaar: e.target.value })}
                      placeholder="12-digit Aadhaar number"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase text-gray-500">Age (Years / Months) *</label>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="relative">
                        <input
                          type="number"
                          className="input text-xs py-2 pr-9"
                          placeholder="0"
                          min="0"
                          max="150"
                          value={editForm.age}
                          onChange={(e) => setEditForm({ ...editForm, age: e.target.value })}
                        />
                        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-extrabold uppercase text-gray-400">Yrs</span>
                      </div>
                      <div className="relative">
                        <input
                          type="number"
                          className="input text-xs py-2 pr-9"
                          placeholder="0"
                          min="0"
                          max="11"
                          value={editForm.ageMonths ?? ''}
                          onChange={(e) => setEditForm({ ...editForm, ageMonths: e.target.value })}
                        />
                        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-extrabold uppercase text-gray-400">Mos</span>
                      </div>
                    </div>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase text-gray-500">Gender *</label>
                    <select
                      className="input text-xs py-2"
                      value={editForm.gender}
                      onChange={(e) => setEditForm({ ...editForm, gender: e.target.value })}
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase text-gray-500">Category</label>
                    <select
                      className="input text-xs py-2"
                      value={editForm.category}
                      onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
                    >
                      <option value="General">General</option>
                      <option value="Staff">Staff</option>
                      <option value="EWS">EWS</option>
                      <option value="Corporate">Corporate</option>
                      <option value="Insurance">Insurance</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-[10px] font-bold uppercase text-gray-500">Address</label>
                    <textarea
                      className="input text-xs py-2 min-h-[60px]"
                      value={editForm.address}
                      onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                      placeholder="Patient address"
                    />
                  </div>

                  <div className="sm:col-span-2 pt-2 border-t border-orange-100">
                    <div className="flex items-center gap-1.5 mb-2">
                      <Activity className="h-4 w-4 text-orange-600" />
                      <span className="text-xs font-bold text-gray-800">Patient Vitals (Optional)</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-orange-50/50 p-3 rounded-2xl border border-orange-100">
                      <div>
                        <label className="text-[10px] font-bold uppercase text-gray-500">Weight (kg)</label>
                        <input
                          type="number"
                          step="0.1"
                          className="input text-xs py-1.5 bg-white"
                          value={editForm.weight}
                          onChange={(e) => setEditForm({ ...editForm, weight: e.target.value })}
                          placeholder="kg"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold uppercase text-gray-500">Height (cm)</label>
                        <input
                          type="number"
                          step="0.1"
                          className="input text-xs py-1.5 bg-white"
                          value={editForm.height}
                          onChange={(e) => setEditForm({ ...editForm, height: e.target.value })}
                          placeholder="cm"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold uppercase text-gray-500">BP (mmHg)</label>
                        <input
                          type="text"
                          inputMode="numeric"
                          className="input text-xs py-1.5 bg-white"
                          value={editForm.bloodPressure}
                          onChange={(e) => {
                            let val = e.target.value.replace(/[^0-9/]/g, '').replace(/\/+/g, '/');
                            const parts = val.split('/');
                            if (parts.length > 2) {
                              val = `${parts[0]}/${parts.slice(1).join('')}`;
                            }
                            setEditForm({ ...editForm, bloodPressure: val });
                          }}
                          onKeyDown={(e) => {
                            if ([
                              'Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab', 'Enter', 'Home', 'End'
                            ].includes(e.key)) {
                              return;
                            }
                            if (e.ctrlKey || e.metaKey) return;
                            if (!/^[0-9/]$/.test(e.key)) {
                              e.preventDefault();
                            }
                          }}
                          onPaste={(e) => {
                            e.preventDefault();
                            const text = (e.clipboardData || window.clipboardData).getData('text');
                            let val = text.replace(/[^0-9/]/g, '').replace(/\/+/g, '/');
                            const parts = val.split('/');
                            if (parts.length > 2) {
                              val = `${parts[0]}/${parts.slice(1).join('')}`;
                            }
                            setEditForm({ ...editForm, bloodPressure: val });
                          }}
                          placeholder="120/80"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold uppercase text-gray-500">Temp (°F)</label>
                        <input
                          type="number"
                          step="0.1"
                          className="input text-xs py-1.5 bg-white"
                          value={editForm.temperature}
                          onChange={(e) => setEditForm({ ...editForm, temperature: e.target.value })}
                          placeholder="98.6"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold uppercase text-gray-500">Pulse Rate (beats/min)</label>
                        <input
                          type="number"
                          className="input text-xs py-1.5 bg-white"
                          value={editForm.pulseRate}
                          onChange={(e) => setEditForm({ ...editForm, pulseRate: e.target.value })}
                          placeholder="80"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold uppercase text-gray-500">Resp. Rate (breaths/min)</label>
                        <input
                          type="number"
                          className="input text-xs py-1.5 bg-white"
                          value={editForm.respiratoryRate}
                          onChange={(e) => setEditForm({ ...editForm, respiratoryRate: e.target.value })}
                          placeholder="18"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold uppercase text-gray-500">SpO2 (%)</label>
                        <input
                          type="number"
                          className="input text-xs py-1.5 bg-white"
                          value={editForm.spo2}
                          onChange={(e) => setEditForm({ ...editForm, spo2: e.target.value })}
                          placeholder="98"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold uppercase text-gray-500">RBS (mg/dL)</label>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          className="input text-xs py-1.5 bg-white"
                          value={editForm.rbs}
                          onChange={(e) => setEditForm({ ...editForm, rbs: e.target.value })}
                          placeholder="110"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold uppercase text-gray-500">CVS</label>
                        <input
                          type="text"
                          className="input text-xs py-1.5 bg-white"
                          value={editForm.cvs}
                          onChange={(e) => setEditForm({ ...editForm, cvs: e.target.value })}
                          placeholder="CVS findings"
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="text-[10px] font-bold uppercase text-gray-500">Bilateral Chest</label>
                        <input
                          type="text"
                          className="input text-xs py-1.5 bg-white"
                          value={editForm.bilateralChest}
                          onChange={(e) => setEditForm({ ...editForm, bilateralChest: e.target.value })}
                          placeholder="Bilateral chest findings"
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="text-[10px] font-bold uppercase text-gray-500">Per Abdomen (PA)</label>
                        <input
                          type="text"
                          className="input text-xs py-1.5 bg-white"
                          value={editForm.perAbdomen}
                          onChange={(e) => setEditForm({ ...editForm, perAbdomen: e.target.value })}
                          placeholder="Abdominal examination findings"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Payment Details */}
                  <div className="col-span-full pt-2 border-t border-orange-100">
                    <h4 className="text-xs font-extrabold text-gray-800 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                      <IndianRupee className="h-3.5 w-3.5 text-orange-600" /> Payment Details
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-orange-50/40 p-3.5 rounded-xl border border-orange-100 w-full">
                      <div>
                        <label className="text-[10px] font-bold uppercase text-gray-500">Payment Status</label>
                        <select
                          className="input w-full text-xs py-2 bg-white font-semibold"
                          value={editForm.paymentStatus}
                          onChange={(e) => setEditForm({ ...editForm, paymentStatus: e.target.value })}
                          disabled={editForm.paymentStatus === 'Refunded'}
                        >
                          <option value="Paid">Paid</option>
                          <option value="Not Paid">Not Paid</option>
                          {editForm.paymentStatus === 'Refunded' && <option value="Refunded">Refunded</option>}
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] font-bold uppercase text-gray-500">Payment Mode</label>
                        {editForm.paymentStatus === 'Paid' ? (
                          <select
                            className="input text-xs py-1.5 bg-white font-semibold"
                            value={editForm.paymentMode}
                            onChange={(e) => setEditForm({ ...editForm, paymentMode: e.target.value })}
                          >
                            <option value="Cash">Cash</option>
                            <option value="UPI">UPI</option>
                            <option value="Credit Card">Credit Card</option>
                            <option value="Debit Card">Debit Card</option>
                            <option value="Net Banking">Net Banking</option>
                            <option value="Split">Split</option>
                            <option value="Other">Other</option>
                          </select>
                        ) : (
                          <input
                            type="text"
                            className="input text-xs py-1.5 bg-gray-100 text-gray-500"
                            value={editForm.paymentStatus === 'Refunded' ? (editForm.paymentMode || 'Refunded') : 'Pending'}
                            disabled
                          />
                        )}
                      </div>
                      <div>
                        <label className="text-[10px] font-bold uppercase text-gray-500">Paid / Net Fee (₹)</label>
                        <input
                          type="number"
                          min="0"
                          className="input text-xs py-1.5 bg-white font-semibold"
                          value={editForm.netOpdFee}
                          onChange={(e) => setEditForm({ ...editForm, netOpdFee: e.target.value })}
                          placeholder="0"
                        />
                      </div>
                    </div>

                    {editForm.paymentStatus === 'Paid' && editForm.paymentMode === 'Split' && (
                      <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2 bg-indigo-50/50 p-3 rounded-xl border border-indigo-100">
                        <div>
                          <label className="text-[10px] font-bold uppercase text-gray-500">Mode 1</label>
                          <select
                            className="input text-xs py-1.5 bg-white"
                            value={editForm.splitMode1}
                            onChange={(e) => setEditForm({ ...editForm, splitMode1: e.target.value })}
                          >
                            <option value="Cash">Cash</option>
                            <option value="UPI">UPI</option>
                            <option value="Credit Card">Credit Card</option>
                            <option value="Debit Card">Debit Card</option>
                            <option value="Net Banking">Net Banking</option>
                          </select>
                        </div>
                        <div>
                          <label className="text-[10px] font-bold uppercase text-gray-500">Amount 1 (₹)</label>
                          <input
                            type="number"
                            min="0"
                            className="input text-xs py-1.5 bg-white"
                            value={editForm.splitAmount1}
                            onChange={(e) => setEditForm({ ...editForm, splitAmount1: e.target.value })}
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold uppercase text-gray-500">Mode 2</label>
                          <select
                            className="input text-xs py-1.5 bg-white"
                            value={editForm.splitMode2}
                            onChange={(e) => setEditForm({ ...editForm, splitMode2: e.target.value })}
                          >
                            <option value="UPI">UPI</option>
                            <option value="Cash">Cash</option>
                            <option value="Credit Card">Credit Card</option>
                            <option value="Debit Card">Debit Card</option>
                            <option value="Net Banking">Net Banking</option>
                          </select>
                        </div>
                        <div>
                          <label className="text-[10px] font-bold uppercase text-gray-500">Amount 2 (₹)</label>
                          <input
                            type="number"
                            min="0"
                            className="input text-xs py-1.5 bg-white"
                            value={editForm.splitAmount2}
                            onChange={(e) => setEditForm({ ...editForm, splitAmount2: e.target.value })}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-orange-100">
                  <button
                    type="button"
                    className="btn-secondary text-xs"
                    onClick={() => setEditModal(null)}
                    disabled={savingEdit}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn-secondary text-xs flex items-center gap-1 text-orange-700 border-orange-200"
                    onClick={() => handleSaveEdit(true)}
                    disabled={savingEdit}
                  >
                    <Printer className="h-3.5 w-3.5" /> Save & Print
                  </button>
                  <button
                    type="button"
                    className="btn text-xs flex items-center gap-1"
                    onClick={() => handleSaveEdit(false)}
                    disabled={savingEdit}
                  >
                    <Save className="h-3.5 w-3.5" /> {savingEdit ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Follow Up Modal */}
      {followUpModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full border border-orange-100 shadow-2xl space-y-4">
            <div className="flex justify-between items-center border-b border-orange-100 pb-3">
              <div>
                <h2 className="font-extrabold text-gray-900 text-lg">Set / Update Follow Up Date</h2>
                <p className="text-xs text-gray-500">
                  {followUpModal.patientName} — Reg#: {followUpModal.registrationNumber}
                </p>
              </div>
              <button
                onClick={() => setFollowUpModal(null)}
                className="text-gray-400 hover:text-gray-600 p-1 hover:bg-orange-50 rounded-lg"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              {/* Current Status Banner */}
              <div className="p-3 bg-orange-50/50 rounded-xl border border-orange-100 text-xs">
                <span className="font-bold text-gray-500 uppercase text-[10px]">Current Status:</span>{' '}
                {followUpModal.followUpDate ? (
                  <span className="font-bold text-gray-800">
                    {new Date(followUpModal.followUpDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}{' '}
                    ({followUpModal.followUpSource === 'doctor' ? 'Doc-Date' : 'Recp-Date'})
                  </span>
                ) : (
                  <span className="font-bold text-gray-500 italic">No Follow Up Set</span>
                )}
              </div>

              {/* Mode Options */}
              <div className="space-y-3">
                <label className="flex items-center gap-2.5 cursor-pointer border p-3 rounded-xl hover:bg-orange-50/40 border-gray-200">
                  <input
                    type="radio"
                    name="followUpMode"
                    checked={!noFollowUpCheck}
                    onChange={() => setNoFollowUpCheck(false)}
                    className="text-orange-600 focus:ring-orange-500"
                  />
                  <span className="text-xs font-bold text-gray-800">Set Follow Up Date</span>
                </label>

                {!noFollowUpCheck && (
                  <div className="pl-6 space-y-2">
                    <div>
                      <label className="text-[10px] font-bold uppercase text-gray-500 block mb-1">Follow Up Date *</label>
                      <input
                        type="date"
                        className="input text-xs py-2 w-full"
                        value={followUpDateInput}
                        onChange={(e) => setFollowUpDateInput(e.target.value)}
                        min={new Date().toISOString().split('T')[0]}
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold uppercase text-gray-500 block mb-1">Remarks / Instructions</label>
                      <input
                        type="text"
                        placeholder="Enter follow-up remarks..."
                        className="input text-xs py-2 w-full"
                        value={followUpRemarksInput}
                        onChange={(e) => setFollowUpRemarksInput(e.target.value)}
                      />
                    </div>
                    {/* Quick Date Presets */}
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {[
                        { label: '+3 Days', days: 3 },
                        { label: '+7 Days', days: 7 },
                        { label: '+14 Days', days: 14 },
                        { label: '+1 Month', days: 30 }
                      ].map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          className="px-2 py-1 bg-orange-100/80 hover:bg-orange-200 text-orange-900 rounded-lg text-[10px] font-bold transition-colors"
                          onClick={() => {
                            const d = new Date();
                            d.setDate(d.getDate() + item.days);
                            setFollowUpDateInput(d.toISOString().split('T')[0]);
                          }}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <label className="flex items-center gap-2.5 cursor-pointer border p-3 rounded-xl hover:bg-red-50/40 border-gray-200">
                  <input
                    type="radio"
                    name="followUpMode"
                    checked={noFollowUpCheck}
                    onChange={() => {
                      setNoFollowUpCheck(true);
                      setFollowUpDateInput('');
                      setFollowUpRemarksInput('');
                    }}
                    className="text-red-600 focus:ring-red-500"
                  />
                  <span className="text-xs font-bold text-red-600">No Follow Up</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-orange-100">
                <button
                  type="button"
                  className="btn-secondary text-xs"
                  onClick={() => setFollowUpModal(null)}
                  disabled={savingFollowUp}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn text-xs flex items-center gap-1"
                  onClick={handleSaveFollowUpDate}
                  disabled={savingFollowUp}
                >
                  <Save className="h-3.5 w-3.5" /> {savingFollowUp ? 'Saving...' : 'Save Follow Up'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Daily Cash Closing Modal */}
      {closingModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-3xl w-full border border-orange-100 shadow-2xl space-y-4">
            <div className="flex flex-wrap justify-between items-start gap-3 border-b border-orange-100 pb-3">
              <div>
                <h2 className="font-extrabold text-gray-900 text-lg">Daily Cash Closing Summary</h2>
                <p className="text-xs text-gray-500">Only actual received money is included in Cash Closing; unpaid credit bills are separated.</p>
              </div>
              <button onClick={() => setClosingModalOpen(false)} className="text-gray-400 hover:text-gray-600 p-1 rounded-lg">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end bg-orange-50/40 p-3 rounded-2xl border border-orange-100">
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-bold uppercase text-gray-500 mb-1">From Date</label>
                <input
                  type="date"
                  className="input py-1.5 px-2 text-xs font-bold w-full"
                  value={closingFromDate}
                  onChange={(e) => setClosingFromDate(e.target.value)}
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[10px] font-bold uppercase text-gray-500 mb-1">From Time</label>
                <div className="flex items-center gap-1">
                  <input
                    type="time"
                    className="input py-1.5 px-2 text-xs font-bold w-full"
                    value={closingFromTime}
                    onChange={(e) => setClosingFromTime(e.target.value)}
                  />
                  <select
                    value={closingFromAmPm}
                    onChange={(e) => setClosingFromAmPm(e.target.value)}
                    className="input py-1.5 px-1.5 text-xs font-bold w-16 cursor-pointer"
                  >
                    <option value="AM">AM</option>
                    <option value="PM">PM</option>
                  </select>
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-bold uppercase text-gray-500 mb-1">To Date</label>
                <input
                  type="date"
                  className="input py-1.5 px-2 text-xs font-bold w-full"
                  value={closingToDate}
                  onChange={(e) => setClosingToDate(e.target.value)}
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[10px] font-bold uppercase text-gray-500 mb-1">To Time</label>
                <div className="flex items-center gap-1">
                  <input
                    type="time"
                    className="input py-1.5 px-2 text-xs font-bold w-full"
                    value={closingToTime}
                    onChange={(e) => setClosingToTime(e.target.value)}
                  />
                  <select
                    value={closingToAmPm}
                    onChange={(e) => setClosingToAmPm(e.target.value)}
                    className="input py-1.5 px-1.5 text-xs font-bold w-16 cursor-pointer"
                  >
                    <option value="AM">AM</option>
                    <option value="PM">PM</option>
                  </select>
                </div>
              </div>
              <div className="sm:col-span-2">
                <button
                  type="button"
                  onClick={() => fetchDailyClosing(
                    closingFromDate,
                    closingTo24Hour(closingFromTime, closingFromAmPm),
                    closingToDate,
                    closingTo24Hour(closingToTime, closingToAmPm)
                  )}
                  className="btn w-full py-2 px-3 text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  Apply Filter
                </button>
              </div>
            </div>

            {loadingClosing ? (
              <div className="p-8 text-center text-xs text-gray-400">Calculating daily cash closing...</div>
            ) : closingData ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200">
                    <span className="text-[11px] font-extrabold uppercase text-emerald-700 block">Actual Total Collection</span>
                    <span className="text-2xl font-black text-emerald-900">
                      ₹{Number(closingData.actualCollectionTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                    <p className="text-[11px] text-emerald-700 mt-1 font-semibold">
                      Cash: ₹{Number(closingData.byMode?.cash || 0).toFixed(2)} • UPI: ₹{Number(closingData.byMode?.upi || 0).toFixed(2)} • Other: ₹{Number(closingData.byMode?.other || 0).toFixed(2)}
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-red-50 border border-red-200">
                    <span className="text-[11px] font-extrabold uppercase text-red-700 block">Unpaid Credit Amount (Excluded)</span>
                    <span className="text-2xl font-black text-red-900">
                      ₹{Number(closingData.creditPendingTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                    <p className="text-[11px] text-red-700 mt-1 font-semibold">
                      {closingData.creditBillsCount || 0} unpaid / partial credit bill(s) not counted in cash closing
                    </p>
                  </div>
                </div>

                <div className="border border-orange-100 rounded-2xl overflow-hidden text-xs">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="bg-orange-50/70 text-[10px] font-bold uppercase text-gray-600 border-b border-orange-100">
                        <th className="p-3">Collection Source</th>
                        <th className="p-3 text-right">Cash</th>
                        <th className="p-3 text-right">UPI</th>
                        <th className="p-3 text-right">Other</th>
                        <th className="p-3 text-right">Total Received</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-orange-50 font-semibold">
                      {[
                        { label: 'OPD Collection', data: closingData.breakdown?.opd },
                        { label: 'IPD Advance Collection', data: closingData.breakdown?.advance },
                        { label: 'Lab Collection (Immediate + Partial + Settled)', data: closingData.breakdown?.lab }
                      ].map((row) => (
                        <tr key={row.label}>
                          <td className="p-3 text-gray-800">{row.label}</td>
                          <td className="p-3 text-right">₹{Number(row.data?.cash || 0).toFixed(2)}</td>
                          <td className="p-3 text-right">₹{Number(row.data?.upi || 0).toFixed(2)}</td>
                          <td className="p-3 text-right">₹{Number(row.data?.other || 0).toFixed(2)}</td>
                          <td className="p-3 text-right font-black text-emerald-700">₹{Number(row.data?.total || 0).toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}

            <div className="flex justify-end pt-2 border-t border-orange-50">
              <button type="button" onClick={() => setClosingModalOpen(false)} className="btn-secondary text-xs py-2 px-4">
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Collect Pending Credit Modal */}
      {collectCreditModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full border border-orange-100 shadow-2xl space-y-4">
            <div className="flex justify-between items-center border-b border-orange-100 pb-3">
              <div>
                <h2 className="font-extrabold text-gray-900 text-lg">Collect Pending Credit</h2>
                <p className="text-xs text-gray-500">
                  {collectCreditModal.patientName} • {formatUhid(collectCreditModal.uhid)} • {collectCreditModal.billNumber || ''}
                </p>
              </div>
              <button onClick={() => setCollectCreditModal(null)} className="text-gray-400 hover:text-gray-600 p-1 rounded-lg">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center bg-orange-50/50 p-3 rounded-2xl border border-orange-100 text-xs">
              <div>
                <span className="text-gray-500 block text-[10px] font-bold uppercase">Total</span>
                <span className="font-black text-gray-900">₹{Number(collectCreditModal.netOpdFee || 0).toFixed(2)}</span>
              </div>
              <div>
                <span className="text-gray-500 block text-[10px] font-bold uppercase">Paid</span>
                <span className="font-black text-emerald-700">₹{Number(collectCreditModal.paidAmount || 0).toFixed(2)}</span>
              </div>
              <div>
                <span className="text-gray-500 block text-[10px] font-bold uppercase">Due</span>
                <span className="font-black text-red-600">₹{Number(collectCreditModal.billDueAmount || 0).toFixed(2)}</span>
              </div>
            </div>

            <form onSubmit={handleCollectCreditSubmit} className="space-y-3">
              <div>
                <label className="text-xs font-bold uppercase text-gray-600 block mb-1">Amount to Collect (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  max={collectCreditModal.billDueAmount}
                  required
                  className="input py-2 text-sm font-bold"
                  value={collectAmount}
                  onChange={(e) => setCollectAmount(e.target.value)}
                />
              </div>
              <div>
                <label className="text-xs font-bold uppercase text-gray-600 block mb-1">Payment Mode *</label>
                <select
                  className="input py-2 text-sm font-bold cursor-pointer"
                  value={collectMode}
                  onChange={(e) => setCollectMode(e.target.value)}
                >
                  {['Cash', 'UPI', 'Credit Card', 'Debit Card', 'Net Banking', 'Cheque'].map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold uppercase text-gray-600 block mb-1">Remarks</label>
                <input
                  type="text"
                  className="input py-2 text-sm"
                  placeholder="Optional payment remarks..."
                  value={collectRemarks}
                  onChange={(e) => setCollectRemarks(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-orange-50">
                <button type="button" onClick={() => setCollectCreditModal(null)} className="btn-secondary text-xs py-2 px-4">
                  Cancel
                </button>
                <button type="submit" disabled={collectingCredit} className="btn text-xs py-2 px-5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold">
                  {collectingCredit ? 'Saving...' : 'Collect & Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Visit History Modal */}
      {historyModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-2xl w-full max-h-[80vh] overflow-hidden border border-orange-100 shadow-2xl flex flex-col">
            <div className="flex justify-between items-center border-b border-orange-100 pb-3 mb-4">
              <div>
                <h2 className="font-extrabold text-gray-900 text-lg">Visit History</h2>
                <p className="text-sm text-gray-500">
                  {historyModal.patientName} — UHID: {formatUhid(historyModal.uhid)}
                </p>
              </div>
              <button
                onClick={() => { setHistoryModal(null); setVisitHistory([]); }}
                className="text-gray-400 hover:text-gray-600 p-1 hover:bg-orange-50 rounded-lg"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1">
              {loadingHistory ? (
                <div className="p-8 text-center text-gray-400">Loading visit history...</div>
              ) : visitHistory.length === 0 ? (
                <div className="p-8 text-center text-gray-400">No visits found for this patient.</div>
              ) : (
                <div className="space-y-3">
                  {visitHistory.map((visit, idx) => {
                    const earliestVisit = visitHistory[visitHistory.length - 1];
                    let daysFromFirstLabel = null;
                    if (earliestVisit?.registrationDate && visit.registrationDate && visit._id !== earliestVisit._id) {
                      const fD = new Date(earliestVisit.registrationDate);
                      const vD = new Date(visit.registrationDate);
                      const fDay = new Date(fD.getFullYear(), fD.getMonth(), fD.getDate());
                      const vDay = new Date(vD.getFullYear(), vD.getMonth(), vD.getDate());
                      const diff = Math.max(0, Math.floor((vDay - fDay) / (1000 * 60 * 60 * 24)));
                      daysFromFirstLabel = diff === 0 ? 'Same day as 1st visit' : `${diff} day${diff === 1 ? '' : 's'} after 1st visit`;
                    }
                    return (
                    <div key={visit._id} className="flex items-start gap-3 p-3 bg-orange-50/30 rounded-xl border border-orange-100">
                      <div className="bg-orange-500 text-white rounded-full w-8 h-8 flex items-center justify-center text-xs font-bold flex-shrink-0">
                        {visit.visitNumber || idx + 1}
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-xs text-blue-700">{visit.registrationNumber}</span>
                          <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            visit.revisitType === 'Free Revisit'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : visit.revisitType === 'Revisit Billed'
                                ? 'bg-purple-50 text-purple-700 border-purple-200'
                                : 'bg-blue-50 text-blue-700 border-blue-200'
                          }`}>
                            {visit.revisitType === 'Free Revisit'
                              ? 'Free Revisit (₹0.00)'
                              : visit.revisitType === 'Revisit Billed'
                                ? `Revisit Billed (₹${Number(visit.netOpdFee || 0).toFixed(2)})`
                                : `First Visit (₹${Number(visit.netOpdFee || 0).toFixed(2)})`}
                          </span>
                          <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            visit.consultationStatus === 'completed' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'
                          }`}>
                            {visit.consultationStatus === 'completed' ? 'Completed' : 'Pending'}
                          </span>
                          {(visit.paymentStatus === 'Refunded' || visit.isRefunded) && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-red-100 text-red-700 border border-red-200">
                              <RotateCcw className="h-2.5 w-2.5" /> Refunded (₹{Number(visit.refundAmount || visit.netOpdFee || 0).toFixed(2)})
                            </span>
                          )}
                        </div>
                        {(visit.paymentStatus === 'Refunded' || visit.isRefunded) && visit.refundRemarks && (
                          <p className="text-[10px] text-red-600 mt-0.5 font-semibold">
                            <strong>Refund Reason:</strong> {visit.refundRemarks}
                          </p>
                        )}
                        <p className="text-xs text-gray-600 mt-1">
                          {visit.department} • Dr. {visit.doctorName || visit.visitingDoctorName || visit.doctorId?.doctorName || visit.doctorId?.username || 'N/A'}
                        </p>
                        <p className="text-[10px] text-gray-400 mt-0.5">
                          {visit.registrationDate ? new Date(visit.registrationDate).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '-'}
                          {visit.appointmentDate && ` • Appt: ${visit.appointmentDate} ${visit.slot}`}
                          {daysFromFirstLabel && <span className="ml-1.5 font-bold text-indigo-600">• {daysFromFirstLabel}</span>}
                        </p>
                        {visit.followUpDate && (
                          <div className="mt-2 p-2 bg-white rounded-lg border border-orange-100 text-xs flex flex-col gap-0.5">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-gray-700">Follow-Up:</span>
                              <span className="font-extrabold text-orange-700">
                                {new Date(visit.followUpDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                              </span>
                              <span className={`px-1.5 py-0.2 rounded text-[9px] font-extrabold uppercase ${
                                visit.followUpSource === 'doctor' ? 'bg-blue-100 text-blue-700' : 'bg-orange-100 text-orange-700'
                              }`}>
                                {visit.followUpSource === 'doctor' ? 'Doctor' : 'Reception'}
                              </span>
                            </div>
                            {visit.followUpRemarks && (
                              <div className="text-gray-600 text-[11px]">
                                <strong className="text-gray-500">Remarks:</strong> {visit.followUpRemarks}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Process Refund Modal */}
      {refundModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full max-h-[90vh] overflow-y-auto border border-red-100 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="flex justify-between items-center border-b border-red-100 pb-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-red-100 text-red-600 rounded-xl">
                  <RotateCcw className="h-5 w-5 stroke-[2.5]" />
                </div>
                <div>
                  <h2 className="font-extrabold text-gray-900 text-lg">Process Patient Refund</h2>
                  <p className="text-xs text-gray-500">
                    UHID: <span className="font-mono font-bold text-orange-700">{formatUhid(refundModal.uhid)}</span> | Reg#: <span className="font-mono font-bold text-blue-700">{refundModal.registrationNumber}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRefundModal(null)}
                className="text-gray-400 hover:text-gray-600 p-1 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Patient & Payment Summary Card */}
            <div className="bg-red-50/50 border border-red-100 rounded-2xl p-4 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-gray-500 font-semibold">Patient Name:</span>
                <span className="font-extrabold text-gray-900">{refundModal.patientName}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-gray-500 font-semibold">Department & Doctor:</span>
                <span className="font-bold text-gray-800">
                  {refundModal.department || 'General'} • {refundModal.doctorName ? (refundModal.doctorName.toLowerCase().startsWith('dr') ? refundModal.doctorName : `Dr. ${refundModal.doctorName}`) : 'Self'}
                </span>
              </div>
              {refundModal.billNumber && (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-gray-500 font-semibold">Original Bill / Receipt #:</span>
                  <span className="font-mono font-bold text-gray-800">{refundModal.billNumber}</span>
                </div>
              )}
              <div className="border-t border-red-100 pt-2 flex items-center justify-between text-xs">
                <span className="text-gray-600 font-bold uppercase tracking-wider text-[11px]">Paid Net OPD Fee:</span>
                <span className="text-base font-black text-emerald-700">
                  ₹{Number(refundModal.netOpdFee !== undefined && refundModal.netOpdFee !== null ? refundModal.netOpdFee : (refundModal.opdFee || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            {/* Form Fields */}
            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-extrabold uppercase text-gray-700 block mb-1">
                  Refund Amount (₹) *
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className="input py-2 text-sm font-bold text-red-700 focus:ring-red-500 border-red-200"
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  placeholder="Enter refund amount"
                />
              </div>

              <div>
                <label className="text-[11px] font-extrabold uppercase text-gray-700 block mb-1">
                  Refund Payment Mode
                </label>
                <select
                  className="input py-2 text-xs font-semibold cursor-pointer"
                  value={refundMode}
                  onChange={(e) => setRefundMode(e.target.value)}
                >
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI / Online</option>
                  <option value="Credit Card">Credit Card</option>
                  <option value="Debit Card">Debit Card</option>
                  <option value="Net Banking">Net Banking</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-extrabold uppercase text-gray-700 block mb-1">
                  Remark / Reason for Refund <span className="text-red-600 font-black">*</span>
                </label>
                <textarea
                  rows="3"
                  className="input py-2 text-xs font-medium w-full resize-none border-red-200 focus:ring-red-500"
                  placeholder="Explain why this fee is being refunded (e.g. Doctor unavailable, Patient cancelled consultation, Duplicate billing, Requested refund)..."
                  value={refundRemark}
                  onChange={(e) => setRefundRemark(e.target.value)}
                  required
                />
              </div>
            </div>

            {/* Financial Impact Notice */}
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 space-y-1">
              <p className="font-extrabold flex items-center gap-1.5 text-amber-900">
                ⚠️ Financial & System Update Notice:
              </p>
              <p className="text-[11px] leading-relaxed">
                This action will mark the patient record as <strong>Refunded</strong>, subtract ₹{Number(refundAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })} from the <strong>Hospital Total Revenue</strong>, and automatically print the official <strong>Refund Slip</strong>.
              </p>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setRefundModal(null)}
                disabled={processingRefund}
                className="px-4 py-2 text-xs font-bold text-gray-700 hover:bg-gray-100 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleProcessRefund}
                disabled={processingRefund || !refundRemark.trim()}
                className="flex items-center gap-2 px-5 py-2 text-xs font-extrabold bg-red-600 hover:bg-red-700 text-white rounded-xl shadow-md shadow-red-500/20 disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
              >
                {processingRefund ? (
                  <>
                    <div className="h-3.5 w-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Processing Refund...
                  </>
                ) : (
                  <>
                    <RotateCcw className="h-3.5 w-3.5 stroke-[2.5]" />
                    Confirm & Process Refund
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      </div>

      {/* Receipt & Patient Slip Print Modal */}
      {showReceipt && patientDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 print:p-0 print:m-0 print:static print:bg-transparent print:backdrop-blur-none">
          <div className="card w-full max-w-4xl max-h-[90vh] flex flex-col bg-white overflow-hidden shadow-2xl rounded-2xl print:shadow-none print:border-none print:rounded-none print:max-w-none print:w-full print:max-h-none print:overflow-visible print:bg-transparent print:p-0 print:m-0">
            <div className="p-4 border-b border-gray-200 flex items-center justify-between bg-gradient-to-r from-orange-50 to-white no-print print:hidden">
              <div>
                <h3 className="font-extrabold text-gray-900 text-lg">
                  {printMode === 'refund_slip' ? 'Print Refund Voucher / Slip' : 'Print Patient Documents'}
                </h3>
                <p className="text-xs text-gray-500 font-medium">
                  Patient: <strong className="text-orange-700">{patientDetails.patientName}</strong> | UHID: {formatUhid(patientDetails.uhid)} | Reg#: {patientDetails.registrationNumber || 'N/A'} {patientDetails.billNumber ? `| Bill #: ${patientDetails.billNumber}` : ''}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {(patientDetails.isRefunded || patientDetails.paymentStatus === 'Refunded' || printMode === 'refund_slip') && (
                  <button
                    type="button"
                    className="btn cursor-pointer flex items-center gap-1.5 text-xs font-bold bg-red-600 hover:bg-red-700 text-white px-3 py-1.5 shadow-sm"
                    onClick={() => handlePrintDocument('refund_slip')}
                  >
                    <Printer className="h-3.5 w-3.5" /> Print Refund Slip
                  </button>
                )}
                <button
                  type="button"
                  className="btn-secondary cursor-pointer flex items-center gap-1.5 text-xs font-bold text-indigo-700 bg-indigo-50 border-indigo-200 hover:bg-indigo-100 px-3 py-1.5"
                  onClick={() => handlePrintDocument('patient_slip')}
                >
                  <Printer className="h-3.5 w-3.5 text-indigo-600" /> Print Prescription
                </button>
                {(patientDetails.visitType === 'Lab' || patientDetails.department === 'Laboratory' || (patientDetails.department && patientDetails.department.toLowerCase().includes('lab')) || patientDetails.labBillData) && (
                  <button
                    type="button"
                    className="btn cursor-pointer flex items-center gap-1.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5"
                    onClick={() => handleOpenLabBillPrint(patientDetails)}
                  >
                    <Printer className="h-3.5 w-3.5" /> Print Lab Bill
                  </button>
                )}
                <button
                  type="button"
                  className="btn cursor-pointer flex items-center gap-1.5 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5"
                  onClick={() => handlePrintDocument('bill_receipt')}
                >
                  <Printer className="h-3.5 w-3.5" /> Print Bill Receipt
                </button>
                <button
                  type="button"
                  className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100 cursor-pointer"
                  onClick={() => { setShowReceipt(false); setPatientDetails(null); }}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Document Preview Mode & Top Letterhead Controls */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gray-50/80 px-3.5 py-2 border-b border-gray-200 no-print print:hidden">
              <div className="flex items-center gap-1.5 bg-gray-200/70 p-0.5 rounded-lg">
                {(patientDetails.isRefunded || patientDetails.paymentStatus === 'Refunded' || printMode === 'refund_slip') && (
                  <button
                    type="button"
                    onClick={() => setPrintMode('refund_slip')}
                    className={`text-xs font-bold px-3 py-1.5 rounded-md transition-all cursor-pointer ${
                      printMode === 'refund_slip' ? 'bg-red-600 text-white shadow-xs font-extrabold' : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Refund Voucher
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPrintMode('patient_slip')}
                  className={`text-xs font-bold px-3 py-1.5 rounded-md transition-all cursor-pointer flex items-center gap-1.5 ${
                    printMode === 'patient_slip' ? 'bg-white text-indigo-700 shadow-xs' : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  📄 Prescription Preview
                </button>
                <button
                  type="button"
                  onClick={() => setPrintMode('bill_receipt')}
                  className={`text-xs font-bold px-3 py-1.5 rounded-md transition-all cursor-pointer flex items-center gap-1.5 ${
                    printMode === 'bill_receipt' ? 'bg-white text-indigo-700 shadow-xs' : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  🧾 Bill Receipt Preview
                </button>
              </div>

              {(printMode === 'patient_slip' || printMode === 'refund_slip') && (
                <div className="flex items-center gap-2">
                  <label className="text-xs font-medium text-gray-500">Letterhead:</label>
                  <select
                    value={letterheadOption}
                    onChange={(e) => setLetterheadOption(e.target.value)}
                    className="text-xs font-bold bg-white border border-gray-300 rounded-lg px-2.5 py-1.5 text-gray-800 shadow-2xs focus:ring-1 focus:ring-indigo-500 focus:outline-none cursor-pointer"
                  >
                    <option value="custom">📋 Pre-Printed Paper</option>
                    <option value="system">⚙️ System Generated</option>
                    <option value="image">🖼️ Photo Letterhead</option>
                  </select>
                </div>
              )}
            </div>

            {(printMode === 'patient_slip' || printMode === 'refund_slip') && letterheadOption === 'image' && !hospitalSettings?.letterheadImageUrl && (
              <div className="px-4 py-2 bg-amber-50 border-b border-amber-200 text-amber-800 text-xs flex items-center gap-2 no-print print:hidden">
                <span>⚠️ No custom letterhead photo uploaded in Hospital Settings. Showing system-generated header as fallback. You can upload one in Admin &gt; Hospital Settings.</span>
              </div>
            )}

            {/* Scrollable Document Container */}
            <div className="flex-1 overflow-auto p-4 bg-gray-100 flex justify-center print:p-0 print:m-0 print:bg-transparent print:overflow-visible">
              <div className="bg-white shadow-xl rounded-none border-none overflow-hidden w-[210mm] min-w-[210mm] shrink-0 print:shadow-none print:border-none print:rounded-none print:w-full print:max-w-[210mm]">
                <PatientReceipt 
                  ref={receiptRef} 
                  patient={patientDetails} 
                  mode={printMode} 
                  letterheadMode={letterheadOption} 
                  hospitalSettings={hospitalSettings} 
                />
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Lab Bill Receipt Modal */}
      {labBillReceiptData && (
        <LabBillReceipt
          billData={labBillReceiptData}
          hospitalSettings={hospitalSettings}
          onClose={() => setLabBillReceiptData(null)}
        />
      )}
    </>
  );
};

export default PatientList;
