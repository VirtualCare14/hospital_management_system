'use client';

import { useState, useEffect, useRef } from 'react';
import { Search, Plus, X, User, Phone, Mail, MapPin, CreditCard, Clock, CheckCircle2 } from 'lucide-react';
import api from '../lib/api';

const parsePatientIntoForm = (p, prev) => {
  const rawName = (p.patientName || `${p.firstName || ''} ${p.lastName || ''}`).trim();
  let title = p.title || 'Mr.';
  let cleanName = rawName;
  const titleMatch = rawName.match(/^(Mr\.|Mrs\.|Smt\.|Kumari|Shri\.|Miss\.|Master|Mohd\.|Baby of|Baby|Wife of|Mother of|Son of|Daughter of|Ms\.|Miss\.\/Mrs\.|Selvi|Sk\.|PROF|Dr\.)\s+/i);
  if (titleMatch) {
    title = titleMatch[1];
    cleanName = rawName.slice(titleMatch[0].length).trim();
  } else if (p.gender === 'Female' && !p.title) {
    title = 'Mrs.';
  }
  const parts = cleanName.split(' ').filter(Boolean);
  const firstName = parts[0] || p.firstName || '';
  const lastName = parts.slice(1).join(' ') || p.lastName || '';

  let ageStr = '';
  if (p.age !== undefined && p.age !== null && p.age !== '') {
    ageStr = String(p.age);
  } else if (p.dob) {
    const bYear = new Date(p.dob).getFullYear();
    const cAge = new Date().getFullYear() - bYear;
    if (cAge >= 0 && cAge <= 150) ageStr = String(cAge);
  }

  return {
    ...prev,
    patientId: p._id || p.patientId || null,
    uhid: p.uhid || prev.uhid || '',
    ipdNumber: p.pidNumber || p.ipdNumber || prev.ipdNumber || '',
    mobileNumber: (p.mobile || p.mobileNumber || prev.mobileNumber || '').replace(/^\+91/, ''),
    title,
    firstName,
    lastName,
    gender: p.gender || prev.gender || 'Male',
    ageYears: ageStr || prev.ageYears || '',
    email: p.email || prev.email || '',
    address: p.address && p.address !== 'Not specified' ? p.address : (prev.address || ''),
    aadhaar: p.aadhaar || p.aadhaarNumber || prev.aadhaar || '',
    history: p.history || prev.history || ''
  };
};

