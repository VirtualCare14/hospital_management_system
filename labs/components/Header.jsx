'use client';

import { useState } from 'react';
import {
  FlaskConical,
  Search,
  Menu
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import ProfileDropdown from './ProfileDropdown';

const HEADER_SECTIONS = [
  { id: 'lab-request', label: 'Lab request' },
  { id: 'complete-lab-report', label: 'Complete lab report' },
  { id: 'recent-activities', label: 'Recent activities' },
  { id: 'add-lab-test', label: 'Add Lab Test' },
  { id: 'edit-report-format', label: 'Edit Report Format' },
  { id: 'doctor-bill', label: 'Doctor Bill' }
];

export default function Header({ toggleMobileSidebar }) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeSection = pathname === '/dashboard' ? (searchParams.get('section') || 'lab-request') : null;
  const [searchVal, setSearchVal] = useState('');

  const handleSectionClick = (sectionId) => {
    router.push(`/dashboard?section=${sectionId}`);
  };

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-orange-100/80 h-16 px-4 md:px-6 flex items-center justify-between gap-3 shadow-xs">
      {/* Left section: Logo, Search Bar & Quick Section Options */}
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <div className="flex items-center gap-2.5 shrink-0">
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
        </div>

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
              className={`px-3 py-1.5 rounded-xl text-[13px] font-semibold whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer border ${isActive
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

      {/* Right Section: Profile */}
      <div className="flex items-center gap-1 sm:gap-2">
        <ProfileDropdown />
      </div>
    </header>
  );
}
