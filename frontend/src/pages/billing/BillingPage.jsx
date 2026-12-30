import { useEffect, useState, useRef, useCallback } from 'react';
import toast from 'react-hot-toast';
import {
  Search, User, Loader2, Printer, Download, Save, CheckCircle,
  X, Trash2, RefreshCw, FileText, Eye, Phone,
  Building2, CreditCard, Percent, DollarSign, Receipt, FileDown,
  ArrowLeft, Stethoscope, Pill, TestTube, BedDouble, Package, Plus, Trash, EyeOff, LayoutDashboard, History, Coins, Ban,
  MoreVertical, Pencil, Users, CheckCircle2, Clock, AlertTriangle, TrendingUp, TrendingDown, FileCheck, BadgeIndianRupee, Calendar, Filter, MapPin, UserCheck,
  Shield, ShieldCheck, ShieldAlert, Info, Truck
} from 'lucide-react';
import jsPDF from 'jspdf';
import SkeletonTable from '../../components/Skeleton/SkeletonTable';
import html2canvas from 'html2canvas';
import { useAuth } from '../../context/AuthContext';
import { useSearchParams, useLocation, useNavigate } from 'react-router-dom';
import client from '../../api/client';
import { useHeader } from '../../context/HeaderContext';
import { formatUhid } from '../../utils/uhid';
import PaginationFooter from '../../components/PaginationFooter';
import AdvanceReceiptModal from '../../components/AdvanceReceiptModal';
import { sanitizeClonedDocumentForPdf } from '../../utils/pdfUtils';
import ConsumableServiceSettings from '../admin/ConsumableServiceSettings';
import IpdDischargedPatients from '../ipd/IpdDischargedPatients';

const BILL_TYPES = [
  { id: 'All', label: 'All Connected Modules', icon: FileText },
  { id: 'OPD', label: 'OPD Charges Only', icon: User },
  { id: 'Lab', label: 'Laboratory Only', icon: TestTube },
  { id: 'IPD', label: 'IPD/Bed Assignment Only', icon: BedDouble },
  { id: 'OT', label: 'OT Surgery Only', icon: CreditCard },
  { id: 'Pharmacy', label: 'Pharmacy Only', icon: Pill },
  { id: 'SameDayTreatment', label: 'Same Day Only', icon: Package }
];

const CATEGORY_COLORS = {
  'OPD': 'bg-blue-50 text-blue-700 border border-blue-200',
  'IPD': 'bg-red-50 text-red-700 border border-red-200',
  'Lab': 'bg-purple-50 text-purple-700 border border-purple-200',
  'Medicine': 'bg-green-50 text-green-700 border border-green-200',
  'Consumable': 'bg-orange-50 text-orange-700 border border-orange-200',
  'SameDayTreatment': 'bg-indigo-50 text-indigo-700 border border-indigo-200',
  'BedCharge': 'bg-yellow-50 text-yellow-700 border border-yellow-200',
  'OT': 'bg-pink-50 text-pink-700 border border-pink-200',
  'Other': 'bg-gray-50 text-gray-700 border border-gray-200'
};

const PAYMENT_MODES = ['Cash', 'UPI', 'Credit Card', 'Debit Card', 'Net Banking', 'Cheque', 'Insurance', 'Mixed Payment'];

