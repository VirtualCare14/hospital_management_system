'use client';

import React from 'react';
import { ArrowLeft, CalendarDays, FileText } from 'lucide-react';
import DashboardLayout from '../DashboardLayout';

export default function ClosingView({
  router,
  closingPreset,
  setClosingPreset,
  closingCustomDate,
  setClosingCustomDate,
  labRequests,
  labBills,
  resolvePatientAge,
  renderSharedModals
}) {
  const todayStr = new Date().toLocaleDateString('en-CA');
  const yestDate = new Date();
  yestDate.setDate(yestDate.getDate() - 1);
  const yesterdayStr = yestDate.toLocaleDateString('en-CA');
  const activeClosingDate = closingPreset === 'today'
    ? todayStr
    : (closingPreset === 'yesterday' ? yesterdayStr : (closingCustomDate || todayStr));

  const closingItems = labRequests.filter((req) => {
    const dtRaw = req.createdAt || req.bookingDate;
    if (!dtRaw) return false;
    const dtStr = new Date(dtRaw).toLocaleDateString('en-CA');
    return dtStr === activeClosingDate;
  });

  const billByReqId = new Map();
  labBills.forEach((b) => {
    if (b.labRequestId) {
      const key = typeof b.labRequestId === 'object' ? String(b.labRequestId._id || '') : String(b.labRequestId);
      if (key) billByReqId.set(key, b);
    }
  });

  let closingTotalAmount = 0;
  let closingPaidAmount = 0;
  let closingDueAmount = 0;
  let closingCompletedCount = 0;
  let closingPendingCount = 0;

  const closingRows = closingItems.map((req) => {
    const bill = req.billingRecord || billByReqId.get(String(req._id)) || null;
    const totalAmt = Number(bill?.totalAmount ?? bill?.baseAmount ?? 0);
    const paidAmt = Number(bill?.paidAmount ?? 0);
    const dueAmt = Number(bill?.dueAmount ?? Math.max(0, totalAmt - paidAmt));
    closingTotalAmount += totalAmt;
    closingPaidAmount += paidAmt;
    closingDueAmount += dueAmt;

    const isDone = req.status === 'completed' || req.reportStatus === 'Signed off' || req.reportStatus === 'Completed';
    if (isDone) closingCompletedCount++;
    else closingPendingCount++;

    const payMode = (Array.isArray(bill?.payments) && bill.payments.length > 0)
      ? bill.payments[bill.payments.length - 1]?.paymentMethod || 'Cash'
      : (bill?.paymentStatus || 'Unpaid');

    return {
      req,
      totalAmt,
      paidAmt,
      dueAmt,
      isDone,
      payMode
    };
  });

  return (
    <DashboardLayout>
      <div className="space-y-6 pb-8">
        {/* Header & Date Filter */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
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
                <CalendarDays className="w-5 h-5 text-orange-500" /> Lab Closing Summary
              </h1>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                Check total lab reports and collection amount for Today, Yesterday, or any custom date
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-bold">
              <button
                type="button"
                onClick={() => setClosingPreset('today')}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  closingPreset === 'today' ? 'bg-orange-500 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setClosingPreset('yesterday')}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  closingPreset === 'yesterday' ? 'bg-orange-500 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Yesterday
              </button>
              <button
                type="button"
                onClick={() => setClosingPreset('custom')}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  closingPreset === 'custom' ? 'bg-orange-500 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Custom Date
              </button>
            </div>

            <input
              type="date"
              value={activeClosingDate}
              onChange={(e) => {
                setClosingPreset('custom');
                setClosingCustomDate(e.target.value);
              }}
              className="h-9 px-3 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-orange-500 cursor-pointer"
            />
          </div>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <p className="text-xs font-bold text-slate-500 uppercase">Total Lab Reports</p>
            <p className="text-2xl font-black text-slate-900 mt-1">{closingRows.length}</p>
            <p className="text-[11px] text-slate-500 font-semibold mt-1">
              <span className="text-emerald-600">{closingCompletedCount} Completed</span> • <span className="text-amber-600">{closingPendingCount} Pending</span>
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <p className="text-xs font-bold text-slate-500 uppercase">Total Amount</p>
            <p className="text-2xl font-black text-slate-900 mt-1">₹{closingTotalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
            <p className="text-[11px] text-slate-400 font-medium mt-1">Date: {new Date(activeClosingDate).toLocaleDateString('en-IN', { dateStyle: 'medium' })}</p>
          </div>
          <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-xs">
            <p className="text-xs font-bold text-emerald-700 uppercase">Amount Collected</p>
            <p className="text-2xl font-black text-emerald-700 mt-1">₹{closingPaidAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
            <p className="text-[11px] text-emerald-600 font-medium mt-1">Paid across {closingRows.length} report(s)</p>
          </div>
          <div className="bg-white rounded-2xl border border-rose-200 p-4 shadow-xs">
            <p className="text-xs font-bold text-rose-700 uppercase">Balance / Due</p>
            <p className="text-2xl font-black text-rose-700 mt-1">₹{closingDueAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
            <p className="text-[11px] text-rose-500 font-medium mt-1">Pending payment</p>
          </div>
        </div>

        {/* Reports Table */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-800">
              Lab Reports on {new Date(activeClosingDate).toLocaleDateString('en-IN', { dateStyle: 'medium' })} ({closingRows.length})
            </h2>
            <span className="text-xs font-bold text-orange-600">
              Total: ₹{closingTotalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>

          {closingRows.length === 0 ? (
            <div className="py-12 text-center text-slate-400">
              <FileText className="w-10 h-10 mx-auto text-slate-300 mb-2" />
              <p className="text-sm font-bold text-slate-600">No lab reports found for this date</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px]">
                    <th className="py-3 px-4">#</th>
                    <th className="py-3 px-4">Lab ID</th>
                    <th className="py-3 px-4">Time</th>
                    <th className="py-3 px-4">Patient</th>
                    <th className="py-3 px-4">Tests</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Mode</th>
                    <th className="py-3 px-4 text-right">Total (₹)</th>
                    <th className="py-3 px-4 text-right">Paid (₹)</th>
                    <th className="py-3 px-4 text-right">Due (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {closingRows.map(({ req, totalAmt, paidAmt, dueAmt, isDone, payMode }, idx) => (
                    <tr key={req._id} className="hover:bg-orange-50/30">
                      <td className="py-2.5 px-4 font-semibold text-slate-500">{idx + 1}</td>
                      <td className="py-2.5 px-4 font-bold text-slate-800">{req.labId || '-'}</td>
                      <td className="py-2.5 px-4 text-slate-500">
                        {req.createdAt ? new Date(req.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }) : '-'}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-bold text-slate-900">{req.patientId?.patientName || 'Patient'}</div>
                        <div className="text-[11px] text-slate-500">
                          {resolvePatientAge(req.patientId, '-')} YRS / {req.patientId?.gender?.[0]?.toUpperCase() || 'M'}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 max-w-[260px]">
                        {(req.tests || []).join(', ') || '-'}
                      </td>
                      <td className="py-2.5 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          isDone ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}>
                          {isDone ? 'Completed' : 'Pending'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-slate-700">{payMode}</td>
                      <td className="py-2.5 px-4 text-right font-bold text-slate-900">₹{totalAmt.toFixed(2)}</td>
                      <td className="py-2.5 px-4 text-right font-bold text-emerald-700">₹{paidAmt.toFixed(2)}</td>
                      <td className="py-2.5 px-4 text-right font-bold text-rose-600">₹{dueAmt.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
      {renderSharedModals()}
    </DashboardLayout>
  );
}
