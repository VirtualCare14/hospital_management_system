'use client';

import React from 'react';
import { ArrowLeft, Edit3, Eye, FlaskConical, Loader2, MapPin, Phone, Plus, Printer, Receipt, RefreshCw, Search, UserCheck, Users, Wallet, X } from 'lucide-react';
import DashboardLayout from '../DashboardLayout';

export default function PatientsView({
  allLabPatients,
  filteredLabPatients,
  formatTimeAgo,
  handleOpenPaymentModal,
  handleOpenProcessRequest,
  handleOpenReportPrint,
  loadDashboardData,
  loadingDashboard,
  patientDuesFilter,
  patientGenderFilter,
  patientSearchQuery,
  patientSortBy,
  patientSourceFilter,
  renderSharedModals,
  router,
  selectedPatientForHistory,
  setPatientDuesFilter,
  setPatientGenderFilter,
  setPatientSearchQuery,
  setPatientSortBy,
  setPatientSourceFilter,
  setSelectedPatientForHistory,
  setViewingReceiptData
}) {

    const totalPatientsCount = allLabPatients.length;
    const maleCount = allLabPatients.filter(p => (p.gender || '').toLowerCase().startsWith('m')).length;
    const femaleCount = allLabPatients.filter(p => (p.gender || '').toLowerCase().startsWith('f')).length;
    const otherCount = totalPatientsCount - maleCount - femaleCount;
    const totalTestsCount = allLabPatients.reduce((sum, p) => sum + p.totalTestsCount, 0);
    const totalDuePatientsCount = allLabPatients.filter(p => p.totalDueAmount > 0).length;
    const totalOutstandingDue = allLabPatients.reduce((sum, p) => sum + p.totalDueAmount, 0);
    const totalCollectedRevenue = allLabPatients.reduce((sum, p) => sum + p.totalPaidAmount, 0);

    return (
      <DashboardLayout>
        <div className="space-y-6 pb-12 bg-slate-50/50 min-h-screen">

          {/* HEADER ROW */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => router.push('/dashboard')}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
                title="Back to Dashboard"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                    <Users className="w-5 h-5 text-blue-600" /> Patients Directory & Lab Profiles
                  </h1>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-800 border border-blue-200 inline-flex items-center gap-1">
                    <span>★</span>
                    <span>Lab Patients</span>
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-medium mt-1">
                  Comprehensive directory of all patients who have come for lab investigations — demographic details, test history, and billing records.
                </p>
              </div>
            </div>

            {/* Top Action Buttons */}
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => loadDashboardData()}
                className="px-3.5 py-2 border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-all"
                title="Refresh patient list"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${loadingDashboard ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => router.push('/new-bill')}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer transition-all"
              >
                <Plus className="w-4 h-4" />
                <span>+ New Patient / Test</span>
              </button>
            </div>
          </div>

          {/* TOP METRICS SUMMARY CARDS */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
            {/* Card 1: Total Patients */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Total Patients</span>
                <Users className="w-4 h-4 text-blue-500" />
              </div>
              <div className="text-2xl font-black text-slate-900">{totalPatientsCount}</div>
              <p className="text-[10px] text-slate-400 font-semibold">Registered in lab system</p>
            </div>

            {/* Card 2: Gender Demographics */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">Demographics</span>
                <UserCheck className="w-4 h-4 text-indigo-500" />
              </div>
              <div className="text-lg font-black text-indigo-900 mt-1">
                {maleCount} <span className="text-xs font-semibold text-slate-400">Male</span> • {femaleCount} <span className="text-xs font-semibold text-slate-400">Female</span>
              </div>
              <p className="text-[10px] text-slate-400 font-semibold">{otherCount > 0 ? `${otherCount} Other • ` : ''}Gender distribution</p>
            </div>

            {/* Card 3: Tests Conducted */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-600">Tests Ordered</span>
                <FlaskConical className="w-4 h-4 text-amber-500" />
              </div>
              <div className="text-2xl font-black text-amber-700">{totalTestsCount}</div>
              <p className="text-[10px] text-slate-400 font-semibold">Across all patient visits</p>
            </div>

            {/* Card 4: Outstanding Dues */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[11px] font-bold uppercase tracking-wider text-red-600">Pending Dues</span>
                <Receipt className="w-4 h-4 text-red-500" />
              </div>
              <div className="text-2xl font-black text-red-700">₹{totalOutstandingDue.toLocaleString('en-IN')}</div>
              <p className="text-[10px] text-slate-400 font-semibold">{totalDuePatientsCount} patients have pending dues</p>
            </div>

            {/* Card 5: Total Revenue */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-1 col-span-2 sm:col-span-1">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600">Revenue Paid</span>
                <Wallet className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="text-2xl font-black text-emerald-700">₹{totalCollectedRevenue.toLocaleString('en-IN')}</div>
              <p className="text-[10px] text-slate-400 font-semibold">Lifetime lab collections</p>
            </div>
          </div>

          {/* CONTROLS & FILTER TOOLBAR */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs font-semibold text-slate-700">

              {/* Search Bar */}
              <div className="md:col-span-4 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={patientSearchQuery}
                  onChange={(e) => setPatientSearchQuery(e.target.value)}
                  placeholder="Search by Patient Name, UHID, Mobile, City, Guardian, Tests..."
                  className="w-full h-9 pl-9 pr-8 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:bg-white transition-all"
                />
                {patientSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setPatientSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Gender Filter */}
              <div className="md:col-span-2">
                <select
                  value={patientGenderFilter}
                  onChange={(e) => setPatientGenderFilter(e.target.value)}
                  className="w-full h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="all">All Genders</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </div>

              {/* Dues Filter */}
              <div className="md:col-span-2">
                <select
                  value={patientDuesFilter}
                  onChange={(e) => setPatientDuesFilter(e.target.value)}
                  className="w-full h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="all">All Payment Statuses</option>
                  <option value="dues">With Outstanding Dues</option>
                  <option value="paid">Fully Settled / Paid</option>
                </select>
              </div>

              {/* Source Filter */}
              <div className="md:col-span-2">
                <select
                  value={patientSourceFilter}
                  onChange={(e) => setPatientSourceFilter(e.target.value)}
                  className="w-full h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="all">All Sources</option>
                  <option value="OPD">OPD Referral</option>
                  <option value="IPD">IPD Sample</option>
                  <option value="Direct">Direct / Walk-in</option>
                </select>
              </div>

              {/* Sort By Dropdown */}
              <div className="md:col-span-2 flex items-center gap-1.5">
                <select
                  value={patientSortBy}
                  onChange={(e) => setPatientSortBy(e.target.value)}
                  className="w-full h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="latest">Sort: Last Visited</option>
                  <option value="name_asc">Sort: Name (A-Z)</option>
                  <option value="name_desc">Sort: Name (Z-A)</option>
                  <option value="most_tests">Sort: Most Tests</option>
                  <option value="highest_due">Sort: Highest Due</option>
                </select>
              </div>

            </div>

            {/* Status counts & active filter reset */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
              <span className="text-slate-500 font-medium">
                Showing <strong className="text-slate-900 font-bold">{filteredLabPatients.length}</strong> of {totalPatientsCount} registered lab patients
              </span>

              {(patientSearchQuery || patientGenderFilter !== 'all' || patientDuesFilter !== 'all' || patientSourceFilter !== 'all' || patientSortBy !== 'latest') && (
                <button
                  type="button"
                  onClick={() => {
                    setPatientSearchQuery('');
                    setPatientGenderFilter('all');
                    setPatientDuesFilter('all');
                    setPatientSourceFilter('all');
                    setPatientSortBy('latest');
                  }}
                  className="text-blue-600 hover:text-blue-700 font-bold flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Clear All Filters</span>
                </button>
              )}
            </div>
          </div>

          {/* MAIN PATIENTS TABLE */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                    <th className="p-4">Patient Profile</th>
                    <th className="p-4">UHID & Contact</th>
                    <th className="p-4">Source & Address</th>
                    <th className="p-4">Lab Tests History</th>
                    <th className="p-4">Last Visit</th>
                    <th className="p-4 text-right">Billing & Dues</th>
                    <th className="p-4 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {loadingDashboard ? (
                    <tr>
                      <td colSpan="7" className="p-12 text-center">
                        <Loader2 className="w-7 h-7 animate-spin text-blue-600 mx-auto" />
                        <p className="text-xs text-slate-500 font-bold mt-2">Loading patients directory...</p>
                      </td>
                    </tr>
                  ) : filteredLabPatients.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="p-12 text-center text-slate-400">
                        <Users className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                        <p className="font-bold text-slate-700">No Patients Found</p>
                        <p className="text-xs text-slate-400 mt-1">Try adjusting your search query or filter criteria.</p>
                      </td>
                    </tr>
                  ) : (
                    filteredLabPatients.map((patient) => {
                      const genderInitial = (patient.gender || 'M').charAt(0).toUpperCase();
                      const ageDisplay = patient.age ? `${patient.age} Y` : '';
                      const isMale = genderInitial === 'M';

                      return (
                        <tr key={patient.id} className="hover:bg-blue-50/30 transition-colors">

                          {/* 1. Patient Profile */}
                          <td className="p-4">
                            <div className="flex items-center gap-3">
                              {/* Avatar Icon */}
                              <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-xs shrink-0 ${isMale ? 'bg-blue-100 text-blue-700 border border-blue-200' : 'bg-pink-100 text-pink-700 border border-pink-200'
                                }`}>
                                {patient.patientName.charAt(0).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-slate-900 text-sm truncate">{patient.patientName}</span>
                                  {patient.bloodGroup && (
                                    <span className="px-1.5 py-0.2 rounded text-[10px] font-extrabold bg-red-50 text-red-700 border border-red-200">
                                      {patient.bloodGroup}
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-slate-500 font-medium">
                                  {ageDisplay ? `${ageDisplay} / ` : ''}{patient.gender || 'Male'}
                                  {patient.guardianName ? ` • S/o, D/o: ${patient.guardianName}` : ''}
                                </p>
                              </div>
                            </div>
                          </td>

                          {/* 2. UHID & Contact */}
                          <td className="p-4">
                            <div className="space-y-0.5">
                              <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-100 inline-block">
                                {patient.uhid}
                              </span>
                              <div className="flex items-center gap-1 text-xs text-slate-600 font-medium">
                                <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                                <span>{patient.mobile}</span>
                              </div>
                            </div>
                          </td>

                          {/* 3. Source & Address */}
                          <td className="p-4">
                            <div className="space-y-1">
                              <span className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold inline-block ${patient.source === 'IPD' ? 'bg-purple-100 text-purple-800' :
                                  patient.source === 'OPD' ? 'bg-blue-100 text-blue-800' :
                                    'bg-emerald-100 text-emerald-800'
                                }`}>
                                {patient.source}
                              </span>
                              <div className="text-xs text-slate-500 font-medium truncate max-w-[160px]">
                                {patient.city || patient.address || '—'}
                              </div>
                            </div>
                          </td>

                          {/* 4. Lab Tests History */}
                          <td className="p-4">
                            <div className="space-y-1 max-w-[240px]">
                              <p className="text-xs font-semibold text-slate-800 line-clamp-1" title={patient.testsSummary}>
                                {patient.testsSummary}
                              </p>
                              <div className="flex items-center gap-2 text-[11px] text-slate-500">
                                <span className="px-1.5 py-0.2 bg-slate-100 rounded text-slate-700 font-bold">
                                  {patient.totalOrdersCount} orders ({patient.totalTestsCount} tests)
                                </span>
                              </div>
                            </div>
                          </td>

                          {/* 5. Last Visit */}
                          <td className="p-4 text-xs text-slate-600">
                            <span className="font-bold text-slate-800 block">
                              {patient.latestVisitDate.toLocaleDateString('en-GB')}
                            </span>
                            <span className="text-[11px] text-slate-400 font-medium">
                              {formatTimeAgo(patient.latestVisitDate)}
                            </span>
                          </td>

                          {/* 6. Billing & Dues */}
                          <td className="p-4 text-right">
                            <div className="space-y-0.5">
                              {patient.totalDueAmount > 0 ? (
                                <>
                                  <span className="font-black text-red-600 text-sm block">
                                    Due: ₹{patient.totalDueAmount.toLocaleString('en-IN')}
                                  </span>
                                  <span className="text-[11px] text-slate-400 font-medium block">
                                    Paid: ₹{patient.totalPaidAmount.toLocaleString('en-IN')}
                                  </span>
                                </>
                              ) : patient.totalBilledAmount > 0 ? (
                                <>
                                  <span className="font-bold text-emerald-700 text-xs px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 inline-block">
                                    Fully Paid
                                  </span>
                                  <span className="text-[11px] text-slate-400 font-medium block mt-0.5">
                                    ₹{patient.totalPaidAmount.toLocaleString('en-IN')}
                                  </span>
                                </>
                              ) : (
                                <span className="text-xs text-slate-400 font-medium">No Bills Raised</span>
                              )}
                            </div>
                          </td>

                          {/* 7. Action Buttons */}
                          <td className="p-4 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              {/* View Full History & Profile Button */}
                              <button
                                type="button"
                                onClick={() => setSelectedPatientForHistory(patient)}
                                className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                                title="View full lab history & tests"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Lab Profile</span>
                              </button>

                              {/* Direct payment if due */}
                              {patient.totalDueAmount > 0 && patient.bills.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const unpaidBill = patient.bills.find(b => (b.dueAmount || 0) > 0) || patient.bills[0];
                                    handleOpenPaymentModal(unpaidBill);
                                  }}
                                  className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold cursor-pointer transition-colors shadow-2xs"
                                  title="Receive outstanding due"
                                >
                                  <Wallet className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>

                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* PATIENT FULL PROFILE & LAB HISTORY MODAL */}
          {selectedPatientForHistory && (
            <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-in fade-in">
              <div className="bg-white rounded-3xl max-w-4xl w-full border border-slate-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">

                {/* Modal Top Header Banner */}
                <div className="bg-slate-900 text-white p-6 relative">
                  <button
                    type="button"
                    onClick={() => setSelectedPatientForHistory(null)}
                    className="absolute top-5 right-5 w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pr-10">
                    <div className="flex items-center gap-4">
                      <div className="w-14 h-14 rounded-2xl bg-blue-600 text-white font-black text-2xl flex items-center justify-center shadow-md">
                        {selectedPatientForHistory.patientName.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-xl font-bold text-white">{selectedPatientForHistory.patientName}</h2>
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-blue-500/20 text-blue-300 border border-blue-400/30">
                            {selectedPatientForHistory.uhid}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300 font-medium mt-1">
                          {selectedPatientForHistory.age ? `${selectedPatientForHistory.age} YRS • ` : ''}
                          {selectedPatientForHistory.gender} • Mobile: <strong className="text-white">{selectedPatientForHistory.mobile}</strong>
                          {selectedPatientForHistory.bloodGroup ? ` • Blood Group: ${selectedPatientForHistory.bloodGroup}` : ''}
                        </p>
                        {selectedPatientForHistory.address && (
                          <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-1">
                            <MapPin className="w-3 h-3" /> {selectedPatientForHistory.address} {selectedPatientForHistory.city ? `(${selectedPatientForHistory.city})` : ''}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Financial Summary Badges */}
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="px-3.5 py-2 bg-slate-800 rounded-xl border border-slate-700 text-right">
                        <span className="text-[10px] text-slate-400 font-bold block uppercase">Lifetime Billed</span>
                        <span className="text-sm font-bold text-white">₹{selectedPatientForHistory.totalBilledAmount.toLocaleString('en-IN')}</span>
                      </div>
                      <div className={`px-3.5 py-2 rounded-xl border text-right ${selectedPatientForHistory.totalDueAmount > 0
                          ? 'bg-red-500/20 border-red-500/30 text-red-300'
                          : 'bg-emerald-500/20 border-emerald-500/30 text-emerald-300'
                        }`}>
                        <span className="text-[10px] font-bold block uppercase">
                          {selectedPatientForHistory.totalDueAmount > 0 ? 'Due Balance' : 'Status'}
                        </span>
                        <span className="text-sm font-black">
                          {selectedPatientForHistory.totalDueAmount > 0
                            ? `₹${selectedPatientForHistory.totalDueAmount.toLocaleString('en-IN')}`
                            : 'Fully Paid'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Modal Body with History */}
                <div className="p-6 overflow-y-auto space-y-6 flex-1">

                  {/* Section 1: Lab Test Orders & Reports History */}
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2">
                      <FlaskConical className="w-4 h-4 text-blue-600" />
                      <span>Lab Test Requests & Diagnostic Reports ({selectedPatientForHistory.requests.length})</span>
                    </h3>

                    {selectedPatientForHistory.requests.length === 0 ? (
                      <div className="p-6 bg-slate-50 rounded-2xl border border-slate-200 text-center text-slate-400 text-xs">
                        No direct lab request orders recorded for this patient yet.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {selectedPatientForHistory.requests.map((req) => {
                          const reqDateStr = req.createdAt
                            ? new Date(req.createdAt).toLocaleDateString('en-GB')
                            : (req.bookingDate ? new Date(req.bookingDate).toLocaleDateString('en-GB') : '—');
                          const isFinal = req.reportStatus === 'Completed' || req.reportStatus === 'Final' || req.reportStatus === 'Signed off';

                          return (
                            <div key={req._id} className="p-4 rounded-2xl border border-slate-200 bg-white hover:border-blue-300 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-100">
                                    {req.labId ? (req.labId.startsWith('#') ? req.labId : `#${req.labId}`) : 'REQ'}
                                  </span>
                                  <span className="text-xs font-bold text-slate-900">
                                    {Array.isArray(req.tests) ? req.tests.join(', ') : (req.tests || 'Diagnostic Tests')}
                                  </span>
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${isFinal ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                                    }`}>
                                    {req.reportStatus || req.status || 'New'}
                                  </span>
                                </div>
                                <p className="text-xs text-slate-500 mt-1">
                                  Booked on: <strong>{reqDateStr}</strong>
                                  {req.doctorId?.doctorName ? ` • Doctor: ${req.doctorId.doctorName}` : ''}
                                  {req.sampleStatus ? ` • Sample: ${req.sampleStatus}` : ''}
                                </p>
                              </div>

                              {/* Action Buttons for this request */}
                              <div className="flex items-center gap-2 shrink-0">
                                {isFinal ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleOpenReportPrint(req)}
                                      className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                                    >
                                      <Printer className="w-3.5 h-3.5" />
                                      <span>Print Report</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleOpenReportPrint(req)}
                                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>View Report</span>
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenProcessRequest(req)}
                                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors shadow-xs"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    <span>Enter Results</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Section 2: Invoices & Billing History */}
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2">
                      <Receipt className="w-4 h-4 text-purple-600" />
                      <span>Lab Invoices & Payment Transactions ({selectedPatientForHistory.bills.length})</span>
                    </h3>

                    {selectedPatientForHistory.bills.length === 0 ? (
                      <div className="p-6 bg-slate-50 rounded-2xl border border-slate-200 text-center text-slate-400 text-xs">
                        No billing records generated for this patient yet.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {selectedPatientForHistory.bills.map((bill) => {
                          const billDateStr = bill.createdAt ? new Date(bill.createdAt).toLocaleDateString('en-GB') : '—';
                          const hasDue = (bill.dueAmount || 0) > 0;

                          return (
                            <div key={bill._id} className="p-4 rounded-2xl border border-slate-200 bg-white hover:border-purple-300 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-xs font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-100">
                                    {bill.billNo || bill.labId || 'BILL'}
                                  </span>
                                  <span className="text-xs font-bold text-slate-900">
                                    Total: ₹{(bill.totalAmount || 0).toLocaleString('en-IN')}
                                  </span>
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${hasDue ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800'
                                    }`}>
                                    {bill.paymentStatus || (hasDue ? 'Unpaid' : 'Paid')}
                                  </span>
                                </div>
                                <p className="text-xs text-slate-500 mt-1">
                                  Date: <strong>{billDateStr}</strong> • Paid: <strong className="text-emerald-700">₹{(bill.paidAmount || 0).toLocaleString('en-IN')}</strong>
                                  {hasDue && ` • Due: `}<strong className="text-red-600">{hasDue ? `₹${(bill.dueAmount || 0).toLocaleString('en-IN')}` : ''}</strong>
                                </p>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setViewingReceiptData(bill)}
                                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                                >
                                  <Receipt className="w-3.5 h-3.5" />
                                  <span>View Receipt</span>
                                </button>

                                {hasDue && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenPaymentModal(bill)}
                                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                                  >
                                    <Wallet className="w-3.5 h-3.5" />
                                    <span>Receive Due</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                </div>

                {/* Modal Footer */}
                <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => router.push('/new-bill')}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    <span>+ Book New Lab Test</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedPatientForHistory(null)}
                    className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-bold cursor-pointer transition-colors"
                  >
                    Close
                  </button>
                </div>

              </div>
            </div>
          )}

        </div>
        {renderSharedModals()}
      </DashboardLayout>
    );
  
}
