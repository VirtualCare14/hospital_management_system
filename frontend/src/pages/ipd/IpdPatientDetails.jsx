import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { openPdfPrintWindow, sanitizeClonedDocumentForPdf } from '../../utils/pdfUtils';
import SkeletonTable from '../../components/Skeleton/SkeletonTable';
import {
  ArrowLeft,
  User,
  Phone,
  MapPin,
  CalendarDays,
  Clock,
  Stethoscope,
  Bed,
  Building2,
  CreditCard,
  Syringe,
  Pill,
  Plus,
  Trash2,
  Loader2,
  RefreshCw,
  UserCircle,
  Activity,
  FlaskConical,
  FileText,
  Eye,
  Printer,
  Download,
  CheckCircle,
  AlertCircle,
  XCircle,
  BarChart3,
  List,
  DollarSign,
  Search,
  ShieldAlert,
  Filter,
  X,
  Scissors,
  Edit3,
  DoorOpen,
  ClipboardList
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import client from '../../api/client';
import { formatUhid } from '../../utils/uhid';
import { formatDate, formatDateIST, formatTimeIST } from '../../utils/dateFormat';
import IpdMedicationChartContent from './IpdMedicationChartContent.jsx';

const getStatusBadgeText = (status) => {
  switch (status) {
    case 'Issued':
      return 'Pharmacy Sent Medicine';
    case 'Sent':
      return 'Sent by Pharmacy';
    case 'Received':
      return 'Received in Ward';
    case 'Return Sent':
      return 'Return Sent to Pharmacy';
    case 'Return Received':
      return 'Return Received & Stock Restored';
    case 'Remaining Items Issued':
      return 'Pharmacy Sent Medicine (Remaining)';
    case 'Return Requested':
      return 'Return Requested (Pending Acceptance)';
    case 'Return Accepted':
      return 'Return Accepted (Added to Stock)';
    case 'Return Rejected':
      return 'Return Rejected';
    case 'Pending':
      return 'Pending Review';
    default:
      return status;
  }
};

const getStatusBadgeClass = (status) => {
  switch (status) {
    case 'Pending':
      return 'bg-yellow-100 text-yellow-800 border border-yellow-250';
    case 'Approved':
    case 'Partially Approved':
      return 'bg-orange-100 text-orange-850 border border-orange-200';
    case 'Issued':
    case 'Sent':
    case 'Remaining Items Issued':
      return 'bg-blue-100 text-blue-800 border border-blue-200';
    case 'Received':
      return 'bg-indigo-100 text-indigo-850 border border-indigo-200';
    case 'Return Sent':
    case 'Return Requested':
      return 'bg-purple-100 text-purple-800 border border-purple-200';
    case 'Return Received':
    case 'Return Accepted':
    case 'Completed':
      return 'bg-green-100 text-green-800 border border-green-200';
    case 'Return Rejected':
    case 'Rejected':
      return 'bg-red-100 text-red-800 border border-red-200';
    default:
      return 'bg-gray-100 text-gray-800 border border-gray-200';
  }
};

const TABS = [
  { id: 'patient-info', label: 'Patient Info', icon: User },
  { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
  { id: 'services', label: 'Services', icon: Syringe },
  { id: 'pharmacy-requests', label: 'Pharmacy Requests', icon: Pill },
  { id: 'ot-records', label: 'OT Records', icon: Scissors },
  { id: 'discharge-records', label: 'Discharge Records', icon: DoorOpen },
  { id: 'mlc-management', label: 'MLC Management', icon: ShieldAlert },
  { id: 'timeline', label: 'Timeline', icon: List },
];

const SERVICE_CATEGORIES = [
  { id: 'consumables', label: 'Consumable Services', icon: Activity },
  { id: 'medicines', label: 'Medicines', icon: Pill },
  { id: 'lab-tests', label: 'Lab Tests', icon: FlaskConical },
  { id: 'medication-chart', label: 'Medication Chart', icon: ClipboardList },
];

const reportStatusColors = {
  'Pending': 'bg-yellow-100 text-yellow-800',
  'In Progress': 'bg-blue-100 text-blue-800',
  'Ready': 'bg-green-100 text-green-800',
  'Completed': 'bg-green-100 text-green-800',
  'Approved': 'bg-green-100 text-green-800'
};

const IpdPatientDetails = () => {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  // Lab Report View & Print Modal State
  const [selectedLabReport, setSelectedLabReport] = useState(null);
  const [printingLabReport, setPrintingLabReport] = useState(false);
  const labReportPrintRef = useRef(null);

  const handlePrintLabReport = async () => {
    if (!labReportPrintRef.current) return;
    setPrintingLabReport(true);
    try {
      const canvas = await html2canvas(labReportPrintRef.current, {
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
      openPdfPrintWindow(pdf, `Lab Report - ${selectedLabReport?.testName || 'Report'}`);
    } catch (err) {
      console.error('Lab report print error:', err);
      toast.error('Failed to print lab report');
    } finally {
      setPrintingLabReport(false);
    }
  };

  const [admission, setAdmission] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') || 'patient-info');
  const userRole = user?.role?.toLowerCase?.().trim?.() || '';
  const canAccessMlcTab = ['doctor', 'admin', 'ipd'].includes(userRole);
  const [mlcIncidentType, setMlcIncidentType] = useState('RTA');
  const [mlcIncidentPlace, setMlcIncidentPlace] = useState('');
  const [mlcIncidentDateTime, setMlcIncidentDateTime] = useState('');
  const [mlcBriefHistory, setMlcBriefHistory] = useState('');
  const [creatingMlc, setCreatingMlc] = useState(false);
  const [mlcDoctors, setMlcDoctors] = useState([]);
  const [selectedMlcDoctorId, setSelectedMlcDoctorId] = useState('');
  const [mlcIdempotencyKey] = useState(() =>
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `mlc-det-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  );

  const [serviceCategory, setServiceCategory] = useState('consumables');
  const [dashboard, setDashboard] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [timeline, setTimeline] = useState([]);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [consumables, setConsumables] = useState([]);
  const [consumablesLoading, setConsumablesLoading] = useState(false);
  const [showAddConsumable, setShowAddConsumable] = useState(false);
  const [consumableForm, setConsumableForm] = useState({ serviceName: '', price: '', gst: '', quantity: '1', remarks: '' });
  const [medicines, setMedicines] = useState([]);
  const [medicinesLoading, setMedicinesLoading] = useState(false);
  const [showAddMedicine, setShowAddMedicine] = useState(false);
  const [receivedMedicines, setReceivedMedicines] = useState([]);
  const [selectedReceivedMed, setSelectedReceivedMed] = useState(null);
  const [medicineForm, setMedicineForm] = useState({ medicineName: '', quantity: '1', unitPrice: '', gst: '', baseUnitPrice: '' });
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [returnRemarks, setReturnRemarks] = useState('');
  const [returnItemsForm, setReturnItemsForm] = useState([]);
  const [labTests, setLabTests] = useState([]);
  const [labTestsLoading, setLabTestsLoading] = useState(false);
  const [showAddLabTest, setShowAddLabTest] = useState(false);
  const [labTestForm, setLabTestForm] = useState({ testName: '', testCategory: '', testPrice: '' });
  const [editingLabTestId, setEditingLabTestId] = useState(null);
  const [editLabTestForm, setEditLabTestForm] = useState({ testName: '', testCategory: '', testPrice: '' });
  const [labTestSearch, setLabTestSearch] = useState('');
  const [availableLabTests, setAvailableLabTests] = useState([]);
  const [labTestCategoryFilter, setLabTestCategoryFilter] = useState('');
  const [labTestCategories, setLabTestCategories] = useState([]);
  const [billingSummary, setBillingSummary] = useState(null);
  const [billingLoading, setBillingLoading] = useState(false);
  const [otRecords, setOtRecords] = useState([]);
  const [otRecordsLoading, setOtRecordsLoading] = useState(false);
  const [otHospitalInfo, setOtHospitalInfo] = useState(null);
  const [dischargeRecords, setDischargeRecords] = useState([]);
  const [dischargeRecordsLoading, setDischargeRecordsLoading] = useState(false);
  const [consumableServicesList, setConsumableServicesList] = useState([]);

  // Bed Change States
  const [showChangeBedModal, setShowChangeBedModal] = useState(false);
  const [newRoomType, setNewRoomType] = useState('');
  const [newBedId, setNewBedId] = useState('');
  const [changeBedRooms, setChangeBedRooms] = useState([]);
  const [changeBedBeds, setChangeBedBeds] = useState([]);
  const [changingBed, setChangingBed] = useState(false);
  const [loadingRooms, setLoadingRooms] = useState(false);

  // Pharmacy Requests Phase 2 State
  const [pharmacyRequests, setPharmacyRequests] = useState([]);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [showAddRequest, setShowAddRequest] = useState(false);
  const [requestForm, setRequestForm] = useState({ procedureName: '', items: [] });
  const [requestItemType, setRequestItemType] = useState('medicine'); // 'medicine' or 'consumable'
  const [searchItemQuery, setSearchItemQuery] = useState('');
  const [pharmacyMedsList, setPharmacyMedsList] = useState([]);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [showConsumeModal, setShowConsumeModal] = useState(false);
  const [consumeForm, setConsumeForm] = useState([]);

  useEffect(() => {
    if (newRoomType) {
      client.get(`/rooms/beds?roomType=${encodeURIComponent(newRoomType)}`)
        .then(({ data }) => {
          setChangeBedBeds(data.filter(b => b.status === 'Available'));
          setNewBedId('');
        })
        .catch(() => {
          setChangeBedBeds([]);
          setNewBedId('');
        });
    }
  }, [newRoomType]);

  const loadAdmission = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await client.get(`/ipd/patients/${id}`);
      setAdmission(data);
    } catch (err) {
      toast.error('Failed to load patient details');
      navigate('/ipd/patients');
    } finally { setLoading(false); }
  }, [id, navigate]);

  const loadConsumables = useCallback(async () => {
    setConsumablesLoading(true);
    try { const { data } = await client.get(`/ipd/services/consumables/${id}`); setConsumables(data); }
    catch (err) { console.error(err); } finally { setConsumablesLoading(false); }
  }, [id]);

  const loadMedicines = useCallback(async () => {
    setMedicinesLoading(true);
    try {
      const { data } = await client.get(`/ipd/services/medicines/${id}`);
      setMedicines(data);
    } catch (err) {
      console.error(err);
    } finally {
      setMedicinesLoading(false);
    }
  }, [id]);

  const loadReceivedMedicines = useCallback(async () => {
    try {
      const { data } = await client.get(`/ipd/services/received-medicines/${id}`);
      setReceivedMedicines(data);
    } catch (err) {
      console.error('Failed to load received medicines', err);
    }
  }, [id]);



  const loadLabTests = useCallback(async () => {
    setLabTestsLoading(true);
    try { const { data } = await client.get(`/ipd/services/lab-tests/${id}`); setLabTests(data); }
    catch (err) { console.error(err); } finally { setLabTestsLoading(false); }
  }, [id]);

  const loadBilling = useCallback(async () => {
    setBillingLoading(true);
    try { const { data } = await client.get(`/ipd/services/billing/${id}`); setBillingSummary(data); }
    catch (err) { console.error(err); } finally { setBillingLoading(false); }
  }, [id]);

  const loadDashboard = useCallback(async () => {
    setDashboardLoading(true);
    try { const { data } = await client.get(`/ipd/services/dashboard/${id}`); setDashboard(data); }
    catch (err) { console.error(err); } finally { setDashboardLoading(false); }
  }, [id]);

  const loadTimeline = useCallback(async () => {
    setTimelineLoading(true);
    try { const { data } = await client.get(`/ipd/services/timeline/${id}`); setTimeline(data); }
    catch (err) { console.error(err); } finally { setTimelineLoading(false); }
  }, [id]);

  const loadOtRecords = useCallback(async () => {
    setOtRecordsLoading(true);
    try { const { data } = await client.get(`/ipd/ot/admission/${id}`); setOtRecords(data); }
    catch (err) { console.error(err); } finally { setOtRecordsLoading(false); }
  }, [id]);

  const loadDischargeRecords = useCallback(async () => {
    setDischargeRecordsLoading(true);
    try { const { data } = await client.get(`/ipd/discharge/admission/${id}`); setDischargeRecords(data); }
    catch (err) { console.error(err); } finally { setDischargeRecordsLoading(false); }
  }, [id]);

  const loadOtHospitalInfo = useCallback(async () => {
    try { const { data } = await client.get('/ipd/ot/hospital-info'); setOtHospitalInfo(data); }
    catch (err) { console.warn(err); }
  }, []);

  const loadPharmacyRequests = useCallback(async () => {
    setRequestsLoading(true);
    try {
      const { data } = await client.get(`/pharmacy/requests?admissionId=${id}`);
      setPharmacyRequests(data);
    } catch (err) {
      console.error(err);
    } finally {
      setRequestsLoading(false);
    }
  }, [id]);

  const handleDismissNotification = async (reqId) => {
    try {
      await client.post(`/pharmacy/requests/${reqId}/dismiss-notification`);
      toast.success('Notification acknowledged');
      loadPharmacyRequests();
    } catch (err) {
      toast.error('Failed to dismiss notification');
    }
  };

  const handleMarkRequestReceived = async (reqId) => {
    try {
      await client.post(`/pharmacy/requests/${reqId}/receive`);
      toast.success('Request items marked as received successfully!');
      loadPharmacyRequests();
      loadReceivedMedicines();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to receive request');
    }
  };

  const handleOpenReturnModal = (reqItem) => {
    // Populate return items list with items that have been received and not yet returned
    const initialReturns = reqItem.items
      .filter(item => item.receivedQty > 0)
      .map(item => ({
        itemName: item.itemName,
        receivedQty: item.receivedQty,
        returnedQty: item.returnedQty || 0,
        returnQty: 0
      }));
    setReturnItemsForm(initialReturns);
    setSelectedRequest(reqItem);
    setReturnRemarks('');
    setShowReturnModal(true);
  };

  const handleReturnSubmit = async (e) => {
    e.preventDefault();
    const activeReturns = returnItemsForm.filter(item => parseInt(item.returnQty) > 0).map(item => ({
      itemName: item.itemName,
      returnQty: parseInt(item.returnQty)
    }));
    if (activeReturns.length === 0) {
      toast.error('Please specify at least one medicine and quantity to return');
      return;
    }

    try {
      await client.post(`/pharmacy/requests/${selectedRequest._id}/return-sent`, {
        items: activeReturns,
        remarks: returnRemarks
      });
      toast.success('Return requested successfully!');
      setShowReturnModal(false);
      setSelectedRequest(null);
      loadPharmacyRequests();
      loadReceivedMedicines();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to request return');
    }
  };

  const loadPharmacyMeds = useCallback(async () => {
    try {
      const { data } = await client.get('/pharmacy/inventory?limit=5000');
      const items = data.items || [];
      const seen = new Set();
      const uniqueMeds = [];
      for (const item of items) {
        if (!seen.has(item.itemName)) {
          seen.add(item.itemName);
          uniqueMeds.push(item);
        }
      }
      setPharmacyMedsList(uniqueMeds);
    } catch (err) {
      console.warn('Could not load pharmacy inventory for searching:', err.message);
    }
  }, []);

  const loadAdminSettings = useCallback(async () => {
    try {
      const { data } = await client.get('/ipd/settings');
      if (data?.consumableServices) setConsumableServicesList(data.consumableServices.filter(s => s.isActive));
    } catch (err) { console.warn(err); }
  }, []);

  const loadAvailableLabTests = useCallback(async (hospitalIdOverride) => {
    try {
      const hid = hospitalIdOverride || admission?.hospitalId;
      const url = hid ? `/lab/tests?hospitalId=${encodeURIComponent(hid)}` : '/lab/tests';
      const { data } = await client.get(url);
      const activeTests = (Array.isArray(data) ? data : []).filter(t => t.status !== 'Inactive');
      setAvailableLabTests(activeTests);
      const cats = [...new Set(activeTests.map(t => t.category).filter(Boolean))];
      setLabTestCategories(cats);
    } catch (err) { console.warn('Could not load lab tests:', err); }
  }, [admission?.hospitalId]);

  useEffect(() => {
    loadAdmission();
    loadAdminSettings();
    loadAvailableLabTests();
    loadOtHospitalInfo();
    loadDischargeRecords();
    loadPharmacyMeds();
  }, [loadAdmission, loadAdminSettings, loadAvailableLabTests, loadOtHospitalInfo, loadDischargeRecords, loadPharmacyMeds]);

  useEffect(() => {
    if (activeTab === 'services') { loadConsumables(); loadMedicines(); loadReceivedMedicines(); loadLabTests(); loadPharmacyMeds(); }
    if (activeTab === 'billing') { loadBilling(); loadConsumables(); loadMedicines(); loadLabTests(); }
    if (activeTab === 'dashboard') loadDashboard();
    if (activeTab === 'timeline') loadTimeline();
    if (activeTab === 'ot-records') loadOtRecords();
    if (activeTab === 'discharge-records') loadDischargeRecords();
    if (activeTab === 'pharmacy-requests') { loadPharmacyRequests(); loadPharmacyMeds(); }
    if (activeTab === 'mlc-management' && canAccessMlcTab && userRole !== 'doctor') {
      client.get('/admin/doctors').then(({ data }) => {
        const rawList = Array.isArray(data) ? data : (data?.doctors || []);
        const list = rawList.filter((d) => !d.role || d.role.toLowerCase() === 'doctor');
        setMlcDoctors(list);
        const defaultDocId = String(admission?.doctorInCharge?._id || admission?.doctorInCharge || '');
        if (defaultDocId && list.some(d => String(d._id) === defaultDocId)) {
          setSelectedMlcDoctorId(defaultDocId);
        } else {
          setSelectedMlcDoctorId('');
        }
      }).catch(() => {});
    }
  }, [activeTab, loadConsumables, loadMedicines, loadReceivedMedicines, loadLabTests, loadBilling, loadDashboard, loadTimeline, loadOtRecords, loadDischargeRecords, loadPharmacyRequests, loadPharmacyMeds]);

  useEffect(() => {
    const params = new URLSearchParams(searchParams);
    if (activeTab === 'patient-info') params.delete('tab');
    else params.set('tab', activeTab);
    setSearchParams(params, { replace: true });
  }, [activeTab, setSearchParams, searchParams]);

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam && TABS.some(t => t.id === tabParam)) setActiveTab(tabParam);
  }, []);

  const handleAddConsumable = async (e) => {
    e.preventDefault();
    const { serviceName, price, gst, quantity, remarks } = consumableForm;
    const trimmedName = String(serviceName || '').trim();
    if (!trimmedName || price === '' || isNaN(Number(price)) || Number(price) < 0 || !quantity || Number(quantity) < 1) {
      toast.error('Service name, valid rate, and quantity are required');
      return;
    }
    try {
      const now = new Date();
      const day = String(now.getDate()).padStart(2, '0');
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const year = now.getFullYear();
      const dateStr = `${day}/${month}/${year}`;
      const hours = String(now.getHours()).padStart(2, '0');
      const minutes = String(now.getMinutes()).padStart(2, '0');
      const timeStr = `${hours}:${minutes}`;

      const payload = {
        admissionId: id,
        serviceName: trimmedName,
        price: parseFloat(price),
        gst: parseFloat(gst || '0'),
        quantity: parseInt(quantity, 10),
        remarks: remarks ? remarks.trim() : '',
        date: dateStr,
        time: timeStr
      };
      const { data } = await client.post('/ipd/services/consumables', payload);
      toast.success(data.message);
      setShowAddConsumable(false);
      setConsumableForm({ serviceName: '', price: '', gst: '', quantity: '1', remarks: '' });
      loadConsumables(); loadAdminSettings(); loadBilling(); loadDashboard();
    } catch (err) { toast.error(err.response?.data?.message || 'Failed to add consumable'); }
  };

  const handleDeleteConsumable = async (consumableId) => {
    if (!window.confirm('Delete this consumable record?')) return;
    try {
      await client.delete(`/ipd/services/consumables/${consumableId}`);
      toast.success('Consumable record deleted');
      loadConsumables(); loadBilling(); loadDashboard();
    } catch (err) { toast.error('Failed to delete consumable'); }
  };



  const handleAddLabTest = async (e) => {
    e.preventDefault();
    const { testId, testName, testCategory, testPrice } = labTestForm;
    if (!testName) { toast.error('Please select a lab test'); return; }
    try {
      const payload = { admissionId: id, testId, testName, testCategory, testPrice: parseFloat(testPrice || '0') };
      const { data } = await client.post('/ipd/services/lab-tests', payload);
      toast.success(data.message);
      setShowAddLabTest(false);
      setLabTestForm({ testId: '', testName: '', testCategory: '', testPrice: '' });
      loadLabTests(); loadBilling(); loadDashboard();
    } catch (err) { toast.error(err.response?.data?.message || 'Failed to add lab test'); }
  };

  const handleUpdateLabTest = async (labTestId) => {
    try {
      await client.put(`/ipd/services/lab-tests/${labTestId}`, {
        testName: editLabTestForm.testName,
        testCategory: editLabTestForm.testCategory,
        testPrice: parseFloat(editLabTestForm.testPrice || '0')
      });
      toast.success('Lab test updated');
      setEditingLabTestId(null);
      loadLabTests(); loadBilling(); loadDashboard();
    } catch (err) { toast.error(err.response?.data?.message || 'Failed to update lab test'); }
  };

  const handleDeleteLabTest = async (labTestId) => {
    if (!window.confirm('Delete this lab test record?')) return;
    try {
      await client.delete(`/ipd/services/lab-tests/${labTestId}`);
      toast.success('Lab test record deleted');
      loadLabTests(); loadBilling(); loadDashboard();
    } catch (err) { toast.error('Failed to delete lab test'); }
  };

  const handleLabTestSelect = (testOrName) => {
    const test = typeof testOrName === 'object' && testOrName !== null
      ? testOrName
      : availableLabTests.find(t => t.title === testOrName || t.test === testOrName);
    const testName = test ? (test.title || test.test) : String(testOrName || '');
    setLabTestForm({ testId: test?._id || '', testName, testCategory: test?.category || '', testPrice: String(test?.totalAmount || test?.basePrice || '0') });
  };

  const handleReceivedMedicineSelect = (itemName) => {
    const recMed = receivedMedicines.find(m => m.itemName === itemName);
    if (recMed) {
      setSelectedReceivedMed(recMed);
      setMedicineForm({
        medicineName: recMed.itemName,
        quantity: '1',
        unitPrice: String(recMed.unitPrice || 0),
        gst: String(recMed.gst || 0),
        baseUnitPrice: String(recMed.baseUnitPrice || recMed.unitPrice || 0)
      });
      return;
    }
    const med = pharmacyMedsList.find(m => m.itemName === itemName);
    if (med) {
      const totalGst = (med.sgst || 0) + (med.cst || 0);
      setMedicineForm({
        medicineName: med.itemName,
        quantity: '1',
        unitPrice: String(med.mrp || 0),
        gst: String(totalGst),
        baseUnitPrice: String(med.rate || med.mrp || 0)
      });
    } else {
      setMedicineForm(p => ({
        ...p,
        medicineName: itemName
      }));
    }
  };

  const handleAddMedicine = async (e) => {
    e.preventDefault();
    const { medicineName, quantity, unitPrice, gst, baseUnitPrice } = medicineForm;
    if (!medicineName || !quantity || unitPrice === undefined || unitPrice === null || unitPrice === '') {
      toast.error('Medicine name, quantity, and unit price are required');
      return;
    }
    try {
      const payload = {
        admissionId: id,
        medicineName,
        quantity: parseInt(quantity, 10),
        unitPrice: parseFloat(unitPrice) || 0,
        gst: parseFloat(gst || '0') || 0,
        baseUnitPrice: parseFloat(baseUnitPrice !== undefined && baseUnitPrice !== '' ? baseUnitPrice : (unitPrice || '0')) || 0
      };
      const { data } = await client.post('/ipd/services/medicines', payload);
      toast.success(data.message);
      setShowAddMedicine(false);
      setMedicineForm({ medicineName: '', quantity: '1', unitPrice: '', gst: '', baseUnitPrice: '' });
      setSelectedReceivedMed(null);
      loadMedicines(); loadReceivedMedicines(); loadBilling(); loadDashboard();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to add medicine');
    }
  };

  const handleDeleteMedicine = async (medId) => {
    if (!window.confirm('Delete this medicine record?')) return;
    try {
      await client.delete(`/ipd/services/medicines/${medId}`);
      toast.success('Medicine record deleted');
      loadMedicines(); loadReceivedMedicines(); loadBilling(); loadDashboard();
    } catch (err) {
      toast.error('Failed to delete medicine');
    }
  };

  const handleOpenChangeBedModal = async () => {
    setShowChangeBedModal(true);
    setLoadingRooms(true);
    try {
      const { data: rooms } = await client.get('/rooms');
      setChangeBedRooms(rooms);
      const targetRoomType = admission?.roomId?.roomType || rooms[0]?.roomType || '';
      setNewRoomType(targetRoomType);
      setNewBedId('');
      if (targetRoomType) {
        const { data: beds } = await client.get(`/rooms/beds?roomType=${encodeURIComponent(targetRoomType)}`);
        setChangeBedBeds((beds || []).filter(b => b.status === 'Available'));
      } else {
        setChangeBedBeds([]);
      }
    } catch (err) {
      toast.error('Failed to load rooms configuration');
      setShowChangeBedModal(false);
    } finally {
      setLoadingRooms(false);
    }
  };

  const handleChangeBedSubmit = async (e) => {
    e.preventDefault();
    if (!newRoomType || !newBedId) {
      toast.error('Please select room type and bed number');
      return;
    }
    const chosenRoom = changeBedRooms.find(r => r.roomType === newRoomType);
    if (!chosenRoom) {
      toast.error('Invalid room type selected');
      return;
    }
    setChangingBed(true);
    try {
      await client.put(`/ipd/admissions/${id}/change-bed`, {
        newRoomId: chosenRoom._id,
        newBedId: newBedId
      });
      toast.success('Bed changed successfully');
      setShowChangeBedModal(false);
      loadAdmission();
      loadBilling();
      loadDashboard();
      loadTimeline();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to change bed');
    } finally {
      setChangingBed(false);
    }
  };

  const filteredLabTests = labTestSearch
    ? availableLabTests.filter(t => (t.title || t.test || '').toLowerCase().includes(labTestSearch.toLowerCase()) || (t.category || '').toLowerCase().includes(labTestSearch.toLowerCase()))
    : availableLabTests;

  const categoryFilteredLabTests = labTestCategoryFilter ? filteredLabTests.filter(t => t.category === labTestCategoryFilter) : filteredLabTests;



  const applyGstToUnitPrice = (base, gstPct) => {
    const b = parseFloat(base || 0);
    const g = parseFloat(gstPct || 0);
    if (!b || !g) return String(b || 0);
    return (b * (1 + g / 100)).toFixed(2);
  };

  const handleOpenConsumeModal = (reqItem) => {
    setShowConsumeModal(reqItem);
    const parsed = reqItem.items.map(it => ({
      itemName: it.itemName,
      issuedQty: it.issuedQty || 0,
      usedQty: it.issuedQty || 0,
      unusedQty: 0,
      damagedQty: 0
    }));
    setConsumeForm(parsed);
  };

  const getTimelineIcon = (activity) => {
    const iconMap = {
      'Admission Created': UserCircle, 'Bed Allocated': Bed, 'Admitted': UserCircle,
      'Service Added': Activity, 'Medicine Added': Pill, 'Lab Test Ordered': FlaskConical,
      'Lab Report Generated': FileText, 'Discharged': XCircle,
      'OT Record Created': Scissors, 'OT Record Updated': Scissors, 'OT Record Completed': CheckCircle,
    };
    return iconMap[activity] || Activity;
  };

  const sanitizeTimelineDescription = (description) => {
    if (!description) return description;
    return description
      .replace(/= ₹[\d,]+\.\d{2}/g, '')
      .replace(/\(₹[\d,]+\.\d{2}\)/g, '')
      .replace(/₹[\d,]+\.\d{2}/g, '')
      .trim();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="flex items-center gap-3 text-gray-500">
          <Loader2 className="h-6 w-6 animate-spin" />
          <span className="font-bold">Loading patient details...</span>
        </div>
      </div>
    );
  }

  if (!admission) return null;

  const patient = admission.patientId || {};
  const patientAge = patient.dob ? Math.floor((new Date() - new Date(patient.dob)) / (365.25 * 24 * 60 * 60 * 1000)) : null;

  const statusColors = { 'Admitted': 'bg-red-100 text-red-800', 'Under Observation': 'bg-yellow-100 text-yellow-800', 'Shifted': 'bg-blue-100 text-blue-800', 'Discharged': 'bg-gray-200 text-gray-800' };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <button onClick={() => navigate('/ipd/patients')} className="p-2 rounded-xl hover:bg-orange-100 transition-colors">
          <ArrowLeft className="h-5 w-5 text-gray-600" />
        </button>
        <div className="flex-1">
          <h1 className="text-2xl font-extrabold text-gray-900 tracking-tight">Patient Details</h1>
          <p className="text-sm text-gray-500">IPD: {admission.ipdNumber} | PID: {admission.pidNumber}</p>
        </div>
        <button onClick={loadAdmission} className="btn-secondary text-xs py-2 px-3">
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      {admission.status === 'Discharged' && (
        <div className="card p-4 border border-gray-255 bg-gray-50 flex items-center gap-3 no-print">
          <AlertCircle className="text-gray-500 h-6 w-6 shrink-0" />
          <div>
            <h4 className="font-extrabold text-gray-800 text-xs uppercase tracking-wider">Patient is Discharged</h4>
            <p className="text-[11px] text-gray-650 mt-0.5 font-semibold">
              This patient has been discharged from the hospital. The IPD case record is read-only. No further modifications, charges, or clinical chart updates can be performed.
            </p>
          </div>
        </div>
      )}

      {/* Patient Profile Header */}
      <div className="card p-5 bg-gradient-to-br from-orange-50 to-white border-orange-200">
        <div className="flex flex-col sm:flex-row items-start gap-4">
          <div className="bg-orange-500 text-white p-3 rounded-2xl">
            <UserCircle className="h-10 w-10" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
              <h2 className="text-xl font-extrabold text-gray-900 truncate">{patient.patientName || 'Unknown Patient'}</h2>
              <div className="flex items-center gap-2">
                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold leading-tight w-fit ${statusColors[admission.status] || 'bg-gray-100 text-gray-700'}`}>{admission.status}</span>
                {admission.otStatus === 'In Progress' && (
                  <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-black tracking-wider uppercase bg-red-100 text-red-700 animate-pulse border border-red-200">
                    <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-ping" />
                    OT is going on
                  </span>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-1 mt-2 text-sm text-gray-600">
              <span className="font-mono font-bold text-orange-700">{formatUhid(patient.uhid)}</span>
              <span>•</span><span>{patient.gender || 'N/A'}</span>
              {patientAge && (<><span>•</span><span>{patientAge} years</span></>)}
              <span>•</span>
              <div className="flex items-center gap-1"><Phone className="h-3.5 w-3.5 text-gray-400" />{patient.mobile || 'N/A'}</div>
              {(admission.isMlc || admission.mlcDocStatus) && (
                <>
                  <span>•</span>
                  <span className="px-2 py-0.5 rounded bg-red-100 text-red-800 border border-red-300 text-[11px] font-black uppercase">
                    MLC CASE
                  </span>
                  {admission.mlcDocStatus && (
                    <span className="px-2 py-0.5 rounded bg-orange-50 text-orange-800 border border-orange-200 text-[11px] font-bold">
                      {admission.mlcDocStatus}
                    </span>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex border-b border-orange-200 gap-1 overflow-x-auto">
        {TABS.filter((tab) => tab.id !== 'mlc-management' || canAccessMlcTab).map(tab => (
          <button key={tab.id} onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-2 px-4 py-3 text-sm font-bold border-b-2 transition-all whitespace-nowrap ${activeTab === tab.id ? 'border-orange-500 text-orange-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
            <tab.icon className="h-4 w-4" /> {tab.label}
          </button>
        ))}
      </div>

      {/* TAB: Patient Info */}
      {activeTab === 'patient-info' && (
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          <div className="card p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-orange-100 pb-3"><User className="h-5 w-5 text-orange-500" /><h3 className="font-extrabold text-gray-900">Patient Information</h3></div>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div><span className="block text-[10px] font-bold uppercase text-gray-400">Patient Name</span><span className="font-bold text-gray-800">{patient.patientName || 'N/A'}</span></div>
              <div><span className="block text-[10px] font-bold uppercase text-gray-400">UHID</span><span className="font-mono font-bold text-orange-700">{formatUhid(patient.uhid) || 'N/A'}</span></div>
              <div><span className="block text-[10px] font-bold uppercase text-gray-400">PID</span><span className="font-mono font-bold text-gray-800">{admission.pidNumber || 'N/A'}</span></div>
              <div><span className="block text-[10px] font-bold uppercase text-gray-400">IPD Number</span><span className="font-mono font-bold text-gray-800">{admission.ipdNumber || 'N/A'}</span></div>
              <div><span className="block text-[10px] font-bold uppercase text-gray-400">Age</span><span className="font-bold text-gray-800">{patientAge || 'N/A'} years</span></div>
              <div><span className="block text-[10px] font-bold uppercase text-gray-400">Gender</span><span className="font-bold text-gray-800">{patient.gender || 'N/A'}</span></div>
              <div className="col-span-2"><span className="block text-[10px] font-bold uppercase text-gray-400">Mobile Number</span><div className="flex items-center gap-1 font-bold text-gray-800"><Phone className="h-3.5 w-3.5 text-gray-400" />{patient.mobile || 'N/A'}</div></div>
              <div className="col-span-2"><span className="block text-[10px] font-bold uppercase text-gray-400">Address</span><div className="flex items-start gap-1 font-bold text-gray-800"><MapPin className="h-3.5 w-3.5 text-gray-400 mt-0.5 flex-shrink-0" /><span>{patient.address || 'N/A'}</span></div></div>
            </div>
          </div>
          <div className="card p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-orange-100 pb-3"><Clock className="h-5 w-5 text-orange-500" /><h3 className="font-extrabold text-gray-900">Admission Information</h3></div>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div className="col-span-2"><span className="block text-[10px] font-bold uppercase text-gray-400">Admission Date</span><div className="flex items-center gap-1 font-bold text-gray-800"><CalendarDays className="h-3.5 w-3.5 text-gray-400" />{formatDateIST(admission.admissionDate, { month: 'long' })}</div></div>
              <div className="col-span-2"><span className="block text-[10px] font-bold uppercase text-gray-400">Admission Time</span><div className="flex items-center gap-1 font-bold text-gray-800"><Clock className="h-3.5 w-3.5 text-gray-400" />{formatTimeIST(admission.admissionDate)}</div></div>
              <div className="col-span-2"><span className="block text-[10px] font-bold uppercase text-gray-400">Referred Doctor</span><div className="flex items-center gap-1 font-bold text-gray-800"><Stethoscope className="h-3.5 w-3.5 text-gray-400" />Dr. {admission.referredDoctor?.doctorName || admission.referredDoctor?.username || 'N/A'}</div></div>
              <div className="col-span-2"><span className="block text-[10px] font-bold uppercase text-gray-400">Consultant Doctor</span><div className="flex items-center gap-1 font-bold text-gray-800"><Stethoscope className="h-3.5 w-3.5 text-gray-400" />Dr. {admission.doctorInCharge?.doctorName || admission.doctorInCharge?.username || 'N/A'}</div></div>
              <div className="col-span-2"><span className="block text-[10px] font-bold uppercase text-gray-400">Provisional Diagnosis</span><span className="font-bold text-gray-800 block mt-1 p-2 bg-orange-50 rounded-lg">{admission.provisionalDiagnosis || 'No diagnosis recorded'}</span></div>
            </div>
          </div>
          <div className="card p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-orange-100 pb-3">
              <div className="flex items-center gap-2">
                <Bed className="h-5 w-5 text-orange-500" />
                <h3 className="font-extrabold text-gray-900">Bed Information</h3>
              </div>
              {admission.status !== 'Discharged' && userRole !== 'doctor' && (
                <button
                  onClick={handleOpenChangeBedModal}
                  className="btn-secondary text-xs py-1 px-2.5 flex items-center gap-1 text-orange-600 border-orange-200 hover:bg-orange-50 cursor-pointer"
                  disabled={loadingRooms}
                >
                  <RefreshCw className={`h-3.5 w-3.5 text-orange-500 ${loadingRooms ? 'animate-spin' : 'animate-hover'}`} /> Change Bed
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div><span className="block text-[10px] font-bold uppercase text-gray-400">Room Type</span><div className="flex items-center gap-1 font-bold text-gray-800"><Building2 className="h-3.5 w-3.5 text-gray-400" />{admission.roomId?.roomType || 'N/A'}</div></div>
              <div><span className="block text-[10px] font-bold uppercase text-gray-400">Bed Type</span><span className="font-bold text-gray-800">{admission.bedId?.bedType || 'N/A'}</span></div>
              <div><span className="block text-[10px] font-bold uppercase text-gray-400">Bed Number</span><span className="font-mono font-bold text-gray-800">{admission.bedId?.bedNumber || 'N/A'}</span></div>
            </div>
          </div>
          <div className="card p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-orange-100 pb-3"><UserCircle className="h-5 w-5 text-orange-500" /><h3 className="font-extrabold text-gray-900">Guardian Information</h3></div>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div className="col-span-2"><span className="block text-[10px] font-bold uppercase text-gray-400">Guardian Name</span><span className="font-bold text-gray-800">{admission.guardianName || 'N/A'}</span></div>
              <div><span className="block text-[10px] font-bold uppercase text-gray-400">Relation</span><span className="font-bold text-gray-800">{admission.guardianRelation || 'N/A'}</span></div>
              <div><span className="block text-[10px] font-bold uppercase text-gray-400">Mobile Number</span><div className="flex items-center gap-1 font-bold text-gray-800"><Phone className="h-3.5 w-3.5 text-gray-400" />{admission.guardianMobile || 'N/A'}</div></div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: Dashboard */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          {dashboardLoading ? (<div className="flex items-center justify-center p-12"><Loader2 className="h-6 w-6 animate-spin text-gray-500" /></div>
          ) : dashboard ? (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div className="card p-4 text-center bg-blue-50 border-blue-100">
                  <Activity className="h-6 w-6 text-blue-500 mx-auto mb-1" />
                  <span className="block text-2xl font-black text-blue-700">{dashboard.counts.consumables}</span>
                  <span className="text-[10px] font-bold uppercase text-blue-500">Services</span>
                </div>
                <div className="card p-4 text-center bg-purple-50 border-purple-100">
                  <FlaskConical className="h-6 w-6 text-purple-500 mx-auto mb-1" />
                  <span className="block text-2xl font-black text-purple-700">{dashboard.counts.labTests}</span>
                  <span className="text-[10px] font-bold uppercase text-purple-500">Lab Tests</span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="card p-4 border-yellow-200"><div className="flex items-center justify-between"><div><span className="block text-[10px] font-bold uppercase text-yellow-600">Pending Reports</span><span className="text-3xl font-black text-yellow-700">{dashboard.counts.pendingReports}</span></div><AlertCircle className="h-8 w-8 text-yellow-400" /></div></div>
                <div className="card p-4 border-green-200"><div className="flex items-center justify-between"><div><span className="block text-[10px] font-bold uppercase text-green-600">Completed Reports</span><span className="text-3xl font-black text-green-700">{dashboard.counts.completedReports}</span></div><CheckCircle className="h-8 w-8 text-green-400" /></div></div>
              </div>
              <div className="card p-5 space-y-3">
                <h3 className="font-extrabold text-gray-900">Admission Summary</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                  <div><span className="block text-[10px] font-bold uppercase text-gray-400">IPD Number</span><span className="font-bold">{dashboard.admission.ipdNumber}</span></div>
                  <div><span className="block text-[10px] font-bold uppercase text-gray-400">Status</span><span className="font-bold">{dashboard.admission.status}</span></div>
                  <div><span className="block text-[10px] font-bold uppercase text-gray-400">Days Admitted</span><span className="font-bold">{dashboard.admission.daysAdmitted}</span></div>
                  <div><span className="block text-[10px] font-bold uppercase text-gray-400">Room / Bed</span><span className="font-bold">{dashboard.bed.roomType} / {dashboard.bed.bedNumber}</span></div>
                </div>
              </div>
            </>
          ) : (
            <div className="card p-8 text-center text-gray-400"><BarChart3 className="h-10 w-10 mx-auto mb-2 opacity-50" /><p className="font-bold">Unable to load dashboard</p></div>
          )}
        </div>
      )}

      {/* TAB: Services */}
      {activeTab === 'services' && (
        <div className="space-y-6">
          <div className="flex gap-2 overflow-x-auto">
            {SERVICE_CATEGORIES.map(cat => {
              const isMedicinesTab = cat.id === 'medicines';
              const hasReceivedMeds = Array.isArray(receivedMedicines) && receivedMedicines.length > 0;
              const isMedicinesDisabled = isMedicinesTab && !hasReceivedMeds;

              return (
                <button
                  key={cat.id}
                  type="button"
                  disabled={isMedicinesDisabled}
                  onClick={() => !isMedicinesDisabled && setServiceCategory(cat.id)}
                  title={
                    isMedicinesDisabled
                      ? 'Disabled: No medicines received from Pharmacy yet. Request and receive medicines in Pharmacy Requests tab first.'
                      : cat.label
                  }
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${serviceCategory === cat.id
                      ? 'bg-orange-500 text-white shadow-md'
                      : isMedicinesDisabled
                        ? 'bg-gray-100 border border-gray-200 text-gray-400 cursor-not-allowed opacity-60'
                        : 'bg-white border border-orange-200 text-gray-600 hover:bg-orange-50 cursor-pointer'
                    }`}
                >
                  <cat.icon className="h-4 w-4" />
                  <span>{cat.label}</span>
                  {isMedicinesTab && hasReceivedMeds && (
                    <span className="ml-1 px-1.5 py-0.5 text-[10px] bg-green-100 text-green-700 rounded-full font-extrabold border border-green-200">
                      {receivedMedicines.length} Received
                    </span>
                  )}
                  {isMedicinesTab && !hasReceivedMeds && (
                    <span className="ml-1 px-1.5 py-0.5 text-[10px] bg-gray-200 text-gray-500 rounded-full font-semibold">
                      Not Received
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {serviceCategory === 'consumables' && (
            <div className="card overflow-hidden">
              <div className="p-4 border-b border-orange-100 flex items-center justify-between bg-orange-50/30">
                <h3 className="font-extrabold text-gray-900 flex items-center gap-2"><Activity className="h-5 w-5 text-orange-500" /> Consumable Services</h3>
                {admission.status !== 'Discharged' && (
                  <button onClick={() => setShowAddConsumable(!showAddConsumable)} className="btn text-xs py-2 px-3"><Plus className="h-3.5 w-3.5" /> Add Service</button>
                )}
              </div>
              {showAddConsumable && (
                <div className="p-4 border-b border-orange-100 bg-orange-50/20">
                  <form onSubmit={handleAddConsumable} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
                      <div className="sm:col-span-5">
                        <label className="mb-1 block text-[10px] font-bold uppercase text-gray-500">Service Name</label>
                        <input
                          list="ipd-consumables-datalist"
                          className="input py-2 text-xs bg-white"
                          placeholder="Search saved service or type custom name"
                          value={consumableForm.serviceName}
                          onChange={(e) => {
                            const val = e.target.value;
                            const normalized = val.trim().toLowerCase();
                            const matched = consumableServicesList.find(
                              (s) => String(s.name || '').trim().toLowerCase() === normalized
                            );
                            setConsumableForm((p) => ({
                              ...p,
                              serviceName: val,
                              price: matched ? String(matched.price ?? '0') : p.price,
                              gst: matched ? String(matched.gst ?? '0') : (p.gst || '0')
                            }));
                          }}
                          required
                        />
                        {consumableForm.serviceName.trim() && !consumableServicesList.some(
                          (s) => String(s.name || '').trim().toLowerCase() === consumableForm.serviceName.trim().toLowerCase()
                        ) && (
                          <p className="mt-1 text-[10px] font-semibold text-orange-600">
                            New custom service — rate will be saved for next time
                          </p>
                        )}
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[10px] font-bold uppercase text-gray-500">Rate (₹)</label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          className="input py-2 text-xs bg-white font-semibold"
                          placeholder="Enter rate"
                          value={consumableForm.price}
                          onChange={(e) => setConsumableForm((p) => ({ ...p, price: e.target.value }))}
                          required
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[10px] font-bold uppercase text-gray-500">Qty</label>
                        <input
                          type="number"
                          min="1"
                          className="input py-2 text-xs bg-white"
                          value={consumableForm.quantity}
                          onChange={(e) => setConsumableForm((p) => ({ ...p, quantity: e.target.value }))}
                          required
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="mb-1 block text-[10px] font-bold uppercase text-gray-500">Remark (Optional)</label>
                        <input
                          type="text"
                          className="input py-2 text-xs bg-white"
                          placeholder="Enter remark..."
                          value={consumableForm.remarks}
                          onChange={(e) => setConsumableForm((p) => ({ ...p, remarks: e.target.value }))}
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="text-xs font-bold text-gray-600">
                        {consumableForm.price !== '' && !isNaN(Number(consumableForm.price)) && (
                          <span>
                            Total: <span className="text-orange-700 font-extrabold">₹{(Number(consumableForm.price) * Math.max(1, parseInt(consumableForm.quantity || '1', 10))).toFixed(2)}</span>
                          </span>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => { setShowAddConsumable(false); setConsumableForm({ serviceName: '', price: '', gst: '', quantity: '1', remarks: '' }); }}
                          className="btn-secondary text-xs py-2 px-4"
                        >
                          Cancel
                        </button>
                        <button type="submit" className="btn text-xs py-2 px-4">
                          <Plus className="h-3.5 w-3.5" /> Add
                        </button>
                      </div>
                    </div>
                  </form>
                </div>
              )}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead><tr className="bg-gray-50 text-xs font-bold uppercase text-gray-500 border-b border-orange-100"><th className="p-3 pl-4">Date</th><th className="p-3">Time</th><th className="p-3">Service Name</th><th className="p-3">Rate</th><th className="p-3">Qty</th><th className="p-3">Remark</th><th className="p-3">Added By</th><th className="p-3 pr-4 text-center">Action</th></tr></thead>
                  <tbody className="divide-y divide-orange-50">
                    {consumablesLoading ? (
                      <tr>
                        <td colSpan="8" className="p-8">
                          <SkeletonTable rows={4} columns={8} className="w-full" />

                        </td>
                      </tr>
                    ) : consumables.length === 0 ? <tr><td colSpan="8" className="p-8 text-center text-gray-400"><Activity className="h-8 w-8 mx-auto mb-2 opacity-50" /><p className="font-bold">No consumable services added yet</p></td></tr>
                      : consumables.map(c => (
                        <tr key={c._id} className="hover:bg-orange-50/20">
                          <td className="p-3 pl-4 text-xs">{c.date}</td><td className="p-3 text-xs">{c.time}</td>
                          <td className="p-3 font-bold text-gray-800">{c.serviceName}</td>
                          <td className="p-3 text-xs font-semibold text-gray-700">₹{Number(c.price || 0).toFixed(2)}</td>
                          <td className="p-3">{c.quantity}</td>
                          <td className="p-3 text-xs text-gray-600">{c.remarks || '-'}</td>
                          <td className="p-3 text-xs text-gray-500">{c.addedBy?.doctorName || c.addedBy?.username || 'N/A'}</td>
                          <td className="p-3 pr-4 text-center">
                            {admission.status !== 'Discharged' && (
                              <button onClick={() => handleDeleteConsumable(c._id)} className="p-1 text-red-500 hover:bg-red-50 rounded-lg"><Trash2 className="h-3.5 w-3.5" /></button>
                            )}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {serviceCategory === 'medicines' && (
            <div className="card overflow-hidden">
              <div className="p-4 border-b border-orange-100 flex items-center justify-between bg-orange-50/30">
                <div>
                  <h3 className="font-extrabold text-gray-900 flex items-center gap-2">
                    <Pill className="h-5 w-5 text-orange-500" /> Administered Medicines
                  </h3>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Log administration of medicines received from Pharmacy
                  </p>
                </div>
                {admission.status !== 'Discharged' && (
                  <button
                    onClick={() => setShowAddMedicine(!showAddMedicine)}
                    disabled={!receivedMedicines || receivedMedicines.length === 0}
                    className="btn text-xs py-2 px-3 flex items-center gap-1.5"
                  >
                    <Plus className="h-3.5 w-3.5" /> Administer Medicine
                  </button>
                )}
              </div>

              {/* Received Stock Summary Cards */}
              {receivedMedicines && receivedMedicines.length > 0 && (
                <div className="p-4 bg-orange-50/30 border-b border-orange-100">
                  <h4 className="text-xs font-black uppercase text-gray-700 mb-2.5 flex items-center gap-1.5">
                    <CheckCircle className="h-4 w-4 text-green-600" /> Received from Pharmacy (Available to Administer)
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {receivedMedicines.map((m, idx) => {
                      const avail = m.availableQty !== undefined ? m.availableQty : (m.totalReceived - (m.totalReturned || 0) - (m.totalDamaged || 0));
                      const isSelected = medicineForm.medicineName === m.itemName;
                      return (
                        <div
                          key={idx}
                          onClick={() => {
                            handleReceivedMedicineSelect(m.itemName);
                            setShowAddMedicine(true);
                          }}
                          className={`p-3 bg-white border rounded-xl flex items-center justify-between shadow-2xs cursor-pointer transition-all ${isSelected ? 'border-orange-500 ring-2 ring-orange-200 bg-orange-50/50' : 'border-orange-100 hover:border-orange-300 hover:shadow-xs'}`}
                          title="Click to select and administer"
                        >
                          <div>
                            <p className="font-bold text-gray-900 text-xs">{m.itemName}</p>
                            <p className="text-[10px] text-gray-500">Unit Price: ₹{m.unitPrice} {m.gst ? `(+${m.gst}% GST)` : ''}</p>
                          </div>
                          <div className="text-right">
                            <span className={`inline-block px-2 py-0.5 rounded-md font-black text-xs ${avail > 0 ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-700'}`}>
                              {avail} Avail
                            </span>
                            <p className="text-[10px] text-gray-400 font-semibold">Total: {m.totalReceived}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {showAddMedicine && (
                <div className="p-4 border-b border-orange-100 bg-orange-50/20">
                  <form onSubmit={handleAddMedicine} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-[10px] font-bold uppercase text-gray-500">
                        Select Received Medicine
                      </label>
                      <input
                        type="text"
                        list="ipd-pharmacy-medicines-datalist"
                        className="input py-2 text-xs font-semibold"
                        placeholder="Search or select from received pharmacy items..."
                        value={medicineForm.medicineName}
                        onChange={(e) => handleReceivedMedicineSelect(e.target.value)}
                      />
                      <datalist id="ipd-pharmacy-medicines-datalist">
                        {receivedMedicines.map((m, idx) => (
                          <option key={idx} value={m.itemName}>
                            Available: {m.availableQty ?? m.totalReceived} | Price: ₹{m.unitPrice}
                          </option>
                        ))}
                      </datalist>
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-bold uppercase text-gray-500">
                        Quantity
                      </label>
                      <input
                        type="number"
                        min="1"
                        className="input py-2 text-xs font-bold"
                        value={medicineForm.quantity}
                        onChange={(e) => setMedicineForm(p => ({ ...p, quantity: e.target.value }))}
                      />
                    </div>
                    <div className="col-span-full flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => { setShowAddMedicine(false); setMedicineForm({ medicineName: '', quantity: '1', unitPrice: '', gst: '', baseUnitPrice: '' }); setSelectedReceivedMed(null); }}
                        className="btn-secondary text-xs py-2 px-4"
                      >
                        Cancel
                      </button>
                      <button type="submit" className="btn text-xs py-2 px-4 flex items-center gap-1.5">
                        <Plus className="h-3.5 w-3.5" /> Administer
                      </button>
                    </div>
                  </form>
                </div>
              )}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="bg-gray-50 text-xs font-bold uppercase text-gray-500 border-b border-orange-100">
                      <th className="p-3 pl-4">Date</th>
                      <th className="p-3">Time</th>
                      <th className="p-3">Medicine Name</th>
                      <th className="p-3">Qty</th>
                      <th className="p-3">Added By</th>
                      <th className="p-3 pr-4 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-orange-50">
                    {medicinesLoading ? (
                      <tr>
                        <td colSpan="6" className="p-8">
                          <SkeletonTable rows={4} columns={6} className="w-full" />
                        </td>
                      </tr>
                    ) : medicines.length === 0 ? (
                      <tr>
                        <td colSpan="6" className="p-8 text-center text-gray-400">
                          <Pill className="h-8 w-8 mx-auto mb-2 opacity-50" />
                          <p className="font-bold">No medicines administered yet</p>
                        </td>
                      </tr>
                    ) : (
                      medicines.map(m => (
                        <tr key={m._id} className="hover:bg-orange-50/20">
                          <td className="p-3 pl-4 text-xs">{m.date}</td>
                          <td className="p-3 text-xs">{m.time}</td>
                          <td className="p-3 font-bold text-gray-800">{m.medicineName}</td>
                          <td className="p-3">{m.quantity}</td>
                          <td className="p-3 text-xs text-gray-500">{m.addedBy?.doctorName || m.addedBy?.username || 'N/A'}</td>
                          <td className="p-3 pr-4 text-center">
                            {admission.status !== 'Discharged' && (
                              <button onClick={() => handleDeleteMedicine(m._id)} className="p-1 text-red-500 hover:bg-red-50 rounded-lg">
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {serviceCategory === 'lab-tests' && (
            <div className="card overflow-hidden">
              <div className="p-4 border-b border-orange-100 flex items-center justify-between bg-orange-50/30">
                <h3 className="font-extrabold text-gray-900 flex items-center gap-2"><FlaskConical className="h-5 w-5 text-orange-500" /> Lab Tests</h3>
                {admission.status !== 'Discharged' && (
                  <button onClick={() => setShowAddLabTest(!showAddLabTest)} className="btn text-xs py-2 px-3"><Plus className="h-3.5 w-3.5" /> Add Lab Test</button>
                )}
              </div>
              {showAddLabTest && (
                <div className="p-4 border-b border-orange-100 bg-orange-50/20">
                  <form onSubmit={handleAddLabTest} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="col-span-2">
                        <label className="mb-1 block text-[10px] font-bold uppercase text-gray-500">Search & Select Lab Test</label>
                        <div className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" /><input type="text" className="input pl-9 py-2 text-xs" placeholder="Search by test name or category..." value={labTestSearch} onChange={(e) => setLabTestSearch(e.target.value)} /></div>
                        {(labTestSearch || labTestCategoryFilter) && (
                          categoryFilteredLabTests.length > 0 ? (
                            <div className="mt-1 border border-orange-200 rounded-xl max-h-[200px] overflow-y-auto bg-white shadow-lg divide-y divide-orange-50">
                              {categoryFilteredLabTests.slice(0, 30).map(t => (
                                <button key={t._id} type="button" onClick={() => { handleLabTestSelect(t); setLabTestSearch(''); }}
                                  className="w-full text-left p-2.5 hover:bg-orange-50 text-xs flex justify-between items-center">
                                  <div><p className="font-bold text-gray-800">{t.title || t.test}</p><p className="text-gray-400 text-[10px]">{t.category}</p></div>
                                  <span className="font-bold text-orange-600">₹{Number(t.totalAmount || t.basePrice || 0).toLocaleString('en-IN')}</span>
                                </button>
                              ))}
                            </div>
                          ) : (
                            <div className="mt-1 border border-orange-100 rounded-xl p-2.5 bg-white text-xs text-gray-400">No matching lab tests found</div>
                          )
                        )}
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] font-bold uppercase text-gray-500">Category</label>
                        <select className="input py-2 text-xs" value={labTestCategoryFilter} onChange={(e) => setLabTestCategoryFilter(e.target.value)}>
                          <option value="">All Categories</option>
                          {labTestCategories.map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </div>
                    </div>
                    {labTestForm.testName && (
                      <div className="bg-blue-50 border border-blue-200 rounded-2xl p-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div><span className="block text-[10px] font-bold uppercase text-blue-600">Selected Test</span><span className="font-bold text-gray-800">{labTestForm.testName}</span>{labTestForm.testCategory && <span className="block text-xs text-gray-500">{labTestForm.testCategory}</span>}</div>
                          <div className="w-36">
                            <label className="block text-[10px] font-bold uppercase text-blue-600 mb-1">Price (₹)</label>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={labTestForm.testPrice}
                              onChange={(e) => setLabTestForm(prev => ({ ...prev, testPrice: e.target.value }))}
                              placeholder="0"
                              className="input py-1.5 px-2.5 text-xs font-bold bg-white"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => { setShowAddLabTest(false); setLabTestForm({ testName: '', testCategory: '', testPrice: '' }); }} className="btn-secondary text-xs py-2 px-4">Cancel</button>
                      <button type="submit" disabled={!labTestForm.testName} className="btn text-xs py-2 px-4"><Plus className="h-3.5 w-3.5" /> Order Lab Test</button>
                    </div>
                  </form>
                </div>
              )}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead><tr className="bg-gray-50 text-xs font-bold uppercase text-gray-500 border-b border-orange-100"><th className="p-3 pl-4">Date</th><th className="p-3">Time</th><th className="p-3">Test Name</th><th className="p-3">Category</th><th className="p-3">Price</th><th className="p-3">Report Status</th><th className="p-3">Report Date</th><th className="p-3">Added By</th><th className="p-3 pr-4 text-center">Action</th></tr></thead>
                  <tbody className="divide-y divide-orange-50">
                    {labTestsLoading ? (
                      <tr>
                        <td colSpan="9" className="p-8">
                          <SkeletonTable rows={4} columns={9} className="w-full" />
                        </td>
                      </tr>
                    ) : labTests.length === 0 ? <tr><td colSpan="9" className="p-8 text-center text-gray-400"><FlaskConical className="h-8 w-8 mx-auto mb-2 opacity-50" /><p className="font-bold">No lab tests ordered yet</p></td></tr>
                      : labTests.map(t => (
                        <tr key={t._id} className="hover:bg-orange-50/20">
                          <td className="p-3 pl-4 text-xs">{t.date}</td><td className="p-3 text-xs">{t.time}</td>
                          <td className="p-3 font-bold text-gray-800">
                            {editingLabTestId === t._id ? (
                              <input type="text" value={editLabTestForm.testName} onChange={(e) => setEditLabTestForm(prev => ({ ...prev, testName: e.target.value }))} className="input py-1 px-2 text-xs font-bold w-40" />
                            ) : t.testName}
                          </td>
                          <td className="p-3 text-xs">
                            {editingLabTestId === t._id ? (
                              <input type="text" value={editLabTestForm.testCategory} onChange={(e) => setEditLabTestForm(prev => ({ ...prev, testCategory: e.target.value }))} className="input py-1 px-2 text-xs w-28" />
                            ) : (t.testCategory || '-')}
                          </td>
                          <td className="p-3 text-xs font-bold text-gray-800">
                            {editingLabTestId === t._id ? (
                              <input type="number" min="0" step="any" value={editLabTestForm.testPrice} onChange={(e) => setEditLabTestForm(prev => ({ ...prev, testPrice: e.target.value }))} className="input py-1 px-2 text-xs font-bold w-24" />
                            ) : `₹${Number(t.testPrice || 0).toLocaleString('en-IN')}`}
                          </td>
                          <td className="p-3"><span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${reportStatusColors[t.reportStatus] || 'bg-gray-100 text-gray-700'}`}>{t.reportStatus === 'Completed' || t.reportStatus === 'Approved' ? <CheckCircle className="h-3 w-3" /> : <Clock className="h-3 w-3" />}{t.reportStatus}</span></td>
                          <td className="p-3 text-xs">{t.reportDate || '-'}</td>
                          <td className="p-3 text-xs text-gray-500">{t.addedBy?.doctorName || t.addedBy?.username || 'N/A'}</td>
                          <td className="p-3 pr-4 text-center">
                            <div className="flex justify-center items-center gap-1">
                              {editingLabTestId === t._id ? (
                                <>
                                  <button type="button" onClick={() => handleUpdateLabTest(t._id)} className="px-2 py-1 text-white bg-green-600 hover:bg-green-700 rounded-lg text-[11px] font-bold cursor-pointer">Save</button>
                                  <button type="button" onClick={() => setEditingLabTestId(null)} className="px-2 py-1 text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg text-[11px] font-bold cursor-pointer">Cancel</button>
                                </>
                              ) : (
                                <>
                                  {t.labRequestId && (t.reportStatus === 'Completed' || t.reportStatus === 'Approved' || t.labRequestId?.report?.generatedAt) && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => setSelectedLabReport({ ...t.labRequestId, testName: t.testName, testCategory: t.testCategory })}
                                        className="px-2 py-1 text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                        title="View Lab Report"
                                      >
                                        <Eye className="h-3.5 w-3.5" /> View
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSelectedLabReport({ ...t.labRequestId, testName: t.testName, testCategory: t.testCategory });
                                          setTimeout(() => handlePrintLabReport(), 250);
                                        }}
                                        className="px-2 py-1 text-orange-700 bg-orange-50 hover:bg-orange-100 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                        title="Print Lab Report"
                                      >
                                        <Printer className="h-3.5 w-3.5" /> Print
                                      </button>
                                    </>
                                  )}
                                  {admission.status !== 'Discharged' && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingLabTestId(t._id);
                                          setEditLabTestForm({ testName: t.testName || '', testCategory: t.testCategory || '', testPrice: String(t.testPrice ?? 0) });
                                        }}
                                        className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer"
                                        title="Edit Lab Test / Price"
                                      >
                                        <Edit3 className="h-3.5 w-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteLabTest(t._id)}
                                        className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer"
                                        title="Delete Lab Test"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    </>
                                  )}
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {serviceCategory === 'medication-chart' && (
            <IpdMedicationChartContent admissionId={id} />
          )}
        </div>
      )}

      {/* TAB: OT Records */}
      {activeTab === 'ot-records' && (
        <div className="space-y-6">
          <div className="card overflow-hidden">
            <div className="p-4 border-b border-orange-100 flex items-center justify-between bg-gradient-to-r from-indigo-50 to-white">
              <h3 className="font-extrabold text-gray-900 flex items-center gap-2"><Scissors className="h-5 w-5 text-indigo-500" /> OT Records</h3>
              {admission.status !== 'Discharged' && (
                <button onClick={() => navigate(`/ipd/ot/${id}`)} className="btn text-xs py-2 px-3 flex items-center gap-1"><Plus className="h-3.5 w-3.5" /> New OT Record</button>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead><tr className="bg-gray-50 text-xs font-bold uppercase text-gray-500 border-b border-orange-100"><th className="p-3 pl-4">Surgery Date</th><th className="p-3">Surgeon Name</th><th className="p-3">Procedure</th><th className="p-3">Created Date</th><th className="p-3">Status</th><th className="p-3 pr-4 text-center">Actions</th></tr></thead>
                <tbody className="divide-y divide-orange-50">
                  {otRecordsLoading ? (
                    <tr>
                      <td colSpan="6" className="p-8">
                        <SkeletonTable rows={4} columns={6} className="w-full" />
                      </td>
                    </tr>
                  ) : otRecords.length === 0 ? (<tr><td colSpan="6" className="p-8 text-center text-gray-400"><Scissors className="h-8 w-8 mx-auto mb-2 opacity-50" /><p className="font-bold">No OT records found</p><p className="text-xs">Click "New OT Record" to create the first operative report</p></td></tr>
                  ) : (
                    otRecords.map(record => (
                      <tr key={record._id} className="hover:bg-indigo-50/20">
                        <td className="p-3 pl-4 text-xs font-bold text-gray-800">{record.dateOfSurgery ? new Date(record.dateOfSurgery).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-'}</td>
                        <td className="p-3 text-xs">{record.surgeon || '-'}</td>
                        <td className="p-3 text-xs max-w-[200px] truncate">{record.proceduresPerformed || '-'}</td>
                        <td className="p-3 text-xs text-gray-500">{new Date(record.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
                        <td className="p-3"><span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${record.status === 'Completed' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'}`}>{record.status === 'Completed' ? <CheckCircle className="h-3 w-3" /> : <Clock className="h-3 w-3" />}{record.status}</span></td>
                        <td className="p-3 pr-4">
                          <div className="flex items-center justify-center gap-1">
                            <button onClick={() => navigate(`/ipd/ot/${id}?otId=${record._id}`)} className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg" title="View"><Eye className="h-3.5 w-3.5" /></button>
                            {admission.status !== 'Discharged' && (
                              <button onClick={() => navigate(`/ipd/ot/${id}?otId=${record._id}`)} className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg" title="Edit"><Edit3 className="h-3.5 w-3.5" /></button>
                            )}
                            <button onClick={() => { navigate(`/ipd/ot/${id}?otId=${record._id}`); setTimeout(() => window.print(), 1500); }} className="p-1.5 text-green-600 hover:bg-green-50 rounded-lg" title="Print"><Printer className="h-3.5 w-3.5" /></button>
                            <button onClick={() => { navigate(`/ipd/ot/${id}?otId=${record._id}`); setTimeout(() => { toast.success('Use browser Print → Save as PDF'); window.print(); }, 1500); }} className="p-1.5 text-purple-600 hover:bg-purple-50 rounded-lg" title="Download PDF"><Download className="h-3.5 w-3.5" /></button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {otRecords.length > 0 && (<div className="p-3 border-t border-orange-100 bg-orange-50/20 text-xs text-gray-500 text-center">Total OT Records: {otRecords.length}</div>)}
          </div>
        </div>
      )}

      {/* TAB: Discharge Records */}
      {activeTab === 'discharge-records' && (
        <div className="space-y-6">
          <div className="card overflow-hidden">
            <div className="p-4 border-b border-orange-100 flex items-center justify-between bg-gradient-to-r from-red-50 to-white">
              <h3 className="font-extrabold text-gray-900 flex items-center gap-2"><DoorOpen className="h-5 w-5 text-red-500" /> Discharge Records</h3>
              {admission.status !== 'Discharged' && (
                <button
                  onClick={() => {
                    const existing = dischargeRecords[0];
                    if (existing) {
                      if (existing.status === 'Completed' || existing.status === 'Pending Review') {
                        navigate(`/ipd/discharge/${id}?dischargeId=${existing._id}&view=true`);
                      } else {
                        navigate(`/ipd/discharge/${id}?dischargeId=${existing._id}`);
                      }
                    } else {
                      navigate(`/ipd/discharge/${id}`);
                    }
                  }}
                  className="btn text-xs py-2 px-3 flex items-center gap-1 bg-red-600 hover:bg-red-700"
                >
                  <DoorOpen className="h-3.5 w-3.5" /> Discharge Patient
                </button>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead><tr className="bg-gray-50 text-xs font-bold uppercase text-gray-500 border-b border-orange-100"><th className="p-3 pl-4">Discharge Date</th><th className="p-3">Discharge Status</th><th className="p-3">Discharge Reason</th><th className="p-3">Consultant Doctor</th><th className="p-3">Created Date</th><th className="p-3 pr-4 text-center">Actions</th></tr></thead>
                <tbody className="divide-y divide-orange-50">
                  {dischargeRecordsLoading ? (
                    <tr>
                      <td colSpan="6" className="p-8">
                        <SkeletonTable rows={4} columns={6} className="w-full" />
                      </td>
                    </tr>
                  ) : dischargeRecords.length === 0 ? (<tr><td colSpan="6" className="p-8 text-center text-gray-400"><DoorOpen className="h-8 w-8 mx-auto mb-2 opacity-50" /><p className="font-bold">No discharge records found</p><p className="text-xs">Discharge records will appear here after patient is discharged</p></td></tr>
                  ) : (
                    dischargeRecords.map(record => (
                      <tr key={record._id} className="hover:bg-red-50/20">
                        <td className="p-3 pl-4 text-xs font-bold text-gray-800">{record.dischargeDate ? new Date(record.dischargeDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-'}</td>
                        <td className="p-3">
                          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold border ${record.status === 'Completed' ? 'bg-green-100 text-green-800 border-green-200' :
                              record.status === 'Pending Review' ? 'bg-blue-100 text-blue-800 border-blue-200' :
                                record.status === 'Rejected' ? 'bg-red-100 text-red-800 border-red-200' :
                                  'bg-yellow-100 text-yellow-800 border-yellow-200'
                            }`}>
                            {record.status === 'Completed' && <CheckCircle className="h-3 w-3" />}
                            {record.status === 'Pending Review' && <Clock className="h-3 w-3 animate-pulse" />}
                            {record.status === 'Rejected' && <AlertCircle className="h-3 w-3" />}
                            {record.status === 'Draft' && <Clock className="h-3 w-3" />}
                            {record.status}
                          </span>
                        </td>
                        <td className="p-3 text-xs">{record.dischargeReason === 'Other' ? record.otherDischargeReason : record.dischargeReason || '-'}</td>
                        <td className="p-3 text-xs">{[record.dischargingPhysicianTitle, record.dischargingPhysicianFirstName, record.dischargingPhysicianLastName].filter(Boolean).join(' ') || '-'}</td>
                        <td className="p-3 text-xs text-gray-500">{new Date(record.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
                        <td className="p-3 pr-4">
                          <div className="flex items-center justify-center gap-1">
                            <button onClick={() => navigate(`/ipd/discharge/${id}?dischargeId=${record._id}&view=true`)} className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer" title="View"><Eye className="h-3.5 w-3.5" /></button>
                            <button
                              onClick={() => navigate(
                                (record.status === 'Draft' || record.status === 'Rejected')
                                  ? `/ipd/discharge/${id}?dischargeId=${record._id}`
                                  : `/ipd/discharge/${id}?dischargeId=${record._id}&edit=true`
                              )}
                              className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg cursor-pointer"
                              title="Edit Summary"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              disabled={record.status !== 'Completed'}
                              onClick={() => { navigate(`/ipd/discharge/${id}?dischargeId=${record._id}&view=true`); setTimeout(() => window.print(), 1500); }}
                              className={`p-1.5 rounded-lg cursor-pointer ${record.status === 'Completed' ? 'text-green-600 hover:bg-green-50' : 'text-gray-300 cursor-not-allowed'}`}
                              title="Print (Approved Only)"
                            >
                              <Printer className="h-3.5 w-3.5" />
                            </button>
                            <button
                              disabled={record.status !== 'Completed'}
                              onClick={() => { navigate(`/ipd/discharge/${id}?dischargeId=${record._id}&view=true`); setTimeout(() => { toast.success('Use browser Print → Save as PDF'); window.print(); }, 1500); }}
                              className={`p-1.5 rounded-lg cursor-pointer ${record.status === 'Completed' ? 'text-purple-600 hover:bg-purple-50' : 'text-gray-300 cursor-not-allowed'}`}
                              title="Download PDF"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {dischargeRecords.length > 0 && (<div className="p-3 border-t border-orange-100 bg-orange-50/20 text-xs text-gray-500 text-center">Total Discharge Records: {dischargeRecords.length}</div>)}
          </div>
        </div>
      )}

      {/* TAB: Timeline */}
      {/* TAB: MLC Management (Doctor / Authorized Medico-Legal Roles Only) */}
      {activeTab === 'mlc-management' && canAccessMlcTab && (
        <div className="card p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-orange-100 pb-4">
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="h-5 w-5 text-red-600" />
              <div>
                <h3 className="font-extrabold text-gray-900 text-base">Medico-Legal Case (MLC) Management</h3>
                <p className="text-xs text-gray-500">
                  Patient UHID ({formatUhid(patient.uhid)}) and IPD Admission ({admission.ipdNumber}) are automatically linked.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {admission.isMlc && (
                <span className="px-2.5 py-1 rounded-full bg-red-100 text-red-800 border border-red-300 text-xs font-black">
                  MLC CASE
                </span>
              )}
              <span className="px-2.5 py-1 rounded-full bg-orange-50 text-orange-800 border border-orange-200 text-xs font-bold">
                {admission.mlcDocStatus || 'Not Marked'}
              </span>
            </div>
          </div>

          {admission.mlcMarkedByName && (
            <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-700">
              Marked as MLC by <strong>{admission.mlcMarkedByName}</strong>
              {admission.mlcMarkedAt ? ` on ${formatDate(admission.mlcMarkedAt)}` : ''}
            </div>
          )}

          {admission.mlcSummary ? (
            <div className="p-5 rounded-2xl bg-blue-50/50 border border-blue-200 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-gray-500 font-semibold">MLC Number</span>
                  <div className="font-mono font-black text-red-700 text-sm">{admission.mlcSummary.mlcNumber}</div>
                </div>
                <div>
                  <span className="text-gray-500 font-semibold">MLC Status</span>
                  <div className="font-bold text-gray-900">{admission.mlcSummary.status}</div>
                </div>
                <div>
                  <span className="text-gray-500 font-semibold">MLR Signed</span>
                  <div className="font-bold text-gray-900">{admission.mlcSummary.isSigned ? 'Yes (Locked)' : 'Pending'}</div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate(`/ipd/mlc/${admission.mlcSummary._id}`)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs cursor-pointer"
                >
                  <ShieldAlert className="h-4 w-4" />
                  <span>Open Complete MLC Documentation &amp; MLR</span>
                </button>
                {!admission.mlcSummary.isSigned && ['Draft', 'Registered', 'Under Examination'].includes(admission.mlcSummary.status) && ['admin', 'ipd', 'doctor'].includes(userRole) && (
                  <button
                    type="button"
                    onClick={() => navigate(`/ipd/mlc/${admission.mlcSummary._id}?edit=true`)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 font-bold text-xs cursor-pointer"
                  >
                    <Edit3 className="h-4 w-4" />
                    <span>Edit MLC Details</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="p-5 rounded-2xl bg-red-50/30 border border-red-200 space-y-4 text-xs">
              <div className="font-bold text-gray-900">
                No MLC record created yet for this admission. Create the MLC record below to begin doctor examination, injury documentation, police intimation, evidence custody, and MLR PDF generation.
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block">
                  <span className="text-gray-700 font-bold">Incident Type *</span>
                  <select
                    value={mlcIncidentType}
                    onChange={(e) => setMlcIncidentType(e.target.value)}
                    className="mt-1 input h-10 text-xs bg-white border-gray-300"
                  >
                    <option value="RTA">RTA</option>
                    <option value="Assault">Assault</option>
                    <option value="Poisoning">Poisoning</option>
                    <option value="Burn">Burn</option>
                    <option value="Fall">Fall</option>
                    <option value="Suicide/Self-Harm">Suicide/Self-Harm</option>
                    <option value="Animal Bite">Animal Bite</option>
                    <option value="Industrial">Industrial</option>
                    <option value="Unknown">Unknown</option>
                    <option value="Other">Other</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-gray-700 font-bold">Incident Date &amp; Time</span>
                  <input
                    type="datetime-local"
                    value={mlcIncidentDateTime}
                    onChange={(e) => setMlcIncidentDateTime(e.target.value)}
                    className="mt-1 input h-10 text-xs bg-white border-gray-300"
                  />
                </label>
                <label className="block">
                  <span className="text-gray-700 font-bold">Incident Place</span>
                  <input
                    type="text"
                    placeholder="Location of incident"
                    value={mlcIncidentPlace}
                    onChange={(e) => setMlcIncidentPlace(e.target.value)}
                    className="mt-1 input h-10 text-xs bg-white border-gray-300"
                  />
                </label>
                {userRole !== 'doctor' && (
                  <label className="block sm:col-span-3">
                    <span className="text-gray-700 font-bold">Examining Doctor (Optional)</span>
                    <select
                      value={selectedMlcDoctorId}
                      onChange={(e) => setSelectedMlcDoctorId(e.target.value)}
                      className="mt-1 input h-10 text-xs bg-white border-gray-300"
                    >
                      <option value="">Assign later / Unassigned</option>
                      {mlcDoctors.map((d) => (
                        <option key={d._id} value={d._id}>
                          Dr. {d.doctorName || d.username}{d.department ? ` (${d.department})` : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="block sm:col-span-3">
                  <span className="text-gray-700 font-bold">Brief Clinical History</span>
                  <textarea
                    rows={2}
                    placeholder="Brief history of incident..."
                    value={mlcBriefHistory}
                    onChange={(e) => setMlcBriefHistory(e.target.value)}
                    className="mt-1 input py-2 text-xs bg-white border-gray-300"
                  />
                </label>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={creatingMlc}
                  onClick={async () => {
                    setCreatingMlc(true);
                    try {
                      const { data: mlcRes } = await client.post('/mlc/cases', {
                        patientId: patient._id,
                        admissionId: admission._id,
                        incidentType: mlcIncidentType,
                        ...(mlcIncidentDateTime ? { incidentDateTime: new Date(mlcIncidentDateTime).toISOString() } : {}),
                        incidentPlace: mlcIncidentPlace.trim(),
                        briefHistory: mlcBriefHistory.trim(),
                        ...(userRole === 'doctor' && (user?._id || user?.id)
                          ? { examiningDoctorId: user._id || user.id }
                          : (selectedMlcDoctorId ? { examiningDoctorId: selectedMlcDoctorId } : {})),
                        idempotencyKey: mlcIdempotencyKey
                      });
                      toast.success(`MLC Created: ${mlcRes?.mlcCase?.mlcNumber || 'Success'}`);
                      const { data: refreshed } = await client.get(`/ipd/patients/${id}`);
                      setAdmission(refreshed);
                    } catch (err) {
                      toast.error(err.response?.data?.message || 'Failed to create MLC case.');
                    } finally {
                      setCreatingMlc(false);
                    }
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-bold text-xs cursor-pointer"
                >
                  {creatingMlc ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  <span>{creatingMlc ? 'Creating MLC...' : 'Create MLC'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'timeline' && (
        <div className="card overflow-hidden">
          <div className="p-4 border-b border-orange-100 bg-orange-50/30">
            <h3 className="font-extrabold text-gray-900 flex items-center gap-2"><List className="h-5 w-5 text-orange-500" /> Patient Service Timeline</h3>
            <p className="text-xs text-gray-500 mt-1">Complete activity history for this admission</p>
          </div>
          {timelineLoading ? (<div className="p-12 text-center"><Loader2 className="h-6 w-6 animate-spin inline mr-2" /> Loading timeline...</div>
          ) : timeline.length === 0 ? (
            <div className="p-12 text-center text-gray-400">
              <List className="h-10 w-10 mx-auto mb-2 opacity-50" />
              <p className="font-bold">No activity recorded yet</p>
              <p className="text-xs">Activities will appear as services are added</p>
            </div>
          ) : (
            <div className="p-6">
              <div className="relative">
                <div className="absolute left-5 top-0 bottom-0 w-0.5 bg-orange-200"></div>
                <div className="space-y-6">
                  {timeline.map((entry, idx) => {
                    const Icon = getTimelineIcon(entry.activity);
                    return (
                      <div key={idx} className="relative flex gap-4 pl-0">
                        <div className="relative z-10 flex-shrink-0">
                          <div className="w-10 h-10 rounded-full bg-orange-100 border-2 border-orange-300 flex items-center justify-center"><Icon className="h-5 w-5 text-orange-600" /></div>
                        </div>
                        <div className="flex-1 min-w-0 pt-1">
                          <div className="flex items-center gap-2"><span className="font-extrabold text-gray-900 text-sm">{entry.activity}</span><span className="text-[10px] text-gray-400 font-mono">{entry.date} {entry.time}</span></div>
                          <p className="text-xs text-gray-600 mt-0.5">{sanitizeTimelineDescription(entry.description)}</p>
                          {entry.performedByName && <p className="text-[10px] text-gray-400 mt-0.5">by {entry.performedByName}</p>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
      {/* TAB: Pharmacy Requests */}
      {activeTab === 'pharmacy-requests' && (
        <div className="space-y-4">
          {/* Return Notifications */}
          {pharmacyRequests
            .filter((r) => r.status === 'Return Accepted' && !r.doctorNotifiedOfReturn)
            .map((noti) => (
              <div key={noti._id} className="bg-green-50 border border-green-200 rounded-2xl p-4 flex items-center justify-between shadow-sm animate-pulse mb-4">
                <div className="flex items-center gap-3">
                  <span className="p-2 rounded-xl bg-green-500 text-white font-extrabold text-sm">🔔</span>
                  <div>
                    <p className="text-sm font-bold text-green-800">Medicines Added Back to Stock</p>
                    <p className="text-xs text-green-600 font-medium">
                      Unused medicines from Pharmacy Request <strong>#{noti.requestNumber}</strong> have been accepted by the pharmacy and added back to inventory stock!
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => handleDismissNotification(noti._id)}
                  className="text-xs font-bold text-green-700 bg-green-100 hover:bg-green-200 py-1.5 px-3 rounded-lg border border-green-300 cursor-pointer transition whitespace-nowrap"
                >
                  Acknowledge & Dismiss
                </button>
              </div>
            ))}

          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-extrabold text-gray-900 text-lg flex items-center gap-2">
                <Pill className="text-orange-500 h-5 w-5" />
                Pharmacy Requests
              </h3>
              <p className="text-xs text-gray-500">Submit, track, and manage procedure stock requests</p>
            </div>
            {/* Create Request button - only for doctor/admin/nursing/ipd role */}
            {(user.role === 'doctor' || user.role === 'admin' || user.role === 'nursing' || user.role === 'ipd') && (
              <button
                onClick={() => {
                  setShowAddRequest(true);
                  setRequestItemType('medicine');
                  setRequestForm({ procedureName: '', items: [] });
                }}
                className="btn text-xs py-2 px-3 flex items-center gap-1 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Create Request
              </button>
            )}
          </div>

          {/* List of Requests */}
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-gray-700">
                <thead>
                  <tr className="bg-gray-50 text-xs font-bold uppercase text-gray-500 border-b border-orange-100">
                    <th className="p-3 pl-4">Request #</th>
                    <th className="p-3">Request Purpose</th>
                    <th className="p-3">Requested By</th>
                    <th className="p-3">Date</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 pr-4 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-orange-50">
                  {requestsLoading ? (
                    <tr>
                      <td colSpan="6" className="p-8">
                        <SkeletonTable rows={4} columns={6} className="w-full" />
                      </td>
                    </tr>
                  ) : pharmacyRequests.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="p-8 text-center text-gray-400">
                        <Pill className="h-8 w-8 mx-auto mb-2 opacity-50 text-orange-500" />
                        <p className="font-bold">No requests submitted yet</p>
                      </td>
                    </tr>
                  ) : (
                    pharmacyRequests.map(reqItem => (
                      <tr key={reqItem._id} className="hover:bg-orange-50/10">
                        <td className="p-3 pl-4 font-mono font-bold text-orange-700">{reqItem.requestNumber}</td>
                        <td className="p-3 font-bold text-gray-800">{reqItem.procedureName}</td>
                        <td className="p-3 text-xs">Dr. {reqItem.doctorId?.doctorName || reqItem.doctorId?.username}</td>
                        <td className="p-3 text-xs text-gray-500">{new Date(reqItem.createdAt).toLocaleDateString('en-IN')}</td>
                        <td className="p-3">
                          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold border ${getStatusBadgeClass(reqItem.status)}`}>
                            {getStatusBadgeText(reqItem.status)}
                          </span>
                        </td>
                        <td className="p-3 pr-4">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              onClick={() => setSelectedRequest(reqItem)}
                              className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg text-xs font-bold flex items-center gap-1 border border-blue-100 bg-white shadow-sm cursor-pointer"
                            >
                              <Eye className="h-3.5 w-3.5" /> Details
                            </button>
                            {(reqItem.status === 'Issued' || reqItem.status === 'Remaining Items Issued') && (
                              <button
                                onClick={() => handleOpenConsumeModal(reqItem)}
                                className="p-1.5 text-orange-600 hover:bg-orange-50 rounded-lg text-xs font-bold flex items-center gap-1 border border-orange-100 bg-white shadow-sm cursor-pointer"
                              >
                                <Syringe className="h-3.5 w-3.5" /> Record Consumption
                              </button>
                            )}
                            {reqItem.status === 'Sent' && (
                              <button
                                onClick={() => handleMarkRequestReceived(reqItem._id)}
                                className="p-1.5 text-green-600 hover:bg-green-50 rounded-lg text-xs font-bold flex items-center gap-1 border border-green-100 bg-white shadow-sm cursor-pointer"
                              >
                                <CheckCircle className="h-3.5 w-3.5" /> Mark Received
                              </button>
                            )}
                            {reqItem.status === 'Received' && (
                              <button
                                onClick={() => handleOpenReturnModal(reqItem)}
                                className="p-1.5 text-purple-600 hover:bg-purple-50 rounded-lg text-xs font-bold flex items-center gap-1 border border-purple-100 bg-white shadow-sm cursor-pointer"
                              >
                                <ArrowLeft className="h-3.5 w-3.5" /> Return Leftover
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Details Modal */}
          {selectedRequest && (
            <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="bg-white rounded-3xl p-6 max-w-3xl w-full border border-orange-100 shadow-2xl max-h-[85vh] overflow-y-auto space-y-6">
                <div className="flex justify-between items-center border-b border-orange-50 pb-3">
                  <div>
                    <h2 className="font-extrabold text-gray-900 text-lg flex items-center gap-2">
                      <Pill className="text-orange-500 h-5 w-5" />
                      Request {selectedRequest.requestNumber} Details
                    </h2>
                    <p className="text-xs text-gray-400 font-semibold mt-0.5">Request Purpose: {selectedRequest.procedureName}</p>
                  </div>
                  <button onClick={() => setSelectedRequest(null)} className="text-gray-400 hover:text-gray-600 p-1 hover:bg-orange-50 rounded-lg cursor-pointer"><X className="h-5 w-5" /></button>
                </div>

                {/* Items Status Summary */}
                <div className="space-y-3">
                  <h4 className="font-bold text-gray-800 text-sm">Requested Items</h4>
                  <div className="overflow-x-auto border border-orange-100 rounded-2xl">
                    <table className="w-full text-left text-xs text-gray-700">
                      <thead>
                        <tr className="bg-orange-50/50 text-[10px] uppercase font-bold text-gray-500 border-b border-orange-100">
                          <th className="p-2.5 pl-4">Item Name</th>
                          <th className="p-2.5">Requested Qty</th>
                          <th className="p-2.5">Approved Qty</th>
                          <th className="p-2.5">Pending Qty</th>
                          <th className="p-2.5">Rejected Qty</th>
                          <th className="p-2.5">Issued Qty</th>
                          <th className="p-2.5">Used Qty</th>
                          <th className="p-2.5">Returned Qty</th>
                          <th className="p-2.5">Damaged Qty</th>
                          <th className="p-2.5 pr-4">Batch</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-orange-50">
                        {selectedRequest.items.map((it, idx) => (
                          <tr key={idx} className="hover:bg-orange-50/10">
                            <td className="p-2.5 pl-4 font-bold text-gray-800">{it.itemName}</td>
                            <td className="p-2.5 font-semibold text-gray-600">{it.requestedQty}</td>
                            <td className="p-2.5 font-bold text-green-700">{it.approvedQty || 0}</td>
                            <td className="p-2.5 font-bold text-orange-600">{it.pendingQty || 0}</td>
                            <td className="p-2.5 font-bold text-red-500">{it.rejectedQty || 0}</td>
                            <td className="p-2.5 font-bold text-blue-700">{it.issuedQty || 0}</td>
                            <td className="p-2.5 font-bold text-indigo-700">{it.usedQty || 0}</td>
                            <td className="p-2.5 font-bold text-teal-700">{it.returnedQty || 0}</td>
                            <td className="p-2.5 font-bold text-pink-700">{it.damagedQty || 0}</td>
                            <td className="p-2.5 pr-4 font-mono font-bold text-gray-500">{it.batch || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Remarks */}
                {selectedRequest.remarks && (
                  <div className="p-3 bg-orange-50 border border-orange-100 rounded-2xl text-xs text-gray-600">
                    <span className="font-bold block mb-1 text-orange-800">Pharmacy Remarks</span>
                    {selectedRequest.remarks}
                  </div>
                )}

                {/* Audit Trail */}
                <div className="space-y-3">
                  <h4 className="font-bold text-gray-800 text-sm">Chronological Audit Trail</h4>
                  <div className="relative border-l-2 border-orange-100 pl-4 space-y-4">
                    {selectedRequest.auditTrail.map((log, idx) => (
                      <div key={idx} className="relative text-xs">
                        <span className="absolute -left-[22px] top-1 bg-orange-500 h-2.5 w-2.5 rounded-full border border-white"></span>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-gray-800">{log.action}</span>
                          <span className="text-[10px] text-gray-400 font-mono">({new Date(log.timestamp).toLocaleString()})</span>
                        </div>
                        <p className="text-[10px] text-gray-500 mt-0.5">by {log.performedByName}</p>
                        {log.remarks && <p className="text-gray-500 mt-1 italic">{log.remarks}</p>}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end gap-2 border-t border-orange-50 pt-4">
                  <button onClick={() => setSelectedRequest(null)} className="btn-secondary text-xs py-2 px-4 cursor-pointer">Close</button>
                </div>
              </div>
            </div>
          )}

          {/* Create Request Modal */}
          {showAddRequest && (
            <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="bg-white rounded-3xl p-6 max-w-xl w-full border border-orange-100 shadow-2xl space-y-5">
                <div className="flex justify-between items-center border-b border-orange-50 pb-3">
                  <h2 className="font-extrabold text-gray-900 text-lg flex items-center gap-2">
                    <Plus className="text-orange-500 h-5 w-5" />
                    Create Pharmacy Request
                  </h2>
                  <button onClick={() => setShowAddRequest(false)} className="text-gray-400 hover:text-gray-600 p-1 hover:bg-orange-50 rounded-lg cursor-pointer"><X className="h-5 w-5" /></button>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase text-gray-500">Request Purpose *</label>
                    <input
                      type="text"
                      className="input py-2 text-sm"
                      placeholder="e.g. Appendectomy, Daily Dressing"
                      value={requestForm.procedureName}
                      onChange={(e) => setRequestForm(p => ({ ...p, procedureName: e.target.value }))}
                      required
                    />
                  </div>

                  {/* Add Item Form */}
                  <div className="p-3.5 bg-orange-50/50 border border-orange-100 rounded-2xl space-y-3">
                    <div className="flex justify-between items-center">
                      <span className="block text-xs font-bold text-orange-800">Add Item to Request</span>
                      <div className="flex items-center gap-3">
                        <label className="flex items-center gap-1 text-[11px] text-gray-700 cursor-pointer font-semibold">
                          <input
                            type="radio"
                            name="requestItemType"
                            value="medicine"
                            checked={requestItemType === 'medicine'}
                            onChange={() => {
                              setRequestItemType('medicine');
                              setSearchItemQuery('');
                            }}
                            className="text-orange-500 focus:ring-orange-500 h-3 w-3"
                          />
                          Medicine
                        </label>
                        <label className="flex items-center gap-1 text-[11px] text-gray-700 cursor-pointer font-semibold">
                          <input
                            type="radio"
                            name="requestItemType"
                            value="consumable"
                            checked={requestItemType === 'consumable'}
                            onChange={() => {
                              setRequestItemType('consumable');
                              setSearchItemQuery('');
                            }}
                            className="text-orange-500 focus:ring-orange-500 h-3 w-3"
                          />
                          Consumable
                        </label>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div className="col-span-2">
                        <label className="mb-0.5 block text-[10px] uppercase font-bold text-gray-400">
                          {requestItemType === 'medicine' ? 'Medicine Name' : 'Consumable Name'}
                        </label>
                        <input
                          type="text"
                          list={requestItemType === 'medicine' ? "ipd-pharmacy-medicines-datalist" : "ipd-consumables-datalist"}
                          className="input py-1.5 text-xs"
                          placeholder={requestItemType === 'medicine' ? "Type or search medicine" : "Type or search consumable"}
                          value={searchItemQuery}
                          onChange={(e) => setSearchItemQuery(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="mb-0.5 block text-[10px] uppercase font-bold text-gray-400">Qty</label>
                        <input
                          type="number"
                          id="add-item-qty"
                          min="1"
                          defaultValue="1"
                          className="input py-1.5 text-xs"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const qtyInput = document.getElementById('add-item-qty');
                        const qty = parseInt(qtyInput?.value) || 1;
                        if (!searchItemQuery.trim()) {
                          toast.error("Medicine name is required");
                          return;
                        }
                        if (requestForm.items.some(i => i.itemName.toLowerCase() === searchItemQuery.trim().toLowerCase())) {
                          toast.error("Item already added to request");
                          return;
                        }
                        setRequestForm(p => ({
                          ...p,
                          items: [...p.items, { itemName: searchItemQuery.trim(), requestedQty: qty }]
                        }));
                        setSearchItemQuery('');
                        if (qtyInput) qtyInput.value = "1";
                      }}
                      className="btn text-[10px] py-1.5 px-3 bg-orange-500 hover:bg-orange-600 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Item
                    </button>
                  </div>

                  {/* Added Items List */}
                  <div className="space-y-2">
                    <span className="block text-xs font-bold text-gray-500">Request Items List</span>
                    {requestForm.items.length === 0 ? (
                      <p className="text-xs text-gray-400 italic text-center p-4 border border-dashed border-orange-100 rounded-2xl">No items added yet</p>
                    ) : (
                      <div className="max-h-[150px] overflow-y-auto border border-orange-100 rounded-2xl divide-y divide-orange-50 bg-white">
                        {requestForm.items.map((item, idx) => (
                          <div key={idx} className="flex justify-between items-center p-2 px-3 text-xs">
                            <span className="font-bold text-gray-800">{item.itemName}</span>
                            <div className="flex items-center gap-3">
                              <span className="font-bold text-orange-600 bg-orange-50 px-2 py-0.5 rounded-lg border border-orange-100 font-mono">Qty: {item.requestedQty}</span>
                              <button
                                onClick={() => {
                                  setRequestForm(p => ({
                                    ...p,
                                    items: p.items.filter((_, i) => i !== idx)
                                  }));
                                }}
                                className="text-red-500 hover:bg-red-50 p-1 rounded-lg cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end gap-2 border-t border-orange-50 pt-4">
                    <button type="button" onClick={() => setShowAddRequest(false)} className="btn-secondary text-xs py-2 px-4 cursor-pointer">Cancel</button>
                    <button
                      onClick={async () => {
                        if (!requestForm.procedureName.trim()) {
                          toast.error('Request purpose is required');
                          return;
                        }
                        if (requestForm.items.length === 0) {
                          toast.error('Please add at least one item');
                          return;
                        }
                        try {
                          await client.post('/pharmacy/requests', {
                            admissionId: id,
                            procedureName: requestForm.procedureName,
                            items: requestForm.items
                          });
                          toast.success('Pharmacy request submitted successfully');
                          setShowAddRequest(false);
                          loadPharmacyRequests();
                        } catch (err) {
                          toast.error(err.response?.data?.message || 'Failed to submit request');
                        }
                      }}
                      className="btn text-xs py-2 px-4 cursor-pointer"
                    >
                      Submit Request
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Record Consumption Modal */}
          {showConsumeModal && (
            <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="bg-white rounded-3xl p-6 max-w-2xl w-full border border-orange-100 shadow-2xl max-h-[85vh] overflow-y-auto space-y-5">
                <div className="flex justify-between items-center border-b border-orange-50 pb-3">
                  <div>
                    <h2 className="font-extrabold text-gray-900 text-lg flex items-center gap-2">
                      <Syringe className="text-orange-500 h-5 w-5" />
                      Record Consumption: {showConsumeModal.requestNumber}
                    </h2>
                    <p className="text-xs text-gray-400 font-semibold mt-0.5">Input used, unused, and wasted quantities</p>
                  </div>
                  <button onClick={() => setShowConsumeModal(false)} className="text-gray-400 hover:text-gray-600 p-1 hover:bg-orange-50 rounded-lg cursor-pointer"><X className="h-5 w-5" /></button>
                </div>

                <div className="space-y-4">
                  <div className="overflow-x-auto border border-orange-100 rounded-2xl bg-white">
                    <table className="w-full text-left text-xs text-gray-700">
                      <thead>
                        <tr className="bg-orange-50/50 text-[10px] uppercase font-bold text-gray-500 border-b border-orange-100">
                          <th className="p-2.5 pl-4">Item Name</th>
                          <th className="p-2.5">Issued Qty</th>
                          <th className="p-2.5 w-[80px]">Used Qty</th>
                          <th className="p-2.5 w-[80px]">Unused (Return)</th>
                          <th className="p-2.5 w-[80px] pr-4">Damaged/Wasted</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-orange-50">
                        {consumeForm.map((item, idx) => (
                          <tr key={idx} className="hover:bg-orange-50/10">
                            <td className="p-2.5 pl-4 font-bold text-gray-800">{item.itemName}</td>
                            <td className="p-2.5 font-bold text-blue-700">{item.issuedQty}</td>
                            <td className="p-2.5">
                              <input
                                type="number"
                                min="0"
                                max={item.issuedQty}
                                className="input py-1 px-1.5 text-center text-xs w-[70px]"
                                value={item.usedQty}
                                onChange={(e) => {
                                  const val = parseInt(e.target.value) || 0;
                                  const updated = [...consumeForm];
                                  updated[idx].usedQty = val;
                                  setConsumeForm(updated);
                                }}
                              />
                            </td>
                            <td className="p-2.5">
                              <input
                                type="number"
                                min="0"
                                max={item.issuedQty}
                                className="input py-1 px-1.5 text-center text-xs w-[70px]"
                                value={item.unusedQty}
                                onChange={(e) => {
                                  const val = parseInt(e.target.value) || 0;
                                  const updated = [...consumeForm];
                                  updated[idx].unusedQty = val;
                                  setConsumeForm(updated);
                                }}
                              />
                            </td>
                            <td className="p-2.5 pr-4">
                              <input
                                type="number"
                                min="0"
                                max={item.issuedQty}
                                className="input py-1 px-1.5 text-center text-xs w-[70px]"
                                value={item.damagedQty}
                                onChange={(e) => {
                                  const val = parseInt(e.target.value) || 0;
                                  const updated = [...consumeForm];
                                  updated[idx].damagedQty = val;
                                  setConsumeForm(updated);
                                }}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex justify-end gap-2 border-t border-orange-50 pt-4">
                    <button type="button" onClick={() => setShowConsumeModal(false)} className="btn-secondary text-xs py-2 px-4 cursor-pointer">Cancel</button>
                    <button
                      onClick={async () => {
                        // Validate sums
                        for (const item of consumeForm) {
                          if (item.usedQty + item.unusedQty + item.damagedQty !== item.issuedQty) {
                            toast.error(`Quantity mismatch for ${item.itemName}. Sum of Used + Unused + Damaged must equal ${item.issuedQty}`);
                            return;
                          }
                        }

                        try {
                          await client.post(`/pharmacy/requests/${showConsumeModal._id}/consume`, {
                            items: consumeForm
                          });
                          toast.success('Consumption recorded successfully!');
                          setShowConsumeModal(false);
                          loadPharmacyRequests();
                        } catch (err) {
                          toast.error(err.response?.data?.message || 'Failed to record consumption');
                        }
                      }}
                      className="btn text-xs py-2 px-4 cursor-pointer"
                    >
                      Save Consumption
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
          {/* Return Medicines Modal */}
          {showReturnModal && selectedRequest && (
            <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="bg-white rounded-3xl p-6 max-w-2xl w-full border border-orange-100 shadow-2xl max-h-[85vh] overflow-y-auto space-y-5">
                <div className="flex justify-between items-center border-b border-orange-50 pb-3">
                  <div>
                    <h2 className="font-extrabold text-gray-900 text-lg flex items-center gap-2">
                      <ArrowLeft className="text-orange-500 h-5 w-5" />
                      Return Medicines: {selectedRequest.requestNumber}
                    </h2>
                    <p className="text-xs text-gray-400 font-semibold mt-0.5">Select unused quantities to return back to stock</p>
                  </div>
                  <button onClick={() => { setShowReturnModal(false); setSelectedRequest(null); }} className="text-gray-400 hover:text-gray-600 p-1 hover:bg-orange-50 rounded-lg cursor-pointer"><X className="h-5 w-5" /></button>
                </div>

                <form onSubmit={handleReturnSubmit} className="space-y-4">
                  <div className="overflow-x-auto border border-orange-100 rounded-2xl bg-white">
                    <table className="w-full text-left text-xs text-gray-700">
                      <thead>
                        <tr className="bg-orange-50/50 text-[10px] uppercase font-bold text-gray-500 border-b border-orange-100">
                          <th className="p-2.5 pl-4">Medicine Name</th>
                          <th className="p-2.5">Received Qty</th>
                          <th className="p-2.5">Previously Returned</th>
                          <th className="p-2.5 pr-4 w-[110px]">Return Qty</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-orange-50">
                        {returnItemsForm.map((item, idx) => (
                          <tr key={idx} className="hover:bg-orange-50/10">
                            <td className="p-2.5 pl-4 font-bold text-gray-800">{item.itemName}</td>
                            <td className="p-2.5 font-semibold text-gray-600">{item.receivedQty}</td>
                            <td className="p-2.5 text-gray-500">{item.returnedQty}</td>
                            <td className="p-2.5 pr-4">
                              <input
                                type="number"
                                min="0"
                                max={item.receivedQty - item.returnedQty}
                                className="input py-1 px-1.5 text-center text-xs w-[80px]"
                                value={item.returnQty}
                                onChange={(e) => {
                                  const val = Math.min(item.receivedQty - item.returnedQty, Math.max(0, parseInt(e.target.value) || 0));
                                  const updated = [...returnItemsForm];
                                  updated[idx].returnQty = val;
                                  setReturnItemsForm(updated);
                                }}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-500">Remarks / Return Reason</label>
                    <input
                      type="text"
                      className="input py-2 text-xs"
                      placeholder="e.g. Leftover doses, patient shifted..."
                      value={returnRemarks}
                      onChange={(e) => setReturnRemarks(e.target.value)}
                      required
                    />
                  </div>

                  <div className="flex justify-end gap-2 border-t border-orange-50 pt-4">
                    <button type="button" onClick={() => { setShowReturnModal(false); setSelectedRequest(null); }} className="btn-secondary text-xs py-2 px-4 cursor-pointer">Cancel</button>
                    <button type="submit" className="btn text-xs py-2 px-4 cursor-pointer bg-purple-600 hover:bg-purple-700">
                      Send Return Request
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Change Bed Modal */}
      {showChangeBedModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full border border-orange-100 shadow-2xl relative animate-in fade-in zoom-in duration-200">
            <button
              type="button"
              onClick={() => setShowChangeBedModal(false)}
              className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 p-1 hover:bg-orange-50 rounded-lg cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
            <div className="mb-4">
              <h2 className="font-extrabold text-gray-900 text-lg flex items-center gap-2">
                <RefreshCw className="text-orange-500 h-5 w-5 animate-spin" style={{ animationDuration: '3s' }} />
                Change Patient Bed
              </h2>
              <p className="text-xs text-gray-400 font-semibold mt-0.5">Select a new room type and bed number</p>
            </div>

            <form onSubmit={handleChangeBedSubmit} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-gray-500">Room Type</label>
                <select
                  className="input py-2 text-sm text-gray-600"
                  value={newRoomType}
                  onChange={(e) => setNewRoomType(e.target.value)}
                  required
                  disabled={loadingRooms}
                >
                  {loadingRooms ? (
                    <option value="">Loading Room Types...</option>
                  ) : (
                    <>
                      <option value="">-- Select Room Type --</option>
                      {[...new Set(changeBedRooms.map(r => r.roomType))].map((type) => (
                        <option key={type} value={type}>{type}</option>
                      ))}
                    </>
                  )}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-gray-500">New Bed Number</label>
                <select
                  className="input py-2 text-sm text-gray-600"
                  value={newBedId}
                  onChange={(e) => setNewBedId(e.target.value)}
                  required
                  disabled={loadingRooms || !newRoomType}
                >
                  <option value="">-- Select Bed --</option>
                  {changeBedBeds.map((bed) => (
                    <option key={bed._id} value={bed._id}>
                      {bed.bedNumber} | {bed.bedType} | ₹{bed.pricePerDay}/day
                    </option>
                  ))}
                </select>
                {changeBedBeds.length === 0 && newRoomType && !loadingRooms && (
                  <p className="text-xs text-red-500 mt-1 font-semibold">No available beds in this room type.</p>
                )}
              </div>

              <div className="flex justify-end gap-2 border-t border-orange-50 pt-4">
                <button
                  type="button"
                  onClick={() => setShowChangeBedModal(false)}
                  className="btn-secondary text-xs py-2 px-4 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={changingBed || loadingRooms || !newBedId}
                  className="btn text-xs py-2 px-4 cursor-pointer bg-orange-500 hover:bg-orange-600"
                >
                  {changingBed ? 'Changing...' : 'Change Bed'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <datalist id="ipd-pharmacy-medicines-datalist">
        {pharmacyMedsList
          .filter(m => {
            const query = (medicineForm.medicineName || searchItemQuery || '').trim().toLowerCase();
            if (!query) return false;
            return m.itemName.toLowerCase().includes(query);
          })
          .map((m, i) => (
            <option key={i} value={m.itemName} />
          ))
        }
      </datalist>
      <datalist id="ipd-consumables-datalist">
        {consumableServicesList
          .filter(c => {
            const query = (consumableForm.serviceName || (requestItemType === 'consumable' ? searchItemQuery : '') || '').trim().toLowerCase();
            if (!query) return false;
            return c.name.toLowerCase().includes(query);
          })
          .map((c, i) => (
            <option key={i} value={c.name} />
          ))
        }
      </datalist>
      {/* IPD Lab Report View & Print Modal */}
      {selectedLabReport && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-gray-200">
            <div className="p-4 bg-gray-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FlaskConical className="h-5 w-5 text-orange-400" />
                <h3 className="text-sm sm:text-base font-extrabold">
                  Lab Report — {selectedLabReport.testName || (selectedLabReport.tests || []).join(', ')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLabReport(null)}
                className="p-1.5 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto bg-slate-100 flex-1">
              <div ref={labReportPrintRef} className="bg-white p-6 rounded-xl border border-gray-200 space-y-5 text-gray-900">
                {/* Hospital Header */}
                <div className="flex items-center justify-between border-b-2 border-gray-800 pb-3">
                  <div className="flex items-center gap-3">
                    {otHospitalInfo?.logoUrl && (
                      <img src={otHospitalInfo.logoUrl} alt="Hospital Logo" crossOrigin="anonymous" className="h-12 w-12 object-contain" />
                    )}
                    <div>
                      <h2 className="text-lg font-black uppercase text-gray-900">{otHospitalInfo?.hospitalName || 'Hospital Laboratory'}</h2>
                      {otHospitalInfo?.address && <p className="text-xs text-gray-600">{otHospitalInfo.address}</p>}
                    </div>
                  </div>
                  <div className="text-right text-xs text-gray-700 font-semibold">
                    {selectedLabReport.labId && <p className="font-mono font-bold text-orange-700">Lab ID: {selectedLabReport.labId}</p>}
                    <p>Date: {formatDateIST(selectedLabReport.report?.generatedAt || selectedLabReport.updatedAt || new Date())}</p>
                  </div>
                </div>

                {/* Patient & Admission Info */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3 bg-orange-50/40 rounded-xl border border-orange-200/70 text-xs">
                  <div>
                    <span className="text-gray-500 font-semibold block uppercase text-[10px]">Patient Name</span>
                    <span className="font-bold text-gray-900">{patient?.patientName || '-'}</span>
                  </div>
                  <div>
                    <span className="text-gray-500 font-semibold block uppercase text-[10px]">UHID / IPD</span>
                    <span className="font-mono font-bold text-gray-900">{formatUhid(patient?.uhid)} | {admission?.ipdNumber || '-'}</span>
                  </div>
                  <div>
                    <span className="text-gray-500 font-semibold block uppercase text-[10px]">Age / Gender</span>
                    <span className="font-semibold text-gray-800">{patient?.gender || '-'}</span>
                  </div>
                  <div>
                    <span className="text-gray-500 font-semibold block uppercase text-[10px]">Ordered By</span>
                    <span className="font-semibold text-gray-800">
                      {selectedLabReport.doctorId?.doctorName || selectedLabReport.doctorId?.username || 'IPD Doctor'}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-500 font-semibold block uppercase text-[10px]">Sample Specimen</span>
                    <span className="font-medium text-gray-700">{selectedLabReport.collectionType || 'Hospital Lab'}</span>
                  </div>
                  <div>
                    <span className="text-gray-500 font-semibold block uppercase text-[10px]">Report Status</span>
                    <span className="font-bold text-emerald-700">Completed</span>
                  </div>
                </div>

                {/* Parameters Table */}
                <div className="overflow-x-auto rounded-xl border border-gray-300">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-orange-100/70 text-orange-950 font-bold uppercase tracking-wider">
                      <tr>
                        <th className="p-2.5 border-b border-gray-300">Test Parameter</th>
                        <th className="p-2.5 border-b border-gray-300">Result Value</th>
                        <th className="p-2.5 border-b border-gray-300">Unit</th>
                        <th className="p-2.5 border-b border-gray-300">Reference Range</th>
                        <th className="p-2.5 border-b border-gray-300">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {selectedLabReport.report?.parameters && selectedLabReport.report.parameters.length > 0 ? (
                        selectedLabReport.report.parameters.map((param, pIdx) => {
                          const isAbnormal = param.isAbnormal || param.valueOptions?.some(v => v.value === param.value && v.isAbnormal);
                          return (
                            <tr key={pIdx} className={isAbnormal ? 'bg-amber-50/60' : ''}>
                              <td className="p-2.5 font-bold text-gray-900">{param.displayName || param.name || `Parameter ${pIdx + 1}`}</td>
                              <td className="p-2.5 font-black text-sm">{param.value || '—'}</td>
                              <td className="p-2.5 text-gray-600">{param.unit || '—'}</td>
                              <td className="p-2.5 text-gray-600 font-mono text-[11px]">{param.referenceRange || '—'}</td>
                              <td className="p-2.5">
                                {isAbnormal ? (
                                  <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold text-[10px]">Out of range</span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold text-[10px]">Normal</span>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={5} className="p-4 text-center text-gray-600">
                            Tests reported: <strong>{(selectedLabReport.tests || []).join(', ') || selectedLabReport.testName}</strong>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {(selectedLabReport.report?.interpretation || selectedLabReport.report?.notes || selectedLabReport.report?.remarks) && (
                  <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 text-xs space-y-1">
                    <span className="font-bold text-gray-800 uppercase text-[10px] block">Clinical Notes & Interpretation:</span>
                    <p className="text-gray-700 whitespace-pre-line">
                      {selectedLabReport.report?.interpretation || selectedLabReport.report?.notes || selectedLabReport.report?.remarks}
                    </p>
                  </div>
                )}

                <div className="pt-3 border-t border-gray-200 flex items-center justify-between text-xs text-gray-600">
                  <div className="flex items-center gap-1.5 text-emerald-700 font-semibold">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>Report verified by Diagnostic Pathology Department</span>
                  </div>
                  <div className="text-right">
                    <span className="font-bold text-gray-800 block">
                      {selectedLabReport.report?.signatoryId?.name || 'Authorized Lab Signatory'}
                    </span>
                    <span className="text-[11px] text-gray-500">
                      {selectedLabReport.report?.signatoryId?.designation || 'Consultant Pathologist'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-4 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={handlePrintLabReport}
                disabled={printingLabReport}
                className="btn py-2 px-4 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {printingLabReport ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
                <span>{printingLabReport ? 'Generating...' : 'Print Report'}</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedLabReport(null)}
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

export default IpdPatientDetails;