export default function PatientDetails({ patientData, setPatientData }) {
  const [searching, setSearching] = useState(false);
  const [lookupStatus, setLookupStatus] = useState(null); // { type: 'found' | 'new', text: string }
  const [nameSuggestions, setNameSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const suggestionTimerRef = useRef(null);
  const uhidTimerRef = useRef(null);
  const containerRef = useRef(null);

  // Toggle optional field chips
  const [showFields, setShowFields] = useState({
    email: false,
    address: false,
    aadhaar: false,
    history: false
  });

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggleField = (field) => {
    setShowFields(prev => ({ ...prev, [field]: !prev[field] }));
  };

  const applyFoundPatient = (p) => {
    setPatientData(prev => parsePatientIntoForm(p, prev));
    if (p.email) setShowFields(prev => ({ ...prev, email: true }));
    if (p.address && p.address !== 'Not specified') setShowFields(prev => ({ ...prev, address: true }));
    if (p.aadhaar || p.aadhaarNumber) setShowFields(prev => ({ ...prev, aadhaar: true }));
    if (p.history) setShowFields(prev => ({ ...prev, history: true }));
    setLookupStatus({
      type: 'found',
      text: `Auto-filled: ${p.patientName || p.firstName || 'Patient'} (${p.pidNumber ? `${p.pidNumber}${p.isAdmitted ? ' • Admitted' : ''} • ` : (p.ipdNumber ? `${p.ipdNumber}${p.isAdmitted ? ' • Admitted' : ''} • ` : '')}${p.uhid || p.mobile || 'Linked'})`
    });
    setShowSuggestions(false);
    setNameSuggestions([]);
  };

  const lookupByTerm = async ({ mobile, pid, search }) => {
    const cleanMobile = mobile ? String(mobile).replace(/\D/g, '') : '';
    const cleanPid = pid ? String(pid).trim() : '';
    const cleanSearch = search ? String(search).trim() : '';
    if ((!cleanMobile || cleanMobile.length < 5) && (!cleanPid || cleanPid.length < 2) && (!cleanSearch || cleanSearch.length < 3)) {
      return null;
    }

    setSearching(true);
    try {
      const qs = cleanPid
        ? `pid=${encodeURIComponent(cleanPid)}`
        : (cleanMobile
          ? `mobile=${encodeURIComponent(cleanMobile)}`
          : `search=${encodeURIComponent(cleanSearch)}`);
      const res = await api.get(`/patients/lookup?${qs}`);
      if (res && res.found && res.patient) {
        applyFoundPatient(res.patient);
        return res.patient;
      }

      // Never fall back to global/mobile registrations search when searching strictly by UHID / PID
      if (cleanPid) {
        setLookupStatus({
          type: 'new',
          text: 'No patient found with this UHID or PID in your hospital'
        });
        return null;
      }

      // Fallback to registrations list (matches ReceptionLabBilling workflow)
      const listTerm = cleanMobile || cleanSearch;
      const listRes = await api.get(`/patients/registrations/list?search=${encodeURIComponent(listTerm)}&limit=1`);
      const regFound = listRes?.registrations?.[0];
      if (regFound) {
        applyFoundPatient(regFound);
        return regFound;
      }

      setLookupStatus({
        type: 'new',
        text: 'No existing patient found — fill details to create a new bill'
      });
      return null;
    } catch {
      return null;
    } finally {
      setSearching(false);
    }
  };

  const fetchNameSuggestions = async (query) => {
    const q = String(query || '').trim();
    if (q.length < 3) {
      setNameSuggestions([]);
      setShowSuggestions(false);
      return;
    }
    try {
      const listRes = await api.get(`/patients/registrations/list?search=${encodeURIComponent(q)}&limit=6`);
      let matches = Array.isArray(listRes?.registrations) ? listRes.registrations : [];
      if (matches.length === 0) {
        const res = await api.get(`/patients/lookup?search=${encodeURIComponent(q)}`);
        if (res?.found && res.patient) {
          matches = [res.patient];
        }
      }
      setNameSuggestions(matches);
      setShowSuggestions(matches.length > 0);
    } catch {
      setNameSuggestions([]);
      setShowSuggestions(false);
    }
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    let nextVal = type === 'checkbox' ? checked : value;
    if (name === 'mobileNumber') {
      nextVal = String(value || '').replace(/\D/g, '').slice(0, 10);
    }

    setPatientData(prev => {
      const updated = {
        ...prev,
        [name]: nextVal
      };
      // If user edits IPD Number / UHID manually after linking, unlink old patientId
      if ((name === 'ipdNumber' || name === 'uhid') && prev.patientId && value.trim() !== (prev[name] || '').trim()) {
        updated.patientId = null;
      }
      return updated;
    });

    if (name === 'mobileNumber') {
      const digits = value.replace(/\D/g, '');
      if (digits.length === 10) {
        lookupByTerm({ mobile: digits });
      }
    } else if (name === 'ipdNumber' || name === 'uhid') {
      if (uhidTimerRef.current) clearTimeout(uhidTimerRef.current);
      if (value.trim().length >= 3) {
        uhidTimerRef.current = setTimeout(() => {
          lookupByTerm({ pid: value.trim() });
        }, 450);
      }
    } else if (name === 'firstName') {
      if (suggestionTimerRef.current) clearTimeout(suggestionTimerRef.current);
      if (value.trim().length >= 3) {
        suggestionTimerRef.current = setTimeout(() => {
          fetchNameSuggestions(value.trim());
        }, 350);
      } else {
        setNameSuggestions([]);
        setShowSuggestions(false);
      }
    }
  };

  const handlePhoneSearch = () => lookupByTerm({ mobile: patientData.mobileNumber });
  const handleUhidSearch = () => lookupByTerm({ pid: patientData.ipdNumber || patientData.uhid });

  const handleClearLinkedPatient = () => {
    setPatientData(prev => ({
      ...prev,
      patientId: null,
      uhid: '',
      ipdNumber: ''
    }));
    setLookupStatus(null);
  };

  return (
    <div ref={containerRef} className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
            <User className="w-4 h-4 text-orange-500" />
            <span>Patient Details</span>
          </h2>
          {searching && (
            <span className="text-[11px] font-medium text-orange-600 animate-pulse">
              Searching patient...
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {lookupStatus && (
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-semibold border ${
                lookupStatus.type === 'found'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-50 text-slate-600 border-slate-200'
              }`}
            >
              {lookupStatus.type === 'found' && <CheckCircle2 className="w-3 h-3" />}
              <span>{lookupStatus.text}</span>
            </span>
          )}
          {patientData.uhid && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-orange-50 text-orange-700 rounded-md text-xs font-semibold border border-orange-200">
              <span>UHID: {patientData.uhid}</span>
              {patientData.patientId && (
                <button
                  type="button"
                  onClick={handleClearLinkedPatient}
                  title="Unlink existing patient"
                  className="text-orange-500 hover:text-orange-800 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </span>
          )}
        </div>
      </div>

      {/* Row 1: Mobile Search, UHID Search, Title, First Name (Autocomplete), Last Name */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
        {/* Mobile Number */}
        <div className="md:col-span-3">
          <label className="lab-label">Mobile Number</label>
          <div className="flex items-center">
            <span className="h-9 px-2 bg-slate-100 border border-r-0 border-slate-200 rounded-l-lg text-xs font-semibold text-slate-600 flex items-center">
              +91
            </span>
            <div className="relative flex-1">
              <input
                type="tel"
                name="mobileNumber"
                inputMode="numeric"
                maxLength={10}
                value={patientData.mobileNumber || ''}
                onChange={handleChange}
                onBlur={handlePhoneSearch}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handlePhoneSearch(); } }}
                placeholder="10-digit mobile"
                className={`w-full h-9 pl-2.5 pr-7 bg-white border rounded-r-lg text-xs text-slate-800 focus:outline-none focus:ring-1 ${
                  patientData.mobileNumber && patientData.mobileNumber.length !== 10
                    ? 'border-red-400 focus:border-red-500 focus:ring-red-500'
                    : 'border-slate-200 focus:border-orange-500 focus:ring-orange-500'
                }`}
              />
              <button
                type="button"
                onClick={handlePhoneSearch}
                title="Search by Mobile"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-orange-500 cursor-pointer"
              >
                <Search className={`w-3.5 h-3.5 ${searching ? 'animate-spin text-orange-500' : ''}`} />
              </button>
            </div>
          </div>
        </div>

        {/* UHID / PID Number */}
        <div className="md:col-span-2">
          <label className="lab-label">UHID / PID Number</label>
          <div className="relative">
            <input
              type="text"
              name="ipdNumber"
              value={patientData.ipdNumber || ''}
              onChange={handleChange}
              onBlur={handleUhidSearch}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleUhidSearch(); } }}
              placeholder="Enter UHID or PID"
              className="w-full h-9 pl-2.5 pr-7 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500"
            />
            <button
              type="button"
              onClick={handleUhidSearch}
              title="Search by UHID or PID Number"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-orange-500 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Title */}
        <div className="md:col-span-2">
          <label className="lab-label">Title*</label>
          <select
            name="title"
            value={patientData.title || 'Mr.'}
            onChange={handleChange}
            className="lab-input text-xs"
          >
            <option value="Mr.">Mr.</option>
            <option value="Mrs.">Mrs.</option>
            <option value="Smt.">Smt.</option>
            <option value="Kumari">Kumari</option>
            <option value="Shri.">Shri.</option>
            <option value="Miss.">Miss.</option>
            <option value="Master">Master</option>
            <option value="Mohd.">Mohd.</option>
            <option value="Baby">Baby</option>
            <option value="Baby of">Baby of</option>
            <option value="Wife of">Wife of</option>
            <option value="Mother of">Mother of</option>
            <option value="Son of">Son of</option>
            <option value="Daughter of">Daughter of</option>
            <option value="Ms.">Ms.</option>
            <option value="Miss./Mrs.">Miss./Mrs.</option>
            <option value="Selvi">Selvi</option>
            <option value="Sk.">Sk.</option>
            <option value="PROF">PROF</option>
            <option value="Dr.">Dr.</option>
          </select>
        </div>

        {/* First Name (with existing patient autocomplete) */}
        <div className="md:col-span-3 relative">
          <label className="lab-label lab-label-required">First Name</label>
          <input
            type="text"
            name="firstName"
            required
            autoComplete="off"
            value={patientData.firstName || ''}
            onChange={handleChange}
            onFocus={() => { if (nameSuggestions.length > 0) setShowSuggestions(true); }}
            placeholder="First name (auto-fetches)"
            className="lab-input"
          />
          {showSuggestions && nameSuggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-full mt-1 z-50 bg-white border border-slate-200 rounded-xl shadow-lg max-h-56 overflow-y-auto divide-y divide-slate-100">
              {nameSuggestions.map((p) => (
                <button
                  key={p._id || p.uhid}
                  type="button"
                  onClick={() => applyFoundPatient(p)}
                  className="w-full text-left px-3 py-2 hover:bg-orange-50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800 truncate">{p.patientName}</span>
                    {p.uhid && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-orange-50 text-orange-700 border border-orange-200 shrink-0">
                        {p.uhid}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {p.mobile || 'No mobile'} {p.gender ? `• ${p.gender}` : ''}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Last Name */}
        <div className="md:col-span-2">
          <label className="lab-label">Last Name</label>
          <input
            type="text"
            name="lastName"
            value={patientData.lastName || ''}
            onChange={handleChange}
            placeholder="Last name"
            className="lab-input"
          />
        </div>
      </div>

      {/* Row 2: Sex & Age */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
        {/* Sex */}
        <div className="md:col-span-5">
          <label className="lab-label lab-label-required">Sex</label>
          <div className="flex items-center gap-2 h-9">
            {['Male', 'Female', 'Other'].map((g) => (
              <label
                key={g}
                className={`
                  flex-1 h-full flex items-center justify-center rounded-lg border text-xs font-medium cursor-pointer transition-colors
                  ${patientData.gender === g
                    ? 'border-orange-500 bg-orange-50 text-orange-700 font-semibold'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }
                `}
              >
                <input
                  type="radio"
                  name="gender"
                  value={g}
                  checked={patientData.gender === g}
                  onChange={handleChange}
                  className="sr-only"
                />
                <span>{g}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Age (Years, Months, Days) */}
        <div className="md:col-span-7">
          <label className="lab-label lab-label-required">Age</label>
          <div className="grid grid-cols-3 gap-2">
            <div className="relative">
              <input
                type="number"
                name="ageYears"
                min="0"
                max="120"
                value={patientData.ageYears || ''}
                onChange={handleChange}
                placeholder="Yrs"
                className="lab-input pr-9"
              />
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 font-medium pointer-events-none">
                Yrs
              </span>
            </div>
            <div className="relative">
              <input
                type="number"
                name="ageMonths"
                min="0"
                max="11"
                value={patientData.ageMonths || ''}
                onChange={handleChange}
                placeholder="M"
                className="lab-input pr-8"
              />
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 font-medium pointer-events-none">
                M
              </span>
            </div>
            <div className="relative">
              <input
                type="number"
                name="ageDays"
                min="0"
                max="31"
                value={patientData.ageDays || ''}
                onChange={handleChange}
                placeholder="D"
                className="lab-input pr-8"
              />
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 font-medium pointer-events-none">
                D
              </span>
            </div>
          </div>
        </div>
      </div>



      {/* Expandable chips for additional details */}
      <div className="pt-2 border-t border-slate-100">
        <div className="flex flex-wrap items-center gap-2">
          {!showFields.email && (
            <button
              type="button"
              onClick={() => toggleField('email')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 hover:bg-orange-50 text-slate-600 hover:text-orange-600 text-xs font-medium border border-slate-200/80 transition-colors cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Email</span>
            </button>
          )}
          {!showFields.address && (
            <button
              type="button"
              onClick={() => toggleField('address')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 hover:bg-orange-50 text-slate-600 hover:text-orange-600 text-xs font-medium border border-slate-200/80 transition-colors cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Address</span>
            </button>
          )}
          {!showFields.aadhaar && (
            <button
              type="button"
              onClick={() => toggleField('aadhaar')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 hover:bg-orange-50 text-slate-600 hover:text-orange-600 text-xs font-medium border border-slate-200/80 transition-colors cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Aadhaar</span>
            </button>
          )}
          {!showFields.history && (
            <button
              type="button"
              onClick={() => toggleField('history')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 hover:bg-orange-50 text-slate-600 hover:text-orange-600 text-xs font-medium border border-slate-200/80 transition-colors cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Patient History</span>
            </button>
          )}
        </div>

        {/* Dynamic Expanded Input Fields */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
          {showFields.email && (
            <div className="relative">
              <label className="lab-label flex items-center justify-between">
                <span>Email Address</span>
                <button type="button" onClick={() => toggleField('email')} className="text-slate-400 hover:text-red-500">
                  <X className="w-3 h-3" />
                </button>
              </label>
              <input
                type="email"
                name="email"
                value={patientData.email || ''}
                onChange={handleChange}
                placeholder="patient@example.com"
                className="lab-input"
              />
            </div>
          )}

          {showFields.address && (
            <div className="relative">
              <label className="lab-label flex items-center justify-between">
                <span>Residential Address</span>
                <button type="button" onClick={() => toggleField('address')} className="text-slate-400 hover:text-red-500">
                  <X className="w-3 h-3" />
                </button>
              </label>
              <input
                type="text"
                name="address"
                value={patientData.address || ''}
                onChange={handleChange}
                placeholder="Street address, city, pin code"
                className="lab-input"
              />
            </div>
          )}

          {showFields.aadhaar && (
            <div className="relative">
              <label className="lab-label flex items-center justify-between">
                <span>Aadhaar Number</span>
                <button type="button" onClick={() => toggleField('aadhaar')} className="text-slate-400 hover:text-red-500">
                  <X className="w-3 h-3" />
                </button>
              </label>
              <input
                type="text"
                name="aadhaar"
                value={patientData.aadhaar || ''}
                onChange={handleChange}
                placeholder="12-digit Aadhaar number"
                className="lab-input"
              />
            </div>
          )}

          {showFields.history && (
            <div className="relative md:col-span-2">
              <label className="lab-label flex items-center justify-between">
                <span>Clinical Notes & Patient History</span>
                <button type="button" onClick={() => toggleField('history')} className="text-slate-400 hover:text-red-500">
                  <X className="w-3 h-3" />
                </button>
              </label>
              <textarea
                name="history"
                rows="2"
                value={patientData.history || ''}
                onChange={handleChange}
                placeholder="Fasting status, ongoing medications, medical conditions..."
                className="w-full p-2.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
