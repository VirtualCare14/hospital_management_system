'use client';

import React from 'react';
import { Edit3, Eye, Loader2, MoreHorizontal, Printer, Receipt, Search } from 'lucide-react';
import DashboardLayout from '../DashboardLayout';

export default function SearchReportsView({
  availableLabTests,
  availableReferrers,
  getDurationDateRangeStr,
  handleClearSearchFilters,
  handleCreateBillFromOpd,
  handleOpenProcessRequest,
  handleOpenReceiptView,
  handleOpenReportPrint,
  loadingDashboard,
  renderSharedModals,
  searchDailyCaseNo,
  searchDuration,
  searchFilteredReports,
  searchPatientName,
  searchReferredBy,
  searchRegNo,
  searchSelectedTest,
  searchStatus,
  searchUhid,
  setSearchDailyCaseNo,
  setSearchDuration,
  setSearchPatientName,
  setSearchReferredBy,
  setSearchRegNo,
  setSearchSelectedTest,
  setSearchStatus,
  setSearchUhid,
  setShowAllFilters,
  showAllFilters
}) {

    return (
      <DashboardLayout>
        <div className="space-y-4 pb-12 bg-white min-h-screen">

          {/* TITLE */}
          <div className="pt-2 pb-1 border-b border-slate-100 flex items-center justify-between">
            <h1 className="text-xl sm:text-2xl font-bold text-[#1e293b] tracking-tight">
              Search lab reports
            </h1>
          </div>

          {/* FILTERS FORM MATCHING IMAGE 2 */}
          <div className="space-y-3 pt-1">
            {/* ROW 1 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs font-semibold text-slate-700">

              {/* Duration (?) */}
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-700 flex items-center gap-1">
                  <span>Duration</span>
                  <span className="text-slate-400 cursor-help" title="Select filter duration">ⓘ</span>
                </label>
                <div className="flex items-center gap-1.5">
                  <select
                    value={searchDuration}
                    onChange={(e) => setSearchDuration(e.target.value)}
                    className="w-32 h-8 px-2 bg-white border border-slate-300 rounded-md text-xs font-medium text-slate-800 outline-none focus:border-blue-500 cursor-pointer"
                  >
                    <option value="past_7_days">Past 7 days</option>
                    <option value="today">Today</option>
                    <option value="yesterday">Yesterday</option>
                    <option value="past_30_days">Past 30 days</option>
                    <option value="this_month">This month</option>
                    <option value="last_month">Last month</option>
                    <option value="all">All time</option>
                  </select>
                  <div className="flex-1 h-8 px-2 bg-slate-50 border border-slate-200 rounded-md flex items-center gap-1 text-[11px] text-slate-600 font-medium whitespace-nowrap overflow-hidden">
                    <span className="text-slate-400">📅</span>
                    <span className="truncate">{getDurationDateRangeStr(searchDuration)}</span>
                  </div>
                </div>
              </div>

              {/* Patient first name */}
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-700">Patient first name</label>
                <input
                  type="text"
                  value={searchPatientName}
                  onChange={(e) => setSearchPatientName(e.target.value)}
                  placeholder=""
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md text-xs font-medium text-slate-800 outline-none focus:border-blue-500"
                />
              </div>

              {/* Status */}
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-700">Status</label>
                <select
                  value={searchStatus}
                  onChange={(e) => setSearchStatus(e.target.value)}
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md text-xs font-medium text-slate-800 outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="all">Select status</option>
                  <option value="new">New</option>
                  <option value="create_bill">Create bill</option>
                  <option value="in_progress">In progress</option>
                  <option value="final">Final</option>
                  <option value="signed_off">Signed off</option>
                </select>
              </div>

              {/* Referred by */}
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-700">Referred by</label>
                <select
                  value={searchReferredBy}
                  onChange={(e) => setSearchReferredBy(e.target.value)}
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md text-xs font-medium text-slate-800 outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="all">Select referrer</option>
                  <option value="Self">Self</option>
                  {availableReferrers.filter(r => r !== 'Self').map(r => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>

            </div>

            {/* ROW 2 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 items-end text-xs font-semibold text-slate-700">

              {/* Reg. no. */}
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-700">Reg. no.</label>
                <input
                  type="text"
                  value={searchRegNo}
                  onChange={(e) => setSearchRegNo(e.target.value)}
                  placeholder=""
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md text-xs font-medium text-slate-800 outline-none focus:border-blue-500"
                />
              </div>

              {/* Daily case no. */}
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-700">Daily case no.</label>
                <input
                  type="text"
                  value={searchDailyCaseNo}
                  onChange={(e) => setSearchDailyCaseNo(e.target.value)}
                  placeholder=""
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md text-xs font-medium text-slate-800 outline-none focus:border-blue-500"
                />
              </div>

              {/* UHID */}
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-700">UHID</label>
                <input
                  type="text"
                  value={searchUhid}
                  onChange={(e) => setSearchUhid(e.target.value)}
                  placeholder=""
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md text-xs font-medium text-slate-800 outline-none focus:border-blue-500"
                />
              </div>

              {/* Buttons: Show all filters / Search / Clear */}
              <div className="flex items-center gap-2 pt-2 sm:pt-0">
                <button
                  type="button"
                  onClick={() => setShowAllFilters(!showAllFilters)}
                  className="text-xs text-blue-600 hover:underline font-semibold cursor-pointer whitespace-nowrap"
                >
                  {showAllFilters ? 'Hide filters ^' : 'Show all filters v'}
                </button>
                <button
                  type="button"
                  onClick={() => { }}
                  className="h-8 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-xs font-bold flex items-center gap-1 shadow-xs cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Search</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearSearchFilters}
                  className="h-8 px-3 text-slate-600 hover:text-slate-900 rounded-md text-xs font-semibold cursor-pointer hover:bg-slate-100"
                >
                  Clear
                </button>
              </div>

            </div>

            {/* ROW 3 (Expanded / Additional filters) */}
            {showAllFilters && (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 pt-1 text-xs font-semibold text-slate-700">
                {/* Select test */}
                <div className="space-y-1">
                  <select
                    value={searchSelectedTest}
                    onChange={(e) => setSearchSelectedTest(e.target.value)}
                    className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md text-xs font-medium text-slate-800 outline-none focus:border-blue-500 cursor-pointer"
                  >
                    <option value="all">Select test</option>
                    {availableLabTests.map((t, idx) => (
                      <option key={t._id || idx} value={t.title || t.test}>
                        {t.title || t.test}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* TABLE OF SEARCH RESULTS MATCHING IMAGE 2 */}
          <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden mt-4">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-4">REG. NO.</th>
                    <th className="py-3 px-4">DATE/TIME</th>
                    <th className="py-3 px-4">PATIENT</th>
                    <th className="py-3 px-4">REFERRED BY</th>
                    <th className="py-3 px-4">TESTS</th>
                    <th className="py-3 px-4">CC</th>
                    <th className="py-3 px-4">STATUS</th>
                    <th className="py-3 px-4">ACTIONS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-800 font-medium">
                  {loadingDashboard ? (
                    <tr>
                      <td colSpan="8" className="py-12 text-center text-slate-400">
                        <Loader2 className="w-5 h-5 animate-spin mx-auto text-orange-500 mb-1" />
                        <span>Loading search reports...</span>
                      </td>
                    </tr>
                  ) : searchFilteredReports.length === 0 ? (
                    <tr>
                      <td colSpan="8" className="py-12 text-center text-slate-400 font-medium">
                        No lab reports match your search criteria.
                      </td>
                    </tr>
                  ) : (
                    searchFilteredReports.map((report) => (
                      <tr key={report.id} className="hover:bg-slate-50/80 transition-colors">
                        {/* REG. NO. */}
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{report.regNo}</div>
                          <div className="text-[10px] font-semibold text-slate-400 uppercase">{report.modBadge}</div>
                        </td>

                        {/* DATE/TIME */}
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-800">{report.dateStr}</div>
                          <div className="text-[11px] text-slate-500 font-medium">{report.time}</div>
                        </td>

                        {/* PATIENT */}
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{report.patientName}</div>
                          <div className="text-[11px] text-slate-500 font-semibold flex items-center gap-1">
                            <span>{report.ageSex}</span>
                            <span className="text-slate-400 text-[10px]">A ▾</span>
                          </div>
                        </td>

                        {/* REFERRED BY */}
                        <td className="py-3 px-4 font-semibold text-slate-700">
                          {report.referredBy}
                        </td>

                        {/* TESTS */}
                        <td className="py-3 px-4 font-bold text-slate-900">
                          {report.tests}
                        </td>

                        {/* CC */}
                        <td className="py-3 px-4 font-semibold text-slate-700">
                          {report.cc}
                        </td>

                        {/* STATUS */}
                        <td className="py-3 px-4">
                          {report.statusCategory === 'final' ? (
                            <span className="px-2.5 py-0.5 rounded text-[11px] font-bold bg-emerald-600 text-white shadow-2xs">
                              Final
                            </span>
                          ) : report.statusCategory === 'in_progress' ? (
                            <span className="px-2.5 py-0.5 rounded text-[11px] font-bold bg-amber-500 text-white shadow-2xs">
                              In progress
                            </span>
                          ) : report.statusCategory === 'create_bill' ? (
                            <span className="px-2.5 py-0.5 rounded text-[11px] font-bold bg-orange-500 text-white shadow-2xs">
                              Create bill
                            </span>
                          ) : report.statusCategory === 'signed_off' ? (
                            <span className="px-2.5 py-0.5 rounded text-[11px] font-bold bg-purple-600 text-white shadow-2xs">
                              Signed off
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 rounded text-[11px] font-bold bg-blue-600 text-white shadow-2xs">
                              New
                            </span>
                          )}
                        </td>

                        {/* ACTIONS */}
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3 font-semibold text-xs text-blue-600">
                            {report.statusCategory === 'create_bill' ? (
                              <button
                                type="button"
                                onClick={() => handleCreateBillFromOpd(report)}
                                className="hover:underline flex items-center gap-1 cursor-pointer text-orange-600 font-bold"
                              >
                                <Receipt className="w-3.5 h-3.5" />
                                <span>Create bill</span>
                              </button>
                            ) : (report.statusCategory === 'final' || report.statusCategory === 'signed_off') ? (
                              <button
                                type="button"
                                onClick={() => handleOpenReportPrint(report.rawRequest)}
                                className="hover:underline flex items-center gap-1 cursor-pointer text-emerald-700 font-bold"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                <span>Print report</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleOpenProcessRequest(report.rawRequest)}
                                className="hover:underline flex items-center gap-1 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Enter results</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => (report.statusCategory === 'final' || report.statusCategory === 'signed_off') ? handleOpenReportPrint(report.rawRequest) : handleOpenReceiptView(report)}
                              className="hover:underline flex items-center gap-1 cursor-pointer text-slate-700 hover:text-blue-600"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>{(report.statusCategory === 'final' || report.statusCategory === 'signed_off') ? 'View report' : 'View'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenReceiptView(report)}
                              className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                              title="More options"
                            >
                              <MoreHorizontal className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        {renderSharedModals()}
      </DashboardLayout>
    );
  
}
