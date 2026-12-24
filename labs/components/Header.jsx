'use client';

import { useState } from 'react';
import { 
  FlaskConical, 
  Search, 
  Settings, 
  Bell, 
  Menu, 
  X,
  Sliders,
  FileText,
  Building2,
  ArrowLeft,
  Layers
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import ProfileDropdown from './ProfileDropdown';
import { useAuth } from '../context/AuthContext';
import { getMainPortalUrl } from '../lib/api';

const HEADER_SECTIONS = [
  { id: 'lab-request', label: 'Lab request' },
  { id: 'complete-lab-report', label: 'Complete lab report' },
  { id: 'payments-due', label: 'Payments due' },
  { id: 'recent-transactions', label: 'Recent transactions' },
  { id: 'recent-activities', label: 'Recent activities' }
];

export default function Header({ toggleMobileSidebar }) {
  const { user } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeSection = pathname === '/dashboard' ? (searchParams.get('section') || 'lab-request') : null;
  const isAdminUser = user?.role === 'admin' || user?.role === 'lab_admin' || user?.role === 'labadmin' || user?.role === 'superadmin';
  const [searchVal, setSearchVal] = useState('');
  const [showSetupMenu, setShowSetupMenu] = useState(false);

  const handleSectionClick = (sectionId) => {
    router.push(`/dashboard?section=${sectionId}`);
  };

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-orange-100/80 h-16 px-4 md:px-6 flex items-center justify-between gap-3 shadow-xs">
      {/* Left section: Logo, Search Bar (slid left) & 4 Quick Section Options */}
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <button
          type="button"
          onClick={toggleMobileSidebar}
          className="md:hidden p-1.5 rounded-lg text-slate-600 hover:bg-orange-50 hover:text-orange-600 focus:outline-none transition-colors shrink-0"
          aria-label="Toggle menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <Link href="/dashboard" className="flex items-center gap-2.5 group shrink-0">
          <div className="w-9 h-9 rounded-xl bg-orange-500 flex items-center justify-center text-white shadow-sm shadow-orange-500/30 group-hover:bg-orange-600 transition-colors">
            <FlaskConical className="w-5 h-5" />
          </div>
          <div className="flex flex-col">
            <span className="text-base font-bold text-slate-900 leading-none tracking-tight">
              Labs
            </span>
            <span className="text-[10px] text-orange-600 font-semibold tracking-wide mt-0.5">
              MANAGEMENT SYSTEM
            </span>
          </div>
        </Link>

        {/* Search Bar slid left */}
        <div className="hidden sm:flex items-center w-40 lg:w-52 ml-1 shrink-0">
          <div className="relative w-full group">
            <Search className="w-4 h-4 text-slate-400 group-hover:text-orange-500 transition-colors absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchVal}
              onChange={(e) => setSearchVal(e.target.value)}
              placeholder="Search bills..."
              className="w-full h-9 pl-8 pr-3 bg-orange-50/40 border border-orange-200/70 rounded-xl text-[13px] font-normal text-slate-800 placeholder:text-slate-400 hover:border-orange-400 hover:bg-orange-50/70 focus:outline-none focus:border-orange-500 focus:bg-white focus:ring-2 focus:ring-orange-500/15 transition-all"
            />
          </div>
        </div>

        {/* 5 Dashboard Section Pills beside Search */}
        <div className="hidden md:flex items-center gap-1.5 min-w-0 overflow-x-auto">
          {HEADER_SECTIONS.map((sec) => {
            const isActive = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => handleSectionClick(sec.id)}
                className={`px-3 py-1.5 rounded-xl text-[13px] font-semibold whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer border ${
                  isActive
                    ? 'bg-orange-500 text-white border-orange-500 shadow-xs'
                    : 'bg-slate-50 text-slate-700 border-slate-200/80 hover:bg-orange-500 hover:text-white hover:border-orange-500 hover:shadow-xs'
                }`}
              >
                {sec.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Right Section: Quick Links & Profile */}
      <div className="flex items-center gap-1 sm:gap-2">
        {/* Setup Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowSetupMenu(!showSetupMenu)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-orange-50 hover:text-orange-600 transition-colors cursor-pointer border border-transparent hover:border-orange-200/60"
            title="System Setup"
          >
            <Settings className="w-4 h-4 text-slate-400 group-hover:text-orange-500" />
            <span>Setup</span>
          </button>

          {showSetupMenu && (
            <div 
              className="absolute right-0 mt-2 w-56 bg-white border border-orange-100 rounded-2xl shadow-xl z-50 py-1.5 animate-in fade-in zoom-in-95"
              onMouseLeave={() => setShowSetupMenu(false)}
            >
              <div className="px-3.5 py-2 text-[10px] font-extrabold uppercase text-slate-400 tracking-wider border-b border-slate-100">
                Setup Menu
              </div>
              <Link 
                href="/setup/ratelist" 
                onClick={() => setShowSetupMenu(false)}
                className="flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-orange-50 hover:text-orange-600 transition-colors"
              >
                <Sliders className="w-4 h-4 text-orange-500" />
                <span>Ratelist & Tests</span>
              </Link>
              <Link 
                href="/setup/ratelist?tab=packages" 
                onClick={() => setShowSetupMenu(false)}
                className="flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-orange-50 hover:text-orange-600 transition-colors"
              >
                <Layers className="w-4 h-4 text-orange-500" />
                <span>Health Packages</span>
              </Link>
              {isAdminUser && (
                <>
                  <Link 
                    href="/admin?tab=casereg" 
                    onClick={() => setShowSetupMenu(false)}
                    className="flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-600 transition-colors"
                  >
                    <FileText className="w-4 h-4 text-slate-400" />
                    <span>Case reg. no.</span>
                  </Link>
                  <Link 
                    href="/admin?tab=panels" 
                    onClick={() => setShowSetupMenu(false)}
                    className="flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-600 transition-colors"
                  >
                    <FlaskConical className="w-4 h-4 text-slate-400" />
                    <span>Panels & Categories</span>
                  </Link>
                </>
              )}
            </div>
          )}
        </div>

        {/* Notification Icon */}
        <button
          type="button"
          className="relative p-2 rounded-xl text-slate-500 hover:bg-orange-50 hover:text-orange-600 transition-colors cursor-pointer"
          aria-label="Notifications"
        >
          <Bell className="w-4 h-4" />
          <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-orange-500 rounded-full ring-2 ring-white"></span>
        </button>

        {/* All Modules Button */}
        <a
          href={getMainPortalUrl(user?.hospitalId)}
          className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-orange-600 bg-orange-50 hover:bg-orange-100/80 border border-orange-200/70 transition-colors cursor-pointer"
          title="Return to Main Hospital Portal (All Modules)"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>All Modules</span>
        </a>

        <div className="h-5 w-px bg-slate-200 mx-1 hidden sm:block"></div>

        {/* Profile Dropdown */}
        <ProfileDropdown />
      </div>
    </header>
  );
}