const BillingPage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const isSameDayCare = location.pathname.startsWith('/same-day-care/billing');
  const queryTab = searchParams.get('tab') || 'billing';

  // Navigation tab state: 'billing' = billing desk, 'registry' = invoice search, 'dashboard' = dashboard analysis, 'due-recovery' = due recovery
  const [activeTab, setActiveTab] = useState(queryTab);

  useEffect(() => {
    setActiveTab(queryTab);
  }, [queryTab]);

  // ==========================================
  // DUE AMOUNT RECOVERY STATE & HANDLERS
  // ==========================================
  const [duesList, setDuesList] = useState([]);
  const [loadingDues, setLoadingDues] = useState(false);
  const [duesSearch, setDuesSearch] = useState('');
  const [duesStatusFilter, setDuesStatusFilter] = useState('');
  const [dueMetrics, setDueMetrics] = useState({ totalOutstanding: 0, patientCount: 0 });

  // Due Recovery Modal State
  const [selectedBillForRecovery, setSelectedBillForRecovery] = useState(null);
  const [recoveryPaymentAmount, setRecoveryPaymentAmount] = useState('');
  const [recoveryPaymentMode, setRecoveryPaymentMode] = useState('Cash');
  const [recoveryTransactionRef, setRecoveryTransactionRef] = useState('');
  const [recoveryRemarks, setRecoveryRemarks] = useState('');
  const [recordingRecoveryPayment, setRecordingRecoveryPayment] = useState(false);

  // Due modification permission & tab state
  const [dueModificationEnabled, setDueModificationEnabled] = useState(false);
  const [allowInvoiceEdit, setAllowInvoiceEdit] = useState(false);
  const [editingInvoiceId, setEditingInvoiceId] = useState(null);
  const [editingInvoiceObj, setEditingInvoiceObj] = useState(null);
  const [recoveryTab, setRecoveryTab] = useState('pay'); // 'pay' | 'add-item' | 'remove-item'

  // Add Due Item Form State
  const [newDueCategory, setNewDueCategory] = useState('Other');
  const [newDueName, setNewDueName] = useState('');
  const [newDuePrice, setNewDuePrice] = useState('');
  const [newDueDiscount, setNewDueDiscount] = useState('0');
  const [newDueGst, setNewDueGst] = useState('0');
  const [newDueQty, setNewDueQty] = useState('1');
  const [newDueRemarks, setNewDueRemarks] = useState('');
  const [addingDueItem, setAddingDueItem] = useState(false);

  // Remove / Waive Due State
  const [selectedItemToRemoveIndex, setSelectedItemToRemoveIndex] = useState('');
  const [waiverAmountInput, setWaiverAmountInput] = useState('');
  const [removeDueRemarks, setRemoveDueRemarks] = useState('');
  const [removingDueItem, setRemovingDueItem] = useState(false);

  const loadDuesList = async () => {
    setLoadingDues(true);
    try {
      const q = new URLSearchParams();
      if (duesSearch) q.set('search', duesSearch);
      if (duesStatusFilter) q.set('status', duesStatusFilter);

      const { data } = await client.get(`/billing/dues?${q.toString()}`);
      setDuesList(data.bills || []);
      setDueMetrics({
        totalOutstanding: data.totalOutstanding || 0,
        patientCount: data.patientCount || 0
      });
    } catch (err) {
      toast.error('Failed to load pending due list');
    } finally {
      setLoadingDues(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'due-recovery') {
      loadDuesList();
    }
  }, [activeTab, duesSearch, duesStatusFilter]);

  const fetchHospitalSettingsForBilling = useCallback(async () => {
    try {
      const { data } = await client.get('/admin/hospital-settings');
      if (data?.exists && data?.data) {
        setDueModificationEnabled(Boolean(data.data.dueModificationEnabled));
        setAllowInvoiceEdit(Boolean(data.data.allowInvoiceEdit));
        setHospitalSettingsData(data.data);
      }
    } catch (err) {
      console.error('Error loading settings in BillingPage:', err);
    }
  }, []);

  const loadConsumableCatalog = useCallback(async () => {
    try {
      const { data } = await client.get('/ipd/settings');
      if (data?.consumableServices && Array.isArray(data.consumableServices)) {
        setConsumableCatalog(data.consumableServices.filter(s => s.isActive !== false));
      }
    } catch (err) {
      console.warn('Could not load consumable services catalog for billing:', err.message);
    }
  }, []);

  useEffect(() => {
    fetchHospitalSettingsForBilling();
    loadConsumableCatalog();
  }, [fetchHospitalSettingsForBilling, loadConsumableCatalog, activeTab]);

  const handleOpenRecoveryModal = (bill) => {
    setSelectedBillForRecovery(bill);
    setRecoveryPaymentAmount(String(bill.dueAmount || ''));
    setRecoveryPaymentMode('Cash');
    setRecoveryTransactionRef('');
    setRecoveryRemarks('');
    setRecoveryTab('pay');
    setNewDueCategory('Other');
    setNewDueName('');
    setNewDuePrice('');
    setNewDueDiscount('0');
    setNewDueGst('0');
    setNewDueQty('1');
    setNewDueRemarks('');
    setSelectedItemToRemoveIndex('');
    setWaiverAmountInput('');
    setRemoveDueRemarks('');
  };

  const handleRecordRecoveryPayment = async (e) => {
    e.preventDefault();
    if (!selectedBillForRecovery || !recoveryPaymentAmount) {
      toast.error('Please enter a valid payment amount');
      return;
    }

    const payAmt = parseFloat(recoveryPaymentAmount);
    if (isNaN(payAmt) || payAmt <= 0) {
      toast.error('Please enter a positive payment amount');
      return;
    }

    if (payAmt > selectedBillForRecovery.dueAmount) {
      toast.error(`Entered amount (₹${payAmt}) exceeds due left (₹${selectedBillForRecovery.dueAmount})`);
      return;
    }

    setRecordingRecoveryPayment(true);
    try {
      const { data } = await client.post('/billing/dues/pay', {
        billId: selectedBillForRecovery._id,
        amountPaid: payAmt,
        paymentMode: recoveryPaymentMode,
        transactionRef: recoveryTransactionRef,
        remarks: recoveryRemarks
      });
      toast.success(data.message || 'Due payment recorded successfully!');
      setSelectedBillForRecovery(null);
      loadDuesList();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to record due payment');
    } finally {
      setRecordingRecoveryPayment(false);
    }
  };

  const handleAddDueItem = async (e) => {
    e.preventDefault();
    if (!selectedBillForRecovery || !newDueName.trim() || !newDuePrice) {
      toast.error('Please enter description/item name and valid price');
      return;
    }

    const priceVal = parseFloat(newDuePrice);
    if (isNaN(priceVal) || priceVal <= 0) {
      toast.error('Please enter a valid positive price');
      return;
    }

    setAddingDueItem(true);
    try {
      const { data } = await client.post('/billing/dues/add-item', {
        billId: selectedBillForRecovery._id,
        category: newDueCategory,
        name: newDueName.trim(),
        price: priceVal,
        discountAmount: parseFloat(newDueDiscount) || 0,
        gstPercentage: parseFloat(newDueGst) || 0,
        quantity: parseInt(newDueQty) || 1,
        remarks: newDueRemarks
      });
      toast.success(data.message || 'Due item added to bill successfully!');
      setSelectedBillForRecovery(data.bill);
      loadDuesList();
      setNewDueName('');
      setNewDuePrice('');
      setNewDueDiscount('0');
      setNewDueGst('0');
      setNewDueQty('1');
      setNewDueRemarks('');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to add due item');
    } finally {
      setAddingDueItem(false);
    }
  };

  const handleRemoveDueItem = async (e) => {
    e.preventDefault();
    if (!selectedBillForRecovery) return;

    if (selectedItemToRemoveIndex === '' && (!waiverAmountInput || parseFloat(waiverAmountInput) <= 0)) {
      toast.error('Select an item to remove or enter a valid waiver amount');
      return;
    }

    setRemovingDueItem(true);
    try {
      const { data } = await client.post('/billing/dues/remove-item', {
        billId: selectedBillForRecovery._id,
        itemIndex: selectedItemToRemoveIndex !== '' ? parseInt(selectedItemToRemoveIndex) : undefined,
        removeAmount: waiverAmountInput ? parseFloat(waiverAmountInput) : undefined,
        remarks: removeDueRemarks
      });
      toast.success(data.message || 'Due amount updated successfully!');
      setSelectedBillForRecovery(data.bill);
      loadDuesList();
      setSelectedItemToRemoveIndex('');
      setWaiverAmountInput('');
      setRemoveDueRemarks('');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update due amount');
    } finally {
      setRemovingDueItem(false);
    }
  };

  const [view, setView] = useState('list'); // 'list' = search patient, 'bill' = invoice generation

  // Patient search & filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [deskModuleFilter, setDeskModuleFilter] = useState('All');
  const [deskFromDate, setDeskFromDate] = useState('');
  const [deskToDate, setDeskToDate] = useState('');
  const [eligiblePatients, setEligiblePatients] = useState([]);
  const [loadingList, setLoadingList] = useState(false);

  // Selected patient details
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [items, setItems] = useState([]);
  const [selectedItemIndexes, setSelectedItemIndexes] = useState([]);
  const [billType, setBillType] = useState(isSameDayCare ? 'SameDayTreatment' : 'All');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Invoice parameters
  const [gstEnabled, setGstEnabled] = useState(false);
  const [gstPercentage, setGstPercentage] = useState(0);
  const [discountEnabled, setDiscountEnabled] = useState(true);
  const [discountReasonsList, setDiscountReasonsList] = useState([]);
  const [remarks, setRemarks] = useState('');
  const [sdtPricingInBilling, setSdtPricingInBilling] = useState(true);
  const [accessDiscount, setAccessDiscount] = useState(false);
  const [directDiscountPercent, setDirectDiscountPercent] = useState(0);
  const [directDiscountAmount, setDirectDiscountAmount] = useState(0);
  const [directDiscountMode, setDirectDiscountMode] = useState('percent');

  // Discount Configuration & Auto Calculations
  const [applyDiscount, setApplyDiscount] = useState(true);
  const [requestAdminDiscount, setRequestAdminDiscount] = useState(false);

  const getLocalDateStr = () => new Date().toLocaleDateString('sv-SE');
  const getLocalTimeStr = () => new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  const formatItemDisplayDate = (d) => {
    if (!d) return '';
    const str = String(d).trim();
    const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) return `${isoMatch[3]}-${isoMatch[2]}-${isoMatch[1]}`;
    return str;
  };

  // Custom Charge / Category Item State & Modal
  const [showCustomChargeModal, setShowCustomChargeModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [categorySelectOption, setCategorySelectOption] = useState('Procedure');
  const [customCategory, setCustomCategory] = useState('Procedure');
  const [customItemName, setCustomItemName] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [customDiscount, setCustomDiscount] = useState('0');
  const [customGst, setCustomGst] = useState('0');
  const [customQty, setCustomQty] = useState('1');
  const [customDate, setCustomDate] = useState(() => new Date().toLocaleDateString('sv-SE'));
  const [customTime, setCustomTime] = useState(() => new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false }));
  const [labTestsCatalog, setLabTestsCatalog] = useState([]);
  const [loadingLabTestsCatalog, setLoadingLabTestsCatalog] = useState(false);
  const [labTestSearchQuery, setLabTestSearchQuery] = useState('');
  const [showLabTestDropdown, setShowLabTestDropdown] = useState(false);
  const [labTestHighlightIdx, setLabTestHighlightIdx] = useState(0);
  const labTestListRef = useRef(null);
  const [bedsCatalog, setBedsCatalog] = useState([]);
  const [loadingBedsCatalog, setLoadingBedsCatalog] = useState(false);
  const [bedSearchQuery, setBedSearchQuery] = useState('');
  const [showBedDropdown, setShowBedDropdown] = useState(false);
  const [bedHighlightIdx, setBedHighlightIdx] = useState(0);
  const bedListRef = useRef(null);

  // Edit Line Item Modal State
  const [activePatientMenuId, setActivePatientMenuId] = useState(null);
  const [patientMenuPos, setPatientMenuPos] = useState({ top: null, bottom: null, right: 0 });

  useEffect(() => {
    const handleOutside = (e) => {
      if (!e.target.closest('.action-menu-container')) {
        setActivePatientMenuId(null);
      }
    };
    const handleScrollOrResize = () => setActivePatientMenuId(null);
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, []);
  const [activeRowMenuIdx, setActiveRowMenuIdx] = useState(null);
  const [showEditLineItemModal, setShowEditLineItemModal] = useState(false);
  const [editingItemIdx, setEditingItemIdx] = useState(null);
  const [editItemDesc, setEditItemDesc] = useState('');
  const [editItemPrice, setEditItemPrice] = useState('');
  const [editItemDiscount, setEditItemDiscount] = useState('0');
  const [editItemGst, setEditItemGst] = useState('0');
  const [editItemQty, setEditItemQty] = useState('1');

  // Payments and advances
  const [patientAdvances, setPatientAdvances] = useState([]);
  const [allPatientAdvances, setAllPatientAdvances] = useState([]);
  const [totalAdvanceAvailable, setTotalAdvanceAvailable] = useState(0);
  const [advanceToAdjust, setAdvanceToAdjust] = useState(0);
  const [paymentMode, setPaymentMode] = useState('');
  const [transactionRef, setTransactionRef] = useState('');
  const [customPaidAmount, setCustomPaidAmount] = useState('');
  
  // Mixed payment splits
  const [cashSplit, setCashSplit] = useState(0);
  const [upiSplit, setUpiSplit] = useState(0);
  const [cardSplit, setCardSplit] = useState(0);

  // TPA & Insurance Pre-Authorization Financial Integration
  const [patientPreAuthList, setPatientPreAuthList] = useState([]);
  const [patientInsuranceList, setPatientInsuranceList] = useState([]);
  const [loadingTpaInfo, setLoadingTpaInfo] = useState(false);
  const [selectedPreAuthId, setSelectedPreAuthId] = useState('');
  const [tpaNonPayable, setTpaNonPayable] = useState('0');
  const [tpaCopay, setTpaCopay] = useState('0');
  const [tpaDeductible, setTpaDeductible] = useState('0');
  const [isCashlessSplitActive, setIsCashlessSplitActive] = useState(false);
  const [customInsuranceAllocation, setCustomInsuranceAllocation] = useState('');

  // Active records
  const [currentBill, setCurrentBill] = useState(null);
  const [pastBills, setPastBills] = useState([]);
  const [hospitalInfo, setHospitalInfo] = useState(null);

  // Advance Payment Modal Drawer
  const [showAdvanceModal, setShowAdvanceModal] = useState(false);
  const [advanceAmountInput, setAdvanceAmountInput] = useState('');
  const [advanceModeInput, setAdvanceModeInput] = useState('Cash');
  const [advanceRemarksInput, setAdvanceRemarksInput] = useState('');
  const [savingAdvance, setSavingAdvance] = useState(false);
  const [selectedAdvancePatient, setSelectedAdvancePatient] = useState(null);
  const [showAdvanceReceiptModal, setShowAdvanceReceiptModal] = useState(false);
  const [advanceReceiptData, setAdvanceReceiptData] = useState(null);

  // Insurance & Cashless Modal Panel
  const [showInsuranceModal, setShowInsuranceModal] = useState(false);
  const [validatingCashless, setValidatingCashless] = useState(false);
  const [showSplitConfirm, setShowSplitConfirm] = useState(false);

  // Consumable Services (Post-TPA / Hospital Catalog) State & Modal
  const [showConsumableModal, setShowConsumableModal] = useState(false);
  const [consumableCatalog, setConsumableCatalog] = useState([]);
  const [selectedConsumableItem, setSelectedConsumableItem] = useState('');
  const [consumableName, setConsumableName] = useState('');
  const [consumablePrice, setConsumablePrice] = useState('');
  const [consumableQty, setConsumableQty] = useState('1');
  const [consumableGst, setConsumableGst] = useState('0');
  const [consumableDiscount, setConsumableDiscount] = useState('0');
  const [consumableDate, setConsumableDate] = useState(() => new Date().toLocaleDateString('sv-SE'));
  const [consumableTime, setConsumableTime] = useState(() => new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false }));
  const [consumableIsNonPayable, setConsumableIsNonPayable] = useState(true);

  // Ambulance Charges State & Modal
  const [showAmbulanceModal, setShowAmbulanceModal] = useState(false);
  const [ambulanceDestination, setAmbulanceDestination] = useState('');
  const [ambulanceKm, setAmbulanceKm] = useState('');
  const [ambulanceChargeType] = useState('Standard');
  const [ambulanceRatePerKm, setAmbulanceRatePerKm] = useState('20');
  const [ambulanceTotalPrice, setAmbulanceTotalPrice] = useState('');

  const getConfiguredAmbulanceRate = () => {
    const match = (consumableCatalog || []).find((c) => /ambulance/i.test(c?.name || ''));
    return match && Number(match.price) > 0 ? String(match.price) : '20';
  };

  const handleOpenAmbulanceModal = () => {
    setAmbulanceDestination('');
    setAmbulanceKm('');
    setAmbulanceRatePerKm(getConfiguredAmbulanceRate());
    setAmbulanceTotalPrice('');
    setShowAmbulanceModal(true);
  };

  const handleAddAmbulanceCharge = (e) => {
    if (e) e.preventDefault();
    const totalAmt = parseFloat(ambulanceTotalPrice);
    if (isNaN(totalAmt) || totalAmt <= 0) {
      toast.error('Please enter valid total price for Ambulance Charges');
      return;
    }
    const kmVal = parseFloat(ambulanceKm);
    const destText = ambulanceDestination.trim();
    const meta = [];
    if (!isNaN(kmVal) && kmVal > 0) meta.push(`${kmVal} KM`);
    meta.push(ambulanceChargeType);
    const serviceTitle = destText
      ? `Ambulance Charges - ${destText} (${meta.join(', ')})`
      : `Ambulance Charges (${meta.join(', ')})`;

    const newItemObj = {
      category: 'Service',
      name: serviceTitle,
      description: serviceTitle,
      price: Number(totalAmt.toFixed(2)),
      discountAmount: 0,
      gstPercentage: 0,
      gstAmount: 0,
      quantity: 1,
      total: Number(totalAmt.toFixed(2)),
      isCustom: true,
      date: getLocalDateStr(),
      time: getLocalTimeStr()
    };

    const nextIdx = items.length;
    setItems((prev) => [...prev, newItemObj]);
    setSelectedItemIndexes((prev) => (prev.includes(nextIdx) ? prev : [...prev, nextIdx]));
    toast.success(`"${serviceTitle}" (₹${totalAmt.toFixed(2)}) added to bill!`);
    setShowAmbulanceModal(false);
  };

  // Dashboard Stats
  const [stats, setStats] = useState({
    totalIpd: 0,
    activeIpd: 0,
    totalOpd: 0,
    todayOpd: 0,
    totalDischarges: 0,
    billingPendingCount: 0,
    billsCompletedToday: 0,
    paymentReceivedToday: 0,
    outstandingToday: 0,
    paymentReceivedMonth: 0,
    paymentPendingMonth: 0,
    todayCollection: 0,
    monthlyCollection: 0,
    outstandingPayments: 0,
    discountSummary: 0,
    billCounts: { paid: 0, unpaid: 0, partiallyPaid: 0, cancelled: 0 }
  });
  const [loadingStats, setLoadingStats] = useState(false);
  const [dashStartDate, setDashStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [dashEndDate, setDashEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [dashFilterPreset, setDashFilterPreset] = useState('today');

  // Desk Pagination state
  const [deskPage, setDeskPage] = useState(1);
  const [deskPageSize, setDeskPageSize] = useState(20);
  const [deskTotalRecords, setDeskTotalRecords] = useState(0);
  const [deskTotalPages, setDeskTotalPages] = useState(1);

  // Registry / Search Invoices Pagination state
  const [invoices, setInvoices] = useState([]);
  const [loadingInvoices, setLoadingInvoices] = useState(false);
  const [registryFilterQuery, setRegistryFilterQuery] = useState('');
  const [registryFilterStatus, setRegistryFilterStatus] = useState('');
  const [registryFilterMode, setRegistryFilterMode] = useState('');
  const [registryFromDate, setRegistryFromDate] = useState('');
  const [registryToDate, setRegistryToDate] = useState('');
  const [registryPage, setRegistryPage] = useState(1);
  const [registryPageSize, setRegistryPageSize] = useState(20);
  const [registryTotalRecords, setRegistryTotalRecords] = useState(0);
  const [registryTotalPages, setRegistryTotalPages] = useState(1);

  // Print Preview Dialog Modals
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [printBillObj, setPrintBillObj] = useState(null);
  const [printLayoutTab, setPrintLayoutTab] = useState('invoice'); // 'invoice' or 'summary'
  const [hospitalSettingsData, setHospitalSettingsData] = useState(null);
  const [invoiceLetterheadMode, setInvoiceLetterheadMode] = useState('system'); // 'system' or 'photo'
  const printAreaRef = useRef(null);

  // Cancellation Modal Dialog
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelRemarks, setCancelRemarks] = useState('');
  const [cancelBillId, setCancelBillId] = useState('');
  const [cancelling, setCancelling] = useState(false);

  // Load hospital information for header
  useEffect(() => {
    client.get('/ipd/ot/hospital-info')
      .then(({ data }) => setHospitalInfo(data))
      .catch(() => {});
  }, []);

  // Fetch dashboard stats with date-wise parameters
  const loadDashboardStats = async (start = dashStartDate, end = dashEndDate) => {
    setLoadingStats(true);
    try {
      const { data } = await client.get('/billing/dashboard-stats', {
        params: { startDate: start, endDate: end }
      });
      if (data) setStats(data);
    } catch (err) {
      console.error(err);
      toast.error('Failed to load dashboard summaries');
    } finally {
      setLoadingStats(false);
    }
  };

  const handleApplyDashPreset = (preset) => {
    setDashFilterPreset(preset);
    const today = new Date();
    let s = new Date();
    let e = new Date();

    if (preset === 'today') {
      s = today;
      e = today;
    } else if (preset === 'yesterday') {
      const y = new Date();
      y.setDate(y.getDate() - 1);
      s = y;
      e = y;
    } else if (preset === 'thisMonth') {
      s = new Date(today.getFullYear(), today.getMonth(), 1);
      e = today;
    }

    const startStr = s.toISOString().split('T')[0];
    const endStr = e.toISOString().split('T')[0];
    setDashStartDate(startStr);
    setDashEndDate(endStr);
    loadDashboardStats(startStr, endStr);
  };

  // Fetch Invoices Registry
  const loadInvoicesRegistry = useCallback(async () => {
    setLoadingInvoices(true);
    try {
      const params = {
        page: registryPage,
        limit: registryPageSize
      };
      if (registryFilterQuery) params.searchQuery = registryFilterQuery;
      if (registryFilterStatus) params.status = registryFilterStatus;
      if (registryFilterMode) params.paymentMode = registryFilterMode;
      if (registryFromDate) params.fromDate = registryFromDate;
      if (registryToDate) params.toDate = registryToDate;

      const { data } = await client.get('/billing', { params });
      if (Array.isArray(data)) {
        setInvoices(data);
        setRegistryTotalRecords(data.length);
        setRegistryTotalPages(1);
      } else {
        setInvoices(data.bills || []);
        setRegistryTotalRecords(data.totalRecords || 0);
        setRegistryTotalPages(data.totalPages || 1);
      }
    } catch (err) {
      console.error(err);
      toast.error('Failed to retrieve invoices');
      setInvoices([]);
      setRegistryTotalRecords(0);
      setRegistryTotalPages(1);
    } finally {
      setLoadingInvoices(false);
    }
  }, [registryPage, registryPageSize, registryFilterQuery, registryFilterStatus, registryFilterMode, registryFromDate, registryToDate]);

  // Reset registry page on filter changes
  useEffect(() => {
    setRegistryPage(1);
  }, [registryFilterQuery, registryFilterStatus, registryFilterMode, registryFromDate, registryToDate]);

  useEffect(() => {
    if (activeTab === 'dashboard') {
      loadDashboardStats();
    } else if (activeTab === 'registry') {
      loadInvoicesRegistry();
    }
  }, [activeTab, loadInvoicesRegistry]);

  // Reset desk page on search query or filter change
  useEffect(() => {
    setDeskPage(1);
  }, [searchQuery, deskModuleFilter, deskFromDate, deskToDate]);

  // Load eligible patients (debounced)
  const loadEligiblePatients = useCallback(async (search = '') => {
    setLoadingList(true);
    try {
      const params = {
        page: deskPage,
        limit: deskPageSize
      };
      if (search) params.search = search;
      if (deskFromDate) params.fromDate = deskFromDate;
      if (deskToDate) params.toDate = deskToDate;
      if (isSameDayCare) {
        params.module = 'SameDayCare';
      } else if (deskModuleFilter && deskModuleFilter !== 'All' && deskModuleFilter !== 'Procedure') {
        params.module = deskModuleFilter === 'Medicine' ? 'Pharmacy' : deskModuleFilter;
      }
      const { data } = await client.get('/billing/eligible-patients', { params });
      let rawList = [];
      let totRec = 0;
      let totPag = 1;

      if (Array.isArray(data)) {
        rawList = data;
        totRec = data.length;
        totPag = 1;
      } else {
        rawList = data.patients || [];
        totRec = data.totalRecords || 0;
        totPag = data.totalPages || 1;
      }

      const filtered = isSameDayCare
        ? rawList.filter(p => p.categories && p.categories.includes('SameDayTreatment'))
        : rawList.filter(p => {
            if (!p.categories || p.categories.length === 0) return false;
            const isPureSameDay = p.categories.length === 1 && p.categories[0] === 'SameDayTreatment';
            if (isPureSameDay) return false;
            if (deskModuleFilter && deskModuleFilter !== 'All') {
              return p.categories.includes(deskModuleFilter);
            }
            return true;
          });

      setEligiblePatients(filtered);
      setDeskTotalRecords(totRec);
      setDeskTotalPages(totPag);
    } catch (err) {
      toast.error('Failed to load patients');
      console.error(err);
      setEligiblePatients([]);
      setDeskTotalRecords(0);
      setDeskTotalPages(1);
    } finally {
      setLoadingList(false);
    }
  }, [isSameDayCare, deskPage, deskPageSize, deskModuleFilter, deskFromDate, deskToDate]);

  useEffect(() => {
    if (view !== 'list') return;
    const timer = setTimeout(() => {
      loadEligiblePatients(searchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery, view, loadEligiblePatients]);



  // Handle Create Bill - fetch all billable items for patient
  const mapLoadedItems = (rawItems) => {
    return (rawItems || []).map(i => {
      const isMedicineWithMrp = i.category === 'Medicine' || i.mrpIncGst !== undefined;
      if (isMedicineWithMrp) {
        const mrpIncGst = i.mrpIncGst || i.price || 0;
        const totalGstPct = i.gstPercentage || ((i.cgst || 0) + (i.sgst || 0)) || 0;
        let mrpExGst = i.mrpExGst || 0;
        if (!mrpExGst && mrpIncGst > 0) {
          mrpExGst = totalGstPct > 0 ? Number((mrpIncGst / (1 + totalGstPct / 100)).toFixed(2)) : mrpIncGst;
        }
        if (!mrpExGst) mrpExGst = mrpIncGst;

        const addGst = true; // Inc GST by default (MRP)
        const activePrice = addGst ? mrpIncGst : mrpExGst;
        const gstPct = addGst ? totalGstPct : 0;
        const gstAmt = addGst ? ((mrpIncGst - mrpExGst) * i.quantity) : 0;
        const lineGross = activePrice * i.quantity;
        const lineDiscount = Math.min(lineGross, i.discountAmount || 0);
        const totalAmt = Math.max(0, lineGross - lineDiscount);

        return {
          ...i,
          addGst,
          mrpIncGst,
          mrpExGst,
          price: activePrice,
          defaultGstPercentage: totalGstPct,
          discountAmount: lineDiscount,
          gstPercentage: gstPct,
          gstAmount: Number(gstAmt.toFixed(2)),
          total: Number(totalAmt.toFixed(2))
        };
      }

      const price = Number(i.price || 0);
      const qty = i.quantity || 1;
      const gstPct = (i.category === 'BedCharge' && price > 4999 && !(i.gstPercentage > 0))
        ? 5
        : (i.gstPercentage || 0);
      const lineGross = price * qty;
      const lineDiscount = Math.min(lineGross, i.discountAmount || 0);
      const baseAmt = Math.max(0, lineGross - lineDiscount);
      const gstAmt = baseAmt * (gstPct / 100);
      const totalAmt = baseAmt + gstAmt;

      return {
        ...i,
        addGst: gstPct > 0,
        price,
        defaultGstPercentage: gstPct,
        discountAmount: lineDiscount,
        gstPercentage: gstPct,
        gstAmount: Number(gstAmt.toFixed(2)),
        total: Number(totalAmt.toFixed(2))
      };
    });
  };

  const handleToggleItemGst = (idx, isChecked) => {
    setItems(prev => prev.map((itemVal, valIdx) => {
      if (valIdx === idx) {
        const mrpIncGst = itemVal.mrpIncGst || itemVal.price || 0;
        const totalGstPct = itemVal.defaultGstPercentage || (itemVal.cgst || 0) + (itemVal.sgst || 0) || 0;
        let mrpExGst = itemVal.mrpExGst || 0;
        if (!mrpExGst && mrpIncGst > 0) {
          mrpExGst = totalGstPct > 0 ? Number((mrpIncGst / (1 + totalGstPct / 100)).toFixed(2)) : mrpIncGst;
        }
        if (!mrpExGst) mrpExGst = mrpIncGst;

        const activePrice = isChecked ? mrpIncGst : mrpExGst;
        const newGstPct = isChecked ? totalGstPct : 0;
        const gstAmt = isChecked ? ((mrpIncGst - mrpExGst) * itemVal.quantity) : 0;
        const lineGross = activePrice * itemVal.quantity;
        const lineDiscount = Math.min(lineGross, itemVal.discountAmount || 0);
        const totalAmt = Math.max(0, lineGross - lineDiscount);

        return {
          ...itemVal,
          addGst: isChecked,
          price: activePrice,
          gstPercentage: newGstPct,
          gstAmount: Number(gstAmt.toFixed(2)),
          total: Number(totalAmt.toFixed(2))
        };
      }
      return itemVal;
    }));
  };

  const handleSelectPatientForBilling = async (patient) => {
    setLoading(true);
    setView('bill');
    setSelectedPatient(null);
    setItems([]);
    setSelectedItemIndexes([]);
    setAdvanceToAdjust(0);
    setPaymentMode('');
    setTransactionRef('');
    setCashSplit(0);
    setUpiSplit(0);
    setCardSplit(0);
    setBillType(isSameDayCare ? 'SameDayTreatment' : 'All');
    setRequestAdminDiscount(false);
    setCustomCategory('');
    setCustomItemName('');
    setCustomPrice('');
    setCustomDiscount('0');
    setCustomGst('0');
    setCustomQty('1');

    // Reset TPA Cashless state
    setPatientPreAuthList([]);
    setPatientInsuranceList([]);
    setSelectedPreAuthId('');
    setTpaNonPayable('0');
    setTpaCopay('0');
    setTpaDeductible('0');
    setIsCashlessSplitActive(false);
    setCustomInsuranceAllocation('');
    setShowSplitConfirm(false);

    const effectiveBillType = isSameDayCare ? 'SameDayTreatment' : 'All';
    try {
      const { data } = await client.get(`/billing/generate/${patient.uhid}?billType=${effectiveBillType}`);
      setSelectedPatient(data.patient);
      const mappedItems = mapLoadedItems(data.items);
      setItems(mappedItems);
      
      // Auto-check unpaid items by default (exclude items paid at reception)
      const initialSelectedIndices = mappedItems
        .map((item, i) => (item.paidAtReception || (item.category === 'OPD' && item.paymentStatus === 'Paid') ? null : i))
        .filter(i => i !== null);
      setSelectedItemIndexes(initialSelectedIndices);

      // Pull active unadjusted advances
      setPatientAdvances(data.activeAdvances || []);
      const availAdv = Number(data.totalAdvance) || 0;
      setTotalAdvanceAvailable(availAdv);
      setAdvanceToAdjust(availAdv);

      // Pull hospital configurations
      if (data.settings) {
        setDiscountEnabled(data.settings.discountEnabled);
        setDiscountReasonsList(data.settings.discountReasons || []);
        setApplyDiscount(true);
        setSdtPricingInBilling(data.settings.sdtPricingInBilling !== false);
        setAccessDiscount(data.settings.accessDiscount || false);
      }

      // Load past bills
      try {
        const billsRes = await client.get(`/billing/patient/${patient.uhid}`);
        setPastBills(billsRes.data || []);
      } catch {
        setPastBills([]);
      }

      // Load patient Pre-Authorizations & Insurance for Cashless TPA Integration
      try {
        const patientIdVal = data.patient?._id || patient._id;
        const admissionIdVal = data.patient?.admissionDetails?._id || patient.admissionDetails?._id;
        if (patientIdVal) {
          const preAuthEndpoint = admissionIdVal
            ? `/tpa/pre-auth?patientId=${patientIdVal}&ipdAdmissionId=${admissionIdVal}`
            : `/tpa/pre-auth?patientId=${patientIdVal}`;
          const [preAuthRes, insRes, claimsRes] = await Promise.all([
            client.get(preAuthEndpoint),
            client.get(`/tpa/patient-insurance?patientId=${patientIdVal}`),
            client.get(`/tpa/claims?patientId=${patientIdVal}`).catch(() => ({ data: [] }))
          ]);
          let preAuthData = Array.isArray(preAuthRes.data) ? preAuthRes.data : (preAuthRes.data?.records || []);

          // Fallback if admission-filtered query returns empty but unassigned or matching preauths exist
          if (preAuthData.length === 0 && admissionIdVal) {
            const fallbackRes = await client.get(`/tpa/pre-auth?patientId=${patientIdVal}`);
            const allPreAuths = Array.isArray(fallbackRes.data) ? fallbackRes.data : (fallbackRes.data?.records || []);
            const matched = allPreAuths.filter(pa => {
              const paAdmId = pa.ipdAdmissionId?._id || pa.ipdAdmissionId;
              return !paAdmId || String(paAdmId) === String(admissionIdVal);
            });
            if (matched.length > 0) preAuthData = matched;
          }

          // Check if any separate final claims exist in TpaClaims
          const rawClaims = Array.isArray(claimsRes.data) ? claimsRes.data : (claimsRes.data?.records || []);
          const validClaims = rawClaims
            .filter(c => !preAuthData.some(pa => String(pa._id) === String(c.preAuthorizationId?._id || c.preAuthorizationId) && pa.claimNumber === c.claimNumber))
            .map(c => ({
              _id: c._id,
              claimNumber: c.claimNumber,
              preauthStatus: c.status,
              finalAuthorizedAmount: c.finalAuthorizedAmount || 0,
              totalApprovedAmount: c.claimedAmount || c.finalAuthorizedAmount || 0,
              initialApprovedAmount: c.claimedAmount || c.finalAuthorizedAmount || 0,
              nonPayableAmount: c.nonPayableAmount || 0,
              copayAmount: c.copayAmount || 0,
              deductibleAmount: c.deductibleAmount || 0,
              insuranceCompanyId: c.insuranceCompanyId,
              tpaId: c.tpaId,
              patientInsuranceId: c.patientInsuranceId,
              ipdAdmissionId: c.ipdAdmissionId,
              isClaimRecord: true
            }));

          const combinedRecords = [...preAuthData, ...validClaims];
          setPatientPreAuthList(combinedRecords);
          const insData = Array.isArray(insRes.data) ? insRes.data : (insRes.data?.records || []);
          setPatientInsuranceList(insData);

          if (combinedRecords.length > 0) {
            const preferred = combinedRecords.find(p => p.preauthStatus === 'Final Authorized')
              || combinedRecords.find(p => p.preauthStatus === 'Approved')
              || combinedRecords[0];
            if (preferred) {
              setSelectedPreAuthId(preferred._id);
              setTpaNonPayable(preferred.nonPayableAmount ? String(preferred.nonPayableAmount) : '0');
              setTpaCopay(preferred.copayAmount ? String(preferred.copayAmount) : '0');
              setTpaDeductible(preferred.deductibleAmount ? String(preferred.deductibleAmount) : '0');
            }
          }
        }
      } catch (tpaErr) {
        console.error('Failed to load TPA / Pre-Auth records:', tpaErr);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load billable items');
      setView('list');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateBill = handleSelectPatientForBilling;

  // Reload items when bill type changes
  const handleBillTypeChange = async (newType) => {
    if (!selectedPatient) return;
    const unsavedCustomItems = items.filter(i => i.isCustom);
    setBillType(newType);
    setLoading(true);
    setItems([]);
    setSelectedItemIndexes([]);
    setAdvanceToAdjust(0);

    try {
      const { data } = await client.get(`/billing/generate/${selectedPatient.uhid}?billType=${newType}`);
      const mappedItems = mapLoadedItems(data.items);
      const mergedItems = [...mappedItems, ...unsavedCustomItems];
      setItems(mergedItems);
      const initialSelectedIndices = mergedItems
        .map((item, i) => (item.paidAtReception || (item.category === 'OPD' && item.paymentStatus === 'Paid') ? null : i))
        .filter(i => i !== null);
      setSelectedItemIndexes(initialSelectedIndices);
    } catch (err) {
      toast.error('Failed to reload items');
    } finally {
      setLoading(false);
    }
  };

  // Checkbox multi-select helpers
  const handleToggleItemCheckbox = (index) => {
    const targetItem = items[index];
    if (targetItem && (targetItem.paidAtReception || (targetItem.category === 'OPD' && targetItem.paymentStatus === 'Paid'))) {
      return; // Paid items cannot be selected for re-billing
    }
    setSelectedItemIndexes(prev => 
      prev.includes(index) ? prev.filter(i => i !== index) : [...prev, index]
    );
  };

  const handleSelectAllCheckbox = () => {
    const selectableIndices = items
      .map((item, i) => (item.paidAtReception || (item.category === 'OPD' && item.paymentStatus === 'Paid') ? null : i))
      .filter(i => i !== null);
    if (selectableIndices.length > 0 && selectedItemIndexes.length === selectableIndices.length) {
      setSelectedItemIndexes([]);
    } else {
      setSelectedItemIndexes(selectableIndices);
    }
  };

  // Add Custom Charge Item to Invoice
  const handleAddCustomChargeItem = (e) => {
    if (e) e.preventDefault();
    if (!customItemName.trim()) {
      toast.error('Please enter description or item name');
      return;
    }
    const priceVal = parseFloat(customPrice);
    if (isNaN(priceVal) || priceVal <= 0) {
      toast.error('Please enter a valid price amount');
      return;
    }

    const effectiveCat = (categorySelectOption === 'Other / Custom' ? customCategory : categorySelectOption).trim() || 'Other';
    const qtyVal = Math.max(1, parseInt(customQty) || 1);
    const grossAmt = priceVal * qtyVal;
    const discVal = Math.min(grossAmt, parseFloat(customDiscount) || 0);
    const gstPct = Math.min(100, Math.max(0, parseFloat(customGst) || 0));

    const baseAmt = Math.max(0, grossAmt - discVal);
    const gstAmt = baseAmt * (gstPct / 100);
    const totalAmt = baseAmt + gstAmt;

    const newItemObj = {
      category: effectiveCat,
      name: customItemName.trim(),
      description: customItemName.trim(),
      price: priceVal,
      discountAmount: discVal,
      gstPercentage: gstPct,
      gstAmount: Number(gstAmt.toFixed(2)),
      quantity: qtyVal,
      total: Number(totalAmt.toFixed(2)),
      date: customDate || getLocalDateStr(),
      time: customTime || getLocalTimeStr(),
      isCustom: true
    };

    const nextIdx = items.length;
    setItems(prev => [...prev, newItemObj]);
    setSelectedItemIndexes(prev => (prev.includes(nextIdx) ? prev : [...prev, nextIdx]));

    setCategorySelectOption('Procedure');
    setCustomCategory('Procedure');
    setLabTestSearchQuery('');
    setShowLabTestDropdown(false);
    setBedSearchQuery('');
    setShowBedDropdown(false);
    setCustomItemName('');
    setCustomPrice('');
    setCustomDiscount('0');
    setCustomGst('0');
    setCustomQty('1');
    setCustomDate(getLocalDateStr());
    setCustomTime(getLocalTimeStr());
    setShowCustomChargeModal(false);
    toast.success(`Custom charge item "${newItemObj.name}" added to invoice!`);
  };

  const handleRemoveCustomItem = (idxToRemove) => {
    setItems(prev => prev.filter((_, i) => i !== idxToRemove));
    setSelectedItemIndexes(prev => prev.filter(i => i !== idxToRemove).map(i => (i > idxToRemove ? i - 1 : i)));
    toast.success('Item removed from invoice');
  };

  // Open Consumable Services Modal
  const handleOpenConsumableModal = () => {
    if (!selectedPatient) {
      toast.error('Please select a patient first');
      return;
    }
    // Default non-payable to true if patient has active TPA pre-auth / cashless claim
    setConsumableIsNonPayable(Boolean(patientPreAuthList.length > 0 || tpaAllocation > 0 || isCashlessSplitActive));
    setSelectedConsumableItem('');
    setConsumableName('');
    setConsumablePrice('');
    setConsumableQty('1');
    setConsumableGst('0');
    setConsumableDiscount('0');
    setConsumableDate(getLocalDateStr());
    setConsumableTime(getLocalTimeStr());
    setShowConsumableModal(true);
  };

  // Select Consumable from Preconfigured Catalog
  const handleConsumableSelection = (e) => {
    const val = e.target.value;
    setSelectedConsumableItem(val);
    if (!val || val === '__custom__') {
      setConsumableName('');
      setConsumablePrice('');
      setConsumableGst('0');
      return;
    }
    const found = consumableCatalog.find(c => c.name === val);
    if (found) {
      setConsumableName(found.name);
      setConsumablePrice(found.price !== undefined ? String(found.price) : '0');
      setConsumableGst(found.gst !== undefined ? String(found.gst) : '0');
    } else {
      setConsumableName(val);
    }
  };

  // Add Consumable Service to Invoice Items
  const handleAddConsumableService = (e, keepOpen = false) => {
    if (e) e.preventDefault();
    if (!consumableName.trim()) {
      toast.error('Please enter or select a consumable service name');
      return;
    }
    const priceVal = parseFloat(consumablePrice);
    if (isNaN(priceVal) || priceVal < 0) {
      toast.error('Please enter a valid price amount');
      return;
    }

    const qtyVal = Math.max(1, parseInt(consumableQty) || 1);
    const grossAmt = priceVal * qtyVal;
    const discVal = Math.min(grossAmt, parseFloat(consumableDiscount) || 0);
    const gstPct = Math.min(100, Math.max(0, parseFloat(consumableGst) || 0));

    const baseAmt = Math.max(0, grossAmt - discVal);
    const gstAmt = baseAmt * (gstPct / 100);
    const totalAmt = baseAmt + gstAmt;

    const displayName = (consumableIsNonPayable && (patientPreAuthList.length > 0 || tpaAllocation > 0))
      ? `${consumableName.trim()} (Post-TPA Consumable)`
      : consumableName.trim();

    const newItemObj = {
      category: 'Consumable',
      name: displayName,
      description: displayName,
      price: priceVal,
      discountAmount: discVal,
      gstPercentage: gstPct,
      gstAmount: Number(gstAmt.toFixed(2)),
      quantity: qtyVal,
      total: Number(totalAmt.toFixed(2)),
      isCustom: true,
      isConsumable: true,
      isNonPayable: consumableIsNonPayable,
      date: consumableDate || getLocalDateStr(),
      time: consumableTime || getLocalTimeStr()
    };

    const nextIdx = items.length;
    setItems(prev => [...prev, newItemObj]);
    setSelectedItemIndexes(prev => (prev.includes(nextIdx) ? prev : [...prev, nextIdx]));

    toast.success(`Consumable service "${displayName}" (₹${totalAmt.toFixed(2)}) added to invoice!`);

    if (keepOpen) {
      setSelectedConsumableItem('');
      setConsumableName('');
      setConsumablePrice('');
      setConsumableQty('1');
      setConsumableGst('0');
      setConsumableDiscount('0');
    } else {
      setShowConsumableModal(false);
    }
  };

  const handleOpenEditLineItemModal = (idx, item) => {
    if (!dueModificationEnabled) {
      toast.error("Line item modifications are disabled in Hospital Settings. Turn ON 'Due Amount & Line Item Modification Permission' in Hospital Settings to enable.");
      return;
    }
    setEditingItemIdx(idx);
    setEditItemDesc(item.description || item.name || '');
    setEditItemPrice(String(item.price || 0));
    setEditItemDiscount(String(item.discountAmount || 0));
    setEditItemGst(String(item.gstPercentage || 0));
    setEditItemQty(String(item.quantity || 1));
    setShowEditLineItemModal(true);
  };

  const handleSaveEditedLineItem = (e) => {
    if (e) e.preventDefault();
    if (editingItemIdx === null || editingItemIdx < 0) return;
    if (!editItemDesc.trim()) {
      toast.error('Description or item name cannot be empty');
      return;
    }
    const newPrice = Math.max(0, parseFloat(editItemPrice) || 0);
    const newQty = Math.max(1, parseInt(editItemQty) || 1);
    const grossAmt = newPrice * newQty;
    const newDisc = Math.min(grossAmt, Math.max(0, parseFloat(editItemDiscount) || 0));
    const newGstPct = Math.min(100, Math.max(0, parseFloat(editItemGst) || 0));

    const baseAmt = Math.max(0, grossAmt - newDisc);
    const gstAmt = baseAmt * (newGstPct / 100);
    const totalAmt = baseAmt + gstAmt;

    setItems(prev => prev.map((itemVal, valIdx) => {
      if (valIdx === editingItemIdx) {
        return {
          ...itemVal,
          description: editItemDesc.trim(),
          name: editItemDesc.trim(),
          price: newPrice,
          mrpIncGst: newPrice,
          discountAmount: newDisc,
          gstPercentage: newGstPct,
          addGst: newGstPct > 0,
          quantity: newQty,
          gstAmount: Number(gstAmt.toFixed(2)),
          total: Number(totalAmt.toFixed(2))
        };
      }
      return itemVal;
    }));

    setShowEditLineItemModal(false);
    setEditingItemIdx(null);
    toast.success('Line item updated successfully!');
  };

  // Totals calculations based ONLY on selected checkboxes
  const selectedItems = items.filter((_, idx) => selectedItemIndexes.includes(idx));
  const baseSubtotal = selectedItems.reduce((sum, i) => sum + Math.max(0, (i.price * i.quantity) - (i.discountAmount || 0)), 0);
  const rowGstAmountTotal = selectedItems.reduce((sum, i) => sum + (Math.max(0, (i.price * i.quantity) - (i.discountAmount || 0)) * ((i.gstPercentage || 0) / 100)), 0);
  const itemDiscountTotal = selectedItems.reduce((sum, i) => sum + Math.min((i.price * i.quantity), (i.discountAmount || 0)), 0);

  // Automated/Dynamic Discount Calculation (computed during render to avoid useEffect state cycles and TDZ)
  const parsedDirectPct = accessDiscount ? parseFloat(directDiscountPercent || 0) : 0;
  const parsedDirectAmt = accessDiscount ? Math.min(baseSubtotal, Math.max(0, parseFloat(directDiscountAmount || 0))) : 0;
  const percentDiscountAmount = directDiscountMode === 'amount'
    ? parsedDirectAmt
    : baseSubtotal * (parsedDirectPct / 100);
  let discountPercentage = directDiscountMode === 'amount'
    ? (baseSubtotal > 0 ? Number(((percentDiscountAmount / baseSubtotal) * 100).toFixed(6)) : 0)
    : parsedDirectPct;
  let discountReason = requestAdminDiscount
    ? 'Admin Discount Requested'
    : (accessDiscount && percentDiscountAmount > 0 ? (directDiscountMode === 'amount' ? 'Direct Amount Discount' : 'Direct Percentage Discount') : '');

  const discountedSubtotal = Math.max(0, baseSubtotal - percentDiscountAmount);

  const invoiceGstAmount = gstEnabled ? discountedSubtotal * (gstPercentage / 100) : 0;
  const gstAmount = rowGstAmountTotal + invoiceGstAmount;
  const discountAmount = itemDiscountTotal + percentDiscountAmount;
  const grandTotal = discountedSubtotal + gstAmount;
  const subtotal = baseSubtotal;
  const grossHospitalBill = Number((baseSubtotal + itemDiscountTotal).toFixed(2));

  // -------------------------------------------------------------------------
  // ADVANCE PAYMENT ADJUSTMENTS & FINANCIAL FOUNDATION
  // -------------------------------------------------------------------------
  // Actual advance payments already received from patient ledger
  const advanceReceived = Number(totalAdvanceAvailable || 0);

  // Maximum advance that can be applied to this bill
  const maxAllowedAdjustment = Math.min(advanceReceived, grandTotal);

  // Advance amount actually applied to this bill (never exceeds available advance or grand total)
  const advanceApplied = Math.min(advanceReceived, grandTotal, Math.max(0, parseFloat(advanceToAdjust || 0)));

  // Net hospital bill remaining after adjusting patient advance
  const netBillAfterAdvance = Math.max(0, Number((grandTotal - advanceApplied).toFixed(2)));
  const netPayable = netBillAfterAdvance;

  // =========================================================================
  // TPA & CASHLESS FINANCIAL INTEGRATION CALCULATIONS
  // =========================================================================
  const activePreAuth = patientPreAuthList.find(p => p._id === selectedPreAuthId) || patientPreAuthList[0] || null;

  // 0. Insurance / TPA Claim Amount (Initial claim / requested amount)
  const tpaClaimAmount = activePreAuth
    ? (Number(activePreAuth.claimedAmount) > 0
        ? Number(activePreAuth.claimedAmount)
        : (Number(activePreAuth.initialRequestedAmount) > 0
            ? Number(activePreAuth.initialRequestedAmount)
            : (Number(activePreAuth.requestedAmount) > 0
                ? Number(activePreAuth.requestedAmount)
                : 0)))
    : 0;

  // 1. Pre-Authorized Amount (Sanctioned credit ceiling from pre-auth approval letter)
  const preAuthApprovedAmount = activePreAuth
    ? (Number(activePreAuth.totalApprovedAmount) > 0
        ? Number(activePreAuth.totalApprovedAmount)
        : (Number(activePreAuth.initialApprovedAmount) || 0))
    : 0;

  // 2. Status checks: Settled is a closed financial record; cannot be used for new billing splits
  const isRecordSettled = activePreAuth?.preauthStatus === 'Settled';
  const isRecordApprovedOrFinal = activePreAuth && ['Final Authorized', 'Approved'].includes(activePreAuth.preauthStatus);
  const isPreAuthValidForSettlement = Boolean(isRecordApprovedOrFinal && !isRecordSettled);

  // Check if a separate valid final claim record exists in patientPreAuthList that meets business rules
  const separateValidClaim = patientPreAuthList.find(p => 
    String(p._id) !== String(activePreAuth?._id) &&
    ['Approved', 'Final Authorized'].includes(p.preauthStatus) &&
    (Number(p.finalAuthorizedAmount) > 0 || Number(p.totalApprovedAmount) > 0)
  );
  const hasSeparateValidClaim = Boolean(separateValidClaim);

  // 3. Actual Final Claim Authorization Amount
  // Only valid if not settled AND status is 'Final Authorized' (or Approved claim) with an explicit final authorized letter amount
  const isFinalAuthorized = !isRecordSettled && (activePreAuth?.preauthStatus === 'Final Authorized' || (activePreAuth?.isClaimRecord && activePreAuth?.preauthStatus === 'Approved'));
  const hasRawFinalAuth = Number(activePreAuth?.finalAuthorizedAmount) > 0;
  const finalClaimAuthAmount = (isFinalAuthorized && hasRawFinalAuth) ? Number(activePreAuth.finalAuthorizedAmount) : null;

  // 4. Authorized ceiling for coverage calculations:
  // If final authorization exists, respect finalClaimAuthAmount; if only pre-auth Approved, respect preAuthApprovedAmount
  const tpaAuthorizedCeiling = isPreAuthValidForSettlement
    ? (finalClaimAuthAmount !== null ? finalClaimAuthAmount : preAuthApprovedAmount)
    : 0;

  // Review & Apply Split is disabled if record is settled (unless separate valid claim exists), or invalid status, or net bill <= 0
  const isReviewAndApplySplitDisabled = (!isPreAuthValidForSettlement && !hasSeparateValidClaim) || (isRecordSettled && !hasSeparateValidClaim) || netPayable <= 0;

  // Manual & Patient responsibility components
  const numNonPayable = Math.max(0, parseFloat(tpaNonPayable) || 0);
  const numCopay = Math.max(0, parseFloat(tpaCopay) || 0);
  const numDeductible = Math.max(0, parseFloat(tpaDeductible) || 0);

  // Patient Mandatory Out-of-Pocket base = NonPayable (manual) + Copay + Deductible
  const basePatientPortion = numNonPayable + numCopay + numDeductible;

  // TPA can only cover up to (netPayable - basePatientPortion), strictly capped at netPayable and authorized ceiling
  const maxTpaCoverable = Math.max(0, Number((netPayable - basePatientPortion).toFixed(2)));
  const eligibleTpaCoverage = (isPreAuthValidForSettlement || hasSeparateValidClaim) && !isRecordSettled
    ? Number(Math.max(0, Math.min(tpaAuthorizedCeiling, maxTpaCoverable, netPayable)).toFixed(2))
    : 0;

  // Manual or adjusted allocation amount entered by user, strictly capped by eligible approved coverage
  const manualInsuranceAllocationNum = customInsuranceAllocation !== ''
    ? Math.max(0, parseFloat(customInsuranceAllocation) || 0)
    : eligibleTpaCoverage;

  // Proposed allocation amount (strictly capped by verified eligible approved coverage)
  const proposedTpaAllocation = (isPreAuthValidForSettlement || hasSeparateValidClaim) && !isRecordSettled
    ? Number(Math.min(manualInsuranceAllocationNum, eligibleTpaCoverage).toFixed(2))
    : 0;

  // Active TPA allocation applied to this invoice
  const isTpaAllocated = Boolean(
    (isCashlessSplitActive || paymentMode === 'Insurance') &&
    (isPreAuthValidForSettlement || hasSeparateValidClaim) &&
    !isRecordSettled
  );

  // Only valid eligible approved coverage may reduce the final patient due as confirmed coverage
  const tpaAllocation = isTpaAllocated ? proposedTpaAllocation : 0;
  const calculatedTpaReceivable = isTpaAllocated ? tpaAllocation : proposedTpaAllocation;
  const remainingTpaReceivable = tpaAllocation;

  // Maximum patient payment allowable at counter (cannot exceed patient portion)
  const patientBalanceBeforeCounterPay = Number(Math.max(0, grandTotal - advanceApplied - tpaAllocation).toFixed(2));

  // Patient Amount Already Paid at cashier counter
  const patientAmountPaid = customPaidAmount !== ''
    ? Math.max(0, Math.min(patientBalanceBeforeCounterPay, parseFloat(customPaidAmount || 0)))
    : 0;

  // Remaining Amount Patient Must Pay after counter collection
  // Formula: Remaining Patient Due = max(0, Net Hospital Bill - Advance Applied - Eligible Insurance Amount - Patient Payments Already Applied)
  const remainingPatientDue = Number(Math.max(0, grandTotal - advanceApplied - tpaAllocation - patientAmountPaid).toFixed(2));
  const calculatedPatientPayable = patientBalanceBeforeCounterPay;
  const remainingAmountPatientMustPay = remainingPatientDue;

  // Effective amounts for bill finalization
  const effectiveAmountPaid = patientAmountPaid;
  const effectiveDueAmount = remainingPatientDue;
  const effectivePaymentStatus = remainingPatientDue <= 0 ? 'Paid' : (patientAmountPaid > 0 ? 'Partially Paid' : 'Unpaid');

  // Excess uncovered bill amount (when net bill after advance exceeds patient deductions + TPA ceiling)
  const excessUncoveredAmount = Number(Math.max(0, netPayable - basePatientPortion - tpaAuthorizedCeiling).toFixed(2));

  const handleOpenInsuranceModal = () => {
    if (!selectedPatient) {
      toast.error('Please select a patient first');
      return;
    }
    setShowSplitConfirm(false);
    setShowInsuranceModal(true);
  };

  // Handler to apply TPA cashless split to ledger & payment desk with server validation
  const handleApplyCashlessSplit = async () => {
    let targetPreAuth = activePreAuth;
    if (!targetPreAuth) {
      toast.error('No active Pre-Authorization selected for cashless billing.');
      return;
    }
    if (isRecordSettled) {
      if (hasSeparateValidClaim) {
        targetPreAuth = separateValidClaim;
      } else {
        toast.error('Cannot apply cashless split: Linked claim/pre-authorization is already Settled & Closed.');
        return;
      }
    } else if (!isPreAuthValidForSettlement) {
      if (hasSeparateValidClaim) {
        targetPreAuth = separateValidClaim;
      } else {
        toast.error(`Cannot apply cashless split: Claim status is "${activePreAuth.preauthStatus}". Only "Approved" or "Final Authorized" claims can be settled.`);
        return;
      }
    }
    if (netPayable <= 0 && grandTotal <= 0) {
      toast.error('Hospital bill total must be greater than ₹0 to apply a cashless split.');
      return;
    }

    if (customInsuranceAllocation !== '' && parseFloat(customInsuranceAllocation) > eligibleTpaCoverage + 0.01) {
      toast.error(`Insurance allocation (₹${parseFloat(customInsuranceAllocation).toFixed(2)}) cannot exceed eligible approved coverage (₹${eligibleTpaCoverage.toFixed(2)}). Manual entries cannot invent unapproved coverage.`);
      return;
    }

    const allocationToApply = proposedTpaAllocation;
    const patientPortionToApply = Number(Math.max(0, grandTotal - advanceApplied - allocationToApply).toFixed(2));

    setValidatingCashless(true);
    try {
      const { data } = await client.post('/billing/validate-cashless-split', {
        patientId: selectedPatient?._id,
        uhid: selectedPatient?.uhid,
        claimNumber: targetPreAuth.claimNumber,
        preAuthorizationId: targetPreAuth._id,
        totalHospitalBill: grandTotal,
        advanceApplied: advanceApplied,
        netPayable: netBillAfterAdvance,
        tpaAuthorizedAmount: tpaAuthorizedCeiling,
        nonPayable: numNonPayable,
        copay: numCopay,
        deductible: numDeductible,
        patientPayable: patientPortionToApply,
        tpaReceivable: allocationToApply
      });

      if (!data.valid) {
        toast.error(data.message || 'Validation failed on server');
        return;
      }

      setPaymentMode('Insurance');
      if (targetPreAuth.claimNumber) {
        setTransactionRef(targetPreAuth.claimNumber);
      }
      // Counter payment resets to actual cashier collection (default empty/0 until collected)
      setCustomPaidAmount('');
      
      // Auto-populate structured remarks if empty or standard
      const tpaRemark = `Cashless Settlement | Claim: ${targetPreAuth.claimNumber || 'N/A'} | Total Bill: ₹${grandTotal.toFixed(2)} | Advance Applied: ₹${advanceApplied.toFixed(2)} | Insurance Allocated: ₹${allocationToApply.toFixed(2)} | Patient Balance Due: ₹${patientPortionToApply.toFixed(2)}`;
      if (!remarks || remarks.includes('Cashless Settlement')) {
        setRemarks(tpaRemark);
      }

      setIsCashlessSplitActive(true);
      setShowSplitConfirm(false);
      setShowInsuranceModal(false);
      toast.success(`Insurance allocation of ₹${allocationToApply.toFixed(2)} applied! Patient Due: ₹${patientPortionToApply.toFixed(2)}`);
    } catch (err) {
      console.error('Validate cashless split error:', err);
      toast.error(err.response?.data?.message || 'Failed to validate cashless split with backend.');
    } finally {
      setValidatingCashless(false);
    }
  };

  const handleRemoveInsurance = () => {
    setIsCashlessSplitActive(false);
    setCustomInsuranceAllocation('');
    setPaymentMode('Cash');
    setTransactionRef('');
    setShowInsuranceModal(false);
    setShowSplitConfirm(false);
    toast.success('Switched to normal Cash / Self-Pay billing. Insurance allocation reset to ₹0.00');
  };

  // Validation before finalizing
  const handleSaveBill = async (finalize = false) => {
    if (!selectedPatient) { toast.error('No patient selected'); return; }
    if (selectedItems.length === 0) { toast.error('Please select at least one charge item to bill'); return; }
    
    if (finalize) {
      if (selectedPatient?.dischargeBlocked) {
        toast.error(selectedPatient.dischargeBlockReason || 'Cannot finalize bill: Patient is currently admitted in IPD / Same Day Care and has not been discharged yet.');
        return;
      }
      if (!paymentMode) {
        toast.error('Please select a payment mode before finalizing the invoice');
        return;
      }

      if (paymentMode === 'Mixed Payment') {
        const totalSplit = parseFloat(cashSplit || 0) + parseFloat(upiSplit || 0) + parseFloat(cardSplit || 0);
        if (Math.abs(totalSplit - effectiveAmountPaid) > 0.01) {
          toast.error(`Split payments total (₹${totalSplit.toFixed(2)}) must equal Amount Received Now (₹${effectiveAmountPaid.toFixed(2)})`);
          return;
        }
      }
    }

    setSaving(true);
    try {
      const payload = {
        patientId: selectedPatient._id,
        uhid: selectedPatient.uhid,
        patientName: selectedPatient.patientName,
        patientMobile: selectedPatient.mobile,
        patientGender: selectedPatient.gender,
        patientAge: selectedPatient.patientAge,
        doctorName: selectedPatient.doctorName || 'General Staff',
        billType,
        items: selectedItems,
        gstPercentage: gstEnabled ? gstPercentage : 0,
        discountPercentage: discountEnabled ? discountPercentage : 0,
        discountReason: discountReason,
        remarks: remarks,
        status: finalize ? 'Final' : 'Draft',
        
        // Financial Ledger fields
        paymentMode: paymentMode || 'Cash',
        transactionRef: transactionRef,
        mixedPayments: paymentMode === 'Mixed Payment' ? [
          { method: 'Cash', amount: parseFloat(cashSplit || 0) },
          { method: 'UPI', amount: parseFloat(upiSplit || 0) },
          { method: 'Card', amount: parseFloat(cardSplit || 0) }
        ] : [],
        advanceAdjusted: advanceApplied,
        insuranceAllocation: tpaAllocation,
        tpaReceivable: tpaAllocation,
        insuranceClaimAmount: tpaClaimAmount,
        insuranceApprovedAmount: finalClaimAuthAmount !== null ? finalClaimAuthAmount : (isPreAuthValidForSettlement ? preAuthApprovedAmount : 0),
        tpaNonPayable: numNonPayable,
        tpaCopay: numCopay,
        tpaDeductible: numDeductible,
        patientDue: remainingPatientDue,
        amountPaid: finalize ? patientAmountPaid : 0,
        dueAmount: finalize ? remainingPatientDue : grandTotal,
        paymentStatus: finalize ? effectivePaymentStatus : 'Unpaid'
      };

      if (editingInvoiceId) {
        const { data } = await client.put(`/billing/${editingInvoiceId}`, {
          ...payload,
          status: editingInvoiceObj?.status || 'Final'
        });
        toast.success('Invoice updated successfully');
        if (data?.bill) setEditingInvoiceObj(data.bill);
        loadInvoicesRegistry();
      } else {
        const { data } = await client.post('/billing', payload);
        toast.success(finalize ? `Tax Invoice generated (${effectivePaymentStatus})` : 'Charges saved successfully as draft');
        
        if (finalize) {
          // Automatically trigger Print Dialog with layout
          setPrintBillObj(data.bill);
          setPrintLayoutTab('invoice');
          setShowPrintModal(true);
          handleBackToList();
        } else {
          // Stay in Invoice Builder after saving charges/draft
          loadEligiblePatients();
        }
      }
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.message || 'Failed to save bill');
    } finally {
      setSaving(false);
    }
  };

  // Open cancel dialog
  const promptCancelBill = (billId) => {
    setCancelBillId(billId);
    setCancelRemarks('');
    setShowCancelModal(true);
  };

  const handleConfirmCancel = async () => {
    if (!cancelRemarks.trim()) {
      toast.error('Please enter a cancellation reason');
      return;
    }
    setCancelling(true);
    try {
      await client.put(`/billing/cancel/${cancelBillId}`, { remarks: cancelRemarks });
      toast.success('Invoice cancelled and advances reverted');
      setShowCancelModal(false);
      if (activeTab === 'dashboard') loadDashboardStats();
      if (activeTab === 'registry') loadInvoicesRegistry();
    } catch (err) {
      toast.error('Failed to cancel invoice');
    } finally {
      setCancelling(false);
    }
  };

  // Open print details modal
  const handleOpenPrintPreview = async (bill) => {
    setPrintBillObj(bill);
    setPrintLayoutTab('invoice');
    setShowPrintModal(true);
    try {
      const { data } = await client.get(`/billing/generate/${bill.uhid}?billType=All`);
      setSelectedPatient(data.patient);
      // Fetch all advances to get complete payment history
      const advRes = await client.get(`/billing/advance/${bill.uhid}`);
      setAllPatientAdvances(advRes.data || []);
    } catch (err) {
      console.error('Failed to fetch patient details for print preview:', err);
    }
  };

  // Print trigger
  const handlePrintAction = () => {
    toast.success('Opening print dialog...');
    window.print();
  };

  // PDF Generation matching print output
  const handleDownloadPDF = async () => {
    try {
      const element = printAreaRef.current;
      if (!element) { toast.error('Bill content container not found'); return; }

      toast.loading('Generating A4 PDF...');
      const canvas = await html2canvas(element, {
        scale: 2.5,
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff',
        onclone: (clonedDoc) => sanitizeClonedDocumentForPdf(clonedDoc)
      });

      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });

      const imgWidth = 210; // A4 Width in mm
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      
      pdf.addImage(imgData, 'PNG', 0, 0, imgWidth, imgHeight);
      pdf.save(`HMS_Invoice_${printBillObj?.invoiceNo || printBillObj?.billNo}.pdf`);
      toast.dismiss();
      toast.success('PDF downloaded successfully');
    } catch (err) {
      console.error(err);
      toast.dismiss();
      toast.error('Failed to export PDF');
    }
  };

  const handleSaveBillRequest = async () => {
    if (!selectedPatient) { toast.error('No patient selected'); return; }
    if (selectedItems.length === 0) { toast.error('Please select at least one charge item to bill'); return; }

    setSaving(true);
    try {
      const payload = {
        patientId: selectedPatient._id,
        uhid: selectedPatient.uhid,
        patientName: selectedPatient.patientName,
        patientMobile: selectedPatient.mobile,
        patientGender: selectedPatient.gender,
        patientAge: selectedPatient.patientAge,
        doctorName: selectedPatient.doctorName || 'General Staff',
        billType,
        items: selectedItems,
        gstPercentage: gstEnabled ? gstPercentage : 0,
        discountPercentage: 0,
        discountReason: 'Discount Requested',
        remarks: remarks,
        status: 'Draft',
        discountRequestStatus: 'Pending',
        paymentMode: paymentMode || 'Cash',
        transactionRef: transactionRef,
        mixedPayments: paymentMode === 'Mixed Payment' ? [
          { method: 'Cash', amount: parseFloat(cashSplit || 0) },
          { method: 'UPI', amount: parseFloat(upiSplit || 0) },
          { method: 'Card', amount: parseFloat(cardSplit || 0) }
        ] : [],
        advanceAdjusted: parseFloat(advanceToAdjust || 0),
        amountPaid: 0,
        dueAmount: grandTotal,
        paymentStatus: 'Unpaid'
      };

      await client.post('/billing', payload);
      toast.success('Discount request submitted to Admin successfully');
      handleBackToList();
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.message || 'Failed to submit discount request');
    } finally {
      setSaving(false);
    }
  };

  // Advance Payments drawers
  const handleOpenAdvanceDrawer = (patient) => {
    setSelectedAdvancePatient(patient);
    setAdvanceAmountInput('');
    setAdvanceRemarksInput('');
    setAdvanceModeInput('Cash');
    setShowAdvanceModal(true);
  };

  const handleSaveAdvancePayment = async () => {
    if (!advanceAmountInput || parseFloat(advanceAmountInput) <= 0) {
      toast.error('Please enter a valid advance amount');
      return;
    }
    setSavingAdvance(true);
    try {
      const now = new Date();
      const localDate = now.toLocaleDateString('sv-SE'); // returns 'YYYY-MM-DD'
      const localTime = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });

      const { data } = await client.post('/billing/advance', {
        patientId: selectedAdvancePatient._id,
        uhid: selectedAdvancePatient.uhid,
        amount: parseFloat(advanceAmountInput),
        paymentMode: advanceModeInput,
        remarks: advanceRemarksInput,
        date: localDate,
        time: localTime
      });
      toast.success('Advance payment recorded successfully');
      setShowAdvanceModal(false);
      loadEligiblePatients(searchQuery);
      if (selectedPatient && (selectedPatient._id === selectedAdvancePatient._id || selectedPatient.uhid === selectedAdvancePatient.uhid)) {
        loadPatientUnbilledItems(selectedPatient);
      }

      // Automatically display Advance Receipt with letterhead
      if (data?.advance) {
        setAdvanceReceiptData({
          advance: data.advance,
          patient: selectedAdvancePatient
        });
        setShowAdvanceReceiptModal(true);
      }
    } catch (err) {
      toast.error('Failed to record advance');
    } finally {
      setSavingAdvance(false);
    }
  };

  const handleOpenLatestAdvanceReceipt = async (patient) => {
    if (!patient?.uhid) return;
    try {
      const { data } = await client.get(`/billing/advance/${patient.uhid}`);
      if (Array.isArray(data) && data.length > 0) {
        setAdvanceReceiptData({
          advance: data[0],
          patient: patient
        });
        setShowAdvanceReceiptModal(true);
      } else {
        toast.error('No advance payment record found for this patient');
      }
    } catch (err) {
      toast.error('Failed to load advance receipts');
    }
  };

  const handlePrintOverviewDraft = async () => {
    if (!selectedPatient) return;
    if (selectedItems.length === 0) {
      toast.error('Please select at least one charge item to show in overview');
      return;
    }

    try {
      // Fetch all advances to get complete payment history
      const { data } = await client.get(`/billing/advance/${selectedPatient.uhid}`);
      setAllPatientAdvances(data || []);
    } catch (err) {
      console.error('Failed to load complete advance history', err);
      setAllPatientAdvances([]);
    }

    const tempBill = {
      billNo: 'DRAFT-OVERVIEW',
      invoiceNo: 'DRAFT-OVERVIEW',
      patientName: selectedPatient.patientName,
      uhid: selectedPatient.uhid,
      patientMobile: selectedPatient.mobile,
      patientGender: selectedPatient.gender,
      patientAge: selectedPatient.patientAge,
      doctorName: selectedPatient.doctorName || 'General Staff',
      createdAt: new Date(),
      items: selectedItems,
      subtotal: subtotal,
      gstPercentage: gstEnabled ? gstPercentage : 0,
      gstAmount: gstAmount,
      discountPercentage: discountPercentage,
      discountAmount: discountAmount,
      grandTotal: grandTotal,
      advanceAdjusted: parseFloat(advanceToAdjust || 0),
      amountPaid: 0,
      dueAmount: netPayable,
      paymentMode: paymentMode || 'N/A',
      transactionRef: transactionRef,
      remarks: remarks,
      status: 'Draft Overview',
      createdBy: { username: user?.username || 'Billing Staff' }
    };

    setPrintBillObj(tempBill);
    setPrintLayoutTab('summary');
    setShowPrintModal(true);
  };

  const handlePrintLedgerDirectly = async (patient) => {
    setLoadingList(true);
    try {
      const { data } = await client.get(`/billing/generate/${patient.uhid}?billType=All`);
      const selectedItems = data.items || [];
      const subtotal = selectedItems.reduce((sum, i) => sum + i.total, 0);

      // Automated/Dynamic Discount Calculation
      let discountPercentage = 0;
      if (data.settings?.discountEnabled && data.patient && subtotal > 0) {
        discountPercentage = parseFloat((data.patient.discountPercentage || 0).toFixed(2));
      }
      const discountAmount = subtotal * (discountPercentage / 100);
      const grandTotal = subtotal - discountAmount;
      const totalAdvanceAvailable = data.totalAdvance || 0;
      const advanceAdjusted = Math.min(totalAdvanceAvailable, grandTotal);

      // Fetch all advances to get complete payment history
      const advRes = await client.get(`/billing/advance/${patient.uhid}`);
      setAllPatientAdvances(advRes.data || []);

      const tempBill = {
        billNo: 'LEDGER-SUMMARY',
        invoiceNo: 'LEDGER-SUMMARY',
        patientName: data.patient.patientName,
        uhid: data.patient.uhid,
        patientMobile: data.patient.mobile,
        patientGender: data.patient.gender,
        patientAge: data.patient.patientAge,
        doctorName: data.patient.doctorName || 'General Staff',
        createdAt: new Date(),
        items: selectedItems,
        subtotal: subtotal,
        gstPercentage: 0,
        gstAmount: 0,
        discountPercentage: discountPercentage,
        discountAmount: discountAmount,
        grandTotal: grandTotal,
        advanceAdjusted: advanceAdjusted,
        amountPaid: 0,
        dueAmount: Math.max(0, grandTotal - advanceAdjusted),
        paymentMode: 'N/A',
        transactionRef: '',
        remarks: 'Direct ledger print from billing desk',
        status: 'Ledger Summary',
        createdBy: { username: user?.username || 'Billing Staff' }
      };

      setPrintBillObj(tempBill);
      setPrintLayoutTab('summary');
      setShowPrintModal(true);
    } catch (err) {
      toast.error('Failed to compile patient ledger');
      console.error(err);
    } finally {
      setLoadingList(false);
    }
  };

  const handleBackToList = () => {
    const wasEditing = Boolean(editingInvoiceId);
    setView('list');
    setSelectedPatient(null);
    setItems([]);
    setSelectedItemIndexes([]);
    setPastBills([]);
    setCurrentBill(null);
    setPatientPreAuthList([]);
    setPatientInsuranceList([]);
    setSelectedPreAuthId('');
    setTpaNonPayable('0');
    setTpaCopay('0');
    setTpaDeductible('0');
    setIsCashlessSplitActive(false);
    setEditingInvoiceId(null);
    setEditingInvoiceObj(null);
    if (wasEditing) {
      setActiveTab('registry');
    }
  };

  // ===================== RENDER VIEWS =====================

  const handleHeaderRefresh = useCallback(() => {
    if (activeTab === 'dashboard') {
      loadDashboardStats(dashStartDate, dashEndDate);
    } else if (activeTab === 'registry') {
      loadInvoicesRegistry();
    } else if (activeTab === 'due-recovery') {
      loadDuesList();
    } else {
      loadEligiblePatients();
    }
  }, [activeTab, dashStartDate, dashEndDate, loadInvoicesRegistry, loadEligiblePatients]);

  useHeader({ onRefresh: handleHeaderRefresh });

  return (
    <div className="space-y-6">


      {/* ===================== VIEW 1: BILLING WORKSPACE ===================== */}
      {activeTab === 'billing' && (
        <>
          {view === 'list' ? (
            <div className="space-y-6">
              {/* Patient Selection Desk */}
              <div className="card p-5 bg-gradient-to-br from-orange-50/20 to-white space-y-3">
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                    <input
                      type="text"
                      className="input pl-10 py-3"
                      placeholder="Search patient by UHID, Name, or Mobile number to generate bill..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                    {searchQuery && (
                      <button onClick={() => setSearchQuery('')} className="absolute right-3 top-3 p-1 text-gray-400 hover:text-gray-600">
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <button onClick={() => loadEligiblePatients(searchQuery)} disabled={loadingList} className="btn px-6 py-3">
                    {loadingList ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} Search
                  </button>
                </div>

                {!isSameDayCare && (() => {
                  const todayStr = new Date().toLocaleDateString('sv-SE');
                  const isTodayActive = deskFromDate === todayStr && deskToDate === todayStr;
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-orange-100/70">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 pr-2 border-r border-orange-100">
                          <span className="text-[11px] font-extrabold text-gray-500 uppercase tracking-wider mr-0.5">Date:</span>
                          <button
                            type="button"
                            onClick={() => {
                              if (isTodayActive) {
                                setDeskFromDate('');
                                setDeskToDate('');
                              } else {
                                setDeskFromDate(todayStr);
                                setDeskToDate(todayStr);
                              }
                            }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer border ${
                              isTodayActive
                                ? 'bg-orange-600 text-white border-orange-600 shadow-xs'
                                : 'bg-white text-gray-700 border-orange-200/80 hover:bg-orange-50 hover:text-orange-700'
                            }`}
                          >
                            Today
                          </button>
                          <div className="flex items-center gap-1 text-xs font-bold text-gray-600">
                            <span>From:</span>
                            <input
                              type="date"
                              value={deskFromDate}
                              onChange={(e) => setDeskFromDate(e.target.value)}
                              className="input py-1 px-2 text-xs w-auto bg-white"
                            />
                          </div>
                          <div className="flex items-center gap-1 text-xs font-bold text-gray-600">
                            <span>To:</span>
                            <input
                              type="date"
                              value={deskToDate}
                              onChange={(e) => setDeskToDate(e.target.value)}
                              className="input py-1 px-2 text-xs w-auto bg-white"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-extrabold text-gray-500 uppercase tracking-wider mr-0.5">Filter:</span>
                          {['All', 'OPD', 'IPD', 'OT', 'Lab', 'Medicine', 'Procedure'].map((cat) => {
                            const count = cat === 'All'
                              ? (deskModuleFilter === 'All' ? deskTotalRecords : eligiblePatients.length)
                              : eligiblePatients.filter(p => (p.categories || []).includes(cat)).length;
                            const isActive = deskModuleFilter === cat;
                            return (
                              <button
                                key={cat}
                                type="button"
                                onClick={() => setDeskModuleFilter(cat)}
                                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center gap-1.5 border ${
                                  isActive
                                    ? 'bg-orange-600 text-white border-orange-600 shadow-xs'
                                    : 'bg-white text-gray-700 border-orange-200/80 hover:bg-orange-50 hover:text-orange-700'
                                }`}
                              >
                                <span>{cat}</span>
                                {(cat === 'All' || isActive || count > 0) && (
                                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                                    isActive ? 'bg-white/25 text-white' : 'bg-orange-100 text-orange-800'
                                  }`}>
                                    {count}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {(deskModuleFilter !== 'All' || searchQuery || deskFromDate || deskToDate) && (
                        <button
                          type="button"
                          onClick={() => {
                            setDeskModuleFilter('All');
                            setSearchQuery('');
                            setDeskFromDate('');
                            setDeskToDate('');
                          }}
                          className="text-xs font-bold text-orange-700 hover:text-orange-900 bg-orange-50 hover:bg-orange-100 px-2.5 py-1 rounded-lg border border-orange-200 flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <X className="h-3.5 w-3.5" /> Clear Filters
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>

              {loadingList ? (
                <div className="card p-4">
                  <SkeletonTable rows={4} columns={4} className="w-full" />
                </div>
              ) : eligiblePatients.length === 0 ? (
                <div className="card p-16 text-center space-y-4">
                  <Coins className="h-16 w-16 mx-auto text-orange-200" />
                  <div>
                    <h3 className="font-extrabold text-gray-900 text-lg">No Pending Patients Found</h3>
                    <p className="text-sm text-gray-400 max-w-md mx-auto mt-1">
                      Search above for any patient. Patients will list here automatically when they have billable services (OPD, IPD Bed Assignment, OT records, Lab test charges, or Pharmacy bills).
                    </p>
                  </div>
                </div>
              ) : (
                <div className="card overflow-hidden">
                  <div className="p-4 border-b border-orange-100 bg-orange-50/20 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-extrabold text-gray-900 text-sm flex items-center gap-2">
                      <User className="h-5 w-5 text-orange-500" />
                      <span>Patients with Pending Services</span>
                      <span className="px-2 py-0.5 rounded-full bg-orange-100 text-orange-800 text-xs font-black">
                        {eligiblePatients.length}{deskTotalRecords > eligiblePatients.length ? ` / ${deskTotalRecords}` : ''}
                      </span>
                    </h3>
                    {deskModuleFilter !== 'All' && (
                      <span className="text-xs font-bold text-orange-700 bg-orange-50 border border-orange-200 px-2.5 py-1 rounded-lg">
                        Filtered by: {deskModuleFilter}
                      </span>
                    )}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="bg-gray-50/80 text-xs font-bold uppercase text-gray-500 border-b border-orange-100">
                          <th className="p-4 pl-6 w-12">#</th>
                          <th className="p-4">Patient Details</th>
                          <th className="p-4">UHID</th>
                          <th className="p-4">Contact</th>
                          <th className="p-4">Pending Modules</th>
                          <th className="p-4 text-right">Total Hospital Bill</th>
                          <th className="p-4 pr-6 text-center">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-orange-50/60">
                        {eligiblePatients.map((p, idx) => (
                          <tr
                            key={p._id}
                            onClick={() => handleCreateBill(p)}
                            className="hover:bg-orange-50/20 transition-colors cursor-pointer"
                            title="Click to open billing details for this patient"
                          >
                            <td className="p-4 pl-6 font-mono font-bold text-xs text-gray-500">
                              {(deskPage - 1) * deskPageSize + idx + 1}
                            </td>
                            <td className="p-4">
                              <div>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleCreateBill(p);
                                  }}
                                  className="font-extrabold text-gray-900 hover:text-orange-600 hover:underline text-left cursor-pointer transition-colors"
                                  title="Open Invoice Builder for this patient"
                                >
                                  {p.patientName}
                                </button>
                                <div className="text-[10px] text-gray-400 mt-0.5">{p.gender} • {p.patientAge ? `${p.patientAge} years` : 'Age N/A'}</div>
                              </div>
                            </td>
                            <td className="p-4 space-y-1">
                              <span className="font-mono font-bold text-orange-700 text-xs block">{formatUhid(p.uhid)}</span>
                              <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                {p.ipdNumber && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 text-[9px] font-mono font-extrabold bg-purple-50 text-purple-700 rounded border border-purple-200/60" title="IPD Admission Number">
                                    IPD: {p.ipdNumber}
                                  </span>
                                )}
                                {p.pidNumber && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 text-[9px] font-mono font-extrabold bg-blue-50 text-blue-700 rounded border border-blue-200/60" title="Patient Registration ID">
                                    PID: {p.pidNumber}
                                  </span>
                                )}
                                {p.otNumber && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 text-[9px] font-mono font-extrabold bg-emerald-50 text-emerald-700 rounded border border-emerald-200/60" title="Operation Theatre ID">
                                    OT: {p.otNumber}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="p-4 text-xs text-gray-600">{p.mobile}</td>
                            <td className="p-4">
                              <div className="flex flex-wrap gap-1">
                                {(p.categories || []).map(cat => (
                                  <span key={cat} className={`inline-flex items-center gap-0.5 rounded px-2 py-0.5 text-[9px] font-black uppercase ${CATEGORY_COLORS[cat] || 'bg-gray-100'}`}>
                                    {cat}
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td className="p-4 text-right">
                              <span className="font-black text-gray-900">₹{(p.totalHospitalBill ?? p.totalPendingAmount ?? 0).toFixed(2)}</span>
                            </td>
                            <td className="p-4 pr-6 text-center relative action-menu-container" onClick={(e) => e.stopPropagation()}>
                              <div className="relative inline-block">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (activePatientMenuId === p._id) {
                                      setActivePatientMenuId(null);
                                      return;
                                    }
                                    const rect = e.currentTarget.getBoundingClientRect();
                                    const menuHeight = 190;
                                    const spaceBelow = window.innerHeight - rect.bottom;
                                    const openUpwards = spaceBelow < menuHeight && rect.top > spaceBelow;
                                    setPatientMenuPos({
                                      top: openUpwards ? null : rect.bottom + 6,
                                      bottom: openUpwards ? window.innerHeight - rect.top + 6 : null,
                                      right: Math.max(12, window.innerWidth - rect.right)
                                    });
                                    setActivePatientMenuId(p._id);
                                  }}
                                  className="p-1.5 hover:bg-orange-100/70 text-gray-700 hover:text-orange-700 rounded-lg transition-colors border border-orange-200/80 bg-white shadow-2xs inline-flex items-center justify-center cursor-pointer"
                                  title="Actions"
                                >
                                  <MoreVertical className="h-4 w-4" />
                                </button>

                                {activePatientMenuId === p._id && (
                                  <div
                                    style={{
                                      top: patientMenuPos.top !== null ? `${patientMenuPos.top}px` : 'auto',
                                      bottom: patientMenuPos.bottom !== null ? `${patientMenuPos.bottom}px` : 'auto',
                                      right: `${patientMenuPos.right}px`
                                    }}
                                    className="fixed z-[9999] w-44 max-h-[80vh] overflow-y-auto bg-white rounded-xl shadow-2xl border border-orange-100 py-1 space-y-0.5 animate-in fade-in zoom-in-95 duration-100 text-left"
                                  >
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setActivePatientMenuId(null);
                                        handleCreateBill(p);
                                      }}
                                      className="w-full px-3 py-2 text-xs font-bold text-gray-800 hover:bg-orange-50 hover:text-orange-600 flex items-center gap-2 text-left transition-colors cursor-pointer"
                                    >
                                      <FileText className="h-4 w-4 text-orange-600" /> Billing
                                    </button>

                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setActivePatientMenuId(null);
                                        handleOpenAdvanceDrawer(p);
                                      }}
                                      className="w-full px-3 py-2 text-xs font-bold text-gray-800 hover:bg-emerald-50 hover:text-emerald-700 flex items-center gap-2 text-left transition-colors cursor-pointer"
                                    >
                                      <Coins className="h-4 w-4 text-emerald-600" /> Record Advance
                                    </button>

                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setActivePatientMenuId(null);
                                        handleOpenLatestAdvanceReceipt(p);
                                      }}
                                      className="w-full px-3 py-2 text-xs font-bold text-gray-800 hover:bg-amber-50 hover:text-amber-700 flex items-center gap-2 text-left transition-colors cursor-pointer"
                                    >
                                      <Receipt className="h-4 w-4 text-amber-600" /> Advance Receipt
                                    </button>

                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setActivePatientMenuId(null);
                                        handlePrintLedgerDirectly(p);
                                      }}
                                      className="w-full px-3 py-2 text-xs font-bold text-gray-800 hover:bg-blue-50 hover:text-blue-700 flex items-center gap-2 text-left transition-colors cursor-pointer"
                                    >
                                      <Printer className="h-4 w-4 text-blue-600" /> Print Ledger
                                    </button>
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <PaginationFooter
                    currentPage={deskPage}
                    pageSize={deskPageSize}
                    totalRecords={deskTotalRecords}
                    totalPages={deskTotalPages}
                    onPageChange={(p) => setDeskPage(p)}
                    onPageSizeChange={(s) => {
                      setDeskPageSize(s);
                      setDeskPage(1);
                    }}
                    loading={loadingList}
                    itemLabel="patients"
                  />
                </div>
              )}
            </div>
          ) : (
            // ===================== GENERATE BILL SCREEN =====================
            <div className="space-y-6 animate-fadeIn">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleBackToList}
                  className="p-2 bg-red-600 hover:bg-red-700 text-white rounded-xl transition-all shadow-xs flex items-center justify-center cursor-pointer"
                  title="Close Invoice Builder"
                >
                  <X className="h-5 w-5" />
                </button>
                <div>
                  <h2 className="text-xl font-black text-gray-900 tracking-tight">
                    {editingInvoiceId
                      ? `Edit Invoice — ${editingInvoiceObj?.invoiceNo || editingInvoiceObj?.billNo || ''}`
                      : 'Invoice Builder'}
                  </h2>
                  <p className="text-xs text-gray-500">
                    {editingInvoiceId
                      ? 'Add, remove, or modify items, discounts, GST, and payment details for this invoice'
                      : 'Configure parameters, select unbilled items, and apply ledger advance'}
                  </p>
                </div>
              </div>

              {/* Patient Card & IPD Bed Assignment info Banner */}
              {selectedPatient && (
                <div className="bg-white p-5 rounded-2xl border border-orange-200/70 shadow-xs flex flex-col xl:flex-row items-start xl:items-center justify-between gap-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 flex-1 items-center">
                    {/* Patient Demographics with Avatar */}
                    <div className="md:border-r md:border-orange-100 md:pr-6 flex items-start gap-3.5">
                      <div className="w-12 h-12 rounded-full bg-orange-100/70 border border-orange-200/60 flex items-center justify-center shrink-0 mt-0.5">
                        <User className="h-6 w-6 text-orange-600" />
                      </div>
                      <div className="space-y-0.5">
                        <span className="text-[10px] text-gray-400 font-extrabold uppercase tracking-wider block">PATIENT DEMOGRAPHICS</span>
                        <h3 className="text-xl font-black text-gray-900 tracking-tight">{selectedPatient.patientName}</h3>
                        <div className="text-xs text-gray-600 font-semibold flex flex-wrap items-center gap-1.5 pt-0.5">
                          <span className="font-mono font-black text-orange-600">{formatUhid(selectedPatient.uhid)}</span>
                          <span>• {selectedPatient.gender}</span>
                          <span>• {selectedPatient.patientAge ? `${selectedPatient.patientAge} Yrs` : ''}</span>
                          <span>• {selectedPatient.mobile}</span>
                        </div>
                        {selectedPatient.address && (
                          <p className="text-[11px] text-gray-500 flex items-center gap-1 pt-0.5">
                            <MapPin className="h-3 w-3 text-gray-400 shrink-0" /> Address: {selectedPatient.address}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Billing Context */}
                    <div className="md:border-r md:border-orange-100 md:pr-6 space-y-2">
                      <span className="text-[10px] text-gray-400 font-extrabold uppercase tracking-wider block">BILLING CONTEXT</span>
                      <div className="text-xs space-y-2">
                        <div className="flex items-start gap-2 text-gray-700">
                          <UserCheck className="h-4 w-4 text-gray-400 shrink-0 mt-0.5" />
                          <div>
                            <span className="text-gray-400 block text-[11px]">Attending Doctor:</span>
                            <span className="font-extrabold text-gray-900">{selectedPatient.doctorName || '-'}</span>
                          </div>
                        </div>
                        <div className="flex items-start gap-2 text-gray-700">
                          <Calendar className="h-4 w-4 text-gray-400 shrink-0 mt-0.5" />
                          <div>
                            <span className="text-gray-400 block text-[11px]">Reg. Date:</span>
                            <span className="font-extrabold text-gray-900">{selectedPatient.registrationDate || '-'}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* IPD Bed Assignment Details */}
                    <div className="space-y-2">
                      <span className="text-[10px] text-gray-400 font-extrabold uppercase tracking-wider block">IPD BED ASSIGNMENT DETAILS</span>
                      <div className="flex items-start gap-2.5 text-xs text-gray-600">
                        <BedDouble className="h-5 w-5 text-gray-400 shrink-0 mt-0.5" />
                        {selectedPatient.admissionDetails ? (
                          <div className="space-y-0.5 font-bold">
                            <p className="text-orange-700">IPD ID: {selectedPatient.admissionDetails.ipdNumber}</p>
                            <p className="text-gray-800">Bed: {selectedPatient.admissionDetails.bedNumber} ({selectedPatient.admissionDetails.roomType})</p>
                            <p className="text-gray-500 font-normal text-[11px]">Admitted: {new Date(selectedPatient.admissionDetails.admissionDate).toLocaleDateString('en-IN')}</p>
                          </div>
                        ) : (
                          <div className="pt-0.5">
                            <p className="text-gray-500 font-medium">No active admission</p>
                            <p className="text-gray-500 font-medium">(OPD patient)</p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Top Action Buttons */}
                  <div className="shrink-0 xl:pl-6 xl:border-l xl:border-orange-100 flex flex-col gap-2.5 w-full xl:w-56">
                    <button
                      type="button"
                      onClick={() => setShowPaymentModal(true)}
                      className="w-full bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-xs py-2.5 px-4 rounded-xl shadow-xs hover:shadow-md transition-all duration-200 cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
                      title={editingInvoiceId ? 'Review & update this invoice' : 'Open Final Payment Collection & Ledger popup'}
                    >
                      <FileText className="h-4 w-4" /> {editingInvoiceId ? 'Update Invoice' : 'Generate Invoice'}
                    </button>
                    
                    <button
                      type="button"
                      onClick={() => handleOpenAdvanceDrawer(selectedPatient)}
                      className="w-full bg-orange-50/80 hover:bg-orange-500 text-orange-600 hover:text-white border border-orange-200/80 hover:border-orange-500 font-extrabold text-xs py-2.5 px-4 rounded-xl shadow-xs hover:shadow-md transition-all duration-200 cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
                      title="Record advance payment for this patient"
                    >
                      <CreditCard className="h-4 w-4" /> + Add Advance Payment
                    </button>

                    <button
                      type="button"
                      onClick={() => (selectedItems.length > 0 ? handlePrintOverviewDraft() : handlePrintLedgerDirectly(selectedPatient))}
                      className="w-full bg-slate-50/90 hover:bg-slate-700 text-slate-700 hover:text-white border border-slate-200 hover:border-slate-700 font-extrabold text-xs py-2.5 px-4 rounded-xl shadow-xs hover:shadow-md transition-all duration-200 cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
                      title="Print complete billing & advance ledger for this patient"
                    >
                      <Printer className="h-4 w-4" /> Print Ledger
                    </button>
                  </div>
                </div>
              )}

              {/* Active IPD / Same Day Care Non-Discharged Alert Banner */}
              {selectedPatient?.dischargeBlocked && (
                <div className="p-4 bg-gradient-to-r from-red-50 via-amber-50 to-orange-50 border-2 border-red-300 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-red-100 text-red-700 rounded-xl shrink-0">
                      <Ban className="h-6 w-6 text-red-600 animate-pulse" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black uppercase text-red-700 tracking-wider">Final Bill Locked</span>
                        <span className="px-2 py-0.5 rounded-md bg-red-600 text-white font-black text-[10px]">
                          Patient Not Discharged
                        </span>
                      </div>
                      <p className="text-xs font-extrabold text-gray-900 mt-0.5">
                        {selectedPatient.dischargeBlockReason}
                      </p>
                      <p className="text-[11px] text-gray-600 mt-0.5">
                        You can prepare draft charges, but invoice finalization is locked until the patient is officially discharged.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {loading ? (
                <div className="card p-4">
                  <SkeletonTable rows={5} columns={7} className="w-full" />
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
                  
                  {/* Items Table Checkbox Selector (Col-span 2) */}
                  <div className="lg:col-span-2 space-y-4">
                    {/* Bill Category Tabs */}
                    <div className="card p-2 flex gap-1.5 overflow-x-auto bg-gray-50/50">
                      {BILL_TYPES.map(bt => (
                        <button
                          key={bt.id}
                          onClick={() => handleBillTypeChange(bt.id)}
                          className={`flex items-center gap-1 text-xs font-bold py-2 px-3 rounded-lg transition-all shrink-0 ${
                            billType === bt.id ? 'bg-white text-orange-700 shadow-sm border border-orange-200' : 'text-gray-500 hover:text-gray-800'
                          }`}
                        >
                          <bt.icon className="h-3.5 w-3.5" /> {bt.label}
                        </button>
                      ))}
                    </div>

                    <div className="card overflow-hidden">
                      <div className="p-3 sm:p-4 border-b border-orange-100 bg-orange-50/20 flex flex-wrap items-center justify-between gap-2.5">
                        <h4 className="font-extrabold text-gray-900 text-sm flex items-center gap-2">
                          <Receipt className="h-4.5 w-4.5 text-orange-500" /> Select Charges to Invoice ({selectedItemIndexes.length} selected)
                        </h4>
                        <div className="flex items-center gap-2 flex-wrap">
                          {billType === 'Pharmacy' && items.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const anyUnchecked = items.some(i => i.addGst === false);
                                items.forEach((_, idx) => handleToggleItemGst(idx, anyUnchecked));
                              }}
                              className="text-[11px] font-bold text-orange-700 bg-white hover:bg-orange-50 border border-orange-200 px-2.5 py-1.5 rounded-lg shadow-xs transition-colors flex items-center gap-1 cursor-pointer"
                            >
                              {items.some(i => i.addGst === false) ? 'Set All to Inc GST' : 'Set All to Ex GST'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setCustomDate(getLocalDateStr());
                              setCustomTime(getLocalTimeStr());
                              setShowCustomChargeModal(true);
                            }}
                            className="bg-orange-50 hover:bg-orange-500 text-orange-700 hover:text-white border border-orange-200 hover:border-orange-500 font-extrabold text-xs py-1.5 px-3 rounded-lg shadow-xs hover:shadow-sm transition-all duration-150 cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                            title="Add extra item or category to invoice"
                          >
                            <Plus className="h-3.5 w-3.5" /> + Add Extra Item
                          </button>
                          <button
                            type="button"
                            onClick={handleOpenConsumableModal}
                            className="bg-amber-50 hover:bg-amber-600 text-amber-800 hover:text-white border border-amber-300 hover:border-amber-600 font-extrabold text-xs py-1.5 px-3 rounded-lg shadow-xs hover:shadow-sm transition-all duration-150 cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                            title="Add consumable services (syringes, gloves, kits, post-TPA non-payables)"
                          >
                            <Package className="h-3.5 w-3.5 text-amber-600 hover:text-white transition-colors" /> + Add Consumable Services
                          </button>
                          <button
                            type="button"
                            onClick={handleOpenAmbulanceModal}
                            className="bg-red-50 hover:bg-red-600 text-red-700 hover:text-white border border-red-200 hover:border-red-600 font-extrabold text-xs py-1.5 px-3 rounded-lg shadow-xs hover:shadow-sm transition-all duration-150 cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                            title="Add Ambulance Charges by Destination and KM"
                          >
                            <Truck className="h-3.5 w-3.5" /> + Ambulance Charges
                          </button>
                        </div>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="bg-gray-50 text-gray-500 font-bold border-b border-orange-100">
                              <th className="p-3 pl-4 text-center w-10">
                                <input
                                  type="checkbox"
                                  className="rounded border-orange-200 text-orange-600 focus:ring-orange-500 cursor-pointer"
                                  checked={items.length > 0 && selectedItemIndexes.length > 0 && selectedItemIndexes.length === items.filter(i => !i.paidAtReception && !(i.category === 'OPD' && i.paymentStatus === 'Paid')).length}
                                  onChange={handleSelectAllCheckbox}
                                />
                              </th>
                              <th className="p-3">Category</th>
                              <th className="p-3">Description</th>
                              <th className="p-3 text-right">Price</th>
                              {accessDiscount && <th className="p-3 text-right w-24">Discount (₹)</th>}
                              <th className="p-3 text-right w-36">{billType === 'Pharmacy' ? 'Add GST (CGST+SGST)' : 'GST (%)'}</th>
                              <th className="p-3 text-right">Qty</th>
                              <th className="p-3 text-right">Total</th>
                              <th className="p-3 text-center w-14 pr-4">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-orange-50/60">
                            {items.length === 0 ? (
                              <tr>
                                <td colSpan={accessDiscount ? 9 : 8} className="p-12 text-center text-gray-400 font-bold">
                                  No pending unbilled charges in this module.
                                </td>
                              </tr>
                            ) : (
                              items.map((item, idx) => {
                                const isChecked = selectedItemIndexes.includes(idx);
                                const isPaidAtReception = item.paidAtReception || (item.category === 'OPD' && item.paymentStatus === 'Paid');
                                return (
                                  <tr
                                    key={idx}
                                    className={`hover:bg-orange-50/10 ${isPaidAtReception ? 'bg-emerald-50/30' : (isChecked ? 'bg-orange-50/20' : '')}`}
                                    onClick={() => !isPaidAtReception && handleToggleItemCheckbox(idx)}
                                  >
                                    <td className="p-3 text-center" onClick={(e) => e.stopPropagation()}>
                                      <input
                                        type="checkbox"
                                        className="rounded border-orange-200 text-orange-600 focus:ring-orange-500 disabled:opacity-30 cursor-pointer"
                                        checked={isChecked}
                                        disabled={isPaidAtReception}
                                        onChange={() => !isPaidAtReception && handleToggleItemCheckbox(idx)}
                                      />
                                    </td>
                                    <td className="p-3 font-mono">
                                      <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${CATEGORY_COLORS[item.category] || 'bg-gray-100 text-gray-800'}`}>
                                        {item.category}
                                      </span>
                                    </td>
                                    <td className="p-3 font-bold text-gray-800 max-w-[320px]">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span>{item.description}</span>
                                        {item.category === 'OPD' && (
                                          isPaidAtReception ? (
                                            <span className="text-[9px] font-black text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-200">
                                              Paid at Reception ({item.paymentMode || 'Cash'})
                                            </span>
                                          ) : (
                                            <span className="text-[9px] font-black text-rose-700 bg-rose-100 px-2 py-0.5 rounded-full border border-rose-200">
                                              Unpaid (Pending)
                                            </span>
                                          )
                                        )}
                                      </div>
                                      {(item.date || item.time) && (
                                        <div className="text-[10px] text-gray-400 font-medium mt-0.5">
                                          {formatItemDisplayDate(item.date)}{item.time ? ` • ${item.time}` : ''}
                                        </div>
                                      )}
                                    </td>
                                    <td className="p-3 text-right" onClick={(e) => e.stopPropagation()}>
                                      {isPaidAtReception ? (
                                        <span className="font-semibold text-gray-600">₹{(item.price || 0).toFixed(2)}</span>
                                      ) : (
                                        <div className="relative inline-block w-24">
                                          <span className="absolute left-1.5 top-1.5 text-gray-400 font-bold text-[10px] pointer-events-none">₹</span>
                                          <input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            className="input text-xs py-0.5 pl-4 pr-1 font-mono font-bold w-full text-right bg-white border border-orange-200 rounded-lg focus:ring-1 focus:ring-orange-500 shadow-2xs"
                                            value={item.price !== undefined && item.price !== null ? item.price : ''}
                                            placeholder="0.00"
                                            title="Edit price for this item"
                                            onChange={(e) => {
                                              const newPrice = Math.max(0, parseFloat(e.target.value) || 0);
                                              setItems(prev => prev.map((itemVal, valIdx) => {
                                                if (valIdx === idx) {
                                                  const qty = itemVal.quantity || 1;
                                                  const grossAmt = newPrice * qty;
                                                  const discountVal = Math.min(grossAmt, itemVal.discountAmount || 0);
                                                  const baseAmt = Math.max(0, grossAmt - discountVal);
                                                  const gstPct = itemVal.category === 'BedCharge'
                                                    ? (newPrice > 4999 ? 5 : 0)
                                                    : (itemVal.gstPercentage || 0);
                                                  const addGst = itemVal.category === 'BedCharge' ? gstPct > 0 : itemVal.addGst;
                                                  const gstAmt = addGst !== false && gstPct > 0 ? baseAmt * (gstPct / 100) : 0;
                                                  return {
                                                    ...itemVal,
                                                    addGst,
                                                    price: newPrice,
                                                    mrpIncGst: newPrice,
                                                    mrpExGst: newPrice,
                                                    discountAmount: discountVal,
                                                    gstPercentage: gstPct,
                                                    gstAmount: Number(gstAmt.toFixed(2)),
                                                    total: Number((baseAmt + gstAmt).toFixed(2))
                                                  };
                                                }
                                                return itemVal;
                                              }));
                                            }}
                                          />
                                        </div>
                                      )}
                                    </td>
                                    {accessDiscount && (
                                      <td className="p-3 text-right" onClick={(e) => e.stopPropagation()}>
                                        <div className="relative inline-block w-20">
                                          <span className="absolute left-1.5 top-1.5 text-gray-400 font-bold text-[10px]">₹</span>
                                          <input
                                            type="number"
                                            min="0"
                                            max={(item.price || 0) * (item.quantity || 1)}
                                            className="input text-xs py-0.5 pl-4 pr-1 font-mono font-bold w-full text-right bg-white border border-orange-200 rounded-lg focus:ring-1 focus:ring-orange-500"
                                            value={item.discountAmount !== undefined && item.discountAmount !== null ? item.discountAmount : ''}
                                            placeholder="0.00"
                                            onChange={(e) => {
                                              const rawVal = parseFloat(e.target.value) || 0;
                                              setItems(prev => prev.map((itemVal, valIdx) => {
                                                if (valIdx === idx) {
                                                  const qty = itemVal.quantity || 1;
                                                  const grossAmt = (itemVal.price || 0) * qty;
                                                  const discountVal = Math.min(grossAmt, Math.max(0, rawVal));
                                                  const baseAmt = Math.max(0, grossAmt - discountVal);
                                                  const gstPct = itemVal.gstPercentage || 0;
                                                  const gstAmt = itemVal.addGst !== false && gstPct > 0 ? baseAmt * (gstPct / 100) : 0;
                                                  return {
                                                    ...itemVal,
                                                    discountAmount: discountVal,
                                                    gstAmount: Number(gstAmt.toFixed(2)),
                                                    total: Number((baseAmt + gstAmt).toFixed(2))
                                                  };
                                                }
                                                return itemVal;
                                              }));
                                            }}
                                          />
                                        </div>
                                      </td>
                                    )}
                                    <td className="p-3 text-right" onClick={(e) => e.stopPropagation()}>
                                      {billType === 'Pharmacy' || item.category === 'Medicine' ? (
                                        <label className="inline-flex items-center gap-1.5 cursor-pointer select-none bg-orange-50/50 px-2 py-1 rounded-lg border border-orange-200">
                                          <input
                                            type="checkbox"
                                            className="rounded border-orange-300 text-orange-600 focus:ring-orange-500 h-3.5 w-3.5 cursor-pointer"
                                            checked={item.addGst !== false}
                                            onChange={(e) => handleToggleItemGst(idx, e.target.checked)}
                                          />
                                          <span className="text-[11px] font-bold text-gray-800">
                                            {item.addGst !== false
                                              ? `Price (Inc GST)`
                                              : `Price (Ex GST)`}
                                          </span>
                                        </label>
                                      ) : (
                                        <div className="relative inline-block w-20">
                                          <input
                                            type="number"
                                            min="0"
                                            max="100"
                                            placeholder="0"
                                            className="input text-xs py-0.5 pr-4 font-mono font-bold w-full text-right bg-white border border-orange-200 rounded-lg focus:ring-1 focus:ring-orange-500"
                                            value={item.gstPercentage || ''}
                                            onChange={(e) => {
                                              const gstVal = Math.min(100, Math.max(0, parseFloat(e.target.value) || 0));
                                              setItems(prev => prev.map((itemVal, valIdx) => {
                                                if (valIdx === idx) {
                                                  const qty = itemVal.quantity || 1;
                                                  const grossAmt = (itemVal.price || 0) * qty;
                                                  const discAmt = Math.min(grossAmt, itemVal.discountAmount || 0);
                                                  const baseAmt = Math.max(0, grossAmt - discAmt);
                                                  const gstAmt = baseAmt * (gstVal / 100);
                                                  return {
                                                    ...itemVal,
                                                    addGst: gstVal > 0,
                                                    gstPercentage: gstVal,
                                                    gstAmount: Number(gstAmt.toFixed(2)),
                                                    total: Number((baseAmt + gstAmt).toFixed(2))
                                                  };
                                                }
                                                return itemVal;
                                              }));
                                            }}
                                          />
                                          <span className="absolute right-1.5 top-1.5 text-gray-400 font-bold text-[10px] pointer-events-none">%</span>
                                        </div>
                                      )}
                                    </td>
                                    <td className="p-3 text-right font-semibold text-gray-600">
                                      {item.quantity}
                                    </td>
                                    <td className="p-3 text-right font-black text-gray-900">
                                      ₹{(item.total || 0).toFixed(2)}
                                    </td>
                                    <td className="p-3 text-center pr-4 relative action-menu-container" onClick={(e) => e.stopPropagation()}>
                                      {!isPaidAtReception && (
                                        <div className="relative inline-block">
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setActiveRowMenuIdx(activeRowMenuIdx === idx ? null : idx);
                                            }}
                                            className="p-1 hover:bg-orange-100/70 text-gray-700 hover:text-orange-700 rounded-lg transition-colors border border-orange-200/80 bg-white shadow-2xs inline-flex items-center justify-center cursor-pointer"
                                            title="More Actions"
                                          >
                                            <MoreVertical className="h-4 w-4" />
                                          </button>

                                          {activeRowMenuIdx === idx && (
                                            <div className={`absolute right-0 ${idx >= items.length - 2 && items.length > 2 ? 'bottom-full mb-1' : 'top-9'} z-50 w-36 bg-white rounded-xl shadow-xl border border-orange-100 py-1 space-y-0.5 animate-in fade-in zoom-in-95 duration-100 text-left`}>
                                              <button
                                                type="button"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  setActiveRowMenuIdx(null);
                                                  handleOpenEditLineItemModal(idx, item);
                                                }}
                                                className="w-full px-3 py-1.5 text-xs font-bold text-gray-700 hover:bg-orange-50 hover:text-orange-600 flex items-center gap-2 text-left transition-colors cursor-pointer"
                                              >
                                                <Pencil className="h-3.5 w-3.5 text-blue-600" /> Edit Item
                                              </button>
                                              <button
                                                type="button"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  setActiveRowMenuIdx(null);
                                                  handleRemoveCustomItem(idx);
                                                }}
                                                className="w-full px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50 flex items-center gap-2 text-left transition-colors cursor-pointer"
                                              >
                                                <Trash2 className="h-3.5 w-3.5 text-red-600" /> Delete
                                              </button>
                                            </div>
                                          )}
                                        </div>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>

                      {/* Bottom Footer Action Bar */}
                      <div className="p-3 sm:p-4 bg-orange-50/20 border-t border-orange-100 flex flex-col sm:flex-row items-center justify-between gap-3">
                        <div className="text-xs text-gray-600 flex items-center gap-2">
                          <span className="font-extrabold text-gray-900">{selectedItemIndexes.length}</span> item(s) selected
                          <span className="text-gray-300">|</span>
                          <span>Subtotal: <strong className="text-gray-900">₹{subtotal.toFixed(2)}</strong></span>
                          {items.some(i => i.isCustom || i.isConsumable) && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                              New charges added
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                          <button
                            type="button"
                            onClick={() => handleSaveBill(false)}
                            disabled={saving || selectedItems.length === 0}
                            className="w-full sm:w-auto bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-extrabold text-xs py-2 px-5 rounded-xl shadow-xs hover:shadow-md transition-all duration-200 cursor-pointer flex items-center justify-center gap-2"
                            title="Save charges to patient's bill draft"
                          >
                            <Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save Charges'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Summary & Payment side desk (Col-span 1) */}
                  <div className="space-y-6">
                    <div className="card p-5 space-y-4">
                      <h4 className="font-extrabold text-gray-900 text-sm border-b border-orange-100 pb-2">Financial Breakdown</h4>
                      <div className="space-y-2 text-xs">
                        <div className="flex justify-between text-gray-500"><span>Gross Subtotal:</span><span className="font-bold text-gray-800">₹{subtotal.toFixed(2)}</span></div>
                        
                        {/* GST Configuration (Toggled by cashier) */}
                        <div className="bg-orange-50/10 p-2.5 rounded-lg border border-orange-100/50 space-y-1.5">
                          <div className="flex justify-between text-gray-500 items-center">
                            <span>GST ({gstPercentage}%):</span>
                            <span className="font-bold text-blue-700">+ ₹{gstAmount.toFixed(2)}</span>
                          </div>
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-2 mt-1">
                              <input
                                type="checkbox"
                                id="apply-gst-toggle"
                                className="rounded border-orange-200 text-orange-600 focus:ring-orange-500 h-4 w-4 cursor-pointer"
                                checked={gstEnabled}
                                onChange={(e) => {
                                  setGstEnabled(e.target.checked);
                                  setGstPercentage(e.target.checked ? 18 : 0);
                                }}
                              />
                              <label htmlFor="apply-gst-toggle" className="text-[11px] font-bold text-gray-700 cursor-pointer">
                                Apply GST on Invoice
                              </label>
                            </div>
                            {gstEnabled && (
                              <div className="flex items-center gap-2 mt-1.5 animate-fadeIn">
                                <span className="text-[10px] text-gray-500 shrink-0">GST Rate:</span>
                                <input
                                  type="number"
                                  min="0"
                                  max="100"
                                  step="0.5"
                                  className="input text-xs py-1 px-1.5 font-mono font-bold w-16 text-blue-700 bg-white"
                                  placeholder="18"
                                  value={gstPercentage}
                                  onChange={(e) => setGstPercentage(Math.min(100, Math.max(0, parseFloat(e.target.value) || 0)))}
                                />
                                <span className="text-[10px] text-gray-500">%</span>
                              </div>
                            )}
                          </div>
                        </div>
                        
                        {/* Discount Manager */}
                        {accessDiscount ? (
                          <div className="space-y-3 bg-orange-50/20 p-2.5 rounded-lg border border-orange-100/50">
                            <div className="flex items-center justify-between text-gray-500">
                              <span>Direct Discount applied:</span>
                              <span className="font-bold text-green-700">- ₹{discountAmount.toFixed(2)}</span>
                            </div>
                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-bold text-gray-700">Discount Percent (%):</span>
                                <input
                                  type="number"
                                  min="0"
                                  max="100"
                                  step="0.1"
                                  className="input text-xs py-1 px-1.5 font-mono font-bold w-24 text-green-700 bg-white border border-orange-200 rounded-lg text-right"
                                  placeholder="0"
                                  value={directDiscountPercent || ''}
                                  onChange={(e) => {
                                    const pct = Math.min(100, Math.max(0, parseFloat(e.target.value) || 0));
                                    setDirectDiscountMode('percent');
                                    setDirectDiscountPercent(pct);
                                    setDirectDiscountAmount(Number(((baseSubtotal * pct) / 100).toFixed(2)));
                                  }}
                                />
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-bold text-gray-700">Discount Amount (₹):</span>
                                <div className="relative w-24">
                                  <span className="absolute left-2 top-1 text-gray-400 text-[10px] font-bold">₹</span>
                                  <input
                                    type="number"
                                    min="0"
                                    max={baseSubtotal}
                                    step="0.01"
                                    className="input text-xs py-1 pl-5 pr-1.5 font-mono font-bold w-full text-green-700 bg-white border border-orange-200 rounded-lg text-right"
                                    placeholder="0.00"
                                    value={directDiscountAmount || ''}
                                    onChange={(e) => {
                                      const amt = Math.min(baseSubtotal, Math.max(0, parseFloat(e.target.value) || 0));
                                      setDirectDiscountMode('amount');
                                      setDirectDiscountAmount(amt);
                                      setDirectDiscountPercent(baseSubtotal > 0 ? Number(((amt / baseSubtotal) * 100).toFixed(2)) : 0);
                                    }}
                                  />
                                </div>
                              </div>
                              <div className="text-[10px] space-y-1 text-gray-500 border-t border-orange-100/50 pt-1">
                                <div className="flex justify-between"><span>Item discounts:</span><span className="font-bold text-gray-700">₹{itemDiscountTotal.toFixed(2)}</span></div>
                                <div className="flex justify-between"><span>{directDiscountMode === 'amount' ? 'Amount discount:' : 'Percent discount:'}</span><span className="font-bold text-gray-700">₹{percentDiscountAmount.toFixed(2)}</span></div>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-3 bg-orange-50/20 p-2.5 rounded-lg border border-orange-100/50">
                            <div className="flex items-center justify-between text-gray-500">
                              <span>Discount (Pending Admin):</span>
                              <span className="font-bold text-gray-600">₹0.00</span>
                            </div>
                            <div className="space-y-2">
                              <div className="flex items-center gap-2 mt-1">
                                <input
                                  type="checkbox"
                                  id="request-discount-toggle"
                                  className="rounded border-orange-200 text-orange-600 focus:ring-orange-500 h-4 w-4 cursor-pointer"
                                  checked={requestAdminDiscount}
                                  onChange={(e) => setRequestAdminDiscount(e.target.checked)}
                                />
                                <label htmlFor="request-discount-toggle" className="text-[11px] font-bold text-gray-700 cursor-pointer">
                                  Request Admin Discount
                                </label>
                              </div>
                              {requestAdminDiscount && (
                                <div className="text-[10px] space-y-1 text-gray-600 leading-normal">
                                  <p className="font-bold text-orange-600">Admin discount will be calculated from the subtotal.</p>
                                  <p>Subtotal: <span className="font-semibold text-gray-900">₹{subtotal.toFixed(2)}</span></p>
                                  <p>{gstEnabled ? `GST (${gstPercentage}%) will be recalculated on the discounted subtotal.` : 'GST is not applied, so discount subtracts directly from the total.'}</p>
                                  <p className="text-orange-600">This invoice will be sent as a draft and finalized once Admin approves the percentage.</p>
                                </div>
                              )}
                            </div>
                          </div>
                        )}

                        {/* 1. Simple Billing Summary */}
                        <div className="border-t border-orange-100 pt-3 space-y-3">
                          {/* Total Hospital Bill */}
                          <div className="flex justify-between items-center text-sm font-bold text-gray-900">
                            <span>Total Hospital Bill:</span>
                            <span className="font-extrabold text-gray-900 text-base">₹{grandTotal.toFixed(2)}</span>
                          </div>

                          {/* Less: Advance Payment Applied */}
                          <div className="bg-emerald-50/50 border border-emerald-200/80 p-2.5 rounded-xl space-y-1.5">
                            <div className="flex justify-between items-center text-xs">
                              <span className="font-semibold text-emerald-900">Less: Advance Payment Applied</span>
                              <span className="font-bold font-mono text-emerald-800">
                                - ₹{advanceApplied.toFixed(2)}
                              </span>
                            </div>
                            {advanceReceived > 0 && (
                              <div className="flex items-center justify-between gap-2 text-[11px] pt-1 border-t border-emerald-200/60">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-[10px] text-emerald-700 font-semibold">Available: ₹{advanceReceived.toFixed(2)}</span>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenLatestAdvanceReceipt(selectedPatient)}
                                    className="text-[10px] font-bold text-emerald-800 hover:text-emerald-950 underline cursor-pointer"
                                    title="View & Print Advance Receipt with Letterhead"
                                  >
                                    (View Receipt)
                                  </button>
                                  {advanceApplied < maxAllowedAdjustment && (
                                    <button
                                      type="button"
                                      onClick={() => setAdvanceToAdjust(maxAllowedAdjustment)}
                                      className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                                      title="Apply available advance to this bill"
                                    >
                                      Apply ₹{maxAllowedAdjustment.toFixed(0)}
                                    </button>
                                  )}
                                </div>
                                <div className="relative w-28">
                                  <span className="absolute left-2 top-1 text-gray-400 text-[10px] font-bold">₹</span>
                                  <input
                                    type="number"
                                    min="0"
                                    max={maxAllowedAdjustment}
                                    step="0.01"
                                    className="input text-xs py-0.5 pl-5 pr-1 font-mono font-bold w-full text-right text-emerald-700 bg-white border border-emerald-300 rounded-lg focus:ring-1 focus:ring-emerald-500"
                                    placeholder="0.00"
                                    value={advanceToAdjust}
                                    onChange={(e) => setAdvanceToAdjust(Math.min(maxAllowedAdjustment, Math.max(0, parseFloat(e.target.value) || 0)))}
                                  />
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Patient Counter Collection Input (if applicable) */}
                          <div className="bg-amber-50/50 border border-amber-200/70 p-2.5 rounded-xl space-y-1">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div>
                                <span className="font-bold text-amber-950 block">Patient Counter Payment:</span>
                                <span className="text-[9px] text-amber-700">Amount collected at desk now</span>
                              </div>
                              <div className="relative w-28">
                                <span className="absolute left-2 top-1 text-gray-400 text-[10px] font-bold">₹</span>
                                <input
                                  type="number"
                                  min="0"
                                  max={patientBalanceBeforeCounterPay}
                                  step="0.01"
                                  className="input text-xs py-0.5 pl-5 pr-1 font-mono font-bold w-full text-right text-amber-800 bg-white border border-amber-300 rounded-lg focus:ring-1 focus:ring-amber-500"
                                  placeholder="0.00"
                                  value={customPaidAmount}
                                  onChange={(e) => setCustomPaidAmount(e.target.value)}
                                />
                              </div>
                            </div>
                          </div>

                          {/* FINAL AMOUNT PATIENT MUST PAY */}
                          <div className="bg-gradient-to-r from-amber-50 to-orange-50 border-2 border-amber-400 p-3.5 rounded-xl shadow-xs flex justify-between items-center mt-2">
                            <div>
                              <span className="text-xs font-black uppercase tracking-wider text-amber-950 block">
                                Final Amount Patient Must Pay
                              </span>
                              <span className="text-[9px] text-amber-800 font-medium">
                                Net Bill − Adv − Paid
                              </span>
                            </div>
                            <span className="font-mono font-black text-amber-950 text-xl">
                              ₹{remainingPatientDue.toFixed(2)}
                            </span>
                          </div>

                          {/* Quick Actions */}
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedAdvancePatient(selectedPatient);
                                setShowAdvanceModal(true);
                              }}
                              className="w-full btn-secondary py-2 px-3 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Plus className="h-3.5 w-3.5 text-emerald-600" /> Advance
                            </button>
                          </div>

                          {/* Save Charges action at bottom of breakdown */}
                          <div className="pt-2 border-t border-orange-100 flex flex-col gap-2">
                            <button
                              type="button"
                              onClick={() => handleSaveBill(Boolean(editingInvoiceId))}
                              disabled={saving || selectedItems.length === 0}
                              className="w-full bg-white hover:bg-orange-50 text-orange-700 border border-orange-300 font-extrabold text-xs py-2.5 px-4 rounded-xl shadow-xs hover:shadow-sm transition-all duration-200 cursor-pointer flex items-center justify-center gap-2"
                              title={editingInvoiceId ? 'Save changes to this invoice' : "Save charges to patient's bill draft"}
                            >
                              <Save className="h-4 w-4 text-orange-600" /> {saving ? 'Saving...' : (editingInvoiceId ? 'Update Invoice' : 'Save Charges')}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>


                  </div>

                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ===================== VIEW 2: INVOICE REGISTRY ===================== */}
      {activeTab === 'registry' && (
        <div className="space-y-6 animate-fadeIn">
          {/* Filters Registry panel */}
          <div className="card p-5 bg-gradient-to-br from-orange-50/10 to-white grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            <div className="md:col-span-2 relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
              <input
                className="input pl-10"
                placeholder="Search by Patient, UHID, Invoice No..."
                value={registryFilterQuery}
                onChange={(e) => setRegistryFilterQuery(e.target.value)}
              />
            </div>
            
            <select
              className="input text-xs"
              value={registryFilterStatus}
              onChange={(e) => setRegistryFilterStatus(e.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="Final">Finalized</option>
              <option value="Draft">Drafts</option>
              <option value="Cancelled">Cancelled</option>
            </select>

            <select
              className="input text-xs"
              value={registryFilterMode}
              onChange={(e) => setRegistryFilterMode(e.target.value)}
            >
              <option value="">All Payments</option>
              {PAYMENT_MODES.map(mode => (
                <option key={mode} value={mode}>{mode}</option>
              ))}
            </select>

            <button onClick={loadInvoicesRegistry} className="btn py-2.5 px-4">
              Apply Filters
            </button>

            <div className="md:col-span-2 flex items-center gap-2">
              <span className="text-xs text-gray-400 shrink-0">From Date:</span>
              <input type="date" className="input py-2 text-xs" value={registryFromDate} onChange={(e) => setRegistryFromDate(e.target.value)} />
            </div>
            <div className="md:col-span-2 flex items-center gap-2">
              <span className="text-xs text-gray-400 shrink-0">To Date:</span>
              <input type="date" className="input py-2 text-xs" value={registryToDate} onChange={(e) => setRegistryToDate(e.target.value)} />
            </div>
            <button
              onClick={() => {
                setRegistryFilterQuery('');
                setRegistryFilterStatus('');
                setRegistryFilterMode('');
                setRegistryFromDate('');
                setRegistryToDate('');
              }}
              className="btn-secondary py-2 text-xs"
            >
              Reset Filters
            </button>
          </div>

          {/* Invoices List */}
          {loadingInvoices ? (
            <div className="card p-4">
              <SkeletonTable rows={5} columns={8} className="w-full" />
            </div>
          ) : invoices.length === 0 ? (
            <div className="card p-16 text-center text-gray-400 font-bold">
              No matching invoices found in registry.
            </div>
          ) : (
            <div className="card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-gray-50 text-gray-500 font-bold border-b border-orange-100">
                      <th className="p-3 pl-4">Invoice No</th>
                      <th className="p-3">Patient Name</th>
                      <th className="p-3">UHID</th>
                      <th className="p-3">Finalized Date</th>
                      <th className="p-3">Mode</th>
                      <th className="p-3 text-right">Amount</th>
                      <th className="p-3 text-center">Status</th>
                      <th className="p-3 pr-4 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-orange-50/60 font-semibold">
                    {invoices.map(bill => (
                      <tr key={bill._id} className="hover:bg-orange-50/10">
                        <td className="p-3 pl-4 font-mono font-bold text-orange-700">{bill.invoiceNo || bill.billNo}</td>
                        <td className="p-3 font-extrabold text-gray-900">{bill.patientName}</td>
                        <td className="p-3 font-mono text-xs">{formatUhid(bill.uhid)}</td>
                        <td className="p-3 text-gray-600">{new Date(bill.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
                        <td className="p-3 text-gray-600">{bill.paymentMode || 'N/A'}</td>
                        <td className="p-3 text-right font-black text-gray-800">₹{(bill.grandTotal || 0).toFixed(2)}</td>
                        <td className="p-3 text-center">
                          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-black uppercase ${
                            bill.status === 'Cancelled'
                              ? 'bg-red-100 text-red-800 border border-red-200'
                              : bill.status === 'Final'
                                ? 'bg-green-100 text-green-800 border border-green-200'
                                : 'bg-yellow-100 text-yellow-800 border border-yellow-200'
                          }`}>
                            {bill.status}
                          </span>
                        </td>
                        <td className="p-3 pr-4">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={() => handleOpenPrintPreview(bill)}
                              className="btn-secondary text-[10px] py-1 px-2 flex items-center gap-1"
                              title="Print Invoice / Summary"
                            >
                              <Eye className="h-3 w-3" /> View Printout
                            </button>
                            {allowInvoiceEdit && bill.status === 'Final' && (
                              <button
                                onClick={async () => {
                                  try {
                                    const { data } = await client.get(`/billing/${bill._id}`);
                                    const fullBill = data?.bill || data || bill;
                                    const loadedItems = mapLoadedItems(fullBill.items || []);
                                    setEditingInvoiceId(fullBill._id);
                                    setEditingInvoiceObj(fullBill);
                                    setSelectedPatient({
                                      _id: fullBill.patientId?._id || fullBill.patientId,
                                      uhid: fullBill.uhid,
                                      patientName: fullBill.patientName,
                                      mobile: fullBill.patientMobile,
                                      gender: fullBill.patientGender,
                                      patientAge: fullBill.patientAge,
                                      doctorName: fullBill.doctorName || 'General Staff',
                                      address: fullBill.patientId?.address || ''
                                    });
                                    setItems(loadedItems);
                                    setSelectedItemIndexes(loadedItems.map((_, idx) => idx));
                                    setBillType(fullBill.billType || 'All');
                                    setGstEnabled((fullBill.gstPercentage || 0) > 0);
                                    setGstPercentage(Number(fullBill.gstPercentage || 0));
                                    const invDiscountPct = Number(fullBill.discountPercentage || 0);
                                    setDiscountEnabled(invDiscountPct > 0 || Boolean(discountEnabled));
                                    setDirectDiscountMode('percent');
                                    setDirectDiscountPercent(invDiscountPct);
                                    setDirectDiscountAmount(0);
                                    if (invDiscountPct > 0) setAccessDiscount(true);
                                    setRemarks(fullBill.remarks || '');
                                    setPaymentMode(fullBill.paymentMode || 'Cash');
                                    setTransactionRef(fullBill.transactionRef || '');
                                    setCustomPaidAmount(String(fullBill.amountPaid ?? 0));
                                    setAdvanceToAdjust(
                                      Number(fullBill.advanceAdjusted || 0) > 0
                                        ? Number(fullBill.advanceAdjusted)
                                        : Number(totalAdvanceAvailable || 0)
                                    );
                                    const mixed = Array.isArray(fullBill.mixedPayments) ? fullBill.mixedPayments : [];
                                    setCashSplit(mixed.find(m => m.method === 'Cash')?.amount || 0);
                                    setUpiSplit(mixed.find(m => m.method === 'UPI')?.amount || 0);
                                    setCardSplit(mixed.find(m => m.method === 'Card')?.amount || 0);
                                    setActiveTab('billing');
                                    setView('bill');
                                    setSearchParams({ tab: 'billing' });
                                  } catch (err) {
                                    console.error('Failed to load invoice into Invoice Builder:', err);
                                    toast.error('Failed to load invoice into Invoice Builder');
                                  }
                                }}
                                className="btn-secondary text-[10px] py-1 px-2 flex items-center gap-1 border-orange-200 text-orange-700 hover:bg-orange-50"
                                title="Edit Invoice in Invoice Builder"
                              >
                                <Pencil className="h-3 w-3" /> Edit
                              </button>
                            )}
                            {bill.status === 'Final' && isAdmin && (
                              <button
                                onClick={() => promptCancelBill(bill._id)}
                                className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                                title="Cancel Invoice"
                              >
                                <Ban className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <PaginationFooter
                currentPage={registryPage}
                pageSize={registryPageSize}
                totalRecords={registryTotalRecords}
                totalPages={registryTotalPages}
                onPageChange={(p) => setRegistryPage(p)}
                onPageSizeChange={(s) => {
                  setRegistryPageSize(s);
                  setRegistryPage(1);
                }}
                loading={loadingInvoices}
                itemLabel="invoices"
              />
            </div>
          )}
        </div>
      )}

      {/* ===================== VIEW 3: DASHBOARD ===================== */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6 animate-fadeIn">


          {/* Date-Wise Selection Filter Bar */}
          <div className="bg-white p-3.5 px-4 rounded-2xl border border-orange-200/70 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 text-gray-700 mr-1">
                <Calendar className="h-4 w-4 text-orange-500" />
                <span className="text-xs font-extrabold tracking-wide uppercase text-gray-600">Date Filter:</span>
              </div>
              <div className="flex items-center gap-1 bg-orange-50/60 p-1 rounded-xl border border-orange-100">
                <button
                  type="button"
                  onClick={() => handleApplyDashPreset('today')}
                  className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                    dashFilterPreset === 'today' ? 'bg-orange-500 text-white shadow-xs' : 'text-orange-950 hover:bg-orange-100/60'
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyDashPreset('yesterday')}
                  className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                    dashFilterPreset === 'yesterday' ? 'bg-orange-500 text-white shadow-xs' : 'text-orange-950 hover:bg-orange-100/60'
                  }`}
                >
                  Yesterday
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyDashPreset('thisMonth')}
                  className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                    dashFilterPreset === 'thisMonth' ? 'bg-orange-500 text-white shadow-xs' : 'text-orange-950 hover:bg-orange-100/60'
                  }`}
                >
                  This Month
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 text-xs text-gray-600 font-bold">
                <span>From</span>
                <input
                  type="date"
                  className="bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-1 text-xs font-bold text-gray-800 focus:bg-white focus:border-orange-500 outline-none"
                  value={dashStartDate}
                  onChange={(e) => {
                    setDashStartDate(e.target.value);
                    setDashFilterPreset('custom');
                  }}
                />
              </div>
              <div className="flex items-center gap-1.5 text-xs text-gray-600 font-bold">
                <span>To</span>
                <input
                  type="date"
                  className="bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-1 text-xs font-bold text-gray-800 focus:bg-white focus:border-orange-500 outline-none"
                  value={dashEndDate}
                  onChange={(e) => {
                    setDashEndDate(e.target.value);
                    setDashFilterPreset('custom');
                  }}
                />
              </div>
              <button
                type="button"
                onClick={() => loadDashboardStats(dashStartDate, dashEndDate)}
                className="flex items-center gap-1 bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold px-3 py-1.5 rounded-lg shadow-xs transition cursor-pointer"
              >
                <Filter className="h-3.5 w-3.5" /> Apply Filter
              </button>
            </div>
          </div>

          {loadingStats ? (
            <div className="bg-white p-6 rounded-2xl border border-orange-100">
              <SkeletonTable rows={4} columns={4} className="w-full" />
            </div>
          ) : (
            <>
              {/* SECTION 1: OPERATIONAL & PATIENT ACTIVITY OVERVIEW (5 Cards including Today Total OPD) */}
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider text-gray-700 mb-3 flex items-center gap-1.5">
                  <User className="h-4 w-4 text-orange-600" /> Patient Activity &amp; Billing Status
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                  {/* Today Total OPD (Date-Wise) */}
                  <div className="bg-white p-5 rounded-2xl border-l-4 border-l-blue-600 border border-blue-200 shadow-xs hover:shadow-md transition-shadow">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-blue-900">Today Total OPD</span>
                      <div className="p-2 bg-blue-100 text-blue-700 rounded-xl">
                        <Users className="h-5 w-5" />
                      </div>
                    </div>
                    <h3 className="text-3xl font-black text-blue-950 mt-2">{stats.todayOpd || 0}</h3>
                    <p className="text-xs font-bold text-blue-700 mt-1">
                      OPD Visits ({dashStartDate === dashEndDate ? dashStartDate : `${dashStartDate} to ${dashEndDate}`})
                    </p>
                  </div>

                  {/* Total IPD */}
                  <div className="bg-white p-5 rounded-2xl border-l-4 border-l-purple-600 border border-purple-100 shadow-xs hover:shadow-md transition-shadow">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-gray-600">Total IPD</span>
                      <div className="p-2 bg-purple-100 text-purple-700 rounded-xl">
                        <BedDouble className="h-5 w-5" />
                      </div>
                    </div>
                    <h3 className="text-3xl font-black text-gray-900 mt-2">{stats.totalIpd || 0}</h3>
                    <p className="text-xs font-bold text-purple-700 mt-1">
                      {stats.activeIpd || 0} currently admitted
                    </p>
                  </div>

                  {/* Total OPD (All Time) */}
                  <div className="bg-white p-5 rounded-2xl border-l-4 border-l-cyan-600 border border-cyan-100 shadow-xs hover:shadow-md transition-shadow">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-gray-600">Total OPD (All)</span>
                      <div className="p-2 bg-cyan-100 text-cyan-700 rounded-xl">
                        <Stethoscope className="h-5 w-5" />
                      </div>
                    </div>
                    <h3 className="text-3xl font-black text-gray-900 mt-2">{stats.totalOpd || 0}</h3>
                    <p className="text-xs font-semibold text-gray-600 mt-1">All OPD patient records</p>
                  </div>

                  {/* Discharge */}
                  <div className="bg-white p-5 rounded-2xl border-l-4 border-l-emerald-600 border border-emerald-100 shadow-xs hover:shadow-md transition-shadow">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-gray-600">Discharges</span>
                      <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl">
                        <CheckCircle2 className="h-5 w-5" />
                      </div>
                    </div>
                    <h3 className="text-3xl font-black text-gray-900 mt-2">{stats.totalDischarges || 0}</h3>
                    <p className="text-xs font-bold text-emerald-700 mt-1">Discharged IPD patients</p>
                  </div>

                  {/* Billing Pending */}
                  <div className="bg-white p-5 rounded-2xl border-l-4 border-l-amber-600 border border-amber-100 shadow-xs hover:shadow-md transition-shadow">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-gray-600">Billing Pending</span>
                      <div className="p-2 bg-amber-100 text-amber-700 rounded-xl">
                        <Clock className="h-5 w-5" />
                      </div>
                    </div>
                    <h3 className="text-3xl font-black text-amber-700 mt-2">{stats.billingPendingCount || 0}</h3>
                    <p className="text-xs font-bold text-amber-800 mt-1">Patients with unbilled charges</p>
                  </div>
                </div>
              </div>

              {/* SECTION 2: TODAY'S FINANCIAL PERFORMANCE (3 Cards) */}
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider text-gray-700 mb-3 flex items-center gap-1.5">
                  <Coins className="h-4 w-4 text-orange-600" /> Today's Financial &amp; Billing Performance
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Total Bills Completed Today */}
                  <div className="bg-white p-5 rounded-2xl border-2 border-indigo-200 shadow-xs hover:shadow-md transition-shadow space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-900">Total Bills Completed Today</span>
                      <div className="p-2 bg-indigo-100 text-indigo-700 rounded-xl">
                        <FileCheck className="h-5 w-5" />
                      </div>
                    </div>
                    <h3 className="text-3xl font-black text-indigo-950">{stats.billsCompletedToday || 0}</h3>
                    <p className="text-xs font-semibold text-gray-600">Finalized invoices created today</p>
                  </div>

                  {/* Total Payment Received Today */}
                  <div className="bg-white p-5 rounded-2xl border-2 border-emerald-300 shadow-xs hover:shadow-md transition-shadow space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-900">Payment Received Today</span>
                      <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl">
                        <BadgeIndianRupee className="h-5 w-5" />
                      </div>
                    </div>
                    <h3 className="text-3xl font-black text-emerald-700">₹{(stats.paymentReceivedToday || stats.todayCollection || 0).toFixed(2)}</h3>
                    <p className="text-xs font-bold text-emerald-800">Collections &amp; advances received today</p>
                  </div>

                  {/* Total Outstanding Today */}
                  <div className="bg-white p-5 rounded-2xl border-2 border-rose-300 shadow-xs hover:shadow-md transition-shadow space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-rose-900">Total Outstanding Today</span>
                      <div className="p-2 bg-rose-100 text-rose-700 rounded-xl">
                        <AlertTriangle className="h-5 w-5" />
                      </div>
                    </div>
                    <h3 className="text-3xl font-black text-rose-700">₹{(stats.outstandingToday || 0).toFixed(2)}</h3>
                    <p className="text-xs font-bold text-rose-800">Due balance generated today</p>
                  </div>
                </div>
              </div>

              {/* SECTION 3: MONTHLY FINANCIAL HIGHLIGHTS (2 High-Contrast Banners) */}
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider text-gray-700 mb-3 flex items-center gap-1.5">
                  <Receipt className="h-4 w-4 text-orange-600" /> Monthly Financial Overview
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Total Payment Received for Month */}
                  <div className="bg-white border-2 border-emerald-500 rounded-2xl p-6 shadow-sm space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs uppercase font-extrabold text-emerald-800 tracking-wider">Total Payment Received (Month)</span>
                      <div className="p-2.5 bg-emerald-100 text-emerald-700 rounded-xl">
                        <TrendingUp className="h-6 w-6" />
                      </div>
                    </div>
                    <h3 className="text-3xl md:text-4xl font-black text-emerald-900">₹{(stats.paymentReceivedMonth || stats.monthlyCollection || 0).toFixed(2)}</h3>
                    <p className="text-xs font-semibold text-emerald-700">
                      Sum of all finalized invoice payments and advance collections this month
                    </p>
                  </div>

                  {/* Total Payment Pending for Month */}
                  <div className="bg-white border-2 border-rose-500 rounded-2xl p-6 shadow-sm space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs uppercase font-extrabold text-rose-800 tracking-wider">Total Payment Pending (Month)</span>
                      <div className="p-2.5 bg-rose-100 text-rose-700 rounded-xl">
                        <TrendingDown className="h-6 w-6" />
                      </div>
                    </div>
                    <h3 className="text-3xl md:text-4xl font-black text-rose-900">₹{(stats.paymentPendingMonth || 0).toFixed(2)}</h3>
                    <p className="text-xs font-semibold text-rose-700">
                      Sum of all outstanding balances &amp; unfinalized bill amounts for this month
                    </p>
                  </div>
                </div>
              </div>

              {/* SECTION 4: INVOICE STATUS BREAKDOWN */}
              <div className="bg-white border border-orange-200/80 rounded-2xl p-5 shadow-xs">
                <h4 className="text-xs font-black uppercase tracking-wider text-gray-700 mb-4">Invoice Ledger Status Summary</h4>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-center">
                  <div className="border-r border-orange-100 last:border-0 p-2">
                    <span className="text-2xl font-black text-emerald-600">{stats.billCounts.paid}</span>
                    <p className="text-xs text-gray-600 font-bold uppercase tracking-wider mt-1">Paid Invoices</p>
                  </div>
                  <div className="border-r border-orange-100 last:border-0 p-2">
                    <span className="text-2xl font-black text-amber-600">{stats.billCounts.unpaid + stats.billCounts.partiallyPaid}</span>
                    <p className="text-xs text-gray-600 font-bold uppercase tracking-wider mt-1">Unpaid / Dues</p>
                  </div>
                  <div className="border-r border-orange-100 last:border-0 p-2">
                    <span className="text-2xl font-black text-rose-600">{stats.billCounts.cancelled}</span>
                    <p className="text-xs text-gray-600 font-bold uppercase tracking-wider mt-1">Cancelled Bills</p>
                  </div>
                  <div className="p-2">
                    <span className="text-2xl font-black text-orange-600">
                      {stats.billCounts.paid + stats.billCounts.unpaid + stats.billCounts.partiallyPaid}
                    </span>
                    <p className="text-xs text-gray-600 font-bold uppercase tracking-wider mt-1">Total Active Ledger</p>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ===================== VIEW 4: CONSUMABLES MANAGEMENT ===================== */}
      {activeTab === 'consumables' && (
        <div className="animate-fadeIn">
          <ConsumableServiceSettings />
        </div>
      )}

      {/* ===================== VIEW 4B: DISCHARGED PATIENTS ===================== */}
      {activeTab === 'discharged-patients' && (
        <div className="animate-fadeIn">
          <IpdDischargedPatients />
        </div>
      )}

      {/* ===================== VIEW 5: DUE AMOUNT RECOVERY WORKSPACE ===================== */}
      {activeTab === 'due-recovery' && (
        <div className="space-y-6 animate-fadeIn">
          {/* Header Banner */}
          <div className="card p-5 bg-gradient-to-r from-red-500/10 via-amber-500/5 to-transparent border border-red-200/60 rounded-2xl flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Coins className="h-5 w-5 text-red-600" />
                <h2 className="text-base font-bold text-gray-900">Due Amount Recovery Desk</h2>
              </div>
              <p className="text-xs text-gray-600 max-w-2xl">
                Search patients with pending or partial bill dues, record installment payments with automated date & time tracking, and view complete payment history timelines.
              </p>
            </div>
            <button
              onClick={loadDuesList}
              disabled={loadingDues}
              className="btn-secondary py-2 px-3 text-xs flex items-center gap-1.5 whitespace-nowrap shadow-sm"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingDues ? 'animate-spin text-orange-600' : ''}`} />
              Refresh Dues List
            </button>
          </div>

          {/* Quick Metrics Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="card p-4 border-l-4 border-l-red-500">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Total Outstanding Dues</span>
              <p className="text-2xl font-black text-red-600 mt-1">₹{dueMetrics.totalOutstanding.toFixed(2)}</p>
            </div>
            <div className="card p-4 border-l-4 border-l-amber-500">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Patients with Dues</span>
              <p className="text-2xl font-black text-amber-600 mt-1">{dueMetrics.patientCount}</p>
            </div>
            <div className="card p-4 border-l-4 border-l-orange-500">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Total Due Invoices</span>
              <p className="text-2xl font-black text-gray-900 mt-1">{duesList.length}</p>
            </div>
          </div>

          {/* Search and Filters */}
          <div className="card p-4 flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search by Patient Name, UHID, Mobile, Invoice No, or Bill No..."
                className="input pl-9"
                value={duesSearch}
                onChange={(e) => setDuesSearch(e.target.value)}
              />
              {duesSearch && (
                <button onClick={() => setDuesSearch('')} className="absolute right-3 top-2.5 p-1 text-gray-400 hover:text-gray-600">
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <select
              className="input py-2 md:w-[200px]"
              value={duesStatusFilter}
              onChange={(e) => setDuesStatusFilter(e.target.value)}
            >
              <option value="">All Payment Statuses</option>
              <option value="Partially Paid">Partially Paid</option>
              <option value="Unpaid">Unpaid</option>
            </select>
          </div>

          {/* Dues List Table */}
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-orange-50/50 text-xs font-bold uppercase text-orange-800 border-b border-orange-100">
                    <th className="p-4">Invoice / Bill No</th>
                    <th className="p-4">Patient Name & UHID</th>
                    <th className="p-4">Bill Date</th>
                    <th className="p-4">Grand Total</th>
                    <th className="p-4">Paid Amount</th>
                    <th className="p-4">Due Balance Left</th>
                    <th className="p-4">Payment History</th>
                    <th className="p-4 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-orange-50">
                  {loadingDues ? (
                    <tr>
                      <td colSpan="8" className="p-8 text-center text-gray-400">
                        <RefreshCw className="h-6 w-6 animate-spin mx-auto text-orange-500 mb-2" />
                        Loading pending due records...
                      </td>
                    </tr>
                  ) : duesList.length === 0 ? (
                    <tr>
                      <td colSpan="8" className="p-8 text-center text-gray-400">
                        No pending patient dues found.
                      </td>
                    </tr>
                  ) : (
                    duesList.map((bill) => (
                      <tr key={bill._id} className="hover:bg-orange-50/10 transition-colors">
                        <td className="p-4">
                          <span className="font-mono font-bold text-gray-900 block text-xs">{bill.invoiceNo || bill.billNo}</span>
                          <span className="text-[10px] text-gray-400 block">{bill.billType}</span>
                        </td>
                        <td className="p-4">
                          <span className="font-bold text-gray-900 block">{bill.patientName || bill.patientId?.patientName || 'Patient'}</span>
                          <span className="text-xs text-gray-500 block">
                            UHID: {formatUhid(bill.uhid || bill.patientId?.uhid)} • {bill.patientMobile || bill.patientId?.mobile || ''}
                          </span>
                        </td>
                        <td className="p-4 text-xs font-medium text-gray-700">
                          {bill.createdAt ? new Date(bill.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'N/A'}
                        </td>
                        <td className="p-4 font-bold text-gray-900">₹{bill.grandTotal?.toFixed(2)}</td>
                        <td className="p-4 font-bold text-emerald-600">₹{bill.amountPaid?.toFixed(2)}</td>
                        <td className="p-4 font-extrabold text-red-600 text-base">
                          ₹{bill.dueAmount?.toFixed(2)}
                        </td>
                        <td className="p-4 text-xs">
                          {bill.payments && bill.payments.length > 0 ? (
                            <span className="inline-flex items-center gap-1 text-gray-600 bg-gray-100 px-2.5 py-1 rounded-lg font-medium">
                              <History className="h-3 w-3 text-orange-500" />
                              {bill.payments.length} Installment{bill.payments.length > 1 ? 's' : ''}
                            </span>
                          ) : (
                            <span className="text-gray-400 italic">No payments yet</span>
                          )}
                        </td>
                        <td className="p-4 text-center">
                          <button
                            onClick={() => handleOpenRecoveryModal(bill)}
                            className="btn py-1.5 px-3 text-xs flex items-center gap-1.5 mx-auto bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm"
                          >
                            <Coins className="h-3.5 w-3.5" /> Recover Due
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* RECOVER DUE PAYMENT MODAL */}
          {selectedBillForRecovery && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
              <div className="card w-full max-w-xl p-6 space-y-5 bg-white shadow-2xl rounded-2xl animate-in fade-in zoom-in-95 duration-150 max-h-[92vh] overflow-y-auto">
                <div className="flex items-center justify-between border-b border-orange-100 pb-3">
                  <div className="flex items-center gap-2">
                    <div className="p-2 bg-emerald-100 text-emerald-600 rounded-xl">
                      <Coins className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-extrabold text-gray-900 text-lg">Recover & Manage Patient Dues</h3>
                      <p className="text-xs text-gray-500">Record installment payments or manage due items for this patient</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPrintBillObj(selectedBillForRecovery);
                        setShowPrintModal(true);
                      }}
                      className="btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5 text-orange-700 border-orange-200 bg-orange-50 hover:bg-orange-100 cursor-pointer"
                      title="Print Updated Invoice"
                    >
                      <Printer className="h-3.5 w-3.5 text-orange-600" />
                      <span className="hidden sm:inline font-bold">Print Invoice</span>
                    </button>
                    <button
                      onClick={() => setSelectedBillForRecovery(null)}
                      className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100 transition"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                </div>

                {/* Patient & Invoice Summary Box */}
                <div className="bg-gradient-to-br from-orange-50/60 to-white p-4 rounded-xl border border-orange-100 space-y-2 text-xs">
                  <div className="flex justify-between font-bold text-gray-900 text-sm">
                    <span>{selectedBillForRecovery.patientName || selectedBillForRecovery.patientId?.patientName}</span>
                    <span className="font-mono text-orange-700">{selectedBillForRecovery.invoiceNo || selectedBillForRecovery.billNo}</span>
                  </div>
                  <div className="flex justify-between text-gray-600 text-[11px]">
                    <span>UHID: {formatUhid(selectedBillForRecovery.uhid || selectedBillForRecovery.patientId?.uhid)}</span>
                    <span>Bill Type: {selectedBillForRecovery.billType}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center pt-2 border-t border-orange-100/70">
                    <div className="bg-white p-2 rounded-lg border border-orange-100">
                      <span className="text-[10px] text-gray-400 uppercase font-bold block">Total Bill</span>
                      <span className="font-bold text-gray-800 text-xs">₹{selectedBillForRecovery.grandTotal?.toFixed(2)}</span>
                    </div>
                    <div className="bg-white p-2 rounded-lg border border-orange-100">
                      <span className="text-[10px] text-gray-400 uppercase font-bold block">Amount Paid</span>
                      <span className="font-bold text-emerald-600 text-xs">₹{selectedBillForRecovery.amountPaid?.toFixed(2)}</span>
                    </div>
                    <div className="bg-red-50 p-2 rounded-lg border border-red-200">
                      <span className="text-[10px] text-red-600 uppercase font-extrabold block">Due Left</span>
                      <span className="font-extrabold text-red-700 text-sm">₹{selectedBillForRecovery.dueAmount?.toFixed(2)}</span>
                    </div>
                  </div>
                </div>

                {/* Sub-tabs if dueModificationEnabled is true */}
                {dueModificationEnabled && (
                  <div className="flex border-b border-orange-100 gap-1 text-xs font-bold bg-gray-50/80 p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setRecoveryTab('pay')}
                      className={`flex-1 py-1.5 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                        recoveryTab === 'pay'
                          ? 'bg-white text-emerald-700 shadow-xs border border-emerald-200/60'
                          : 'text-gray-600 hover:text-gray-900'
                      }`}
                    >
                      <Coins className="h-3.5 w-3.5 text-emerald-600" /> Record Payment
                    </button>
                    <button
                      type="button"
                      onClick={() => setRecoveryTab('add-item')}
                      className={`flex-1 py-1.5 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                        recoveryTab === 'add-item'
                          ? 'bg-white text-blue-700 shadow-xs border border-blue-200/60'
                          : 'text-gray-600 hover:text-gray-900'
                      }`}
                    >
                      <Plus className="h-3.5 w-3.5 text-blue-600" /> + Add Dues
                    </button>
                    <button
                      type="button"
                      onClick={() => setRecoveryTab('remove-item')}
                      className={`flex-1 py-1.5 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                        recoveryTab === 'remove-item'
                          ? 'bg-white text-red-700 shadow-xs border border-red-200/60'
                          : 'text-gray-600 hover:text-gray-900'
                      }`}
                    >
                      <Trash className="h-3.5 w-3.5 text-red-600" /> - Remove Dues
                    </button>
                  </div>
                )}

                {/* TAB 1: RECORD PAYMENT */}
                {recoveryTab === 'pay' && (
                  <form onSubmit={handleRecordRecoveryPayment} className="space-y-4">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold uppercase tracking-wider text-gray-700">
                        Payment Amount to Recover (₹) *
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        max={selectedBillForRecovery.dueAmount}
                        className="input py-2.5 text-base font-extrabold text-gray-900 border-emerald-300 focus:border-emerald-500"
                        value={recoveryPaymentAmount}
                        onChange={(e) => setRecoveryPaymentAmount(e.target.value)}
                        placeholder="e.g. 2500"
                        required
                      />
                    </div>

                    {/* Dynamic Calculation Live Box */}
                    {recoveryPaymentAmount && !isNaN(parseFloat(recoveryPaymentAmount)) && (
                      <div className="p-3 bg-emerald-50/70 rounded-xl border border-emerald-200 text-xs space-y-1">
                        <div className="flex justify-between text-gray-700">
                          <span>Current Due Balance:</span>
                          <span className="font-bold">₹{selectedBillForRecovery.dueAmount?.toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between text-emerald-700 font-bold">
                          <span>Payment Received Now:</span>
                          <span>- ₹{parseFloat(recoveryPaymentAmount || 0).toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between text-gray-900 font-extrabold border-t border-emerald-200 pt-1 mt-1">
                          <span>Remaining Due After Payment:</span>
                          <span className={Math.max(0, selectedBillForRecovery.dueAmount - parseFloat(recoveryPaymentAmount || 0)) === 0 ? 'text-green-600 font-black' : 'text-red-600'}>
                            ₹{Math.max(0, selectedBillForRecovery.dueAmount - parseFloat(recoveryPaymentAmount || 0)).toFixed(2)}
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                          Payment Mode *
                        </label>
                        <select
                          className="input py-2 text-xs font-semibold"
                          value={recoveryPaymentMode}
                          onChange={(e) => setRecoveryPaymentMode(e.target.value)}
                        >
                          {['Cash', 'UPI', 'Credit Card', 'Debit Card', 'Net Banking', 'Cheque', 'Insurance'].map(m => (
                            <option key={m} value={m}>{m}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                          Transaction Ref / UTR
                        </label>
                        <input
                          type="text"
                          placeholder="Ref / Txn No."
                          className="input py-2 text-xs"
                          value={recoveryTransactionRef}
                          onChange={(e) => setRecoveryTransactionRef(e.target.value)}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                        Notes / Remarks
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Installment 2 paid at counter"
                        className="input py-2 text-xs"
                        value={recoveryRemarks}
                        onChange={(e) => setRecoveryRemarks(e.target.value)}
                      />
                    </div>

                    {/* Payment History Timeline Section */}
                    {selectedBillForRecovery.payments && selectedBillForRecovery.payments.length > 0 && (
                      <div className="space-y-2 border-t border-orange-100 pt-3">
                        <span className="text-[11px] font-extrabold text-gray-500 uppercase tracking-wider flex items-center gap-1">
                          <History className="h-3.5 w-3.5 text-orange-500" /> Payment History Log ({selectedBillForRecovery.payments.length})
                        </span>
                        <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                          {selectedBillForRecovery.payments.map((p, pIdx) => (
                            <div key={pIdx} className="p-2 bg-gray-50 rounded-lg border border-gray-200 text-[11px] flex justify-between items-center">
                              <div>
                                <span className="font-bold text-emerald-700">Paid ₹{p.amount.toFixed(2)}</span>
                                <span className="text-gray-500 block text-[10px]">
                                  Via {p.paymentMode} {p.transactionRef ? `(${p.transactionRef})` : ''} • {p.paidAt ? new Date(p.paidAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''}
                                </span>
                              </div>
                              <div className="text-right">
                                <span className="text-gray-400 block text-[10px]">Due Left: ₹{(p.dueAfterPayment || 0).toFixed(2)}</span>
                                {p.receivedByName && <span className="text-gray-500 font-semibold block text-[10px]">By {p.receivedByName}</span>}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Action buttons */}
                    <div className="flex justify-end gap-2 border-t border-orange-50 pt-3">
                      <button
                        type="button"
                        onClick={() => setSelectedBillForRecovery(null)}
                        className="btn-secondary py-2 px-4 text-xs"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={recordingRecoveryPayment || !recoveryPaymentAmount}
                        className="btn py-2 px-5 text-xs flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {recordingRecoveryPayment ? (
                          <>
                            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                            Processing...
                          </>
                        ) : (
                          <>
                            <CheckCircle className="h-3.5 w-3.5" />
                            Confirm & Record Payment
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                )}

                {/* TAB 2: ADD EXTRA DUE ITEM */}
                {recoveryTab === 'add-item' && (
                  <form onSubmit={handleAddDueItem} className="space-y-4">
                    <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-100 text-xs">
                      <p className="font-bold text-blue-900">Add Line Item to Patient Bill</p>
                      <p className="text-[11px] text-blue-700 mt-0.5">
                        This will add a new item directly into this patient's bill ({selectedBillForRecovery.invoiceNo || selectedBillForRecovery.billNo}) and increase the net payable due.
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1">
                          Category *
                        </label>
                        <select
                          className="input py-2 text-xs font-semibold"
                          value={newDueCategory}
                          onChange={(e) => setNewDueCategory(e.target.value)}
                        >
                          <option value="OPD">OPD Charges</option>
                          <option value="IPD">IPD Charge</option>
                          <option value="Lab">Lab Test</option>
                          <option value="Medicine">Medicine / Pharmacy</option>
                          <option value="Consumable">Consumable</option>
                          <option value="OT">OT Procedure</option>
                          <option value="SameDayTreatment">Same Day Treatment</option>
                          <option value="Other">Other Charges</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1">
                          Description / Item Name *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Additional Consultation / Dressing"
                          className="input py-2 text-xs"
                          value={newDueName}
                          onChange={(e) => setNewDueName(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1">
                          Price (₹) *
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          required
                          placeholder="0.00"
                          className="input py-2 text-xs font-bold"
                          value={newDuePrice}
                          onChange={(e) => setNewDuePrice(e.target.value)}
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1">
                          Discount (₹)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder="0"
                          className="input py-2 text-xs"
                          value={newDueDiscount}
                          onChange={(e) => setNewDueDiscount(e.target.value)}
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1">
                          GST (%)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder="0"
                          className="input py-2 text-xs"
                          value={newDueGst}
                          onChange={(e) => setNewDueGst(e.target.value)}
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1">
                          Qty *
                        </label>
                        <input
                          type="number"
                          min="1"
                          required
                          className="input py-2 text-xs font-bold"
                          value={newDueQty}
                          onChange={(e) => setNewDueQty(e.target.value)}
                        />
                      </div>
                    </div>

                    {/* Item Total Calculation Box */}
                    {newDuePrice && !isNaN(parseFloat(newDuePrice)) && (
                      <div className="p-3 bg-blue-50/50 rounded-xl border border-blue-200 text-xs flex justify-between items-center font-bold">
                        <span className="text-gray-700">Calculated Item Total:</span>
                        <span className="text-blue-700 text-sm font-extrabold">
                          ₹{(
                            (Math.max(0, (parseFloat(newDuePrice) || 0) - (parseFloat(newDueDiscount) || 0)) * (parseInt(newDueQty) || 1)) *
                            (1 + (parseFloat(newDueGst) || 0) / 100)
                          ).toFixed(2)}
                        </span>
                      </div>
                    )}

                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1">
                        Remarks / Notes
                      </label>
                      <input
                        type="text"
                        placeholder="Reason for adding due..."
                        className="input py-2 text-xs"
                        value={newDueRemarks}
                        onChange={(e) => setNewDueRemarks(e.target.value)}
                      />
                    </div>

                    <div className="flex justify-end gap-2 border-t border-orange-50 pt-3">
                      <button
                        type="button"
                        onClick={() => setSelectedBillForRecovery(null)}
                        className="btn-secondary py-2 px-4 text-xs"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={addingDueItem || !newDueName.trim() || !newDuePrice}
                        className="btn py-2 px-5 text-xs flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
                      >
                        {addingDueItem ? (
                          <>
                            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                            Adding...
                          </>
                        ) : (
                          <>
                            <Plus className="h-3.5 w-3.5" />
                            Add Due to Bill
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                )}

                {/* TAB 3: REMOVE DUES / WAIVER */}
                {recoveryTab === 'remove-item' && (
                  <form onSubmit={handleRemoveDueItem} className="space-y-4">
                    <div className="p-3 bg-red-50/60 rounded-xl border border-red-100 text-xs">
                      <p className="font-bold text-red-900">Remove Item or Waive Due Amount</p>
                      <p className="text-[11px] text-red-700 mt-0.5">
                        Select a line item to remove or enter a waiver amount to reduce the net payable due balance on this bill.
                      </p>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1">
                        Remove Existing Line Item
                      </label>
                      <select
                        className="input py-2 text-xs font-semibold"
                        value={selectedItemToRemoveIndex}
                        onChange={(e) => {
                          setSelectedItemToRemoveIndex(e.target.value);
                          if (e.target.value !== '') setWaiverAmountInput('');
                        }}
                      >
                        <option value="">-- Or select specific item to remove --</option>
                        {(selectedBillForRecovery.items || []).map((item, idx) => (
                          <option key={idx} value={idx}>
                            [{item.category}] {item.description || item.name || 'Item'} - Qty: {item.quantity} (Total: ₹{(item.total || 0).toFixed(2)})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="text-center text-xs text-gray-400 font-bold uppercase tracking-wider my-1">
                      — OR —
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1">
                        Waive / Remove Due Amount (₹)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        max={selectedBillForRecovery.dueAmount}
                        placeholder="Enter amount to remove/waive..."
                        className="input py-2 text-xs font-bold"
                        value={waiverAmountInput}
                        onChange={(e) => {
                          setWaiverAmountInput(e.target.value);
                          if (e.target.value) setSelectedItemToRemoveIndex('');
                        }}
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1">
                        Remarks / Reason for Removal *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Discount approved by management / Item cancelled"
                        className="input py-2 text-xs"
                        value={removeDueRemarks}
                        onChange={(e) => setRemoveDueRemarks(e.target.value)}
                      />
                    </div>

                    <div className="flex justify-end gap-2 border-t border-orange-50 pt-3">
                      <button
                        type="button"
                        onClick={() => setSelectedBillForRecovery(null)}
                        className="btn-secondary py-2 px-4 text-xs"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={removingDueItem || (!selectedItemToRemoveIndex && !waiverAmountInput) || !removeDueRemarks.trim()}
                        className="btn py-2 px-5 text-xs flex items-center gap-1.5 bg-red-600 hover:bg-red-700 disabled:opacity-50"
                      >
                        {removingDueItem ? (
                          <>
                            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                            Removing...
                          </>
                        ) : (
                          <>
                            <Trash className="h-3.5 w-3.5" />
                            Confirm Removal
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ======================================================================= */}
      {/* ============= MODAL 4: ADD EXTRA DUE / CATEGORY ITEM POPUP ============ */}
      {showCustomChargeModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 space-y-4 border border-orange-100">
            <div className="flex items-center justify-between border-b border-orange-100 pb-3">
              <h3 className="text-base font-extrabold text-gray-900 flex items-center gap-2">
                <Plus className="h-5 w-5 text-orange-600" /> Add Extra Due / Category Item
              </h3>
              <button 
                onClick={() => setShowCustomChargeModal(false)}
                className="p-1 hover:bg-orange-50 text-gray-400 hover:text-gray-600 rounded-lg transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => { e.preventDefault(); handleAddCustomChargeItem(); }} className="space-y-4">
              {/* Category selection */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                  Category *
                </label>
                <select
                  className="input py-2 text-xs font-bold border-orange-200 focus:ring-orange-500 mb-2 cursor-pointer"
                  value={categorySelectOption}
                  onChange={async (e) => {
                    const nextCat = e.target.value;
                    setCategorySelectOption(nextCat);
                    setLabTestSearchQuery('');
                    setShowLabTestDropdown(false);
                    setBedSearchQuery('');
                    setShowBedDropdown(false);
                    if (nextCat !== 'Other / Custom') {
                      setCustomCategory(nextCat);
                    }
                    if (nextCat === 'Lab' && labTestsCatalog.length === 0) {
                      setLoadingLabTestsCatalog(true);
                      try {
                        const { data } = await client.get('/lab/tests');
                        const list = Array.isArray(data?.data) ? data.data : (Array.isArray(data) ? data : []);
                        setLabTestsCatalog(list);
                      } catch (err) {
                        console.warn('Could not load lab tests catalog:', err.message);
                      } finally {
                        setLoadingLabTestsCatalog(false);
                      }
                    }
                    if (nextCat === 'BedCharge' && bedsCatalog.length === 0) {
                      setLoadingBedsCatalog(true);
                      try {
                        const { data } = await client.get('/rooms/all-beds');
                        const list = Array.isArray(data) ? data : (Array.isArray(data?.beds) ? data.beds : []);
                        setBedsCatalog(list);
                      } catch (err) {
                        console.warn('Could not load beds catalog:', err.message);
                      } finally {
                        setLoadingBedsCatalog(false);
                      }
                    }
                  }}
                >
                  <option value="OPD">OPD</option>
                  <option value="IPD">IPD</option>
                  <option value="Lab">Lab</option>
                  <option value="Medicine">Medicine</option>
                  <option value="Consumable">Consumable</option>
                  <option value="SameDayTreatment">SameDayTreatment</option>
                  <option value="BedCharge">BedCharge</option>
                  <option value="OT">OT Surgery</option>
                  <option value="Procedure">Procedure</option>
                  <option value="Nursing">Nursing Charge</option>
                  <option value="Equipment">Equipment Charge</option>
                  <option value="Registration">Registration Fee</option>
                  <option value="Other / Custom">+ Type Custom Category Name</option>
                </select>

                {categorySelectOption === 'Other / Custom' && (
                  <input
                    type="text"
                    required
                    placeholder="Enter custom category name..."
                    className="input py-2 text-xs font-bold border-orange-200 animate-fadeIn"
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                  />
                )}

                {categorySelectOption === 'Lab' && (() => {
                  const q = labTestSearchQuery.trim().toLowerCase();
                  const labMatches = labTestsCatalog.filter(t => {
                    if (!q) return true;
                    const name = (t.test || t.title || t.name || '').toLowerCase();
                    const cat = (t.category || '').toLowerCase();
                    return name.includes(q) || cat.includes(q);
                  }).slice(0, 50);

                  const selectLabMatch = (t) => {
                    const tName = t.test || t.title || t.name || 'Lab Test';
                    const tPrice = Number(t.basePrice ?? t.totalAmount ?? t.price ?? 0);
                    const tGst = t.taxPercentage ?? 0;
                    setCustomItemName(tName);
                    setCustomPrice(String(tPrice));
                    setCustomGst(String(tGst));
                    setLabTestSearchQuery(tName);
                    setShowLabTestDropdown(false);
                  };

                  return (
                  <div className="mt-2 animate-fadeIn relative">
                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                      Search Lab Test {loadingLabTestsCatalog ? '(Loading...)' : `(${labTestsCatalog.length} available)`}
                    </label>
                    <div className="relative">
                      <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-gray-400" />
                      <input
                        type="text"
                        placeholder="Search lab test by name or category..."
                        className="input py-2 pl-8 pr-8 text-xs font-bold border-orange-200 focus:ring-orange-500"
                        value={labTestSearchQuery}
                        onFocus={() => {
                          setShowLabTestDropdown(true);
                          setLabTestHighlightIdx(0);
                        }}
                        onChange={(e) => {
                          setLabTestSearchQuery(e.target.value);
                          setShowLabTestDropdown(true);
                          setLabTestHighlightIdx(0);
                        }}
                        onKeyDown={(e) => {
                          if (!showLabTestDropdown && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
                            e.preventDefault();
                            setShowLabTestDropdown(true);
                            return;
                          }
                          if (!showLabTestDropdown) return;
                          if (e.key === 'ArrowDown') {
                            e.preventDefault();
                            const nextIdx = Math.min(Math.max(0, labMatches.length - 1), labTestHighlightIdx + 1);
                            setLabTestHighlightIdx(nextIdx);
                            labTestListRef.current?.children[nextIdx]?.scrollIntoView({ block: 'nearest' });
                          } else if (e.key === 'ArrowUp') {
                            e.preventDefault();
                            const prevIdx = Math.max(0, labTestHighlightIdx - 1);
                            setLabTestHighlightIdx(prevIdx);
                            labTestListRef.current?.children[prevIdx]?.scrollIntoView({ block: 'nearest' });
                          } else if (e.key === 'Enter') {
                            e.preventDefault();
                            if (labMatches[labTestHighlightIdx]) {
                              selectLabMatch(labMatches[labTestHighlightIdx]);
                            } else if (labTestSearchQuery.trim()) {
                              setCustomItemName(labTestSearchQuery.trim());
                              setShowLabTestDropdown(false);
                            }
                          } else if (e.key === 'Escape') {
                            setShowLabTestDropdown(false);
                          }
                        }}
                      />
                      {labTestSearchQuery && (
                        <button
                          type="button"
                          onClick={() => {
                            setLabTestSearchQuery('');
                            setShowLabTestDropdown(false);
                          }}
                          className="absolute right-2.5 top-2 text-gray-400 hover:text-gray-600 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    {showLabTestDropdown && (
                        <div ref={labTestListRef} className="mt-1 max-h-48 overflow-y-auto rounded-xl border border-orange-200 bg-white shadow-lg divide-y divide-orange-50 z-50">
                          {labMatches.length > 0 ? (
                            labMatches.map((t, i) => {
                              const tName = t.test || t.title || t.name || 'Lab Test';
                              const tPrice = Number(t.basePrice ?? t.totalAmount ?? t.price ?? 0);
                              const isHighlighted = i === labTestHighlightIdx;
                              return (
                                <button
                                  key={t._id || i}
                                  type="button"
                                  onMouseEnter={() => setLabTestHighlightIdx(i)}
                                  onClick={() => selectLabMatch(t)}
                                  className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 cursor-pointer ${isHighlighted ? 'bg-orange-100' : 'hover:bg-orange-50'}`}
                                >
                                  <div>
                                    <span className="font-bold text-gray-900 block">{tName}</span>
                                    {t.category && <span className="text-[10px] text-gray-500">{t.category}</span>}
                                  </div>
                                  <span className="font-mono font-extrabold text-orange-600 shrink-0">₹{tPrice.toFixed(2)}</span>
                                </button>
                              );
                            })
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setCustomItemName(labTestSearchQuery.trim());
                                setShowLabTestDropdown(false);
                              }}
                              className="w-full px-3 py-2.5 text-left text-xs text-orange-700 hover:bg-orange-50 font-bold cursor-pointer"
                            >
                              Not found in catalog — click to use &ldquo;{labTestSearchQuery.trim()}&rdquo; as custom test
                            </button>
                          )}
                        </div>
                    )}
                  </div>
                  );
                })()}

                {categorySelectOption === 'BedCharge' && (() => {
                  const q = bedSearchQuery.trim().toLowerCase();
                  const bedMatches = bedsCatalog.filter(b => {
                    if (!q) return true;
                    const bedNo = (b.bedNumber || '').toLowerCase();
                    const roomType = (b.roomId?.roomType || '').toLowerCase();
                    return bedNo.includes(q) || roomType.includes(q);
                  });

                  const selectBedMatch = (b) => {
                    const bedLabel = `Bed Charge: ${b.roomId?.roomType || 'Room'} (Bed: ${b.bedNumber || 'N/A'})`;
                    const bedPrice = Number(b.pricePerDay || 0);
                    setCustomItemName(bedLabel);
                    setCustomPrice(String(bedPrice));
                    setCustomGst(bedPrice > 4999 ? '5' : '0');
                    setBedSearchQuery(bedLabel);
                    setShowBedDropdown(false);
                  };

                  return (
                  <div className="mt-2 animate-fadeIn relative">
                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                      Select Bed {loadingBedsCatalog ? '(Loading...)' : `(${bedsCatalog.length} available)`}
                    </label>
                    <div className="relative">
                      <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-gray-400" />
                      <input
                        type="text"
                        placeholder="Search bed by number or room type..."
                        className="input py-2 pl-8 pr-8 text-xs font-bold border-orange-200 focus:ring-orange-500"
                        value={bedSearchQuery}
                        onFocus={() => {
                          setShowBedDropdown(true);
                          setBedHighlightIdx(0);
                        }}
                        onChange={(e) => {
                          setBedSearchQuery(e.target.value);
                          setShowBedDropdown(true);
                          setBedHighlightIdx(0);
                        }}
                        onKeyDown={(e) => {
                          if (!showBedDropdown && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
                            e.preventDefault();
                            setShowBedDropdown(true);
                            return;
                          }
                          if (!showBedDropdown) return;
                          if (e.key === 'ArrowDown') {
                            e.preventDefault();
                            const nextIdx = Math.min(Math.max(0, bedMatches.length - 1), bedHighlightIdx + 1);
                            setBedHighlightIdx(nextIdx);
                            bedListRef.current?.children[nextIdx]?.scrollIntoView({ block: 'nearest' });
                          } else if (e.key === 'ArrowUp') {
                            e.preventDefault();
                            const prevIdx = Math.max(0, bedHighlightIdx - 1);
                            setBedHighlightIdx(prevIdx);
                            bedListRef.current?.children[prevIdx]?.scrollIntoView({ block: 'nearest' });
                          } else if (e.key === 'Enter') {
                            e.preventDefault();
                            if (bedMatches[bedHighlightIdx]) {
                              selectBedMatch(bedMatches[bedHighlightIdx]);
                            }
                          } else if (e.key === 'Escape') {
                            setShowBedDropdown(false);
                          }
                        }}
                      />
                      {bedSearchQuery && (
                        <button
                          type="button"
                          onClick={() => {
                            setBedSearchQuery('');
                            setShowBedDropdown(false);
                          }}
                          className="absolute right-2.5 top-2 text-gray-400 hover:text-gray-600 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    {showBedDropdown && (
                        <div ref={bedListRef} className="mt-1 max-h-48 overflow-y-auto rounded-xl border border-orange-200 bg-white shadow-lg divide-y divide-orange-50 z-50">
                          {bedMatches.length > 0 ? (
                            bedMatches.map((b, i) => {
                              const bedPrice = Number(b.pricePerDay || 0);
                              const isHighlighted = i === bedHighlightIdx;
                              return (
                                <button
                                  key={b._id || i}
                                  type="button"
                                  onMouseEnter={() => setBedHighlightIdx(i)}
                                  onClick={() => selectBedMatch(b)}
                                  className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 cursor-pointer ${isHighlighted ? 'bg-orange-100' : 'hover:bg-orange-50'}`}
                                >
                                  <div>
                                    <span className="font-bold text-gray-900 block">
                                      Bed {b.bedNumber || 'N/A'} {b.roomId?.roomType ? `(${b.roomId.roomType})` : ''}
                                    </span>
                                    <span className="text-[10px] text-gray-500">Status: {b.status || 'Available'}</span>
                                  </div>
                                  <span className="font-mono font-extrabold text-orange-600 shrink-0">₹{bedPrice.toFixed(2)}/day</span>
                                </button>
                              );
                            })
                          ) : (
                            <div className="px-3 py-2.5 text-xs text-gray-500 font-semibold">
                              No matching beds found — enter custom description and price below.
                            </div>
                          )}
                        </div>
                    )}
                  </div>
                  );
                })()}
              </div>

              {/* Description / Item Name */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                  Description / Item Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Enter charge description (e.g. Special Nursing, Dressing)..."
                  className="input py-2 text-xs font-bold border-orange-200"
                  value={customItemName}
                  onChange={(e) => setCustomItemName(e.target.value)}
                />
              </div>

              {/* Financial Inputs: Price, Discount, GST, Qty */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1">
                    Price (₹) *
                  </label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    placeholder="0.00"
                    className="input py-1.5 px-2.5 text-xs font-mono font-bold border-orange-200 text-right"
                    value={customPrice}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCustomPrice(val);
                      if (categorySelectOption === 'BedCharge') {
                        const num = parseFloat(val) || 0;
                        setCustomGst(num > 4999 ? '5' : '0');
                      }
                    }}
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1">
                    Discount (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    className="input py-1.5 px-2.5 text-xs font-mono font-bold border-orange-200 text-right"
                    value={customDiscount}
                    onChange={(e) => setCustomDiscount(e.target.value)}
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1">
                    GST (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    placeholder="0"
                    className="input py-1.5 px-2.5 text-xs font-mono font-bold border-orange-200 text-right"
                    value={customGst}
                    onChange={(e) => setCustomGst(e.target.value)}
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1">
                    Quantity
                  </label>
                  <input
                    type="number"
                    min="1"
                    placeholder="1"
                    className="input py-1.5 px-2.5 text-xs font-mono font-bold border-orange-200 text-center"
                    value={customQty}
                    onChange={(e) => setCustomQty(e.target.value)}
                  />
                </div>
              </div>

              {/* Date & Time */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    className="input py-1.5 px-2.5 text-xs font-bold border-orange-200"
                    value={customDate}
                    onChange={(e) => setCustomDate(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1">
                    Time
                  </label>
                  <input
                    type="time"
                    className="input py-1.5 px-2.5 text-xs font-bold border-orange-200"
                    value={customTime}
                    onChange={(e) => setCustomTime(e.target.value)}
                  />
                </div>
              </div>

              {/* Calculated Total Summary Box */}
              <div className="p-3 bg-orange-50/70 rounded-xl border border-orange-200 flex items-center justify-between text-xs font-bold">
                <span className="text-gray-700">Calculated Charge Item Total:</span>
                <span className="text-base font-black text-orange-700">
                  ₹{((Math.max(0, (parseFloat(customPrice) || 0) - Math.min(parseFloat(customPrice) || 0, parseFloat(customDiscount) || 0))) * Math.max(1, parseInt(customQty) || 1) * (1 + Math.max(0, parseFloat(customGst) || 0) / 100)).toFixed(2)}
                </span>
              </div>

              {/* Modal Action Buttons */}
              <div className="flex gap-2 justify-end border-t border-orange-100 pt-3">
                <button
                  type="button"
                  onClick={() => setShowCustomChargeModal(false)}
                  className="btn-secondary py-2 px-4 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!customItemName.trim() || !customPrice}
                  className="btn py-2 px-5 text-xs font-extrabold flex items-center gap-1.5 bg-orange-600 hover:bg-orange-700 disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="h-4 w-4" /> Add Item to Invoice
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========== MODAL 4C: ADD AMBULANCE CHARGES ========= */}
      {showAmbulanceModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 border border-red-200">
            <div className="flex items-center justify-between border-b border-red-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-red-100 text-red-700 rounded-xl">
                  <Truck className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-gray-900">Ambulance Charges</h3>
                  <p className="text-[11px] text-gray-500 font-medium">Calculate by Destination, KM &amp; Configured Rate</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAmbulanceModal(false)}
                className="p-1 hover:bg-red-50 text-gray-400 hover:text-gray-600 rounded-lg cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAddAmbulanceCharge} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase tracking-wider text-gray-600 mb-1">Service Name</label>
                  <input type="text" readOnly value="Ambulance Charges" className="input py-2 text-xs font-bold bg-gray-50 text-gray-800" />
                </div>
                <div>
                  <label className="block font-bold uppercase tracking-wider text-gray-600 mb-1">Charge Type</label>
                  <input type="text" readOnly value={ambulanceChargeType} className="input py-2 text-xs font-bold bg-gray-50 text-gray-800" />
                </div>
              </div>

              <div>
                <label className="block font-bold uppercase tracking-wider text-gray-700 mb-1">Destination</label>
                <input
                  type="text"
                  placeholder="Enter destination (e.g. City Hospital, Home)"
                  value={ambulanceDestination}
                  onChange={(e) => setAmbulanceDestination(e.target.value)}
                  className="input py-2 text-xs font-semibold border-gray-300"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase tracking-wider text-gray-700 mb-1">
                    Distance (KM) <span className="text-[10px] font-normal text-gray-400">(Optional)</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="Optional"
                    value={ambulanceKm}
                    onChange={(e) => {
                      const val = e.target.value;
                      setAmbulanceKm(val);
                      const km = parseFloat(val);
                      const rate = parseFloat(ambulanceRatePerKm);
                      if (!isNaN(km) && km > 0 && !isNaN(rate) && rate >= 0) {
                        setAmbulanceTotalPrice(String(Number((km * rate).toFixed(2))));
                      }
                    }}
                    className="input py-2 text-xs font-bold border-gray-300"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase tracking-wider text-gray-700 mb-1">Rate / KM (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={ambulanceRatePerKm}
                    onChange={(e) => {
                      const val = e.target.value;
                      setAmbulanceRatePerKm(val);
                      const km = parseFloat(ambulanceKm);
                      const rate = parseFloat(val);
                      if (!isNaN(km) && km > 0 && !isNaN(rate) && rate >= 0) {
                        setAmbulanceTotalPrice(String(Number((km * rate).toFixed(2))));
                      }
                    }}
                    className="input py-2 text-xs font-bold border-gray-300"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold uppercase tracking-wider text-emerald-800 mb-1">Total Price (₹) *</label>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  required
                  placeholder="Enter total ambulance price (e.g. 500)"
                  value={ambulanceTotalPrice}
                  onChange={(e) => setAmbulanceTotalPrice(e.target.value)}
                  className="input py-2.5 text-sm font-black border-emerald-400 bg-emerald-50/40 text-emerald-900"
                  autoFocus
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setShowAmbulanceModal(false)}
                  className="px-4 py-2 rounded-xl border border-gray-200 text-gray-700 font-bold hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="h-4 w-4" /> Add Ambulance Charges
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================================= */}
      {/* ========== MODAL 4B: ADD CONSUMABLE SERVICES (POST-TPA) POPUP ========= */}
      {showConsumableModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 space-y-4 border border-amber-200 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-amber-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-amber-100 text-amber-700 rounded-xl">
                  <Package className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-gray-900">
                    Add Consumable Services
                  </h3>
                  <p className="text-[11px] text-gray-500 font-medium">
                    Add medical consumables & procedural kits (ideal for post-TPA claim exclusions)
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setShowConsumableModal(false)}
                className="p-1 hover:bg-amber-50 text-gray-400 hover:text-gray-600 rounded-lg transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Context Notice if TPA Claim is active */}
            {(tpaAllocation > 0 || patientPreAuthList.length > 0) && (
              <div className="p-3 bg-blue-50/70 rounded-xl border border-blue-200 text-xs space-y-1">
                <div className="flex items-center justify-between font-bold text-blue-900">
                  <span className="flex items-center gap-1.5">
                    <Shield className="h-3.5 w-3.5 text-blue-600" /> TPA Cashless Claim Active
                  </span>
                  <span className="font-mono text-[11px] text-blue-700 font-extrabold">
                    {activePreAuth?.claimNumber ? `Claim #${activePreAuth.claimNumber}` : 'Pre-Auth'}
                  </span>
                </div>
                <p className="text-[10px] text-blue-700 leading-relaxed">
                  Consumables added here will be categorized under <strong>Consumable</strong>. In cashless billing, TPA covers up to the approved limit (₹{eligibleTpaCoverage.toFixed(2)}), and non-payable consumables will be automatically accounted into the patient's out-of-pocket balance.
                </p>
              </div>
            )}

            <form onSubmit={(e) => handleAddConsumableService(e, false)} className="space-y-4">
              {/* Select from Consumable Services Catalog */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700">
                    Select From Consumables Catalog
                  </label>
                  {consumableCatalog.length > 0 && (
                    <span className="text-[10px] font-bold text-amber-700">
                      {consumableCatalog.length} catalog items available
                    </span>
                  )}
                </div>
                <select
                  className="input py-2 text-xs font-bold border-amber-200 focus:ring-amber-500 cursor-pointer"
                  value={selectedConsumableItem}
                  onChange={handleConsumableSelection}
                >
                  <option value="">-- Choose from Catalog or Enter Custom Below --</option>
                  {consumableCatalog.map((c, i) => (
                    <option key={i} value={c.name}>
                      {c.name} {c.price !== undefined ? `(₹${c.price})` : ''} {c.category ? `• ${c.category}` : ''}
                    </option>
                  ))}
                  <option value="__custom__">+ Enter Custom Consumable Item Name</option>
                </select>
              </div>

              {/* Consumable Name / Description */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                  Consumable Service Description *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Surgical Gloves, IV Set, Syringe 5ml, Hygiene Kit..."
                  className="input py-2 text-xs font-bold border-amber-200"
                  value={consumableName}
                  onChange={(e) => setConsumableName(e.target.value)}
                  list="billing-consumables-datalist"
                />
                <datalist id="billing-consumables-datalist">
                  {consumableCatalog.map((c, i) => (
                    <option key={i} value={c.name} />
                  ))}
                </datalist>
              </div>

              {/* Price, Qty, GST, Discount */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1">
                    Price (₹) *
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    className="input py-1.5 px-2.5 text-xs font-mono font-bold border-amber-200 text-right"
                    value={consumablePrice}
                    onChange={(e) => setConsumablePrice(e.target.value)}
                    placeholder="0.00"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1">
                    Qty *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    className="input py-1.5 px-2.5 text-xs font-mono font-bold border-amber-200 text-center"
                    value={consumableQty}
                    onChange={(e) => setConsumableQty(e.target.value)}
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1">
                    GST (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    className="input py-1.5 px-2.5 text-xs font-mono font-bold border-amber-200 text-right"
                    value={consumableGst}
                    onChange={(e) => setConsumableGst(e.target.value)}
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1">
                    Discount (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="input py-1.5 px-2.5 text-xs font-mono font-bold border-amber-200 text-right"
                    value={consumableDiscount}
                    onChange={(e) => setConsumableDiscount(e.target.value)}
                  />
                </div>
              </div>

              {/* Date & Time */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    className="input py-1.5 px-2.5 text-xs font-bold border-amber-200"
                    value={consumableDate}
                    onChange={(e) => setConsumableDate(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1">
                    Time
                  </label>
                  <input
                    type="time"
                    className="input py-1.5 px-2.5 text-xs font-bold border-amber-200"
                    value={consumableTime}
                    onChange={(e) => setConsumableTime(e.target.value)}
                  />
                </div>
              </div>

              {/* Post-TPA / Non-Payable Tagging */}
              <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-200 flex items-start gap-2.5">
                <input
                  type="checkbox"
                  id="markNonPayableCheck"
                  checked={consumableIsNonPayable}
                  onChange={(e) => setConsumableIsNonPayable(e.target.checked)}
                  className="mt-0.5 rounded border-amber-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
                />
                <label htmlFor="markNonPayableCheck" className="text-xs cursor-pointer select-none">
                  <span className="font-extrabold text-amber-950 block">Tag as Post-TPA Consumable (Non-Payable by TPA)</span>
                  <span className="text-[10px] text-amber-700">Identifies this charge as patient-payable consumable excluded from insurance cashless coverage.</span>
                </label>
              </div>

              {/* Live Calculation Preview */}
              <div className="p-3 bg-gradient-to-r from-amber-50 via-orange-50/60 to-amber-50 rounded-xl border border-amber-200 flex items-center justify-between text-xs font-bold">
                <span className="text-gray-700">Calculated Consumable Total:</span>
                <span className="text-base font-black text-amber-800">
                  ₹{((Math.max(0, (parseFloat(consumablePrice) || 0) * Math.max(1, parseInt(consumableQty) || 1) - Math.min((parseFloat(consumablePrice) || 0) * Math.max(1, parseInt(consumableQty) || 1), parseFloat(consumableDiscount) || 0))) * (1 + Math.max(0, parseFloat(consumableGst) || 0) / 100)).toFixed(2)}
                </span>
              </div>

              {/* List of Consumables Already on this Invoice */}
              {items.filter(i => i.category === 'Consumable').length > 0 && (
                <div className="space-y-1.5 pt-1 border-t border-amber-100">
                  <div className="flex items-center justify-between text-[11px] font-bold text-gray-600">
                    <span>Consumables on this Invoice ({items.filter(i => i.category === 'Consumable').length})</span>
                    <span className="font-mono text-amber-800 font-extrabold">
                      Total: ₹{items.filter(i => i.category === 'Consumable').reduce((s, i) => s + (i.total || 0), 0).toFixed(2)}
                    </span>
                  </div>
                  <div className="max-h-24 overflow-y-auto space-y-1 pr-1">
                    {items.filter(i => i.category === 'Consumable').map((ci, cIdx) => (
                      <div key={cIdx} className="flex items-center justify-between text-[10px] bg-gray-50 p-1.5 rounded border border-gray-200">
                        <span className="font-bold text-gray-800 truncate max-w-[260px]">{ci.description || ci.name} (x{ci.quantity})</span>
                        <span className="font-mono font-bold text-gray-900">₹{Number(ci.total || 0).toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex items-center justify-between border-t border-amber-100 pt-3">
                <button
                  type="button"
                  onClick={() => setShowConsumableModal(false)}
                  className="btn-secondary py-2 px-3 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!consumableName.trim() || !consumablePrice}
                    onClick={(e) => handleAddConsumableService(e, true)}
                    className="btn-secondary py-2 px-3 text-xs font-bold text-amber-800 border-amber-300 hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
                  >
                    Add & Add Another
                  </button>
                  <button
                    type="submit"
                    disabled={!consumableName.trim() || !consumablePrice}
                    className="btn py-2 px-4 text-xs font-extrabold flex items-center gap-1.5 bg-amber-600 hover:bg-amber-700 text-white disabled:opacity-50 cursor-pointer shadow-xs"
                  >
                    <Plus className="h-4 w-4" /> Add to Invoice
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================================= */}
      {/* ============= MODAL 5: EDIT LINE ITEM POPUP MODAL ===================== */}
      {showEditLineItemModal && editingItemIdx !== null && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 border border-orange-100">
            <div className="flex items-center justify-between border-b border-orange-100 pb-3">
              <h3 className="text-base font-extrabold text-gray-900 flex items-center gap-2">
                <Pencil className="h-5 w-5 text-blue-600" /> Edit Line Item
              </h3>
              <button 
                onClick={() => { setShowEditLineItemModal(false); setEditingItemIdx(null); }}
                className="p-1 hover:bg-orange-50 text-gray-400 hover:text-gray-600 rounded-lg transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditedLineItem} className="space-y-4">
              {/* Category Badge (Read only) */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                  Category
                </label>
                <span className={`inline-block px-2.5 py-1 rounded text-xs font-black uppercase ${CATEGORY_COLORS[items[editingItemIdx]?.category] || 'bg-gray-100 text-gray-800'}`}>
                  {items[editingItemIdx]?.category}
                </span>
              </div>

              {/* Description / Item Name */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                  Description / Item Name *
                </label>
                <input
                  type="text"
                  required
                  className="input py-2 text-xs font-bold border-orange-200"
                  value={editItemDesc}
                  onChange={(e) => setEditItemDesc(e.target.value)}
                />
              </div>

              {/* Financial Inputs: Price, Discount, GST, Qty */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1">
                    Price (₹) *
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    className="input py-1.5 px-2.5 text-xs font-mono font-bold border-orange-200 text-right"
                    value={editItemPrice}
                    onChange={(e) => setEditItemPrice(e.target.value)}
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1">
                    Discount (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="input py-1.5 px-2.5 text-xs font-mono font-bold border-orange-200 text-right"
                    value={editItemDiscount}
                    onChange={(e) => setEditItemDiscount(e.target.value)}
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1">
                    GST (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    className="input py-1.5 px-2.5 text-xs font-mono font-bold border-orange-200 text-right"
                    value={editItemGst}
                    onChange={(e) => setEditItemGst(e.target.value)}
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1">
                    Quantity *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    className="input py-1.5 px-2.5 text-xs font-mono font-bold border-orange-200 text-center"
                    value={editItemQty}
                    onChange={(e) => setEditItemQty(e.target.value)}
                  />
                </div>
              </div>

              {/* Calculated Total Summary Box */}
              <div className="p-3 bg-blue-50/70 rounded-xl border border-blue-200 flex items-center justify-between text-xs font-bold">
                <span className="text-gray-700">Calculated Line Total:</span>
                <span className="text-base font-black text-blue-700">
                  ₹{((Math.max(0, (parseFloat(editItemPrice) || 0) - Math.min(parseFloat(editItemPrice) || 0, parseFloat(editItemDiscount) || 0))) * Math.max(1, parseInt(editItemQty) || 1) * (1 + Math.max(0, parseFloat(editItemGst) || 0) / 100)).toFixed(2)}
                </span>
              </div>

              {/* Modal Action Buttons */}
              <div className="flex gap-2 justify-end border-t border-orange-100 pt-3">
                <button
                  type="button"
                  onClick={() => { setShowEditLineItemModal(false); setEditingItemIdx(null); }}
                  className="btn-secondary py-2 px-4 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!editItemDesc.trim() || editItemPrice === ''}
                  className="btn py-2 px-5 text-xs font-extrabold flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                >
                  <Save className="h-4 w-4" /> Save Item Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ============= MODAL: FINAL PAYMENT COLLECTION & LEDGER POPUP ============ */}
      {showPaymentModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 space-y-4 border border-orange-100 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-orange-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-gray-900 flex items-center gap-2">
                  <Receipt className="h-5 w-5 text-orange-600" /> Final Payment Collection &amp; Ledger
                </h3>
                {selectedPatient && (
                  <p className="text-xs text-gray-500 mt-0.5">
                    Patient: <span className="font-bold text-gray-800">{selectedPatient.patientName}</span> ({formatUhid(selectedPatient.uhid)})
                  </p>
                )}
              </div>
              <button 
                type="button"
                onClick={() => setShowPaymentModal(false)}
                className="p-1 hover:bg-orange-50 text-gray-400 hover:text-gray-600 rounded-lg transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Quick Summary Bar */}
            <div className="bg-gradient-to-r from-orange-50/70 to-amber-50/70 p-3 rounded-xl border border-orange-200/80 flex items-center justify-between">
              <div>
                <span className="text-[10px] text-gray-400 font-bold uppercase block">Net Payable Amount</span>
                <span className="text-xl font-black text-orange-700">₹{netPayable.toFixed(2)}</span>
              </div>
              <div className="text-right text-xs space-y-0.5 text-gray-600">
                <p>Subtotal: <span className="font-bold">₹{subtotal.toFixed(2)}</span></p>
                <p>Advance Adjusted: <span className="font-bold text-emerald-600">₹{(advanceToAdjust || 0).toFixed(2)}</span></p>
              </div>
            </div>

            <div className="space-y-4 pt-1">
              <div>
                <label className="block text-xs font-black uppercase text-gray-600 mb-1">Select Payment Mode *</label>
                <select
                  className="input text-xs font-bold py-2.5 cursor-pointer"
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value)}
                >
                  <option value="">-- Select Payment Mode --</option>
                  {PAYMENT_MODES.map(mode => (
                    <option key={mode} value={mode}>{mode}</option>
                  ))}
                </select>
              </div>

              {/* Contextual Banner for Insurance / Cashless payment mode */}
              {paymentMode === 'Insurance' && (
                <div className="bg-blue-50/80 border border-blue-200 p-3 rounded-xl space-y-2 animate-fadeIn text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-blue-900 flex items-center gap-1.5">
                      <Shield className="h-4 w-4 text-blue-600" /> TPA Cashless Settlement Breakdown
                    </span>
                    {activePreAuth?.preauthStatus && (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-blue-100 text-blue-800 border border-blue-200">
                        {activePreAuth.preauthStatus}
                      </span>
                    )}
                  </div>

                  {activePreAuth ? (
                    <div className="space-y-1.5 text-[11px] text-gray-700">
                      <div className="flex justify-between">
                        <span className="text-gray-500">Payer / TPA:</span>
                        <span className="font-bold">{activePreAuth.insuranceCompanyId?.name} {activePreAuth.tpaId?.name ? `(${activePreAuth.tpaId?.name})` : ''}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Claim / Auth Ref:</span>
                        <span className="font-mono font-bold text-blue-700">{activePreAuth.claimNumber || 'N/A'}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-blue-200/60">
                        <div className="bg-amber-100/60 p-1.5 rounded-lg border border-amber-200">
                          <span className="text-[9px] uppercase font-bold text-amber-900 block">Patient Payable</span>
                          <span className="font-extrabold text-amber-900 text-xs">₹{calculatedPatientPayable.toFixed(2)}</span>
                        </div>
                        <div className="bg-blue-100/60 p-1.5 rounded-lg border border-blue-200">
                          <span className="text-[9px] uppercase font-bold text-blue-900 block">TPA Receivable</span>
                          <span className="font-extrabold text-blue-900 text-xs">₹{calculatedTpaReceivable.toFixed(2)}</span>
                        </div>
                      </div>
                      <div className="flex gap-1.5 pt-1 flex-wrap">
                        <button
                          type="button"
                          onClick={() => setCustomPaidAmount(String(calculatedPatientPayable))}
                          className="flex-1 text-[10px] font-bold py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-md transition cursor-pointer whitespace-nowrap"
                        >
                          Collect Patient Share (₹{calculatedPatientPayable.toFixed(2)})
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowPaymentModal(false);
                            handleOpenConsumableModal();
                          }}
                          className="text-[10px] font-bold py-1 px-2.5 bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 rounded-md transition flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          title="Add non-payable consumable services"
                        >
                          <Package className="h-3 w-3 text-amber-700" /> + Consumables
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (activePreAuth.claimNumber && !transactionRef) {
                              setTransactionRef(activePreAuth.claimNumber);
                            }
                          }}
                          className="text-[10px] font-bold py-1 px-2 bg-blue-100 hover:bg-blue-200 text-blue-800 rounded-md transition cursor-pointer whitespace-nowrap"
                        >
                          Fill Claim Ref
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-gray-500 italic">
                      No linked pre-authorization record selected. Enter insurance authorization / claim number in the reference field below.
                    </p>
                  )}
                </div>
              )}

              {/* Partial Payment Amount Received Input Box */}
              <div className="bg-gradient-to-br from-orange-50/60 to-amber-50/40 p-3.5 rounded-xl border border-orange-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-black uppercase tracking-wider text-gray-700">
                    Amount Received Now (₹)
                  </label>
                  <span className="text-[10px] font-bold text-gray-500">
                    Patient Portion: ₹{patientBalanceBeforeCounterPay.toFixed(2)}
                  </span>
                </div>
                
                <div className="flex gap-2 items-center">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max={patientBalanceBeforeCounterPay}
                    className="input py-2 text-sm font-extrabold text-gray-900 bg-white border-orange-300 focus:border-orange-500 flex-1"
                    placeholder={patientBalanceBeforeCounterPay.toFixed(2)}
                    value={customPaidAmount}
                    onChange={(e) => setCustomPaidAmount(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setCustomPaidAmount(String(patientBalanceBeforeCounterPay))}
                    className="px-3 py-2 bg-orange-500 text-white font-extrabold text-xs rounded-lg shadow-xs hover:bg-orange-600 transition cursor-pointer"
                  >
                    Full Patient Share
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomPaidAmount('0')}
                    className="px-3 py-2 bg-gray-200 text-gray-800 font-extrabold text-xs rounded-lg hover:bg-gray-300 transition cursor-pointer"
                  >
                    Unpaid / 0
                  </button>
                </div>

                {/* Live Balance 4-Pillar Summary */}
                <div className="grid grid-cols-4 gap-2 pt-2 text-center text-xs border-t border-orange-100/80">
                  <div className="bg-emerald-50/70 p-2 rounded-lg border border-emerald-200">
                    <span className="text-[9px] text-emerald-800 font-bold uppercase block">Advance</span>
                    <span className="font-extrabold text-emerald-900 text-xs">₹{advanceApplied.toFixed(2)}</span>
                  </div>
                  <div className="bg-blue-50/70 p-2 rounded-lg border border-blue-200">
                    <span className="text-[9px] text-blue-800 font-bold uppercase block">TPA Cover</span>
                    <span className="font-extrabold text-blue-900 text-xs">₹{tpaAllocation.toFixed(2)}</span>
                  </div>
                  <div className="bg-amber-50/70 p-2 rounded-lg border border-amber-200">
                    <span className="text-[9px] text-amber-800 font-bold uppercase block">Paid Now</span>
                    <span className="font-extrabold text-amber-900 text-xs">₹{patientAmountPaid.toFixed(2)}</span>
                  </div>
                  <div className={`p-2 rounded-lg border ${remainingPatientDue > 0 ? 'bg-red-50 border-red-200 text-red-700' : 'bg-gray-50 border-gray-200 text-gray-700'}`}>
                    <span className="text-[9px] uppercase font-extrabold block">Patient Due</span>
                    <span className="font-extrabold text-xs">₹{remainingPatientDue.toFixed(2)}</span>
                  </div>
                </div>

                {/* Live Reconciliation Formula Banner */}
                <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg text-center font-mono text-[10px] text-slate-700">
                  <span className="font-bold text-gray-500 uppercase mr-1">Reconciliation:</span>
                  <span className="text-emerald-700 font-bold">₹{advanceApplied.toFixed(2)}</span> (Adv) + 
                  <span className="text-amber-700 font-bold ml-1">₹{patientAmountPaid.toFixed(2)}</span> (Paid) + 
                  <span className="text-blue-700 font-bold ml-1">₹{tpaAllocation.toFixed(2)}</span> (TPA) + 
                  <span className="text-red-700 font-bold ml-1">₹{remainingPatientDue.toFixed(2)}</span> (Due) = 
                  <span className="text-gray-900 font-extrabold ml-1">₹{grandTotal.toFixed(2)}</span> (Net Bill)
                </div>

                {/* Terminal Settled Claim Notice if applicable */}
                {isRecordSettled && !hasSeparateValidClaim && (
                  <div className="p-2 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 text-[10px] flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                    <span>Linked claim is <strong>Settled & Closed</strong>. TPA Allocation remains ₹0.00. Standard patient billing applies.</span>
                  </div>
                )}
              </div>

              {/* Transaction reference if applicable */}
              {paymentMode && paymentMode !== 'Cash' && paymentMode !== 'Mixed Payment' && (
                <div className="animate-fadeIn">
                  <label className="block text-xs font-black uppercase text-gray-600 mb-1">Transaction Ref / Cheque No / Card details</label>
                  <input
                    className="input text-xs py-2 font-mono"
                    placeholder="Reference Number..."
                    value={transactionRef}
                    onChange={(e) => setTransactionRef(e.target.value)}
                  />
                </div>
              )}

              {/* Mixed payment splits */}
              {paymentMode === 'Mixed Payment' && (
                <div className="bg-orange-50/20 p-3 rounded-lg border border-orange-100 space-y-2 animate-fadeIn">
                  <span className="text-[10px] text-gray-400 font-bold block mb-1">Enter Splits (Must sum to ₹{netPayable.toFixed(2)})</span>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-[9px] text-gray-400 uppercase font-black">Cash</label>
                      <input
                        type="number"
                        min="0"
                        className="input text-xs py-1 px-1.5 font-mono font-bold"
                        value={cashSplit}
                        onChange={(e) => setCashSplit(parseFloat(e.target.value) || 0)}
                      />
                    </div>
                    <div>
                      <label className="text-[9px] text-gray-400 uppercase font-black">UPI</label>
                      <input
                        type="number"
                        min="0"
                        className="input text-xs py-1 px-1.5 font-mono font-bold"
                        value={upiSplit}
                        onChange={(e) => setUpiSplit(parseFloat(e.target.value) || 0)}
                      />
                    </div>
                    <div>
                      <label className="text-[9px] text-gray-400 uppercase font-black">Card</label>
                      <input
                        type="number"
                        min="0"
                        className="input text-xs py-1 px-1.5 font-mono font-bold"
                        value={cardSplit}
                        onChange={(e) => setCardSplit(parseFloat(e.target.value) || 0)}
                      />
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-black uppercase text-gray-600 mb-1">Notes / Remarks</label>
                <textarea
                  className="input text-xs"
                  rows={2}
                  placeholder="Add invoice notes..."
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                />
              </div>
            </div>

            <div className="pt-3 border-t border-orange-100 flex flex-col gap-2">
              {/* Warnings if disabled */}
              {Boolean(selectedPatient?.dischargeBlocked || (selectedPatient?.admissionDetails && selectedPatient?.admissionDetails?.status !== 'Discharged')) && (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded-xl text-center">
                  <p className="text-[11px] font-bold text-red-600">
                    ⚠️ Cannot Finalize Invoice: Patient is currently admitted in IPD and has not been discharged.
                  </p>
                </div>
              )}
              {!Boolean(selectedPatient?.dischargeBlocked || (selectedPatient?.admissionDetails && selectedPatient?.admissionDetails?.status !== 'Discharged')) && (subtotal <= 0 || selectedItems.length === 0) && (
                <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-center font-bold">
                  <p className="text-[11px] text-amber-700">
                    ⚠️ Cannot Finalize Invoice: OPD/IPD billing subtotal is ₹0.00 or no billable items selected.
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={handlePrintOverviewDraft}
                className="btn-secondary text-xs py-2.5 flex items-center justify-center gap-1.5 border-dashed border-orange-300 text-orange-700 hover:bg-orange-50 cursor-pointer"
              >
                <Printer className="h-4 w-4" /> Print Patient Overview
              </button>
              {requestAdminDiscount ? (
                <button
                  onClick={async () => {
                    await handleSaveBillRequest();
                    setShowPaymentModal(false);
                  }}
                  disabled={saving}
                  className="btn text-xs py-2.5 w-full bg-orange-600 hover:bg-orange-700 text-white font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Save className="h-4 w-4" /> Submit Discount Request
                </button>
              ) : (
                <div className="flex gap-2">
                  {!editingInvoiceId && (
                    <button
                      onClick={async () => {
                        await handleSaveBill(false);
                        setShowPaymentModal(false);
                      }}
                      disabled={saving}
                      className="btn-secondary text-xs py-2.5 flex-1 cursor-pointer"
                    >
                      {saving ? 'Saving...' : 'Save Draft'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      await handleSaveBill(true);
                      setShowPaymentModal(false);
                    }}
                    disabled={
                      saving || 
                      (!editingInvoiceId && Boolean(selectedPatient?.dischargeBlocked || (selectedPatient?.admissionDetails && selectedPatient?.admissionDetails?.status !== 'Discharged'))) ||
                      subtotal <= 0 || 
                      selectedItems.length === 0
                    }
                    className={`btn text-xs py-2.5 flex-1 font-extrabold transition ${
                      saving || 
                      (!editingInvoiceId && Boolean(selectedPatient?.dischargeBlocked || (selectedPatient?.admissionDetails && selectedPatient?.admissionDetails?.status !== 'Discharged'))) ||
                      subtotal <= 0 || 
                      selectedItems.length === 0
                        ? 'bg-gray-200 text-gray-400 cursor-not-allowed border-0'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                    }`}
                    title={
                      !editingInvoiceId && Boolean(selectedPatient?.dischargeBlocked || (selectedPatient?.admissionDetails && selectedPatient?.admissionDetails?.status !== 'Discharged'))
                        ? 'Discharge patient from IPD first to finalize invoice'
                        : subtotal <= 0 || selectedItems.length === 0
                        ? 'Billing subtotal must be greater than zero to finalize invoice'
                        : (editingInvoiceId ? 'Save changes to this invoice' : 'Finalize invoice')
                    }
                  >
                    {saving ? 'Processing...' : (editingInvoiceId ? 'Update Invoice' : 'Finalize Invoice')}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ===================== MODAL 1: RECORD ADVANCE DIALOG ===================== */}
      {showAdvanceModal && selectedAdvancePatient && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4 border border-orange-100">
            <div className="flex items-center justify-between border-b border-orange-100 pb-3">
              <h3 className="text-base font-extrabold text-gray-900 flex items-center gap-1.5">
                <Coins className="h-5 w-5 text-orange-500" /> Record Patient Advance
              </h3>
              <button onClick={() => setShowAdvanceModal(false)} className="p-1 hover:bg-gray-100 rounded-lg">
                <X className="h-5 w-5 text-gray-400" />
              </button>
            </div>
            
            <div className="space-y-4 text-xs font-semibold text-gray-800">
              <div className="bg-orange-50/50 p-3 rounded-lg border border-orange-100 grid grid-cols-2 gap-2 text-[11px]">
                <div className="col-span-2 border-b border-orange-100 pb-1 mb-1">
                  <p className="text-gray-500 text-[10px] font-bold uppercase tracking-wider">Patient Details</p>
                  <h4 className="font-extrabold text-gray-900 mt-0.5">{selectedAdvancePatient.patientName}</h4>
                  <p className="font-mono text-orange-700 mt-0.5">{formatUhid(selectedAdvancePatient.uhid)}</p>
                </div>
                <div>
                  <span className="text-gray-400 block font-bold uppercase tracking-wider">Date (Auto-Detected)</span>
                  <span className="font-extrabold text-gray-900">{new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                </div>
                <div>
                  <span className="text-gray-400 block font-bold uppercase tracking-wider">Time (Auto-Detected)</span>
                  <span className="font-extrabold text-gray-900">{new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}</span>
                </div>
              </div>

              <div>
                <label className="block text-[10px] uppercase text-gray-400 mb-1">Advance Amount (₹) *</label>
                <input
                  type="number"
                  min="1"
                  className="input py-2.5 font-bold font-mono text-orange-700"
                  placeholder="Enter amount in ₹..."
                  value={advanceAmountInput}
                  onChange={(e) => setAdvanceAmountInput(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase text-gray-400 mb-1">Payment Mode *</label>
                <select
                  className="input py-2.5"
                  value={advanceModeInput}
                  onChange={(e) => setAdvanceModeInput(e.target.value)}
                >
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="Credit Card">Credit Card</option>
                  <option value="Debit Card">Debit Card</option>
                  <option value="Net Banking">Net Banking</option>
                  <option value="Cheque">Cheque</option>
                  <option value="Insurance">Insurance</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] uppercase text-gray-400 mb-1">Remarks / Ledger Notes</label>
                <textarea
                  className="input"
                  rows={2}
                  placeholder="Add reference notes..."
                  value={advanceRemarksInput}
                  onChange={(e) => setAdvanceRemarksInput(e.target.value)}
                />
              </div>
            </div>

            <div className="flex gap-2 justify-end border-t border-orange-100 pt-3">
              <button
                onClick={() => setShowAdvanceModal(false)}
                className="btn-secondary py-2.5 px-4 text-xs"
                disabled={savingAdvance}
              >
                Cancel
              </button>
              <button
                onClick={handleSaveAdvancePayment}
                disabled={savingAdvance || !advanceAmountInput}
                className="btn py-2.5 px-4 text-xs"
              >
                {savingAdvance ? 'Recording...' : 'Submit Payment'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ============= MODAL: INSURANCE & CASHLESS CALCULATION PANEL ============= */}
      {/* ========================================================================= */}
      {showInsuranceModal && selectedPatient && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full p-6 space-y-4 border border-blue-100 max-h-[92vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-blue-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-blue-100 text-blue-700 rounded-xl">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-gray-900">
                    Insurance & Cashless Settlement Desk
                  </h3>
                  <p className="text-[11px] text-gray-500 font-medium">
                    Review TPA coverage, calculate deductions, and apply cashless split to ledger
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowInsuranceModal(false)}
                className="p-1.5 hover:bg-gray-100 rounded-xl text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Patient & IPD Admission Context Banner */}
            <div className="bg-gradient-to-r from-blue-50/70 via-indigo-50/40 to-slate-50 p-3.5 rounded-xl border border-blue-100 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px]">
              <div>
                <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block">Patient Name</span>
                <span className="font-extrabold text-gray-900 block truncate">{selectedPatient.patientName}</span>
                <span className="font-mono text-blue-700 text-[10px] font-bold">{formatUhid(selectedPatient.uhid)}</span>
              </div>
              <div>
                <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block">IPD / Care Admission</span>
                <span className="font-mono font-extrabold text-indigo-900 block">
                  {selectedPatient.admissionDetails?.ipdNumber || activePreAuth?.ipdAdmissionId?.ipdNumber || 'OPD / Outpatient'}
                </span>
                <span className="text-[10px] text-gray-500">
                  {selectedPatient.admissionDetails?.roomType ? `${selectedPatient.admissionDetails.roomType} (Bed: ${selectedPatient.admissionDetails.bedNumber})` : 'General Admission'}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block">Doctor in Charge</span>
                <span className="font-bold text-gray-800 block truncate">
                  {selectedPatient.doctorName || selectedPatient.admissionDetails?.doctorInCharge || 'General Staff'}
                </span>
                <span className="text-[10px] text-gray-500">{selectedPatient.gender || 'Patient'} • Age: {selectedPatient.patientAge || 'N/A'}</span>
              </div>
              <div>
                <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block">Net Bill Total</span>
                <span className="font-mono font-black text-gray-900 text-sm block">₹{netPayable.toFixed(2)}</span>
                <span className="text-[10px] text-emerald-700 font-semibold">Eligible Hospital Charges</span>
              </div>
            </div>

            {/* Case 1: No Cashless Claim / Insurance Linked */}
            {patientPreAuthList.length === 0 ? (
              <div className="p-6 bg-slate-50/80 rounded-2xl border border-slate-200 text-center space-y-4">
                <div className="mx-auto w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100 shadow-2xs">
                  <ShieldCheck className="h-6 w-6" />
                </div>
                <div className="max-w-md mx-auto space-y-1">
                  <h4 className="text-sm font-extrabold text-gray-900">No Cashless Insurance Linked</h4>
                  <p className="text-xs text-gray-500 leading-relaxed">
                    {patientInsuranceList.length > 0
                      ? `Policy on file (${patientInsuranceList[0].insuranceCompanyId?.name || 'Insurance'} #${patientInsuranceList[0].policyNumber}), but no approved cashless pre-authorization claim is linked to this bill.`
                      : 'No insurance policy or cashless claim is linked to this patient. You can link insurance or proceed with normal cash billing.'}
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowInsuranceModal(false);
                      navigate('/tpa/pre-auth');
                    }}
                    className="btn-secondary py-2.5 px-4 text-xs font-bold w-full sm:w-auto cursor-pointer"
                  >
                    Link Insurance & Claim
                  </button>
                  <button
                    type="button"
                    onClick={handleRemoveInsurance}
                    className="btn py-2.5 px-5 text-xs font-extrabold bg-blue-600 hover:bg-blue-700 text-white w-full sm:w-auto cursor-pointer shadow-xs"
                  >
                    Continue as Cash / Self-Pay Billing
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {/* 1. Claim Selector & Status Row */}
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold text-gray-700">Pre-Auth / Claim:</span>
                    {patientPreAuthList.length > 1 ? (
                      <select
                        className="input py-1 px-2 text-xs font-bold"
                        value={selectedPreAuthId}
                        onChange={(e) => setSelectedPreAuthId(e.target.value)}
                      >
                        {patientPreAuthList.map((pa, idx) => (
                          <option key={pa._id} value={pa._id}>
                            Claim #{pa.claimNumber || `PreAuth-${idx + 1}`} ({pa.preauthStatus})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="font-mono text-xs font-black text-blue-700">
                        #{activePreAuth?.claimNumber || 'PreAuth-1'}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-gray-600 font-medium">
                      {activePreAuth?.insuranceCompanyId?.name || 'TPA Partner'}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider border ${
                      activePreAuth?.preauthStatus === 'Final Authorized' ? 'bg-emerald-100 text-emerald-800 border-emerald-300' :
                      activePreAuth?.preauthStatus === 'Approved' ? 'bg-green-100 text-green-800 border-green-300' :
                      activePreAuth?.preauthStatus === 'Settled' ? 'bg-teal-100 text-teal-800 border-teal-300' :
                      'bg-amber-100 text-amber-800 border-amber-300'
                    }`}>
                      {activePreAuth?.preauthStatus}
                    </span>
                  </div>
                </div>

                {/* Status Notice if Settled or not approved */}
                {activePreAuth?.preauthStatus === 'Settled' && !hasSeparateValidClaim && (
                  <div className="p-2.5 bg-amber-50 rounded-lg border border-amber-300 text-xs text-amber-900 flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                    <span>This claim is in <strong>Settled & Closed</strong> status. Settled claims cannot be allocated to new bills.</span>
                  </div>
                )}
                {!isPreAuthValidForSettlement && !hasSeparateValidClaim && activePreAuth?.preauthStatus !== 'Settled' && (
                  <div className="p-2.5 bg-amber-50 rounded-lg border border-amber-200 text-xs text-amber-800 flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                    <span>Claim status is <strong>{activePreAuth?.preauthStatus}</strong>. Cashless allocation requires an Approved or Final Authorized claim letter.</span>
                  </div>
                )}

                {/* 2. Simple 4-Metric Grid: Total Bill, Advance Applied, Requested Claim, Approved Coverage */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="p-3 bg-white rounded-xl border border-gray-200">
                    <span className="text-[10px] text-gray-500 font-extrabold uppercase block">Total Hospital Bill</span>
                    <span className="font-mono font-black text-gray-900 text-base block mt-0.5">₹{grandTotal.toFixed(2)}</span>
                    <span className="text-[9px] text-gray-400">Net bill payable</span>
                  </div>

                  <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-200">
                    <span className="text-[10px] text-emerald-800 font-extrabold uppercase block">Advance Applied</span>
                    <span className="font-mono font-black text-emerald-900 text-base block mt-0.5">₹{advanceApplied.toFixed(2)}</span>
                    <span className="text-[9px] text-emerald-700">Deducted from bill</span>
                  </div>

                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                    <span className="text-[10px] text-slate-600 font-extrabold uppercase block">Claim Requested</span>
                    <span className="font-mono font-black text-slate-800 text-base block mt-0.5">
                      {tpaClaimAmount > 0 ? `₹${tpaClaimAmount.toFixed(2)}` : (preAuthApprovedAmount > 0 ? `₹${preAuthApprovedAmount.toFixed(2)}` : '₹0.00')}
                    </span>
                    <span className="text-[9px] text-slate-500">Submitted to TPA</span>
                  </div>

                  <div className={`p-3 rounded-xl border ${
                    finalClaimAuthAmount !== null ? 'bg-blue-50/70 border-blue-200' : 'bg-amber-50/60 border-amber-200'
                  }`}>
                    <span className={`text-[10px] font-extrabold uppercase block ${
                      finalClaimAuthAmount !== null ? 'text-blue-700' : 'text-amber-800'
                    }`}>
                      Approved Coverage
                    </span>
                    <span className={`text-base font-black block mt-0.5 ${
                      finalClaimAuthAmount !== null ? 'font-mono text-blue-900' : 'text-amber-700 italic'
                    }`}>
                      {finalClaimAuthAmount !== null
                        ? `₹${finalClaimAuthAmount.toFixed(2)}`
                        : (preAuthApprovedAmount > 0 && activePreAuth?.preauthStatus === 'Approved'
                            ? `₹${preAuthApprovedAmount.toFixed(2)}`
                            : 'Not Available')}
                    </span>
                    <span className={`text-[9px] block ${
                      finalClaimAuthAmount !== null ? 'text-blue-600' : 'text-amber-600'
                    }`}>
                      Eligible Cap: ₹{eligibleTpaCoverage.toFixed(2)}
                    </span>
                  </div>
                </div>

                {/* 3. Insurance Amount Allocation Input */}
                <div className="p-3.5 bg-blue-50/50 rounded-xl border border-blue-200 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <label className="text-xs font-black text-blue-900 block">
                        Insurance / TPA Amount to Allocate to This Bill
                      </label>
                      <p className="text-[10px] text-gray-500">
                        Adjust allocation (strictly bounded by confirmed approved limit of ₹{eligibleTpaCoverage.toFixed(2)})
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="relative w-36">
                        <span className="absolute left-2.5 top-1.5 text-gray-400 font-bold text-xs">₹</span>
                        <input
                          type="number"
                          min="0"
                          max={eligibleTpaCoverage}
                          step="0.01"
                          disabled={eligibleTpaCoverage <= 0 || isReviewAndApplySplitDisabled}
                          className="input py-1.5 pl-6 pr-2 text-xs font-mono font-bold text-right text-blue-900 bg-white"
                          placeholder={eligibleTpaCoverage.toFixed(2)}
                          value={customInsuranceAllocation}
                          onChange={(e) => setCustomInsuranceAllocation(e.target.value)}
                        />
                      </div>
                      <button
                        type="button"
                        disabled={eligibleTpaCoverage <= 0 || isReviewAndApplySplitDisabled}
                        onClick={() => setCustomInsuranceAllocation(String(eligibleTpaCoverage))}
                        className="btn-secondary py-1 px-2.5 text-[11px] font-bold text-blue-700 hover:bg-blue-100 shrink-0 cursor-pointer"
                      >
                        Max Approved
                      </button>
                    </div>
                  </div>

                  {customInsuranceAllocation !== '' && parseFloat(customInsuranceAllocation) > eligibleTpaCoverage && (
                    <div className="p-2 bg-amber-50 rounded-lg border border-amber-200 text-[11px] text-amber-800 font-bold flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                      <span>
                        Allocated amount cannot exceed verified approved coverage (₹{eligibleTpaCoverage.toFixed(2)}). Manual entries cannot invent unapproved coverage.
                      </span>
                    </div>
                  )}
                </div>

                {/* 4. Live Formula & Updated Patient Balance Preview */}
                <div className="p-3 bg-gradient-to-r from-blue-50/70 via-indigo-50/50 to-amber-50/70 rounded-xl border border-blue-200 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-extrabold uppercase text-slate-700">
                    <span>Live Patient Balance Calculation</span>
                    <span className="bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-mono font-bold">Auto-Reconciled</span>
                  </div>
                  <div className="font-mono text-xs font-bold text-slate-800 flex items-center justify-between flex-wrap gap-1 p-2 bg-white/90 rounded-lg border border-slate-200">
                    <div className="flex items-center gap-1">
                      <span>Total Bill: ₹{grandTotal.toFixed(2)}</span>
                      <span className="text-gray-400">−</span>
                      <span className="text-emerald-700">Adv: ₹{advanceApplied.toFixed(2)}</span>
                      <span className="text-gray-400">−</span>
                      <span className="text-blue-700">Ins: ₹{proposedTpaAllocation.toFixed(2)}</span>
                    </div>
                    <div className="text-sm font-black text-amber-900">
                      = Patient Due: ₹{Math.max(0, grandTotal - advanceApplied - proposedTpaAllocation).toFixed(2)}
                    </div>
                  </div>
                </div>

                {/* 5. Post-TPA Consumable Services Quick Banner */}
                <div className="p-3 bg-gradient-to-r from-amber-50/90 via-orange-50/60 to-amber-50/90 rounded-xl border border-amber-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 bg-amber-100 text-amber-800 rounded-lg shrink-0">
                      <Package className="h-4 w-4" />
                    </div>
                    <div>
                      <span className="text-xs font-black text-amber-950 block">Add Consumable Services (Post-TPA Exclusions)</span>
                      <span className="text-[10px] text-amber-800 leading-tight">Add surgical kits, gloves, syringes, or medical consumables not covered under this TPA claim.</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowInsuranceModal(false);
                      handleOpenConsumableModal();
                    }}
                    className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs rounded-lg shadow-2xs transition flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" /> + Add Consumable Services
                  </button>
                </div>

                {/* Footer Buttons */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={handleRemoveInsurance}
                    className="btn-secondary py-2 px-3 text-xs font-bold text-gray-700 hover:text-red-700 w-full sm:w-auto cursor-pointer"
                  >
                    Switch to Cash / Self-Pay
                  </button>

                  <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                    <button
                      type="button"
                      onClick={() => setShowInsuranceModal(false)}
                      className="btn-secondary py-2 px-4 text-xs font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleApplyCashlessSplit}
                      disabled={validatingCashless || isReviewAndApplySplitDisabled}
                      className={`btn py-2 px-5 text-xs font-extrabold flex items-center justify-center gap-1.5 ${
                        validatingCashless || isReviewAndApplySplitDisabled
                          ? 'bg-gray-200 text-gray-400 border-gray-300 cursor-not-allowed pointer-events-none'
                          : 'bg-blue-600 hover:bg-blue-700 text-white cursor-pointer shadow-xs hover:shadow-md'
                      }`}
                    >
                      {validatingCashless ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" /> Validating Split...
                        </>
                      ) : (
                        <>
                          <FileCheck className="h-4 w-4" /> Apply Insurance to Bill
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ======================================================================= */}
      {/* ===================== MODAL 2: CANCEL BILL DIALOG ===================== */}
      {showCancelModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4 border border-red-100">
            <div className="flex items-center justify-between border-b border-red-100 pb-3">
              <h3 className="text-base font-extrabold text-red-800 flex items-center gap-1.5">
                <Ban className="h-5 w-5" /> Cancel Finalized Invoice
              </h3>
              <button onClick={() => setShowCancelModal(false)} className="p-1 hover:bg-gray-100 rounded-lg">
                <X className="h-5 w-5 text-gray-400" />
              </button>
            </div>
            
            <div className="space-y-3">
              <p className="text-xs text-gray-600 leading-relaxed">
                Cancelling this invoice will mark it permanently as <span className="font-bold text-red-600">Cancelled</span>. Any applied patient advance adjustments associated with this invoice will automatically revert to <span className="font-bold text-green-600">Available</span> status.
              </p>
              
              <div>
                <label className="block text-[10px] font-black uppercase text-gray-400 mb-1">Cancellation Reason *</label>
                <textarea
                  className="input text-xs"
                  rows={3}
                  placeholder="Enter cancellation reason for audit trails..."
                  value={cancelRemarks}
                  onChange={(e) => setCancelRemarks(e.target.value)}
                />
              </div>
            </div>

            <div className="flex gap-2 justify-end pt-2">
              <button
                onClick={() => setShowCancelModal(false)}
                className="btn-secondary py-2.5 px-4 text-xs"
                disabled={cancelling}
              >
                Go Back
              </button>
              <button
                onClick={handleConfirmCancel}
                disabled={cancelling || !cancelRemarks.trim()}
                className="btn py-2.5 px-4 text-xs bg-red-600 hover:bg-red-700"
              >
                {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ===================== MODAL 3: PRINT PREVIEW DRAWER ===================== */}
      {showPrintModal && printBillObj && (() => {
        const hasItemDiscounts = (printBillObj.items || []).some(item => (item.discountAmount || 0) > 0);
        const totalItemDiscounts = (printBillObj.items || []).reduce((sum, item) => sum + (item.discountAmount || 0), 0);
        const actualGrossSubtotal = (printBillObj.items || []).reduce((sum, item) => sum + ((item.price || 0) * item.quantity), 0);
        const generalDiscountAmount = Math.max(0, (printBillObj.discountAmount || 0) - totalItemDiscounts);
        const footerColSpan = hasItemDiscounts ? 7 : 6;
        return (
          <div className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center z-50 p-4 overflow-y-auto animate-fadeIn print:fixed print:inset-0 print:p-0 print:m-0 print:bg-white print:backdrop-blur-none print:overflow-visible print:block">
            <div className="bg-gray-100 rounded-2xl shadow-2xl max-w-4xl w-full flex flex-col h-[90vh] print:bg-white print:shadow-none print:max-w-none print:w-full print:h-auto print:border-none print:rounded-none print:overflow-visible print:block">
              
              {/* Modal Header */}
              <div className="bg-white border-b border-gray-200 px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0 rounded-t-2xl print:hidden">
                <div className="flex items-center gap-2">
                  <Printer className="h-5 w-5 text-orange-500" />
                  <div>
                    <h3 className="font-black text-gray-900 text-sm">Invoice No: {printBillObj.invoiceNo || printBillObj.billNo}</h3>
                    <p className="text-[10px] text-gray-500">Select formatting layout before printing or exporting</p>
                  </div>
                </div>

                {/* Layout & Letterhead Switcher */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex bg-gray-100 p-0.5 rounded-lg border border-gray-200 w-fit text-xs font-bold">
                    <button
                      onClick={() => setPrintLayoutTab('invoice')}
                      className={`px-3 py-1.5 rounded-md transition-all cursor-pointer ${
                        printLayoutTab === 'invoice' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500'
                      }`}
                    >
                      Standard Tax Invoice
                    </button>
                    <button
                      onClick={() => setPrintLayoutTab('summary')}
                      className={`px-3 py-1.5 rounded-md transition-all cursor-pointer ${
                        printLayoutTab === 'summary' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500'
                      }`}
                    >
                      Bill Summary Ledger
                    </button>
                  </div>

                  <select
                    value={invoiceLetterheadMode}
                    onChange={(e) => setInvoiceLetterheadMode(e.target.value)}
                    className="text-xs font-bold border border-gray-200 rounded-lg px-2.5 py-1.5 bg-gray-50 text-gray-800 cursor-pointer"
                    title="Select Header Style for Invoice / Ledger Print"
                  >
                    <option value="system">System Letterhead</option>
                    <option value="photo">Photo Letterhead</option>
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <button onClick={handleDownloadPDF} className="btn-secondary py-2 px-3 text-xs flex items-center gap-1">
                    <Download className="h-3.5 w-3.5" /> PDF
                  </button>
                  <button onClick={handlePrintAction} className="btn py-2 px-4 text-xs flex items-center gap-1">
                    <Printer className="h-3.5 w-3.5" /> Print Out
                  </button>
                  <button onClick={() => setShowPrintModal(false)} className="p-2 bg-gray-100 hover:bg-gray-200 rounded-full">
                    <X className="h-4.5 w-4.5 text-gray-500" />
                  </button>
                </div>
              </div>

              {/* Print Area Preview Container */}
              <div className="flex-1 overflow-y-auto p-8 flex justify-center bg-gray-200/50 print:bg-white print:p-0 print:m-0 print:overflow-visible print:block">
                <div
                  ref={printAreaRef}
                  className="a4-receipt bg-white shadow-lg w-[210mm] min-h-[297mm] p-10 border border-gray-300 relative text-gray-900 overflow-hidden text-left leading-normal print:w-full print:max-w-none print:min-h-0 print:shadow-none print:border-none print:p-0 print:m-0 print:overflow-visible"
                  id="invoice-print-area"
                >
                  {/* Printout stylesheet rules */}
                  <style>{`
                    @media print {
                      @page {
                        size: A4 portrait;
                        margin: 5px 8mm 8mm 8mm;
                      }
                      body * {
                        visibility: hidden !important;
                      }
                      #invoice-print-area,
                      #invoice-print-area * {
                        visibility: visible !important;
                      }
                      #invoice-print-area {
                        display: block !important;
                        position: absolute !important;
                        left: 0 !important;
                        top: 0 !important;
                        width: 100% !important;
                        max-width: 100% !important;
                        min-height: auto !important;
                        margin: 0 !important;
                        padding: 5px 4mm 2mm 4mm !important;
                        border: none !important;
                        box-shadow: none !important;
                        overflow: visible !important;
                        box-sizing: border-box !important;
                      }
                      .print\\:hidden,
                      .print\\:hidden * {
                        display: none !important;
                      }
                    }
                    #invoice-print-area {
                      font-family: 'Inter', 'Helvetica Neue', Helvetica, Arial, sans-serif !important;
                      color: #000000 !important;
                      background-color: #ffffff !important;
                    }
                    #invoice-print-area * {
                      color: #000000 !important;
                      border-color: #000000 !important;
                    }
                    #invoice-print-area table {
                      width: 100%;
                      border-collapse: collapse;
                      margin-top: 15px;
                    }
                    #invoice-print-area th {
                      border: 1px solid #000000;
                      padding: 8px 10px;
                      font-weight: 800;
                      text-align: left;
                      font-size: 11px;
                      background-color: transparent !important;
                      -webkit-print-color-adjust: exact;
                      print-color-adjust: exact;
                    }
                    #invoice-print-area td {
                      border: 1px solid #000000;
                      padding: 8px 10px;
                      font-size: 11px;
                    }
                    #invoice-print-area .meta-label {
                      font-weight: 800;
                    }
                    #invoice-print-area .logo-grayscale {
                      filter: grayscale(100%) !important;
                      -webkit-filter: grayscale(100%) !important;
                    }
                  `}</style>

                  {/* Hospital Header */}
                  {(() => {
                    const photoLhUrl = hospitalSettingsData?.letterheadImageUrl || hospitalInfo?.letterheadImageUrl;
                    const rawH = Number(hospitalSettingsData?.letterheadHeaderHeight || hospitalInfo?.letterheadHeaderHeight || 4.2);
                    const photoLhHeightPx = rawH <= 20 ? Math.round(rawH * 28) : rawH;
                    if (invoiceLetterheadMode === 'photo' && photoLhUrl) {
                      return (
                        <div className="border-b-2 border-black pb-3 mb-2">
                          <img
                            src={photoLhUrl}
                            alt="Hospital Letterhead"
                            className="w-full object-contain block"
                            style={{ width: '100%', maxHeight: `${photoLhHeightPx}px`, height: 'auto' }}
                          />
                        </div>
                      );
                    }
                    return (
                      <div className="border-b-2 border-black pb-4 flex justify-between items-start gap-4">
                        <div className="flex items-center gap-4">
                          {hospitalInfo?.logoUrl && (
                            <img
                              src={hospitalInfo.logoUrl}
                              alt="Hospital Logo"
                              className="h-16 w-16 object-contain logo-grayscale"
                            />
                          )}
                          <div>
                            <h1 className="text-xl font-black uppercase tracking-tight">{hospitalInfo?.hospitalName || 'HOSPITAL NAME'}</h1>
                            {hospitalInfo?.hospitalHeading && <p className="text-[10px] font-bold text-gray-600 -mt-0.5">{hospitalInfo.hospitalHeading}</p>}
                            <p className="text-[10px] text-gray-600 mt-1 max-w-sm">{hospitalInfo?.address || ''}</p>
                          </div>
                        </div>
                        <div className="text-right text-[10px] text-gray-700 space-y-0.5 font-semibold">
                          {hospitalInfo?.phoneNumbers?.length > 0 && <p>Phone: {hospitalInfo.phoneNumbers.join(', ')}</p>}
                          {hospitalInfo?.emailAddress && <p>Email: {hospitalInfo.emailAddress}</p>}
                          {hospitalInfo?.dlNumber && <p>DL No: {hospitalInfo.dlNumber}</p>}
                          {hospitalInfo?.website && <p>Website: {hospitalInfo.website}</p>}
                          {hospitalInfo?.gstNumber && <p>GSTIN: {hospitalInfo.gstNumber}</p>}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Invoice Title */}
                  <div className="text-center my-6">
                    <h2 className="text-base font-black uppercase tracking-widest border-b border-black w-fit mx-auto pb-0.5">
                      {printLayoutTab === 'invoice' ? 'TAX INVOICE' : 'BILL SUMMARY LEDGER'}
                    </h2>
                    {printBillObj.status === 'Cancelled' && (
                      <div className="text-red-600 text-xs font-black mt-1 uppercase border-2 border-red-600 px-3 py-1 rounded w-fit mx-auto animate-pulse">
                        Cancelled Invoice
                      </div>
                    )}
                  </div>

                  {/* Patient & Invoice Meta Information Block */}
                  <div className="grid grid-cols-2 gap-6 text-[11px] mb-6">
                    <div className="space-y-1 p-3 rounded border border-gray-300">
                      <h3 className="font-extrabold text-xs border-b border-gray-300 pb-1 uppercase">Patient Details</h3>
                      <p><span className="meta-label">Patient Name:</span> {printBillObj.patientName}</p>
                      <p><span className="meta-label">UHID:</span> <span className="font-mono">{formatUhid(printBillObj.uhid)}</span></p>
                      <p><span className="meta-label">Age / Gender:</span> {printBillObj.patientAge ? `${printBillObj.patientAge} Years` : 'N/A'} / {printBillObj.patientGender}</p>
                      <p><span className="meta-label">Mobile:</span> {printBillObj.patientMobile || '-'}</p>
                    </div>
                    
                    <div className="space-y-1 p-3 rounded border border-gray-300">
                      <h3 className="font-extrabold text-xs border-b border-gray-300 pb-1 uppercase">Invoice Metadata</h3>
                      <p><span className="meta-label">Invoice No:</span> <span className="font-mono font-bold">{printBillObj.invoiceNo || printBillObj.billNo}</span></p>
                      <p><span className="meta-label">Date & Time:</span> {new Date(printBillObj.createdAt).toLocaleString('en-IN')}</p>
                      <p><span className="meta-label">Consulting Doctor:</span> {printBillObj.doctorName || selectedPatient?.doctorName || 'General Staff'}</p>
                      {selectedPatient?.admissionDetails?.ipdNumber && (
                        <p><span className="meta-label">IPD Number:</span> {selectedPatient.admissionDetails.ipdNumber}</p>
                      )}
                    </div>
                  </div>

                  {/* Charges Table */}
                  <table>
                    <thead>
                      {hasItemDiscounts ? (
                        <tr>
                          <th className="w-12 text-center">Sr No</th>
                          <th>Service Name</th>
                          <th>Category</th>
                          <th className="text-right w-12">Qty</th>
                          <th className="text-right w-20">Rate</th>
                          <th className="text-right w-20">Discount</th>
                          <th className="text-right w-16">GST (%)</th>
                          <th className="text-right w-24">Amount</th>
                        </tr>
                      ) : (
                        <tr>
                          <th className="w-12 text-center">Sr No</th>
                          <th>Service Name</th>
                          <th>Category</th>
                          <th className="text-right w-16">Quantity</th>
                          <th className="text-right w-20">Rate</th>
                          <th className="text-right w-20">GST (%)</th>
                          <th className="text-right w-24">Amount</th>
                        </tr>
                      )}
                    </thead>
                    <tbody>
                      {(printBillObj.items || []).map((item, idx) => {
                        const itemDisc = item.discountAmount || 0;
                        return hasItemDiscounts ? (
                          <tr key={idx}>
                            <td className="text-center">{idx + 1}</td>
                            <td className="font-bold">{item.description}</td>
                            <td>{item.category}</td>
                            <td className="text-right">{item.quantity}</td>
                            <td className="text-right font-mono">₹{(item.price || 0).toFixed(2)}</td>
                            <td className="text-right font-mono text-green-700">{itemDisc > 0 ? `₹${itemDisc.toFixed(2)}` : '—'}</td>
                            <td className="text-right font-mono">{item.gstPercentage || 0}%</td>
                            <td className="text-right font-mono font-bold">₹{(item.total || 0).toFixed(2)}</td>
                          </tr>
                        ) : (
                          <tr key={idx}>
                            <td className="text-center">{idx + 1}</td>
                            <td className="font-bold">{item.description}</td>
                            <td>{item.category}</td>
                            <td className="text-right">{item.quantity}</td>
                            <td className="text-right font-mono">₹{(item.price || 0).toFixed(2)}</td>
                            <td className="text-right font-mono">{item.gstPercentage || 0}%</td>
                            <td className="text-right font-mono font-bold">₹{(item.total || 0).toFixed(2)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot className="font-bold text-[11px] font-mono">
                      {hasItemDiscounts ? (
                        <>
                          <tr>
                            <td colSpan={footerColSpan} className="text-right border-r-0">Gross Total (Before Discount):</td>
                            <td className="text-right border-l-0">₹{actualGrossSubtotal.toFixed(2)}</td>
                          </tr>
                          <tr>
                            <td colSpan={footerColSpan} className="text-right border-r-0">Item-wise Discount:</td>
                            <td className="text-right border-l-0 text-green-700">- ₹{totalItemDiscounts.toFixed(2)}</td>
                          </tr>
                          <tr>
                            <td colSpan={footerColSpan} className="text-right border-r-0">Subtotal after Item Discount:</td>
                            <td className="text-right border-l-0">₹{(printBillObj.subtotal || 0).toFixed(2)}</td>
                          </tr>
                        </>
                      ) : (
                        <tr>
                          <td colSpan={footerColSpan} className="text-right border-r-0">Gross Subtotal:</td>
                          <td className="text-right border-l-0">₹{(printBillObj.subtotal || 0).toFixed(2)}</td>
                        </tr>
                      )}
                      {printBillObj.gstPercentage > 0 && (
                        <tr>
                          <td colSpan={footerColSpan} className="text-right border-r-0">GST ({printBillObj.gstPercentage}%):</td>
                          <td className="text-right border-l-0">+ ₹{(printBillObj.gstAmount || 0).toFixed(2)}</td>
                        </tr>
                      )}
                      {generalDiscountAmount > 0 && (
                        <tr>
                          <td colSpan={footerColSpan} className="text-right border-r-0">
                            {printBillObj.discountPercentage > 0 
                              ? `General Discount (${printBillObj.discountPercentage}%):` 
                              : 'General Discount:'}
                          </td>
                          <td className="text-right border-l-0 text-green-700">- ₹{generalDiscountAmount.toFixed(2)}</td>
                        </tr>
                      )}
                      {!hasItemDiscounts && printBillObj.discountAmount > 0 && (
                        <tr>
                          <td colSpan={footerColSpan} className="text-right border-r-0">Discount:</td>
                          <td className="text-right border-l-0 text-green-700">- ₹{(printBillObj.discountAmount || 0).toFixed(2)}</td>
                        </tr>
                      )}
                      <tr className="text-[12px] font-black uppercase">
                        <td colSpan={footerColSpan} className="text-right border-r-0">Net Hospital Bill:</td>
                        <td className="text-right border-l-0">₹{(printBillObj.grandTotal || 0).toFixed(2)}</td>
                      </tr>

                      {printBillObj.advanceAdjusted > 0 && (
                        <tr className="text-emerald-800 font-bold">
                          <td colSpan={footerColSpan} className="text-right border-r-0">Less: Advance Payment Applied:</td>
                          <td className="text-right border-l-0 text-emerald-800">- ₹{(printBillObj.advanceAdjusted || 0).toFixed(2)}</td>
                        </tr>
                      )}

                      {(printBillObj.insuranceAllocation > 0 || (printBillObj.paymentMode === 'Insurance' && (printBillObj.tpaReceivable || 0) > 0)) && (
                        <tr className="text-blue-800 font-bold">
                          <td colSpan={footerColSpan} className="text-right border-r-0">
                            Less: Insurance / TPA Amount Applied{printBillObj.transactionRef ? ` (${printBillObj.transactionRef})` : ''}:
                          </td>
                          <td className="text-right border-l-0 text-blue-800 font-bold">
                            - ₹{(printBillObj.insuranceAllocation || printBillObj.tpaReceivable || 0).toFixed(2)}
                          </td>
                        </tr>
                      )}

                      {(printBillObj.amountPaid || 0) > 0 && (
                        <tr className="font-extrabold text-emerald-900">
                          <td colSpan={footerColSpan} className="text-right border-r-0">Less: Patient Payments Applied:</td>
                          <td className="text-right border-l-0">- ₹{(printBillObj.amountPaid || 0).toFixed(2)}</td>
                        </tr>
                      )}

                      <tr className="font-black text-amber-900 text-[13px] border-t-2 border-black">
                        <td colSpan={footerColSpan} className="text-right border-r-0">Patient Amount Due:</td>
                        <td className="text-right border-l-0 font-black">
                          ₹{(printBillObj.patientDue !== undefined ? printBillObj.patientDue : (printBillObj.dueAmount || 0)).toFixed(2)}
                        </td>
                      </tr>

                      {(printBillObj.tpaReceivable > 0 || printBillObj.insuranceAllocation > 0) && (
                        <tr className="text-blue-900 font-semibold text-[10px]">
                          <td colSpan={footerColSpan} className="text-right border-r-0">Remaining TPA Receivable from Insurer:</td>
                          <td className="text-right border-l-0 font-mono font-bold">
                            ₹{(printBillObj.tpaReceivable || printBillObj.insuranceAllocation || 0).toFixed(2)}
                          </td>
                        </tr>
                      )}

                      <tr className="font-extrabold uppercase text-[10px] border-t border-black">
                        <td colSpan={footerColSpan} className="text-right border-r-0">Payment Status:</td>
                        <td className={`text-right border-l-0 font-black ${
                          printBillObj.paymentStatus === 'Paid' ? 'text-green-700' : (printBillObj.paymentStatus === 'Partially Paid' ? 'text-amber-700' : 'text-red-700')
                        }`}>
                          {printBillObj.paymentStatus || 'Unpaid'}
                        </td>
                      </tr>
                    </tfoot>
                  </table>

                  {/* Payment & Settlement Reconciliation Box */}
                  <div className="mt-3 p-3 bg-gray-50 border border-gray-300 rounded text-xs space-y-1">
                    <div className="font-extrabold uppercase text-[10px] text-gray-700 flex justify-between items-center">
                      <span>Billing & Settlement Reconciliation</span>
                      <span className="text-[9px] font-mono text-emerald-800 bg-emerald-100 px-1 py-0.2 rounded font-bold">Reconciled to Net Bill</span>
                    </div>
                    <div className="font-mono text-[10px] text-gray-800 flex flex-wrap items-center gap-1.5 pt-1 border-t border-gray-200">
                      <span>Net Hospital Bill: <strong>₹{(printBillObj.grandTotal || 0).toFixed(2)}</strong></span>
                      <span>−</span>
                      <span>Advance Applied: <strong>₹{(printBillObj.advanceAdjusted || 0).toFixed(2)}</strong></span>
                      <span>−</span>
                      <span>Insurance Applied: <strong>₹{(printBillObj.insuranceAllocation || printBillObj.tpaReceivable || 0).toFixed(2)}</strong></span>
                      <span>−</span>
                      <span>Patient Paid: <strong>₹{(printBillObj.amountPaid || 0).toFixed(2)}</strong></span>
                      <span>=</span>
                      <span className="font-black text-amber-900">Patient Amount Due: ₹{(printBillObj.patientDue !== undefined ? printBillObj.patientDue : (printBillObj.dueAmount || 0)).toFixed(2)}</span>
                    </div>
                  </div>

                  {/* Complete Advance Payments Table shown only in Bill Summary */}
                  {printLayoutTab === 'summary' && allPatientAdvances.length > 0 && (
                    <div className="mt-6">
                      <h4 className="font-extrabold uppercase text-xs border-b border-black pb-1 mb-2">Advance Payments Ledger</h4>
                      <table>
                        <thead>
                          <tr>
                            <th className="text-center w-12">Sr No</th>
                            <th>Date & Time</th>
                            <th>Payment Mode</th>
                            <th>Remarks</th>
                            <th>Status</th>
                            <th className="text-right w-28">Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          {allPatientAdvances.map((adv, aIdx) => (
                            <tr key={adv._id}>
                              <td className="text-center">{aIdx + 1}</td>
                              <td>{new Date(adv.createdAt).toLocaleString('en-IN')}</td>
                              <td className="font-bold text-gray-750">{adv.paymentMode}</td>
                              <td className="italic text-gray-500">{adv.remarks || 'No remarks'}</td>
                              <td>
                                <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                                  adv.isAdjusted ? 'bg-green-100 text-green-800' : 'bg-orange-100 text-orange-850'
                                }`}>
                                  {adv.isAdjusted ? 'Adjusted' : 'Available'}
                                </span>
                              </td>
                              <td className="text-right font-mono font-bold">₹{(adv.amount || 0).toFixed(2)}</td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot className="font-bold font-mono text-[11px]">
                          <tr>
                            <td colSpan="5" className="text-right border-r-0">Total Advance Collected:</td>
                            <td className="text-right border-l-0">
                              ₹{allPatientAdvances.reduce((sum, a) => sum + a.amount, 0).toFixed(2)}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  )}

                  {/* Additional payment history shown only in Bill Summary */}
                  {printLayoutTab === 'summary' && (
                    <div className="mt-6 text-[10px] space-y-2 border border-gray-300 p-3 rounded">
                      <h4 className="font-extrabold uppercase text-xs border-b border-gray-200 pb-1">Payment & Adjustment History</h4>
                      <p><span className="font-bold">Payment Mode:</span> {printBillObj.paymentMode || 'N/A'}</p>
                      {printBillObj.transactionRef && <p><span className="font-bold">Transaction Ref:</span> {printBillObj.transactionRef}</p>}
                      {printBillObj.paymentMode === 'Mixed Payment' && printBillObj.mixedPayments?.length > 0 && (
                        <p>
                          <span className="font-bold">Mixed Payment Split:</span>{' '}
                          {printBillObj.mixedPayments.map(p => `${p.method}: ₹${p.amount.toFixed(2)}`).join(' | ')}
                        </p>
                      )}
                      {printBillObj.remarks && <p><span className="font-bold">Invoice Remarks:</span> {printBillObj.remarks}</p>}
                    </div>
                  )}

                  {/* Footer Declaration */}
                  {hospitalInfo?.invoiceFooterMessage ? (
                    <p className="text-[10px] text-gray-500 italic mt-8 text-center">{hospitalInfo.invoiceFooterMessage}</p>
                  ) : (
                    <p className="text-[9px] text-gray-400 italic mt-8 text-center">Computer generated document. Signature not required unless manual stamp is present.</p>
                  )}

                  {/* Bottom Signatures Block */}
                  <div className="mt-12 border-t border-gray-300 pt-6">
                    <div className="grid grid-cols-3 gap-4 text-[10px] text-center font-bold">
                      <div className="text-left">
                        <p className="text-gray-400 text-[9px] uppercase font-black mb-6">Prepared By</p>
                        <p className="text-gray-800">{printBillObj.createdBy?.doctorName || printBillObj.createdBy?.username || '-'}</p>
                      </div>
                      <div>
                        <p className="text-gray-400 text-[9px] uppercase font-black mb-6">Patient Signature</p>
                        <div className="border-b border-gray-300 w-3/4 mx-auto mt-6"></div>
                      </div>
                      <div className="text-right">
                        <p className="text-gray-400 text-[9px] uppercase font-black mb-6">Authorized Stamp & Sign</p>
                        <div className="border-b border-gray-300 w-3/4 ml-auto mt-6"></div>
                      </div>
                    </div>
                  </div>

                </div>
              </div>

            </div>
          </div>
        );
      })()}

      {/* Advance Payment Receipt Modal with Letterhead */}
      <AdvanceReceiptModal
        isOpen={showAdvanceReceiptModal}
        onClose={() => {
          setShowAdvanceReceiptModal(false);
          setAdvanceReceiptData(null);
        }}
        advanceData={advanceReceiptData}
        hospitalInfo={hospitalInfo}
      />

    </div>
  );
};

export default BillingPage;
