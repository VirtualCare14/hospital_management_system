'use client';

import React from 'react';
import { Activity, ArrowLeft, CalendarDays, Check, Clock, Edit3, Eye, Filter, FlaskConical, Loader2, Plus, Printer, Receipt, RefreshCw, Search, User, UserCheck, Wallet, X } from 'lucide-react';
import DashboardLayout from '../DashboardLayout';

export default function ActivitiesView({
  activityCategoryFilter,
  activityDuration,
  activitySearchQuery,
  activitySourceFilter,
  allLabActivities,
  filteredLabActivities,
  formatTimeAgo,
  getDurationDateRangeStr,
  handleOpenPaymentModal,
  handleOpenProcessRequest,
  handleOpenReportPrint,
  labBills,
  loadDashboardData,
  loadingDashboard,
  renderSharedModals,
  router,
  setActivityCategoryFilter,
  setActivityDuration,
  setActivitySearchQuery,
  setActivitySourceFilter,
  setViewingReceiptData
}) {

    const totalActivitiesCount = allLabActivities.length;
    const requestsCount = allLabActivities.filter(a => a.category === 'requests').length;
    const samplesCount = allLabActivities.filter(a => a.category === 'samples').length;
    const resultsCount = allLabActivities.filter(a => a.category === 'results').length;
    const reportsCount = allLabActivities.filter(a => a.category === 'reports').length;
    const billingCount = allLabActivities.filter(a => a.category === 'billing').length;

    const totalBilled = labBills.reduce((acc, b) => acc + (b.totalAmount || 0), 0);
    const totalCollected = labBills.reduce((acc, b) => acc + (b.paidAmount || 0), 0);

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
                    <Activity className="w-5 h-5 text-blue-600" /> Activities & Audit Trails
                  </h1>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200 inline-flex items-center gap-1">
                    <span>★</span>
                    <span>Tracking of lab module</span>
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-medium mt-1">
                  Chronological trail of lab working — test bookings, sample collections, parameter entries, diagnostic reports, and payments.
                </p>
              </div>
            </div>

            {/* Top Right Action Buttons */}
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => loadDashboardData()}
                className="px-3.5 py-2 border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-all"
                title="Refresh activities list"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${loadingDashboard ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => router.push('/new-bill')}
                className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer transition-all"
              >
                <Plus className="w-4 h-4" />
                <span>+ New Request / Bill</span>
              </button>
            </div>
          </div>

          {/* TOP METRICS SUMMARY CARDS */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
            {/* Card 1: Total Activities */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Total Activities</span>
                <Activity className="w-4 h-4 text-blue-500" />
              </div>
              <div className="text-2xl font-black text-slate-900">{totalActivitiesCount}</div>
              <p className="text-[10px] text-slate-400 font-semibold">Tracked across entire lab module</p>
            </div>

            {/* Card 2: Test Orders */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600">Test Orders</span>
                <Plus className="w-4 h-4 text-blue-600" />
              </div>
              <div className="text-2xl font-black text-blue-700">{requestsCount}</div>
              <p className="text-[10px] text-slate-400 font-semibold">OPD, IPD & Direct Walk-in</p>
            </div>

            {/* Card 3: Samples & Results */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-600">Samples & Testing</span>
                <FlaskConical className="w-4 h-4 text-amber-500" />
              </div>
              <div className="text-2xl font-black text-amber-700">{samplesCount + resultsCount}</div>
              <p className="text-[10px] text-slate-400 font-semibold">{samplesCount} collected • {resultsCount} tested</p>
            </div>

            {/* Card 4: Reports & Sign Offs */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600">Reports Finalized</span>
                <Check className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-2xl font-black text-emerald-700">{reportsCount}</div>
              <p className="text-[10px] text-slate-400 font-semibold">Verified & Sign-off stamped</p>
            </div>

            {/* Card 5: Billed Collections */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-1 col-span-2 sm:col-span-1">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[11px] font-bold uppercase tracking-wider text-purple-600">Billed & Payments</span>
                <Wallet className="w-4 h-4 text-purple-500" />
              </div>
              <div className="text-2xl font-black text-purple-800">₹{totalCollected.toLocaleString('en-IN')}</div>
              <p className="text-[10px] text-slate-400 font-semibold">{billingCount} transaction records</p>
            </div>
          </div>

          {/* CONTROLS & FILTER BAR */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            {/* Search & Selectors Row */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs font-semibold text-slate-700">

              {/* Search Bar */}
              <div className="md:col-span-5 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={activitySearchQuery}
                  onChange={(e) => setActivitySearchQuery(e.target.value)}
                  placeholder="Search activities by patient, UHID, Lab ID, test name, doctor, ref..."
                  className="w-full h-9 pl-9 pr-8 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:bg-white transition-all"
                />
                {activitySearchQuery && (
                  <button
                    type="button"
                    onClick={() => setActivitySearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Duration Selector */}
              <div className="md:col-span-4 flex items-center gap-1.5">
                <select
                  value={activityDuration}
                  onChange={(e) => setActivityDuration(e.target.value)}
                  className="h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="today">Today</option>
                  <option value="yesterday">Yesterday</option>
                  <option value="past_7_days">Past 7 days</option>
                  <option value="past_30_days">Past 30 days</option>
                  <option value="this_month">This month</option>
                  <option value="last_month">Last month</option>
                  <option value="all">All time</option>
                </select>
                <div className="flex-1 h-9 px-2.5 bg-slate-100/70 border border-slate-200 rounded-xl flex items-center gap-1.5 text-[11px] text-slate-600 font-semibold truncate">
                  <CalendarDays className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">{getDurationDateRangeStr(activityDuration)}</span>
                </div>
              </div>

              {/* Source Filter (OPD / IPD / Direct) */}
              <div className="md:col-span-2">
                <select
                  value={activitySourceFilter}
                  onChange={(e) => setActivitySourceFilter(e.target.value)}
                  className="w-full h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="all">All Sources</option>
                  <option value="OPD">OPD Orders</option>
                  <option value="IPD">IPD Orders</option>
                  <option value="Direct">Direct / Walk-in</option>
                </select>
              </div>

              {/* Clear Filters Button */}
              <div className="md:col-span-1 flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setActivitySearchQuery('');
                    setActivityCategoryFilter('all');
                    setActivitySourceFilter('all');
                    setActivityDuration('past_7_days');
                  }}
                  className="w-full h-9 px-2 border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 rounded-xl text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                  title="Reset all filters"
                >
                  <Filter className="w-3.5 h-3.5 text-slate-400" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            {/* Category Filter Tabs with Counters */}
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
              {[
                { key: 'all', label: 'All Activities', count: totalActivitiesCount, color: 'text-blue-700 bg-blue-50' },
                { key: 'requests', label: 'Orders & Requests', count: requestsCount, color: 'text-blue-700 bg-blue-50' },
                { key: 'samples', label: 'Sample Collections', count: samplesCount, color: 'text-amber-700 bg-amber-50' },
                { key: 'results', label: 'Results & Testing', count: resultsCount, color: 'text-indigo-700 bg-indigo-50' },
                { key: 'reports', label: 'Reports & Sign Offs', count: reportsCount, color: 'text-emerald-700 bg-emerald-50' },
                { key: 'billing', label: 'Billing & Payments', count: billingCount, color: 'text-purple-700 bg-purple-50' }
              ].map((tab) => {
                const isActive = activityCategoryFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActivityCategoryFilter(tab.key)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${isActive
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-slate-100/80 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
                      }`}
                  >
                    <span>{tab.label}</span>
                    <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${isActive ? 'bg-slate-700 text-white' : 'bg-white text-slate-700 border border-slate-200'
                      }`}>
                      {tab.count}
                    </span>
                  </button>
                );
              })}

              <div className="ml-auto text-xs text-slate-400 font-semibold">
                Showing <strong className="text-slate-800">{filteredLabActivities.length}</strong> of {totalActivitiesCount} activities
              </div>
            </div>
          </div>

          {/* MAIN ACTIVITIES TIMELINE LIST */}
          <div className="space-y-3">
            {loadingDashboard ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-xs">
                <Loader2 className="w-8 h-8 animate-spin text-orange-500 mx-auto mb-2" />
                <p className="text-sm font-bold text-slate-800">Loading lab activity logs & audit trails...</p>
                <p className="text-xs text-slate-400 mt-1">Please wait while the system synchronizes all lab records.</p>
              </div>
            ) : filteredLabActivities.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-xs space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center mx-auto text-xl font-bold">
                  <Activity className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-800">No lab activities match your filters</h3>
                  <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                    Try changing your search keywords, duration filter, or category tab to view other audit trail records.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActivitySearchQuery('');
                    setActivityCategoryFilter('all');
                    setActivitySourceFilter('all');
                    setActivityDuration('all');
                  }}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold cursor-pointer transition-all shadow-xs"
                >
                  View All Lab Activities
                </button>
              </div>
            ) : (
              <div className="relative pl-6 sm:pl-8 space-y-4 before:absolute before:left-3 sm:before:left-4 before:top-3 before:bottom-3 before:w-0.5 before:bg-slate-200">
                {filteredLabActivities.map((item) => {
                  const dateFormatted = item.timestamp.toLocaleDateString('en-GB');
                  const timeFormatted = item.timestamp.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
                  const timeAgoStr = formatTimeAgo(item.timestamp);

                  return (
                    <div key={item.id} className="relative group">
                      {/* Timeline Dot & Icon */}
                      <div className={`absolute -left-6 sm:-left-8 top-3.5 w-6 h-6 rounded-full border-2 border-white shadow-xs flex items-center justify-center text-white ${item.dotColor || 'bg-blue-500'}`}>
                        {item.category === 'requests' && <Plus className="w-3 h-3" />}
                        {item.category === 'samples' && <FlaskConical className="w-3 h-3" />}
                        {item.category === 'results' && <Edit3 className="w-3 h-3" />}
                        {item.category === 'reports' && <Check className="w-3 h-3" />}
                        {item.category === 'billing' && <Receipt className="w-3 h-3" />}
                      </div>

                      {/* Main Event Card */}
                      <div className="bg-white rounded-2xl border border-slate-200 hover:border-blue-300 hover:shadow-md transition-all p-4 sm:p-5 space-y-3">

                        {/* Header Row: Badges & Timestamp */}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            {/* Category Badge */}
                            <span className={`px-2.5 py-0.5 rounded-md text-[11px] font-extrabold border ${item.badgeColor}`}>
                              {item.categoryLabel}
                            </span>

                            {/* Reg / Lab ID Pill */}
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 text-slate-800 font-mono">
                              {item.labId}
                            </span>

                            {/* Source Badge */}
                            {item.source && (
                              <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${item.source === 'IPD' ? 'bg-purple-100 text-purple-800' :
                                  item.source === 'OPD' ? 'bg-blue-100 text-blue-800' :
                                    'bg-emerald-100 text-emerald-800'
                                }`}>
                                {item.source}
                              </span>
                            )}
                          </div>

                          {/* Date & Relative Time */}
                          <div className="flex items-center gap-2 text-xs text-slate-500 font-semibold">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            <span>{dateFormatted}, {timeFormatted}</span>
                            <span className="px-2 py-0.5 bg-slate-100 rounded-full text-[10px] font-bold text-slate-600">
                              {timeAgoStr}
                            </span>
                          </div>
                        </div>

                        {/* Title & Description */}
                        <div>
                          <h3 className="text-sm font-bold text-slate-900 leading-snug">
                            {item.title}
                          </h3>
                          <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                            {item.description}
                          </p>
                        </div>

                        {/* Details Pill Grid */}
                        <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-600">
                          {/* Patient */}
                          <div className="px-2.5 py-1 bg-slate-50 rounded-lg border border-slate-100 flex items-center gap-1.5 font-medium">
                            <User className="w-3.5 h-3.5 text-slate-400" />
                            <span>Patient: <strong className="text-slate-900">{item.patientName}</strong> {item.ageSex ? `(${item.ageSex})` : ''}</span>
                          </div>

                          {/* UHID */}
                          {item.uhid && item.uhid !== 'N/A' && (
                            <div className="px-2.5 py-1 bg-slate-50 rounded-lg border border-slate-100 font-medium">
                              <span>UHID: <strong className="text-slate-900">{item.uhid}</strong></span>
                            </div>
                          )}

                          {/* Performed By */}
                          <div className="px-2.5 py-1 bg-slate-50 rounded-lg border border-slate-100 font-medium flex items-center gap-1">
                            <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                            <span>Action By: <strong className="text-slate-900">{item.performedBy}</strong></span>
                          </div>

                          {/* Amount if Billing */}
                          {item.amount !== undefined && item.amount > 0 && (
                            <div className="px-2.5 py-1 bg-emerald-50 text-emerald-800 rounded-lg border border-emerald-200 font-bold">
                              <span>Amount: ₹{item.amount.toLocaleString('en-IN')}</span>
                            </div>
                          )}
                        </div>

                        {/* Action Buttons Row */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-slate-100">
                          <div className="text-[11px] font-semibold text-slate-400 flex items-center gap-1">
                            <span>Audit Action:</span>
                            <span className="font-bold text-slate-700">{item.action}</span>
                          </div>

                          {/* Interactive Shortcuts */}
                          <div className="flex items-center gap-2 text-xs font-bold">
                            {/* If Lab Request Item */}
                            {item.rawRequest && (
                              <>
                                {(item.rawRequest.reportStatus === 'Completed' || item.rawRequest.reportStatus === 'Final' || item.rawRequest.reportStatus === 'Signed off') ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleOpenReportPrint(item.rawRequest)}
                                      className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg border border-emerald-200 flex items-center gap-1 cursor-pointer transition-colors"
                                    >
                                      <Printer className="w-3.5 h-3.5" />
                                      <span>Print Report</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleOpenReportPrint(item.rawRequest)}
                                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>View Report</span>
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenProcessRequest(item.rawRequest)}
                                    className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg border border-blue-200 flex items-center gap-1 cursor-pointer transition-colors"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    <span>Enter Results</span>
                                  </button>
                                )}

                                {item.rawRequest.billingRecord && (
                                  <button
                                    type="button"
                                    onClick={() => setViewingReceiptData(item.rawRequest.billingRecord)}
                                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                                  >
                                    <Receipt className="w-3.5 h-3.5" />
                                    <span>View Bill</span>
                                  </button>
                                )}
                              </>
                            )}

                            {/* If Billing Item */}
                            {item.rawBill && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setViewingReceiptData(item.rawBill)}
                                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                                >
                                  <Receipt className="w-3.5 h-3.5" />
                                  <span>View Receipt</span>
                                </button>

                                {(item.rawBill.dueAmount || 0) > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenPaymentModal(item.rawBill)}
                                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg flex items-center gap-1 cursor-pointer shadow-2xs transition-colors"
                                  >
                                    <Wallet className="w-3.5 h-3.5" />
                                    <span>Receive Due (₹{(item.rawBill.dueAmount || 0).toLocaleString('en-IN')})</span>
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>

                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

        </div>
        {renderSharedModals()}
      </DashboardLayout>
    );
  
}
