'use client';

import React from 'react';
import { ArrowLeft, Check, ChevronDown, ChevronLeft, ChevronRight, Edit3, Eye, FileText, Loader2, MoreHorizontal, Plus, Printer, Receipt, RefreshCw, Search, User } from 'lucide-react';
import DashboardLayout from '../DashboardLayout';

export default function DueReportsView({
  activeTabFilter,
  countAll,
  countCreateBill,
  countFinal,
  countNew,
  dueBills,
  dueSearchQuery,
  filteredDueBills,
  filteredReports,
  handleCreateBillFromOpd,
  handleNextDay,
  handleOpenPaymentModal,
  handleOpenProcessRequest,
  handleOpenReceiptView,
  handleOpenReportPrint,
  handlePreviousDay,
  loadDashboardData,
  loadingDashboard,
  openReportActionMenuId,
  paginatedReports,
  rawReportsList,
  renderSharedModals,
  reportActionMenuPos,
  reportsPageSize,
  router,
  safeReportPage,
  searchInPage,
  selectedDate,
  setActiveTabFilter,
  setDueSearchQuery,
  setOpenReportActionMenuId,
  setReportActionMenuPos,
  setReportsCurrentPage,
  setReportsPageSize,
  setSearchInPage,
  setSortOrder,
  sortOrder,
  sortedReports,
  totalDueAmount,
  totalReportPages
}) {

  return (
    <DashboardLayout>
      <div className="space-y-6 pb-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => router.push('/dashboard')}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
                <FileText className="w-5 h-5 text-orange-500" /> Business — Due Reports
              </h1>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                View and manage all outstanding patient due amounts across lab billing records
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="px-4 py-2 bg-red-50 border border-red-200 rounded-xl text-right">
              <span className="text-[11px] text-red-600 font-semibold block uppercase">Total Pending Dues</span>
              <span className="text-lg font-black text-red-700">₹{totalDueAmount.toLocaleString('en-IN')}</span>
            </div>
          </div>
        </div>

        {/* Search Filter Bar */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={dueSearchQuery}
              onChange={(e) => setDueSearchQuery(e.target.value)}
              placeholder="Search due report by patient name, UHID, Bill/Lab ID..."
              className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>
          <span className="text-xs text-slate-500 font-bold shrink-0">
            Showing {filteredDueBills.length} of {dueBills.length} Due Records
          </span>
        </div>

        {/* Due Reports Table */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-600">
                  <th className="p-4">Bill / Lab ID</th>
                  <th className="p-4">Patient Details</th>
                  <th className="p-4">Date</th>
                  <th className="p-4 text-right">Total Amount</th>
                  <th className="p-4 text-right">Paid Amount</th>
                  <th className="p-4 text-right">Due Amount</th>
                  <th className="p-4 text-center">Status</th>
                  <th className="p-4 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {loadingDashboard ? (
                  <tr>
                    <td colSpan="8" className="p-10 text-center">
                      <Loader2 className="w-6 h-6 animate-spin text-orange-500 mx-auto" />
                      <p className="text-xs text-slate-500 font-semibold mt-2">Loading due reports...</p>
                    </td>
                  </tr>
                ) : filteredDueBills.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="p-12 text-center text-slate-400">
                      <Check className="w-10 h-10 mx-auto text-emerald-500 mb-2" />
                      <p className="font-bold text-slate-700">No Outstanding Dues Found</p>
                      <p className="text-xs text-slate-400 mt-1">All patient dues have been fully settled.</p>
                    </td>
                  </tr>
                ) : (
                  filteredDueBills.map((bill) => (
                    <tr key={bill._id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="p-4 font-mono text-xs font-bold text-orange-600">
                        {bill.billNo || bill.labId || 'BILL-REQ'}
                      </td>
                      <td className="p-4">
                        <span className="font-bold text-slate-900 block">{bill.patientId?.patientName || 'Patient'}</span>
                        <span className="text-[11px] text-slate-500 font-medium">UHID: {bill.patientId?.uhid || 'N/A'} • {bill.patientId?.mobile || ''}</span>
                      </td>
                      <td className="p-4 text-xs text-slate-600">
                        {bill.createdAt ? new Date(bill.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-'}
                      </td>
                      <td className="p-4 text-right font-semibold text-slate-800">
                        ₹{(bill.totalAmount || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="p-4 text-right font-semibold text-emerald-600">
                        ₹{(bill.paidAmount || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="p-4 text-right font-black text-red-600 text-base">
                        ₹{(bill.dueAmount || bill.totalAmount || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="p-4 text-center">
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase bg-red-100 text-red-800">
                          {bill.paymentStatus || 'Unpaid'}
                        </span>
                      </td>
                      <td className="p-4 text-center">
                        <button
                          onClick={() => handleOpenPaymentModal(bill)}
                          className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer transition-colors"
                        >
                          Receive Payment
                        </button>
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
