import { useState, useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import client from '../api/client';
import {
  LayoutDashboard,
  UserPlus,
  Users,
  FolderHeart,
  ClipboardList,
  FlaskConical,
  Activity,
  MapPin,
  History,
  FileText,
  Settings,
  BadgeIndianRupee,
  HeartPulse,
  CheckCircle,
  Bed,
  Package,
  Pill,
  Scissors,
  CalendarDays,
  Bandage,
  Upload,
  AlertTriangle,
  RotateCcw,
  BarChart3,
  Plus,
  Percent,
  Truck,
  Droplets,
  Clock,
  DoorOpen,
  Trash2,
  ChevronDown,
  ChevronRight,
  CreditCard,
  CalendarCheck,
  Fingerprint,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  ExternalLink,
  Stethoscope,
  ShieldCheck,
  ShieldAlert,
  FileCheck,
  ClipboardCheck
} from 'lucide-react';
import { getLabsPortalUrl } from '../utils/moduleRoutes';

const Sidebar = () => {
  const { user, hasAccess } = useAuth();
  const location = useLocation();
  const currentLabSection = new URLSearchParams(location.search).get('section') || 'dashboard';
  const currentPharmacySection = new URLSearchParams(location.search).get('section') || 'dashboard';
  
  const [billingExpanded, setBillingExpanded] = useState(
    currentPharmacySection === 'new-bill' || currentPharmacySection === 'walk-in-billing'
  );

  // Dynamic Sidebar State (Pinned / Hover / Auto-collapse)
  const [isPinned, setIsPinned] = useState(() => {
    return localStorage.getItem('sidebar_pinned') === 'true';
  });
  const [isHovered, setIsHovered] = useState(false);
  const [receptionAccountsEnabled, setReceptionAccountsEnabled] = useState(true);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    client.get('/admin/hospital-settings')
      .then(({ data }) => {
        if (!cancelled && data?.exists && data?.data && data.data.receptionAccountsEnabled !== undefined) {
          setReceptionAccountsEnabled(Boolean(data.data.receptionAccountsEnabled));
        }
      })
      .catch(() => {});

    const onSettingsUpdated = (e) => {
      if (e?.detail && e.detail.receptionAccountsEnabled !== undefined) {
        setReceptionAccountsEnabled(Boolean(e.detail.receptionAccountsEnabled));
      }
    };
    window.addEventListener('hospital-settings-updated', onSettingsUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener('hospital-settings-updated', onSettingsUpdated);
    };
  }, [user]);

  const isExpanded = isPinned || isHovered;

  const canHoverExpand = () => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth >= 1024 && window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches;
  };

  const togglePin = () => {
    setIsPinned(prev => {
      const next = !prev;
      localStorage.setItem('sidebar_pinned', String(next));
      if (!next) {
        setIsHovered(false);
      }
      return next;
    });
  };

  const handleExpandClick = () => {
    setIsPinned(true);
    localStorage.setItem('sidebar_pinned', 'true');
  };

  const handleOptionClick = () => {
    if (!isPinned) {
      setIsHovered(false);
    }
  };

  if (!user) return null;

  const adminLinks = [
    { to: '/admin', label: 'Admin Dashboard', icon: LayoutDashboard },
    { to: '/admin/users', label: 'User Management', icon: UserPlus },
    { to: '/admin/departments', label: 'Manage Depts', icon: FolderHeart },
    { to: '/admin/hospital-settings', label: 'Hospital Settings', icon: Settings },
    { to: '/admin/room-settings', label: 'IPD Settings', icon: Bed },
    { to: '/admin/consumable-services', label: 'Consumable Services', icon: Package },
    { to: '/admin/ot-settings', label: 'OT Settings', icon: Scissors },
    { to: '/admin/same-day-care', label: 'Same Day Care Settings', icon: Bandage },
    { to: '/reception/visiting-specialists', label: 'Visiting Specialists', icon: Stethoscope },
    { to: '/admin/pharmacy-settings', label: 'Pharmacy Settings', icon: Settings },
    ...(user?.allowClinicSetting ? [{ to: '/admin/clinic-settings', label: 'Clinic Settings', icon: Stethoscope }] : []),
    { to: '/admin/delete-data', label: 'Delete Data', icon: Trash2 },
  ];

  const receptionLinks = [
    { to: '/reception/register', label: 'Register Patient', icon: ClipboardList },
    { to: '/reception/visiting-specialists', label: 'Visiting Specialists', icon: Stethoscope },
    { to: '/reception/lab-billing', label: 'New Bill (Lab)', icon: FlaskConical },
    { to: '/reception/patients', label: 'Patient List', icon: Users },
    { to: '/reception/follow-ups', label: 'Patient Follow-Ups Tracking', icon: CalendarCheck },
    { to: '/reception/abha', label: 'ABHA Services', icon: Fingerprint },
    { to: '/reception/print-prescription', label: 'Print Prescription', icon: Printer },
    { to: '/reception/admit-patient', label: 'Admit Patient', icon: Bed },
    { to: '/reception/advance-payment', label: 'IPD Advance Payment', icon: BadgeIndianRupee },
    ...(receptionAccountsEnabled ? [{ to: '/reception/accounts', label: 'Accounts & Closing', icon: ClipboardList }] : []),
  ];

  const doctorLinks = [
    { to: '/doctor', label: 'Doctor Dashboard', icon: Activity },
    { to: '/doctor/patients', label: 'All Patients', icon: Users },
    { to: '/doctor/ipd-patients', label: 'IPD Patients', icon: Bed },
    { to: '/doctor/ot-patients', label: 'OT Patients', icon: Scissors },
    { to: '/doctor/completed', label: 'Completed Consultations', icon: CheckCircle },
    { to: '/doctor/discharge-requests', label: 'Discharge Requests', icon: DoorOpen },
    { to: '/doctor/medicine-packs', label: 'Medicine Packs', icon: Package },
    { to: '/doctor/edit-print-rx', label: 'Edit Print Rx', icon: Printer },
  ];

  const labLinks = [
    { to: '/lab?section=dashboard', section: 'dashboard', label: 'Dashboard', icon: Activity },
    { to: '/lab?section=tracking', section: 'tracking', label: 'Patient Tracking', icon: MapPin },
    { to: '/lab?section=history', section: 'history', label: 'Patient History', icon: History },
    { to: '/lab?section=reports', section: 'reports', label: 'Reports', icon: FileText },
    { to: '/lab?section=settings', section: 'settings', label: 'Lab Settings', icon: Settings },
    { to: '/lab?section=billing', section: 'billing', label: 'Billing', icon: BadgeIndianRupee },
  ];

  const pharmacyLinks = [
    { to: '/pharmacy?section=dashboard', section: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/pharmacy?section=opd-prescriptions', section: 'opd-prescriptions', label: 'OPD Prescriptions', icon: ClipboardList },
    { section: 'billing-group', label: 'Billing', icon: BadgeIndianRupee },
    { to: '/pharmacy?section=sales-history', section: 'sales-history', label: 'Sales History', icon: FileText },
    { to: '/pharmacy?section=sales-return', section: 'sales-return', label: 'Sales Return', icon: RotateCcw },
    { to: '/pharmacy?section=requests', section: 'requests', label: 'IPD Patient Requests', icon: Activity },
    { to: '/pharmacy?section=inventory', section: 'inventory', label: 'Inventory', icon: Package },
    { to: '/pharmacy?section=excel-upload', section: 'excel-upload', label: 'Excel Upload', icon: Upload },
    { to: '/pharmacy?section=supplier-management', section: 'supplier-management', label: 'Suppliers', icon: Truck },
    { to: '/pharmacy?section=purchase-entry', section: 'purchase-entry', label: 'Purchase Entry (GRN)', icon: Plus },
    { to: '/pharmacy?section=purchase-history', section: 'purchase-history', label: 'Purchase History', icon: History },
    { to: '/pharmacy?section=billing-reports', section: 'billing-reports', label: 'Reports', icon: BarChart3 },
    { to: '/pharmacy?section=gst-reports', section: 'gst-reports', label: 'GST Reports', icon: Percent },
    { to: '/pharmacy?section=expiry', section: 'expiry', label: 'Expiry Medicines', icon: CalendarDays },
    { to: '/pharmacy?section=out-of-stock', section: 'out-of-stock', label: 'Out of Stock', icon: AlertTriangle },
    { to: '/pharmacy?section=billing-settings', section: 'billing-settings', label: 'Pharmacy Settings', icon: Settings },
  ];

  const getLinkClass = (isActive, isSub = false) => {
    if (!isExpanded) {
      return isActive
        ? "flex items-center justify-center h-11 w-11 mx-auto rounded-xl bg-orange-500 text-white shadow-md shadow-orange-500/25 transition-all duration-200 cursor-pointer"
        : "flex items-center justify-center h-11 w-11 mx-auto rounded-xl text-gray-600 hover:bg-orange-50 hover:text-orange-600 transition-all duration-200 cursor-pointer";
    }

    if (isSub) {
      return isActive
        ? "flex items-center gap-3 rounded-xl bg-orange-100 px-3.5 py-2.5 text-xs md:text-sm font-semibold text-orange-700 transition-all duration-200 ml-4 cursor-pointer"
        : "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs md:text-sm font-medium text-gray-600 hover:bg-orange-50 hover:text-orange-700 transition-all duration-200 ml-4 cursor-pointer";
    }

    return isActive
      ? "flex items-center gap-3 rounded-xl bg-orange-500 px-3.5 py-2.5 text-xs md:text-sm font-semibold text-white shadow-md shadow-orange-500/20 transition-all duration-200 cursor-pointer"
      : "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs md:text-sm font-medium text-gray-700 hover:bg-orange-50 hover:text-orange-600 transition-all duration-200 cursor-pointer";
  };

  const renderSectionHeader = (title) => {
    if (isExpanded) {
      return (
        <span className="px-3.5 text-[11px] font-bold text-orange-400 uppercase tracking-widest block mb-2 mt-4">
          {title}
        </span>
      );
    }
    return <div className="my-3 border-t border-orange-100/60" />;
  };

  return (
    <>
    <aside
      onMouseEnter={() => {
        if (canHoverExpand()) setIsHovered(true);
      }}
      onMouseLeave={() => setIsHovered(false)}
      className={`${user.role === 'doctor' ? 'hidden md:flex' : 'flex'} bg-white border-r border-orange-100 flex-col h-screen sticky top-0 z-40 transition-all duration-300 shadow-xl md:shadow-none select-none shrink-0 ${
        isExpanded ? 'w-56 lg:w-64' : 'w-16 lg:w-[76px]'
      }`}
    >
      {/* Brand Header & Toggle Pin Button */}
      <div className={`p-3 sm:p-4 border-b border-orange-100 flex items-center ${isExpanded ? 'justify-between gap-2' : 'justify-center'} h-[72px] shrink-0`}>
        {isExpanded ? (
          <div className="flex items-center gap-3 min-w-0">
            <img src="/logo.png" alt="Medora360 Logo" className="h-9 w-9 object-contain shrink-0 rounded-full shadow-xs" />
            <div className="min-w-0">
              <h2 className="font-bold text-gray-800 text-sm leading-tight truncate">{user.hospitalName || 'Hospital'}</h2>
              <span className="text-[10px] text-orange-500 font-bold tracking-wider uppercase block truncate">EMR PORTAL</span>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleExpandClick}
            className="flex flex-col items-center justify-center gap-0.5 p-1 rounded-xl hover:bg-orange-50 transition-colors cursor-pointer"
            title="Open Sidebar"
            aria-label="Open Sidebar"
          >
            <img src="/logo.png" alt="Medora360 Logo" className="h-7 w-7 object-contain shrink-0 rounded-full shadow-xs" />
            <PanelLeftOpen className="h-3.5 w-3.5 text-orange-500" />
          </button>
        )}

        {isExpanded && (
          <button
            type="button"
            onClick={togglePin}
            className="p-1.5 rounded-lg text-gray-400 hover:text-orange-600 hover:bg-orange-50 transition-colors cursor-pointer shrink-0"
            title={isPinned ? "Collapse Sidebar" : "Pin Sidebar (Keep expanded)"}
            aria-label={isPinned ? "Collapse Sidebar" : "Pin Sidebar"}
          >
            {isPinned ? <PanelLeftClose className="h-5 w-5 text-orange-600" /> : <PanelLeftOpen className="h-5 w-5" />}
          </button>
        )}
      </div>

      {/* Nav Link List */}
      <nav className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto custom-scrollbar">

        {/* Admin Links - only for admin role */}
        {user.role === 'admin' && (
          <div>
            {renderSectionHeader('Administration')}
            <div className="space-y-1">
              {adminLinks.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.to === '/admin'}
                  onClick={handleOptionClick}
                  title={link.label}
                  className={({ isActive }) => getLinkClass(isActive)}
                >
                  <link.icon className="h-5 w-5 shrink-0" />
                  {isExpanded && <span className="truncate">{link.label}</span>}
                </NavLink>
              ))}
            </div>
          </div>
        )}

        {/* Reception Links (Module 1) */}
        {hasAccess([1]) && (
          <div>
            {renderSectionHeader('Reception & EMR')}
            <div className="space-y-1">
              {receptionLinks.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.to === '/reception/register'}
                  onClick={handleOptionClick}
                  title={link.label}
                  className={({ isActive }) => getLinkClass(isActive)}
                >
                  <link.icon className="h-5 w-5 shrink-0" />
                  {isExpanded && <span className="truncate">{link.label}</span>}
                </NavLink>
              ))}
            </div>
          </div>
        )}

        {/* Doctor Links (Module 2 & 3) */}
        {hasAccess([2]) && (
          <div>
            {renderSectionHeader('Doctor Consultation')}
            <div className="space-y-1">
              {doctorLinks.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.to === '/doctor'}
                  onClick={handleOptionClick}
                  title={link.label}
                  className={({ isActive }) => getLinkClass(isActive)}
                >
                  <link.icon className="h-5 w-5 shrink-0" />
                  {isExpanded && <span className="truncate">{link.label}</span>}
                </NavLink>
              ))}
            </div>
          </div>
        )}

        {/* Lab Links (Module 4) - Direct Link to Dedicated Next.js Labs Portal */}
        {hasAccess([4]) && (
          <div>
            {renderSectionHeader('Diagnostics')}
            <a
              href={getLabsPortalUrl()}
              onClick={handleOptionClick}
              title="Open Labs Portal (labs.medora360.com)"
              className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs md:text-sm font-medium text-gray-700 hover:bg-orange-50 hover:text-orange-600 transition-all duration-200 cursor-pointer"
            >
              <FlaskConical className="h-5 w-5 shrink-0 text-orange-500" />
              {isExpanded && (
                <div className="flex items-center justify-between w-full min-w-0">
                  <span className="truncate font-semibold text-gray-800">Lab Portal</span>
                  <ExternalLink className="h-3.5 w-3.5 text-orange-500/70 shrink-0 ml-1.5" />
                </div>
              )}
            </a>
          </div>
        )}

        {/* IPD Links (Module 5) */}
        {hasAccess([5]) && (
          <div>
            {renderSectionHeader('IPD Management')}
            <div className="space-y-1">
              <NavLink
                to="/ipd/vitals"
                onClick={handleOptionClick}
                title="Patient Vitals"
                className={({ isActive }) => getLinkClass(isActive)}
              >
                <HeartPulse className="h-5 w-5 shrink-0" />
                {isExpanded && <span className="truncate">Patient Vitals</span>}
              </NavLink>
              <NavLink
                to="/ipd/admission"
                onClick={handleOptionClick}
                title="IPD Admission"
                className={({ isActive }) => getLinkClass(isActive)}
              >
                <Bed className="h-5 w-5 shrink-0" />
                {isExpanded && <span className="truncate">IPD Admission</span>}
              </NavLink>
              <NavLink
                to="/ipd/patients"
                onClick={handleOptionClick}
                title="Patient List"
                className={({ isActive }) => getLinkClass(isActive)}
              >
                <Users className="h-5 w-5 shrink-0" />
                {isExpanded && <span className="truncate">Patient List</span>}
              </NavLink>
              <NavLink
                to="/ipd/ot-management"
                onClick={handleOptionClick}
                title="OT Management"
                className={({ isActive }) => getLinkClass(isActive)}
              >
                <CalendarDays className="h-5 w-5 shrink-0" />
                {isExpanded && <span className="truncate">OT Management</span>}
              </NavLink>
              <NavLink
                to="/ipd/same-day"
                onClick={handleOptionClick}
                title="IPD Same Day"
                className={({ isActive }) => getLinkClass(isActive)}
              >
                <Activity className="h-5 w-5 shrink-0" />
                {isExpanded && <span className="truncate">IPD Same Day</span>}
              </NavLink>
              <NavLink
                to="/ipd/discharged-patients"
                onClick={handleOptionClick}
                title="Discharged Patients"
                className={({ isActive }) => getLinkClass(isActive)}
              >
                <DoorOpen className="h-5 w-5 shrink-0" />
                {isExpanded && <span className="truncate">Discharged Patients</span>}
              </NavLink>
              {['admin', 'doctor', 'ipd', 'nursing'].includes(user.role) && (
                <NavLink
                  to="/ipd/mlc"
                  onClick={handleOptionClick}
                  title="MLC Register"
                  className={({ isActive }) => getLinkClass(isActive)}
                >
                  <ShieldAlert className="h-5 w-5 shrink-0 text-red-500" />
                  {isExpanded && <span className="truncate">MLC Register</span>}
                </NavLink>
              )}
            </div>
          </div>
        )}

        {/* Same Day Care Links (Module 6) */}
        {hasAccess([6]) && (
          <div>
            {renderSectionHeader('Day Care')}
            <div className="space-y-1">
              <NavLink
                to="/same-day-care?tab=pending"
                onClick={handleOptionClick}
                title="Treatment Pending"
                className={() => getLinkClass(window.location.search.includes('tab=pending') || (location.pathname === '/same-day-care' && !window.location.search.includes('tab=')))}
              >
                <Clock className="h-5 w-5 shrink-0" />
                {isExpanded && <span className="truncate">Treatment Pending</span>}
              </NavLink>
              <NavLink
                to="/same-day-care?tab=completed"
                onClick={handleOptionClick}
                title="Treatment Completed"
                className={() => getLinkClass(window.location.search.includes('tab=completed'))}
              >
                <CheckCircle className="h-5 w-5 shrink-0" />
                {isExpanded && <span className="truncate">Treatment Completed</span>}
              </NavLink>
              <NavLink
                to="/same-day-care?tab=followup"
                onClick={handleOptionClick}
                title="Scheduled Follow-ups"
                className={() => getLinkClass(window.location.search.includes('tab=followup'))}
              >
                <CalendarDays className="h-5 w-5 shrink-0" />
                {isExpanded && <span className="truncate">Scheduled Follow-ups</span>}
              </NavLink>
              <NavLink
                to="/same-day-care?tab=all"
                onClick={handleOptionClick}
                title="All Patients"
                className={() => getLinkClass(window.location.search.includes('tab=all'))}
              >
                <Users className="h-5 w-5 shrink-0" />
                {isExpanded && <span className="truncate">All Patients</span>}
              </NavLink>
              <NavLink
                to="/same-day-care?tab=datewise"
                onClick={handleOptionClick}
                title="Date-wise Tracking"
                className={() => getLinkClass(window.location.search.includes('tab=datewise'))}
              >
                <Activity className="h-5 w-5 shrink-0" />
                {isExpanded && <span className="truncate">Date-wise Tracking</span>}
              </NavLink>
              <NavLink
                to="/same-day-care/dialysis"
                onClick={handleOptionClick}
                title="Dialysis Management"
                className={({ isActive }) => getLinkClass(isActive)}
              >
                <Droplets className="h-5 w-5 shrink-0 text-sky-500" />
                {isExpanded && <span className="truncate">Dialysis Management</span>}
              </NavLink>
              <NavLink
                to="/same-day-care/discharge-requests"
                onClick={handleOptionClick}
                title="Discharge Requests"
                className={({ isActive }) => getLinkClass(isActive)}
              >
                <DoorOpen className="h-5 w-5 shrink-0" />
                {isExpanded && <span className="truncate">Discharge Requests</span>}
              </NavLink>
              <NavLink
                to="/same-day-care/billing"
                onClick={handleOptionClick}
                title="Same Day Billing"
                className={({ isActive }) => getLinkClass(isActive)}
              >
                <BadgeIndianRupee className="h-5 w-5 shrink-0" />
                {isExpanded && <span className="truncate">Same Day Billing</span>}
              </NavLink>
            </div>
          </div>
        )}

        {/* Pharmacy Links (Module 7) */}
        {hasAccess([7]) && (
          <div>
            {renderSectionHeader('Pharmacy')}
            <NavLink
              to="/pharmacy"
              onClick={handleOptionClick}
              title="Pharmacy Workspace"
              className={({ isActive }) => getLinkClass(isActive)}
            >
              <Pill className="h-5 w-5 shrink-0" />
              {isExpanded && <span className="truncate">Pharmacy Workspace</span>}
            </NavLink>
            <div className="mt-1 space-y-1">
              {pharmacyLinks.map((link) => {
                if (link.section === 'billing-group') {
                  const isChildActive = currentPharmacySection === 'new-bill' || currentPharmacySection === 'walk-in-billing';
                  return (
                    <div key="billing-group" className="space-y-1">
                      {isExpanded ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setBillingExpanded(!billingExpanded)}
                            className={`w-full text-left cursor-pointer flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs md:text-sm font-semibold transition-all duration-200 ${
                              isChildActive
                                ? 'bg-orange-50 text-orange-600 border-l-4 border-orange-500 pl-3'
                                : 'text-gray-700 hover:bg-orange-50 hover:text-orange-600'
                            }`}
                          >
                            <span className="flex items-center gap-3 min-w-0">
                              <link.icon className="h-5 w-5 shrink-0" />
                              <span className="truncate">{link.label}</span>
                            </span>
                            <span>
                              {billingExpanded ? (
                                <ChevronDown className="h-4 w-4 text-orange-500" />
                              ) : (
                                <ChevronRight className="h-4 w-4 text-gray-400" />
                              )}
                            </span>
                          </button>

                          {billingExpanded && (
                            <div className="ml-4 pl-3 border-l border-orange-200 space-y-1 mt-1">
                              <NavLink
                                to="/pharmacy?section=new-bill"
                                onClick={handleOptionClick}
                                title="OPD Bill"
                                className={() =>
                                  currentPharmacySection === 'new-bill'
                                    ? "flex items-center gap-2.5 rounded-lg py-1.5 px-3 text-xs font-bold text-orange-600 bg-orange-50 transition-all duration-200 cursor-pointer"
                                    : "flex items-center gap-2.5 rounded-lg py-1.5 px-3 text-xs text-gray-500 hover:text-orange-600 transition-all duration-200 cursor-pointer"
                                }
                              >
                                <BadgeIndianRupee className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">OPD Bill</span>
                              </NavLink>
                              <NavLink
                                to="/pharmacy?section=walk-in-billing"
                                onClick={handleOptionClick}
                                title="Walk-in Bill"
                                className={() =>
                                  currentPharmacySection === 'walk-in-billing'
                                    ? "flex items-center gap-2.5 rounded-lg py-1.5 px-3 text-xs font-bold text-orange-600 bg-orange-50 transition-all duration-200 cursor-pointer"
                                    : "flex items-center gap-2.5 rounded-lg py-1.5 px-3 text-xs text-gray-500 hover:text-orange-600 transition-all duration-200 cursor-pointer"
                                }
                              >
                                <Plus className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">Walk-in Bill</span>
                              </NavLink>
                            </div>
                          )}
                        </>
                      ) : (
                        <NavLink
                          to="/pharmacy?section=new-bill"
                          onClick={handleOptionClick}
                          title="Pharmacy Billing"
                          className={() => getLinkClass(isChildActive)}
                        >
                          <BadgeIndianRupee className="h-5 w-5 shrink-0" />
                        </NavLink>
                      )}
                    </div>
                  );
                }

                return (
                  <NavLink
                    key={link.to}
                    to={link.to}
                    onClick={handleOptionClick}
                    title={link.label}
                    className={() => getLinkClass(currentPharmacySection === link.section, true)}
                  >
                    <link.icon className="h-4 w-4 shrink-0" />
                    {isExpanded && <span className="truncate">{link.label}</span>}
                  </NavLink>
                );
              })}
            </div>
          </div>
        )}

        {/* Billing Links (Module 8) */}
        {hasAccess([8]) && (
          <div>
            {renderSectionHeader('Billing Desk')}
            <div className="space-y-1">
              <NavLink
                to="/module/8?tab=dashboard"
                onClick={handleOptionClick}
                title="Billing Dashboard"
                className={() => getLinkClass(window.location.search.includes('tab=dashboard'))}
              >
                <LayoutDashboard className="h-5 w-5 shrink-0" />
                {isExpanded && <span className="truncate">Billing Dashboard</span>}
              </NavLink>
              <NavLink
                to="/module/8?tab=billing"
                onClick={handleOptionClick}
                title="OPD/IPD Billing Desk"
                className={() => getLinkClass(window.location.search.includes('tab=billing') || (location.pathname === '/module/8' && !window.location.search.includes('tab=')))}
              >
                <CreditCard className="h-5 w-5 shrink-0" />
                {isExpanded && <span className="truncate">OPD/IPD Billing Desk</span>}
              </NavLink>
              <NavLink
                to="/module/8?tab=registry"
                onClick={handleOptionClick}
                title="Invoice Registry"
                className={() => getLinkClass(window.location.search.includes('tab=registry'))}
              >
                <FileText className="h-5 w-5 shrink-0" />
                {isExpanded && <span className="truncate">Invoice Registry</span>}
              </NavLink>
              <NavLink
                to="/module/8?tab=consumables"
                onClick={handleOptionClick}
                title="Consumables"
                className={() => getLinkClass(window.location.search.includes('tab=consumables'))}
              >
                <Package className="h-5 w-5 shrink-0" />
                {isExpanded && <span className="truncate">Consumables</span>}
              </NavLink>
              <NavLink
                to="/module/8?tab=due-recovery"
                onClick={handleOptionClick}
                title="Due Amount Recovery"
                className={() => getLinkClass(window.location.search.includes('tab=due-recovery'))}
              >
                <BadgeIndianRupee className="h-5 w-5 shrink-0 text-orange-500" />
                {isExpanded && <span className="truncate">Due Amount Recovery</span>}
              </NavLink>
              <NavLink
                to="/module/8?tab=discharged-patients"
                onClick={handleOptionClick}
                title="Discharge Patient"
                className={() => getLinkClass(window.location.search.includes('tab=discharged-patients'))}
              >
                <DoorOpen className="h-5 w-5 shrink-0 text-emerald-600" />
                {isExpanded && <span className="truncate">Discharge Patient</span>}
              </NavLink>
            </div>
          </div>
        )}
      </nav>
    </aside>
    {user.role === 'doctor' && (
      <nav aria-label="Doctor mobile navigation" className="fixed inset-x-0 bottom-0 z-50 flex overflow-x-auto border-t border-orange-200 bg-white/95 px-1 pb-[max(0.35rem,env(safe-area-inset-bottom))] pt-1 shadow-[0_-6px_20px_rgba(15,23,42,0.08)] backdrop-blur md:hidden">
        {doctorLinks.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.to === '/doctor'}
            title={link.label}
            className={({ isActive }) => `flex min-w-[68px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg px-1.5 py-1 text-[9px] font-semibold leading-tight transition-colors ${isActive ? 'text-orange-700' : 'text-gray-500 hover:bg-orange-50 hover:text-orange-700'}`}
          >
            {({ isActive }) => <><span className={`flex h-7 w-7 items-center justify-center rounded-lg ${isActive ? 'bg-orange-100' : ''}`}><link.icon className="h-4 w-4" /></span><span className="max-w-[68px] truncate">{link.label}</span></>}
          </NavLink>
        ))}
      </nav>
    )}
    </>
  );
};

export default Sidebar;
