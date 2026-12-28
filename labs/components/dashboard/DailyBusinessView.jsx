'use client';

import React from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, CreditCard, Eye, FileText, Filter, HelpCircle, Mail, Plus, Printer, Receipt, Search, ShieldCheck, Smartphone, Trash2, UserPlus, Wallet, X } from 'lucide-react';
import DashboardLayout from '../DashboardLayout';

export default function DailyBusinessView({
  cashiersList,
  dailyBusinessCashier,
  dailyBusinessData,
  dailyBusinessDate,
  dailyBusinessSearch,
  dailyBusinessTab,
  expenseForm,
  handleDeleteExpense,
  handleSaveCashier,
  handleSaveExpense,
  newCashierName,
  renderSharedModals,
  router,
  setDailyBusinessCashier,
  setDailyBusinessDate,
  setDailyBusinessSearch,
  setDailyBusinessTab,
  setExpenseForm,
  setNewCashierName,
  setShowAddCashierModal,
  setShowAddExpenseModal,
  setShowIncomeSplit,
  setShowPrevDayBills,
  setViewingReceiptData,
  showAddCashierModal,
  showAddExpenseModal,
  showIncomeSplit,
  showPrevDayBills,
  showToast
}) {

  const {
    dayTransactions,
    filteredTransactions,
    dayBills,
    dayExpenses,
    totalIncome,
    cashIncome,
    cardIncome,
    upiIncome,
    insuranceIncome,
    totalExpenses,
    netIncome
  } = dailyBusinessData;

  const handleDailyPrevDay = () => {
    const d = new Date(dailyBusinessDate);
    d.setDate(d.getDate() - 1);
    setDailyBusinessDate(d.toISOString().split('T')[0]);
  };

  const handleDailyNextDay = () => {
    const d = new Date(dailyBusinessDate);
    d.setDate(d.getDate() + 1);
    setDailyBusinessDate(d.toISOString().split('T')[0]);
  };

  const formattedSelectedDate = new Date(dailyBusinessDate).toLocaleDateString('en-GB');

  return (
    <DashboardLayout>
      <div className="space-y-4 pb-12 bg-slate-50/50 min-h-screen text-slate-800">

        {/* 1. TOP HEADER & ACTION BUTTONS */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Daily business
          </h1>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                window.print();
              }}
              className="px-3.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
            >
              <FileText className="w-3.5 h-3.5 text-slate-500" />
              <span>Business Report</span>
            </button>

            <button
              type="button"
              onClick={() => router.push('/dashboard?view=todays-reports')}
              className="px-3.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
            >
              <span>Monthly Overview <span className="text-[10px] font-bold text-blue-600">(BETA)</span></span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
            >
              <Printer className="w-3.5 h-3.5 text-slate-500" />
              <span>Print</span>
            </button>

            <button
              type="button"
              onClick={() => showToast('Daily business report emailed to administrator', 'success')}
              className="px-3.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
            >
              <Mail className="w-3.5 h-3.5 text-slate-500" />
              <span>Email</span>
            </button>
          </div>
        </div>

        {/* 2. DATE SELECTOR BAR */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleDailyPrevDay}
            className="w-8 h-8 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-600 flex items-center justify-center cursor-pointer shadow-2xs"
            title="Previous Day"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="relative inline-flex items-center">
            <input
              type="date"
              value={dailyBusinessDate}
              onChange={(e) => setDailyBusinessDate(e.target.value)}
              className="h-8 px-3 py-1 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-800 shadow-2xs cursor-pointer outline-none focus:border-blue-500"
            />
          </div>

          <button
            type="button"
            onClick={handleDailyNextDay}
            className="w-8 h-8 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-600 flex items-center justify-center cursor-pointer shadow-2xs"
            title="Next Day"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setDailyBusinessDate(new Date().toISOString().split('T')[0])}
            className="px-2.5 py-1 text-xs font-bold text-blue-600 hover:underline cursor-pointer"
          >
            Today
          </button>
        </div>

        {/* 3. FINANCIAL SUMMARY EQUATION CARD */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">

          {/* Main Equation Box */}
          <div className="lg:col-span-9 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">

            {/* Equation Line */}
            <div className="flex flex-wrap items-center justify-between gap-y-3 gap-x-2 text-xs font-semibold">

              {/* Total Income */}
              <div>
                <span className="text-[11px] text-slate-400 font-medium block">Total Income</span>
                <div className="flex items-center gap-1 mt-0.5">
                  <span className="text-base font-extrabold text-slate-900">
                    Rs.{totalIncome.toLocaleString('en-IN')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowIncomeSplit(!showIncomeSplit)}
                    className="p-0.5 rounded hover:bg-slate-100 text-slate-400 cursor-pointer"
                  >
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showIncomeSplit ? 'rotate-180' : ''}`} />
                  </button>
                </div>
              </div>

              <span className="text-slate-300 text-base font-light">+</span>

              {/* Total collection charge */}
              <div>
                <span className="text-[11px] text-slate-400 font-medium flex items-center gap-1">
                  Total collection charge <HelpCircle className="w-3 h-3 text-slate-300" />
                </span>
                <div className="text-base font-extrabold text-slate-900 mt-0.5">Rs.0</div>
              </div>

              <span className="text-slate-300 text-base font-light">-</span>

              {/* Expenses */}
              <div>
                <span className="text-[11px] text-slate-400 font-medium flex items-center gap-1">
                  Expenses <HelpCircle className="w-3 h-3 text-slate-300" />
                </span>
                <div className="text-base font-extrabold text-slate-900 mt-0.5">
                  Rs.{totalExpenses.toLocaleString('en-IN')}
                </div>
              </div>

              <span className="text-slate-300 text-base font-light">=</span>

              {/* Net Income */}
              <div>
                <span className="text-[11px] text-slate-400 font-medium block">Net income</span>
                <div className="text-base font-black text-slate-900 mt-0.5">
                  Rs.{netIncome.toLocaleString('en-IN')}
                </div>
              </div>

              {/* Date stamp & Today badge */}
              <div className="border-l border-slate-200 pl-4 py-0.5 text-right hidden sm:block">
                <div className="flex items-center gap-1.5 justify-end">
                  <span className="text-[11px] text-slate-400 font-medium">Date -</span>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-blue-100 text-blue-800">
                    Today
                  </span>
                </div>
                <span className="text-xs font-bold text-slate-700 block mt-0.5">
                  {new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}, {formattedSelectedDate}
                </span>
              </div>

            </div>

            {/* Collapsible Income Split */}
            {showIncomeSplit && (
              <div className="pt-3 border-t border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-2">
                  Total Income split
                </span>
                <div className="flex flex-wrap items-center gap-6 text-xs">

                  <div className="flex items-center gap-2">
                    <Wallet className="w-4 h-4 text-emerald-600" />
                    <div>
                      <span className="text-[10px] text-slate-400 font-semibold block">Cash</span>
                      <strong className="text-xs text-slate-900 font-bold">Rs.{cashIncome.toLocaleString('en-IN')}</strong>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-blue-600" />
                    <div>
                      <span className="text-[10px] text-slate-400 font-semibold block">Card</span>
                      <strong className="text-xs text-slate-900 font-bold">Rs.{cardIncome.toLocaleString('en-IN')}</strong>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Smartphone className="w-4 h-4 text-purple-600" />
                    <div>
                      <span className="text-[10px] text-slate-400 font-semibold block">UPI</span>
                      <strong className="text-xs text-slate-900 font-bold">Rs.{upiIncome.toLocaleString('en-IN')}</strong>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-amber-600" />
                    <div>
                      <span className="text-[10px] text-slate-400 font-semibold block">Insurance</span>
                      <strong className="text-xs text-slate-900 font-bold">Rs.{insuranceIncome.toLocaleString('en-IN')}</strong>
                    </div>
                  </div>

                </div>
              </div>
            )}

          </div>

          {/* Right Help Box */}
          <div className="lg:col-span-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-2.5 text-xs text-slate-600 font-medium">
            <HelpCircle className="w-4 h-4 text-slate-400 shrink-0" />
            <span>How collection charges work?</span>
          </div>

        </div>

        {/* 4. TABS NAVIGATION */}
        <div className="flex items-center gap-6 border-b border-slate-200 pt-2 text-sm font-semibold">
          <button
            type="button"
            onClick={() => setDailyBusinessTab('transactions')}
            className={`pb-3 flex items-center gap-2 border-b-2 transition-all cursor-pointer ${dailyBusinessTab === 'transactions'
                ? 'border-blue-600 text-blue-600 font-bold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
          >
            <CreditCard className="w-4 h-4" />
            <span>Transactions</span>
            <span className={`px-2 py-0.5 rounded-full text-xs font-extrabold ${dailyBusinessTab === 'transactions' ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-600'
              }`}>
              {dayTransactions.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setDailyBusinessTab('bills')}
            className={`pb-3 flex items-center gap-2 border-b-2 transition-all cursor-pointer ${dailyBusinessTab === 'bills'
                ? 'border-blue-600 text-blue-600 font-bold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
          >
            <Receipt className="w-4 h-4" />
            <span>Bills</span>
            <span className={`px-2 py-0.5 rounded-full text-xs font-extrabold ${dailyBusinessTab === 'bills' ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-600'
              }`}>
              {dayBills.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setDailyBusinessTab('expenses')}
            className={`pb-3 flex items-center gap-2 border-b-2 transition-all cursor-pointer ${dailyBusinessTab === 'expenses'
                ? 'border-blue-600 text-blue-600 font-bold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
          >
            <Wallet className="w-4 h-4" />
            <span>Expenses</span>
            <span className={`px-2 py-0.5 rounded-full text-xs font-extrabold ${dailyBusinessTab === 'expenses' ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-600'
              }`}>
              {dayExpenses.length}
            </span>
          </button>
        </div>

        {/* 5. TOOLBAR & CASHIER CONTROLS */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">

            {/* Search in page */}
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={dailyBusinessSearch}
                onChange={(e) => setDailyBusinessSearch(e.target.value)}
                placeholder="Search in page"
                className="w-full h-8 pl-8 pr-3 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-800 placeholder:text-slate-400 outline-none focus:border-blue-500 shadow-2xs"
              />
            </div>

            {/* Previous day bills toggle */}
            <button
              type="button"
              onClick={() => setShowPrevDayBills(!showPrevDayBills)}
              className={`h-8 px-3 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-all ${showPrevDayBills
                  ? 'bg-blue-50 border-blue-300 text-blue-700 font-bold'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
            >
              <Filter className="w-3 h-3 text-slate-500" />
              <span>Previous day bills</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
                {showPrevDayBills ? dayBills.length : 0}
              </span>
            </button>
          </div>

          {/* Cashier Filter & Add Cashier */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="relative">
              <select
                value={dailyBusinessCashier}
                onChange={(e) => setDailyBusinessCashier(e.target.value)}
                className="h-8 pl-2.5 pr-8 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-800 shadow-2xs outline-none cursor-pointer focus:border-blue-500 appearance-none"
              >
                <option value="all">All Cashiers : Rs.{totalIncome.toLocaleString('en-IN')}</option>
                {cashiersList.map((cName) => (
                  <option key={cName} value={cName}>
                    {cName} : Rs.{totalIncome.toLocaleString('en-IN')}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            <button
              type="button"
              onClick={() => setShowAddCashierModal(true)}
              className="h-8 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-2xs cursor-pointer transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>+ Add cashier</span>
            </button>

            {dailyBusinessTab === 'expenses' && (
              <button
                type="button"
                onClick={() => setShowAddExpenseModal(true)}
                className="h-8 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-2xs cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Record Expense</span>
              </button>
            )}
          </div>
        </div>

        {/* 6. TAB CONTENT: TRANSACTIONS TABLE */}
        {dailyBusinessTab === 'transactions' && (
          <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                    <th className="py-3 px-3.5">ID</th>
                    <th className="py-3 px-3.5">REG. NO.</th>
                    <th className="py-3 px-3.5">PATIENT NAME</th>
                    <th className="py-3 px-3.5">REFERRED BY</th>
                    <th className="py-3 px-3.5">DATE</th>
                    <th className="py-3 px-3.5">TIME</th>
                    <th className="py-3 px-3.5">DCN <span title="Daily Case Number">ⓘ</span></th>
                    <th className="py-3 px-3.5">CC <span title="Collection Centre">ⓘ</span></th>
                    <th className="py-3 px-3.5">AMOUNT</th>
                    <th className="py-3 px-3.5">METHOD</th>
                    <th className="py-3 px-3.5">RECEIVED BY</th>
                    <th className="py-3 px-3.5 text-center">ACTION</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {filteredTransactions.length === 0 ? (
                    <tr>
                      <td colSpan="12" className="p-12 text-center text-slate-400">
                        <CreditCard className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                        <p className="font-bold text-slate-700">No Transactions Recorded</p>
                        <p className="text-xs text-slate-400 mt-1">No payment collections found for {formattedSelectedDate}.</p>
                      </td>
                    </tr>
                  ) : (
                    filteredTransactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors text-slate-700">
                        {/* ID */}
                        <td className="py-2.5 px-3.5 font-mono text-slate-600 text-xs">
                          {tx.id}
                        </td>

                        {/* REG. NO. */}
                        <td className="py-2.5 px-3.5 font-bold text-slate-900">
                          {tx.regNo}
                        </td>

                        {/* PATIENT NAME */}
                        <td className="py-2.5 px-3.5 font-semibold text-slate-900">
                          {tx.patientName}
                        </td>

                        {/* REFERRED BY */}
                        <td className="py-2.5 px-3.5 text-slate-600">
                          {tx.referredBy}
                        </td>

                        {/* DATE */}
                        <td className="py-2.5 px-3.5 text-slate-600">
                          {tx.date}
                        </td>

                        {/* TIME */}
                        <td className="py-2.5 px-3.5 text-slate-600">
                          {tx.time}
                        </td>

                        {/* DCN */}
                        <td className="py-2.5 px-3.5 font-bold text-slate-800">
                          {tx.dcn}
                        </td>

                        {/* CC */}
                        <td className="py-2.5 px-3.5 text-slate-700">
                          {tx.cc}
                        </td>

                        {/* AMOUNT */}
                        <td className="py-2.5 px-3.5 font-black text-emerald-600 whitespace-nowrap">
                          + Rs.{tx.amount.toLocaleString('en-IN')}
                        </td>

                        {/* METHOD */}
                        <td className="py-2.5 px-3.5 uppercase text-[11px] font-bold text-slate-600">
                          {tx.method}
                        </td>

                        {/* RECEIVED BY */}
                        <td className="py-2.5 px-3.5 text-slate-800 font-medium">
                          {tx.receivedBy}
                        </td>

                        {/* ACTION */}
                        <td className="py-2.5 px-3.5 text-center">
                          <button
                            type="button"
                            onClick={() => setViewingReceiptData(tx.rawBill)}
                            className="text-blue-600 hover:text-blue-800 font-bold text-xs inline-flex items-center gap-1 hover:underline cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>View bill</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 7. TAB CONTENT: BILLS TABLE */}
        {dailyBusinessTab === 'bills' && (
          <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                    <th className="py-3 px-3.5">BILL / LAB ID</th>
                    <th className="py-3 px-3.5">PATIENT NAME</th>
                    <th className="py-3 px-3.5">INVESTIGATIONS</th>
                    <th className="py-3 px-3.5">DATE & TIME</th>
                    <th className="py-3 px-3.5 text-right">TOTAL</th>
                    <th className="py-3 px-3.5 text-right">PAID</th>
                    <th className="py-3 px-3.5 text-right">DUE</th>
                    <th className="py-3 px-3.5 text-center">STATUS</th>
                    <th className="py-3 px-3.5 text-center">ACTION</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {dayBills.length === 0 ? (
                    <tr>
                      <td colSpan="9" className="p-12 text-center text-slate-400">
                        No bills generated on {formattedSelectedDate}.
                      </td>
                    </tr>
                  ) : (
                    dayBills.map((b) => {
                      const bDate = b.createdAt ? new Date(b.createdAt) : new Date();
                      const isDue = (b.dueAmount || 0) > 0;
                      const testsSummary = Array.isArray(b.tests)
                        ? b.tests.map(t => typeof t === 'string' ? t : (t.testName || t.name)).join(', ')
                        : (b.tests || 'Lab Tests');

                      return (
                        <tr key={b._id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-2.5 px-3.5 font-mono font-bold text-blue-700">
                            {b.billNo || b.labId || 'BILL'}
                          </td>
                          <td className="py-2.5 px-3.5 font-bold text-slate-900">
                            {b.patientId?.patientName || 'Patient'}
                          </td>
                          <td className="py-2.5 px-3.5 text-slate-600 max-w-[200px] truncate" title={testsSummary}>
                            {testsSummary}
                          </td>
                          <td className="py-2.5 px-3.5 text-slate-600">
                            {bDate.toLocaleDateString('en-GB')} {bDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-bold text-slate-900">
                            Rs.{(b.totalAmount || 0).toLocaleString('en-IN')}
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-bold text-emerald-700">
                            Rs.{(b.paidAmount || 0).toLocaleString('en-IN')}
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-bold text-red-600">
                            Rs.{(b.dueAmount || 0).toLocaleString('en-IN')}
                          </td>
                          <td className="py-2.5 px-3.5 text-center">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${isDue ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800'
                              }`}>
                              {b.paymentStatus || (isDue ? 'Unpaid' : 'Paid')}
                            </span>
                          </td>
                          <td className="py-2.5 px-3.5 text-center">
                            <button
                              type="button"
                              onClick={() => setViewingReceiptData(b)}
                              className="text-blue-600 hover:text-blue-800 font-bold text-xs inline-flex items-center gap-1 hover:underline cursor-pointer"
                            >
                              <Eye className="w-3 h-3" />
                              <span>View bill</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 8. TAB CONTENT: EXPENSES TABLE */}
        {dailyBusinessTab === 'expenses' && (
          <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                    <th className="py-3 px-3.5">EXPENSE TITLE</th>
                    <th className="py-3 px-3.5">CATEGORY</th>
                    <th className="py-3 px-3.5">PAID TO / VENDOR</th>
                    <th className="py-3 px-3.5">TIME</th>
                    <th className="py-3 px-3.5">METHOD</th>
                    <th className="py-3 px-3.5 text-right">AMOUNT</th>
                    <th className="py-3 px-3.5 text-center">ACTION</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {dayExpenses.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="p-12 text-center text-slate-400">
                        <Wallet className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                        <p className="font-bold text-slate-700">No Expenses Recorded</p>
                        <p className="text-xs text-slate-400 mt-1">Click &quot;+ Record Expense&quot; to log daily lab operational expenses.</p>
                      </td>
                    </tr>
                  ) : (
                    dayExpenses.map((exp) => (
                      <tr key={exp.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-2.5 px-3.5 font-bold text-slate-900">
                          {exp.title}
                        </td>
                        <td className="py-2.5 px-3.5 text-slate-600">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-semibold">
                            {exp.category}
                          </span>
                        </td>
                        <td className="py-2.5 px-3.5 text-slate-700">
                          {exp.paidTo}
                        </td>
                        <td className="py-2.5 px-3.5 text-slate-600">
                          {exp.time}
                        </td>
                        <td className="py-2.5 px-3.5 uppercase text-[11px] font-bold text-slate-600">
                          {exp.paymentMethod}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-black text-red-600">
                          - Rs.{exp.amount.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-3.5 text-center">
                          <button
                            type="button"
                            onClick={() => handleDeleteExpense(exp.id)}
                            className="text-slate-400 hover:text-red-600 p-1 cursor-pointer"
                            title="Delete Expense"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ADD CASHIER MODAL */}
        {showAddCashierModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
            <div className="bg-white rounded-2xl max-w-sm w-full border border-slate-200 shadow-2xl overflow-hidden p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-blue-600" /> Add New Cashier
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAddCashierModal(false)}
                  className="text-slate-400 hover:text-slate-600 p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleSaveCashier} className="space-y-3 text-xs font-semibold text-slate-700">
                <div>
                  <label className="block mb-1">Cashier / Staff Name</label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={newCashierName}
                    onChange={(e) => setNewCashierName(e.target.value)}
                    placeholder="e.g. Suresh Phlebotomist"
                    className="w-full h-9 px-3 bg-white border border-slate-300 rounded-xl text-xs outline-none focus:border-blue-500"
                  />
                </div>
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddCashierModal(false)}
                    className="px-3 py-1.5 border border-slate-200 rounded-lg text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold"
                  >
                    Save Cashier
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* RECORD EXPENSE MODAL */}
        {showAddExpenseModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
            <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl overflow-hidden p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-emerald-600" /> Record Lab Expense
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAddExpenseModal(false)}
                  className="text-slate-400 hover:text-slate-600 p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleSaveExpense} className="space-y-3 text-xs font-semibold text-slate-700">
                <div>
                  <label className="block mb-1">Expense Title / Item</label>
                  <input
                    type="text"
                    required
                    value={expenseForm.title}
                    onChange={(e) => setExpenseForm({ ...expenseForm, title: e.target.value })}
                    placeholder="e.g. CBC Reagent Pack / Test Tubes"
                    className="w-full h-9 px-3 bg-white border border-slate-300 rounded-xl text-xs outline-none focus:border-blue-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block mb-1">Amount (Rs.)</label>
                    <input
                      type="number"
                      required
                      min="1"
                      value={expenseForm.amount}
                      onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
                      placeholder="e.g. 1500"
                      className="w-full h-9 px-3 bg-white border border-slate-300 rounded-xl text-xs outline-none focus:border-blue-500 font-bold"
                    />
                  </div>
                  <div>
                    <label className="block mb-1">Payment Method</label>
                    <select
                      value={expenseForm.paymentMethod}
                      onChange={(e) => setExpenseForm({ ...expenseForm, paymentMethod: e.target.value })}
                      className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-xl text-xs outline-none focus:border-blue-500"
                    >
                      <option value="Cash">Cash</option>
                      <option value="UPI">UPI</option>
                      <option value="Card">Card</option>
                      <option value="Net Banking">Net Banking</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block mb-1">Paid To / Vendor Name</label>
                  <input
                    type="text"
                    value={expenseForm.paidTo}
                    onChange={(e) => setExpenseForm({ ...expenseForm, paidTo: e.target.value })}
                    placeholder="e.g. MedSupply Diagnostic Solutions"
                    className="w-full h-9 px-3 bg-white border border-slate-300 rounded-xl text-xs outline-none focus:border-blue-500"
                  />
                </div>
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddExpenseModal(false)}
                    className="px-3.5 py-1.5 border border-slate-200 rounded-lg text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold"
                  >
                    Save Expense
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

      </div>
      {renderSharedModals()}
    </DashboardLayout>
  );

}
