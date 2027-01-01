'use client';

import React from 'react';
import { Check, Info, Loader2, MessageCircle, Send, X } from 'lucide-react';
import LabBillReceipt from '../LabBillReceipt';
import { getWidalDilutions, getWidalNote } from '../../utils/labDashboardHelpers';

export default function SharedModals({
  availableLabTests,
  datesInfo,
  doctorBillShareModal,
  doctorBillWhatsAppInput,
  doctorSignatories,
  findMatchedTest,
  getDoctorBillData,
  getWidalDefaultGrid,
  handleConfirmDoctorBillWhatsApp,
  handleConfirmShareReport,
  handleOpenReportPrint,
  handleParamValueChange,
  handlePrintReport,
  handleReceivePaymentSubmit,
  handleSaveReport,
  hospitalSettings,
  isAdminUser,
  isOutOfRange,
  labBills,
  openShareReportModal,
  parameterValues,
  paymentAmount,
  paymentMode,
  paymentRef,
  printInterpretation,
  printLetterheadMode,
  printModalTestFilter,
  reportRemarks,
  router,
  savedReportRequest,
  savingReport,
  selectedBillForPayment,
  selectedReportForPrint,
  selectedRequest,
  selectedSignatoryId,
  selectedTechnicianId,
  setDoctorBillShareModal,
  setDoctorBillWhatsAppInput,
  setPaymentAmount,
  setPaymentMode,
  setPaymentRef,
  setPrintInterpretation,
  setPrintLetterheadMode,
  setPrintModalTestFilter,
  setReportRemarks,
  setSavedReportRequest,
  setSelectedReportForPrint,
  setSelectedTechnicianId,
  setShareRecipientInput,
  setShareReportModal,
  setShowPaymentModal,
  setShowProcessModal,
  setShowReportPrintModal,
  setShowReportSavedModal,
  setUsePatientContact,
  setViewingReceiptData,
  shareRecipientInput,
  shareReportModal,
  showPaymentModal,
  showProcessModal,
  showReportPrintModal,
  showReportSavedModal,
  signatories,
  submittingPayment,
  technicianSignatories,
  usePatientContact,
  user,
  viewingReceiptData
}) {

    return (
      <>
        {/* DOCTOR BILL WHATSAPP SHARE MODAL */}
        {doctorBillShareModal && (() => {
          const data = getDoctorBillData();
          return (
            <div className="fixed inset-0 z-60 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
              <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <MessageCircle className="w-4.5 h-4.5 text-emerald-600" />
                    <span>Send Doctor Bill PDF via WhatsApp</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setDoctorBillShareModal(false)}
                    className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-3">
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 text-xs text-slate-700 space-y-1">
                    <div><span className="text-slate-500">Doctor:</span> <strong>{data.doctorLabel}</strong></div>
                    <div><span className="text-slate-500">Period:</span> <strong>{data.periodLabel}</strong></div>
                    <div><span className="text-slate-500">Total Tests:</span> <strong>{data.totals.totalTests}</strong> &bull; <span className="text-slate-500">Amount:</span> <strong className="text-emerald-700">₹{data.totals.totalAmount.toFixed(2)}</strong></div>
                  </div>

                  <p className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 font-medium">
                    Downloads the Doctor Bill PDF and opens WhatsApp Web / Desktop so you can attach and send it directly.
                  </p>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      WhatsApp Number *
                    </label>
                    <input
                      type="text"
                      value={doctorBillWhatsAppInput}
                      onChange={(e) => setDoctorBillWhatsAppInput(e.target.value)}
                      placeholder="Enter 10-digit WhatsApp number (e.g. 9876543210)"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                      autoFocus
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setDoctorBillShareModal(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmDoctorBillWhatsApp}
                    className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Download PDF &amp; Open WhatsApp</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Report Saved Options Modal (Print/Preview/Download) */}
        {/* SHARE REPORT VIA WHATSAPP MODAL */}
        {shareReportModal && (() => {
          const p = shareReportModal.reportReq?.patientId || {};
          const patientContact = p.whatsappNumber || p.mobile || p.phone || '';
          return (
            <div className="fixed inset-0 z-60 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
              <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <MessageCircle className="w-4.5 h-4.5 text-emerald-600" />
                    <span>Send Lab Report via WhatsApp</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShareReportModal(null)}
                    className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1">
                  <p><strong className="text-slate-800">Patient:</strong> {p.patientName || 'Patient'} {p.uhid ? `(${p.uhid})` : ''}</p>
                  <p><strong className="text-slate-800">Lab ID:</strong> #LAB{shareReportModal.reportReq?.labId || ''}</p>
                  <p className="text-[11px] text-slate-500">
                    Generates &amp; downloads the Lab Report PDF and opens your logged-in WhatsApp Web / Desktop to send it.
                  </p>
                </div>

                {patientContact && (
                  <div className="space-y-2">
                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="radio"
                        name="shareTargetMode"
                        checked={usePatientContact}
                        onChange={() => {
                          setUsePatientContact(true);
                          setShareRecipientInput(patientContact);
                        }}
                        className="text-orange-500 cursor-pointer"
                      />
                      <span>Use patient&apos;s WhatsApp/Mobile: <strong className="text-slate-900">{patientContact}</strong></span>
                    </label>
                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="radio"
                        name="shareTargetMode"
                        checked={!usePatientContact}
                        onChange={() => {
                          setUsePatientContact(false);
                          setShareRecipientInput('');
                        }}
                        className="text-orange-500 cursor-pointer"
                      />
                      <span>Send to a different WhatsApp number</span>
                    </label>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    WhatsApp Number *
                  </label>
                  <input
                    type="tel"
                    value={usePatientContact && patientContact ? patientContact : shareRecipientInput}
                    onChange={(e) => {
                      if (usePatientContact) setUsePatientContact(false);
                      setShareRecipientInput(e.target.value);
                    }}
                    placeholder="Enter 10-digit WhatsApp number (e.g. 9876543210)"
                    className="w-full h-10 px-3 bg-white border border-slate-300 rounded-xl text-sm text-slate-800 focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShareReportModal(null)}
                    className="px-4 py-2 border border-slate-200 text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmShareReport}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send via WhatsApp</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {showReportSavedModal && savedReportRequest && (
          <div className="fixed inset-0 z-55 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-2xl max-w-md w-full space-y-5 text-center">
              <div className="w-12 h-12 rounded-full bg-emerald-100 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto text-xl font-bold">
                ✓
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-extrabold text-slate-900 tracking-tight">Report Saved Successfully</h3>
                <p className="text-[11px] text-slate-500 font-medium">The test report has been signed off and locked. What would you like to do next?</p>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-1 gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowReportSavedModal(false);
                    handlePrintReport(savedReportRequest);
                  }}
                  className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow-xs cursor-pointer flex items-center justify-center gap-2"
                >
                  🖨 Print / Download PDF
                </button>
                <button
                  type="button"
                  onClick={() => openShareReportModal(savedReportRequest)}
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-xs cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Send via WhatsApp (PDF)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowReportSavedModal(false);
                    // Preview report modal (which is showReportPrintModal)
                    handleOpenReportPrint(savedReportRequest);
                  }}
                  className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-bold cursor-pointer"
                >
                  👁 Preview Report
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowReportSavedModal(false);
                    setSavedReportRequest(null);
                  }}
                  className="w-full py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-lg text-xs font-bold cursor-pointer"
                >
                  Close & Go to Dashboard
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Lab Report Print View Modal matching user screenshot */}
        {showReportPrintModal && selectedReportForPrint && (() => {
          const matchedBill = labBills.find(b => b.labRequestId === selectedReportForPrint._id || b.labId === selectedReportForPrint.labId);
          const patient = selectedReportForPrint.patientId || {};
          let ageStr = '—';
          if (patient.age) {
            ageStr = `${patient.age} YRS`;
          } else if (patient.dob) {
            const birthDate = new Date(patient.dob);
            const today = new Date();
            let calculatedAge = today.getFullYear() - birthDate.getFullYear();
            const m = today.getMonth() - birthDate.getMonth();
            if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
              calculatedAge--;
            }
            ageStr = `${calculatedAge} YRS`;
          }

          let genderStr = '—';
          if (patient.gender) {
            genderStr = String(patient.gender).toLowerCase().startsWith('f') ? 'F' : 'M';
          }

          const testList = Array.isArray(selectedReportForPrint.tests)
            ? selectedReportForPrint.tests
            : (typeof selectedReportForPrint.tests === 'string'
              ? selectedReportForPrint.tests.split(',').map(t => t.trim())
              : []);

          const formatDateTime = (dateVal, timeVal, fallbackObj) => {
            let d = '';
            let t = '';
            if (dateVal) {
              if (/^\d{4}-\d{2}-\d{2}$/.test(String(dateVal).trim())) {
                const [yy, mm, dd] = String(dateVal).trim().split('-');
                d = `${dd}/${mm}/${yy}`;
              } else {
                const parsed = new Date(dateVal);
                d = !isNaN(parsed.getTime()) ? parsed.toLocaleDateString('en-GB') : String(dateVal);
              }
            } else if (fallbackObj) {
              d = new Date(fallbackObj).toLocaleDateString('en-GB');
            }

            if (timeVal) {
              if (String(timeVal).includes(':')) {
                const [h, m] = String(timeVal).trim().split(':');
                let hour = parseInt(h, 10);
                const min = m ? m.slice(0, 2) : '00';
                if (!isNaN(hour)) {
                  const ampm = hour >= 12 ? 'PM' : 'AM';
                  hour = hour % 12 || 12;
                  t = `${String(hour).padStart(2, '0')}:${min} ${ampm}`;
                } else {
                  t = String(timeVal);
                }
              } else {
                t = String(timeVal);
              }
            } else if (fallbackObj) {
              t = new Date(fallbackObj).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
            }

            if (d && t) return `${d} ${t}`;
            if (d) return d;
            return '—';
          };

          const reqDate = selectedReportForPrint.createdAt ? new Date(selectedReportForPrint.createdAt) : new Date();
          const updDate = selectedReportForPrint.updatedAt ? new Date(selectedReportForPrint.updatedAt) : reqDate;

          const regDateStr = selectedReportForPrint.report?.registeredDate
            ? formatDateTime(selectedReportForPrint.report.registeredDate, selectedReportForPrint.report.registeredTime || '', reqDate)
            : (selectedReportForPrint.createdAt
              ? new Date(selectedReportForPrint.createdAt).toLocaleDateString('en-GB') + ' ' + new Date(selectedReportForPrint.createdAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
              : formatDateTime('', '', reqDate));

          const collectedDateStr = formatDateTime(
            selectedReportForPrint.report?.collectedDate || selectedReportForPrint.collectedDate || datesInfo.collectedDate,
            selectedReportForPrint.report?.collectedTime || selectedReportForPrint.collectedTime || datesInfo.collectedTime,
            reqDate
          );

          const receivedDateStr = formatDateTime(
            selectedReportForPrint.report?.receivedDate || selectedReportForPrint.receivedDate || datesInfo.receivedDate,
            selectedReportForPrint.report?.receivedTime || selectedReportForPrint.receivedTime || datesInfo.receivedTime,
            reqDate
          );

          const reportDateStr = (selectedReportForPrint.report?.reportedDate || selectedReportForPrint.reportedDate)
            ? formatDateTime(
              selectedReportForPrint.report?.reportedDate || selectedReportForPrint.reportedDate,
              selectedReportForPrint.report?.reportedTime || selectedReportForPrint.reportedTime,
              updDate
            )
            : (selectedReportForPrint.updatedAt
              ? new Date(selectedReportForPrint.updatedAt).toLocaleDateString('en-GB') + ' ' + new Date(selectedReportForPrint.updatedAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
              : formatDateTime('', '', updDate));

          return (
            <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex flex-col items-center justify-start overflow-y-auto p-4 md:p-8 print:p-0 print:bg-white print:static print:block animate-in fade-in duration-200">
              <style dangerouslySetInnerHTML={{
                __html: `
                @media print {
                  .no-print {
                    display: none !important;
                  }
                  body {
                    background: white !important;
                    margin: 0 !important;
                    padding: 0 !important;
                  }
                  body * {
                    visibility: hidden !important;
                  }
                  .print-area,
                  .print-area * {
                    visibility: visible !important;
                  }
                  .print-area {
                    position: absolute !important;
                    left: 0 !important;
                    top: 0 !important;
                    width: 100% !important;
                    display: block !important;
                    position: absolute !important; left: 0 !important; top: 0 !important; width: 100% !important; display: block !important; border: none !important; box-shadow: none !important; margin: 0 !important; padding: 0 24px 24px 24px !important;
                    padding-top: ${hospitalSettings?.letterheadImageUrl ? `${hospitalSettings.letterheadHeaderHeight || 0}cm` : '5px'} !important;
                    padding-bottom: ${hospitalSettings?.letterheadImageUrl ? `${hospitalSettings.letterheadFooterHeight || 0}cm` : '0px'} !important;
                  }
                }
              `}} />

              {/* Header Action bar - Hidden on print */}
              <div className="w-full max-w-4xl bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2.5 shadow-md mb-4 no-print">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="text-xs font-extrabold text-slate-800 whitespace-nowrap">Lab Report Preview:</span>
                  {testList.length > 1 && (
                    <div className="flex flex-wrap items-center bg-slate-100 p-1 rounded-lg border border-slate-200 gap-1 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => setPrintModalTestFilter('all')}
                        className={`px-2 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${printModalTestFilter === 'all' ? 'bg-orange-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'}`}
                      >
                        All Tests ({testList.length} Pages)
                      </button>
                      {testList.map((tName, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setPrintModalTestFilter(tName)}
                          className={`px-2 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${printModalTestFilter === tName ? 'bg-orange-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'}`}
                        >
                          {tName}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <div className="flex flex-wrap items-center bg-slate-100 p-1 rounded-lg border border-slate-200 gap-1 text-[11px] font-bold">
                    {[
                      { id: 'system', label: 'System Generated' },
                      { id: 'preprinted', label: 'Pre-Printed' },
                      { id: 'photo', label: 'Photo Letterhead' }
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPrintLetterheadMode(opt.id)}
                        className={`px-2 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${printLetterheadMode === opt.id
                            ? 'bg-orange-500 text-white shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                          }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  {technicianSignatories.length > 0 && (
                    <select
                      value={selectedTechnicianId}
                      onChange={(e) => setSelectedTechnicianId(e.target.value)}
                      className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-[11px] font-bold text-slate-700 outline-none focus:border-orange-500 cursor-pointer"
                      title="Select Lab Technician (Left Side)"
                    >
                      <option value="">No Technician (Left)</option>
                      {technicianSignatories.map((tech) => (
                        <option key={tech._id} value={tech._id}>
                          Tech: {tech.name}
                        </option>
                      ))}
                    </select>
                  )}
                  <label className="flex items-center gap-1.5 cursor-pointer text-xs font-bold text-slate-700 select-none bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 rounded-lg border border-slate-300 transition-colors whitespace-nowrap">
                    <input type="checkbox" checked={printInterpretation} onChange={(e) => setPrintInterpretation(e.target.checked)} className="rounded text-blue-600 cursor-pointer w-3.5 h-3.5" />
                    <span>Print Interpretation</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => handlePrintReport(selectedReportForPrint, printModalTestFilter, printLetterheadMode)}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow-xs cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <span>🖨</span>
                    <span>Print {printModalTestFilter === 'all' && testList.length > 1 ? `All (${testList.length} Pages)` : 'Report'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openShareReportModal(selectedReportForPrint)}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-xs cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                    title="Send PDF via WhatsApp"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setShowReportPrintModal(false); setSelectedReportForPrint(null); }}
                    className="px-3 py-1.5 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    Close
                  </button>
                </div>
              </div>

              {/* Printable Area - renders each test as a distinct page */}
              {(() => {
                const testsForModal = (printModalTestFilter && printModalTestFilter !== 'all')
                  ? testList.filter(t => t.toLowerCase() === printModalTestFilter.toLowerCase())
                  : (testList.length > 0 ? testList : ['LAB INVESTIGATION']);

                const activeHospitalSettings =
                  hospitalSettings && (!user?.hospitalId || !hospitalSettings.hospitalId || String(hospitalSettings.hospitalId) === String(user.hospitalId))
                    ? hospitalSettings
                    : null;
                const hospName = activeHospitalSettings?.hospitalName || user?.hospitalName || user?.hospital?.name || 'Hospital';
                const hospHeading = activeHospitalSettings?.hospitalHeading || '';
                const hospAddress = activeHospitalSettings?.address || '';

                const contactNumbers = [];
                if (Array.isArray(hospitalSettings?.mobileNumbers)) {
                  hospitalSettings.mobileNumbers.forEach(n => { if (n && typeof n === 'string' && n.trim()) contactNumbers.push(n.trim()); });
                }
                if (Array.isArray(hospitalSettings?.phoneNumbers)) {
                  hospitalSettings.phoneNumbers.forEach(p => {
                    const num = typeof p === 'object' ? p.number : p;
                    const namePrefix = typeof p === 'object' && p.name ? `${p.name}: ` : '';
                    if (num && String(num).trim()) contactNumbers.push(`${namePrefix}${String(num).trim()}`);
                  });
                }
                if (hospitalSettings?.alternateMobileNumber && hospitalSettings.alternateMobileNumber.trim()) {
                  contactNumbers.push(hospitalSettings.alternateMobileNumber.trim());
                }

                const hospEmail = hospitalSettings?.emailAddress || '';
                const hospWebsite = hospitalSettings?.website || '';
                const hospReg = hospitalSettings?.registrationNumber || '';
                const hospGst = hospitalSettings?.gstNumber || '';
                const hospLogo = hospitalSettings?.logoUrl || '';

                const sig = (selectedReportForPrint.report?.signatoryId && typeof selectedReportForPrint.report.signatoryId === 'object' && selectedReportForPrint.report.signatoryId.name)
                  ? selectedReportForPrint.report.signatoryId
                  : (doctorSignatories.find(s => s._id === (selectedReportForPrint.report?.signatoryId || selectedReportForPrint.signatoryId || selectedSignatoryId)) || (doctorSignatories.length > 0 ? doctorSignatories[0] : (signatories.length > 0 ? signatories[0] : null)));

                const activeModalTechId = selectedTechnicianId || selectedReportForPrint.report?.technicianId?._id || selectedReportForPrint.report?.technicianId || '';
                const techSig = activeModalTechId
                  ? (signatories.find(s => s._id === activeModalTechId) || (selectedReportForPrint.report?.technicianId && typeof selectedReportForPrint.report.technicianId === 'object' && selectedReportForPrint.report.technicianId.name ? selectedReportForPrint.report.technicianId : null))
                  : null;

                return (
                  <div className="space-y-8 w-full max-w-4xl">
                    {testsForModal.map((tName, tIdx) => {
                      const matchedTest = findMatchedTest(tName);
                      const rawParams = matchedTest && Array.isArray(matchedTest.parameters) ? matchedTest.parameters : [];
                      const patientGender = String(patient.gender || '').trim().toLowerCase();
                      const isFemalePatient = patientGender.startsWith('f');
                      const isMalePatient = patientGender.startsWith('m');
                      const genderFiltered = rawParams.filter(p => {
                        const pGender = String(p.gender || 'both').trim().toLowerCase();
                        if (pGender === 'both' || !pGender || pGender === 'all') return true;
                        if (pGender === 'male' || pGender === 'm') return isMalePatient || !patientGender;
                        if (pGender === 'female' || pGender === 'f') return isFemalePatient || !patientGender;
                        return true;
                      });
                      const testParams = genderFiltered.length > 0 ? genderFiltered : rawParams;
                      const testInterpEntry = selectedReportForPrint.report?.testInterpretations?.[tName];
                      const testInterpretation = testInterpEntry
                        ? String(testInterpEntry.text || '').trim()
                        : (testsForModal.length === 1 ? String(selectedReportForPrint.report?.interpretation || '').trim() : '');
                      const shouldPrintInterp = testInterpEntry
                        ? Boolean(testInterpEntry.print)
                        : Boolean(printInterpretation);
                      const hasInterpretation = testInterpretation !== '' && shouldPrintInterp && selectedReportForPrint.printInterpretation !== false;

                      const lhBannerUrl = activeHospitalSettings?.letterheadImageUrl || '';
                      const customLhRaw = activeHospitalSettings?.customLetterheadUrl || '';
                      const customLhImg = customLhRaw ? customLhRaw.replace(/\.pdf(\?.*)?$/i, '.png$1') : '';
                      const isCustomBgPreview = printLetterheadMode === 'photo' && !lhBannerUrl && Boolean(customLhImg);
                      const hasCustomPreviewDims = activeHospitalSettings?.customLetterheadHeaderHeight !== undefined;
                      const customHdrMm = Number(activeHospitalSettings?.customLetterheadHeaderHeight ?? 45);
                      const customFtrMm = Number(activeHospitalSettings?.customLetterheadFooterHeight ?? 30);
                      const customLftMm = Number(activeHospitalSettings?.customLetterheadLeftMargin ?? 12);
                      const customRgtMm = Number(activeHospitalSettings?.customLetterheadRightMargin ?? 12);

                      return (
                        <div
                          key={tIdx}
                          style={isCustomBgPreview ? {
                            paddingTop: `${customHdrMm}mm`,
                            paddingBottom: `${customFtrMm}mm`,
                            paddingLeft: `${customLftMm}mm`,
                            paddingRight: `${customRgtMm}mm`,
                            minHeight: '297mm',
                            position: 'relative'
                          } : undefined}
                          className={`print-area w-full bg-white border border-slate-300 rounded-xl ${isCustomBgPreview ? 'overflow-hidden' : 'p-8 pt-4'} shadow-xl space-y-5 text-xs text-slate-800 font-sans print:shadow-none print:border-0 print:p-0`}
                        >
                          {isCustomBgPreview && (
                            <img
                              src={customLhImg}
                              alt="Custom Hospital Letterhead"
                              className="absolute inset-0 w-full h-full object-fill pointer-events-none z-0"
                            />
                          )}
                          <div className={isCustomBgPreview ? 'relative z-10 space-y-5' : 'space-y-5'}>
                            {testsForModal.length > 1 && (
                              <div className="flex items-center justify-between bg-orange-50 border border-orange-200 px-3 py-1.5 rounded-lg text-orange-800 text-[11px] font-bold no-print mb-2">
                                <span>📄 Page {tIdx + 1} of {testsForModal.length}</span>
                                <span className="uppercase">{tName}</span>
                              </div>
                            )}

                            {isCustomBgPreview ? null : printLetterheadMode === 'preprinted' ? (
                              <div
                                style={{ height: hasCustomPreviewDims ? `${customHdrMm}mm` : `${activeHospitalSettings?.letterheadHeaderHeight || 4.6}cm` }}
                                className="w-full mb-3 border border-dashed border-slate-200 rounded-lg flex items-center justify-center text-[11px] font-semibold text-slate-400 print:border-0 print:text-transparent"
                              >
                                Pre-Printed Letterhead Space ({hasCustomPreviewDims ? `${customHdrMm} mm` : `${activeHospitalSettings?.letterheadHeaderHeight || 4.6} cm`})
                              </div>
                            ) : printLetterheadMode === 'photo' ? (
                              lhBannerUrl ? (
                                <div style={{ height: `${activeHospitalSettings?.letterheadHeaderHeight || 4.6}cm` }} className="w-full overflow-hidden mb-3">
                                  <img src={lhBannerUrl} alt="Letterhead Header" className="w-full h-full object-fill" />
                                </div>
                              ) : (
                                <div style={{ height: `${activeHospitalSettings?.letterheadHeaderHeight || 4.6}cm` }} className="w-full mb-3 border border-dashed border-amber-300 bg-amber-50/40 rounded-lg flex items-center justify-center text-xs font-semibold text-amber-700 print:border-0 print:text-transparent">
                                  No Photo / Custom Letterhead uploaded in Hospital Settings
                                </div>
                              )
                            ) : (
                              <div className="w-full border-b-2 border-slate-900 pb-3 mb-3 flex items-center justify-between">
                                <div className="flex items-center gap-3.5">
                                  {hospLogo ? (
                                    <img src={hospLogo} alt="Logo" className="w-14 h-14 object-contain" />
                                  ) : (
                                    <div className="w-14 h-14 bg-slate-100 rounded-lg flex items-center justify-center font-bold text-slate-400 text-[11px]">LOGO</div>
                                  )}
                                  <div className="text-left">
                                    <h1 className="text-lg font-black text-slate-900 leading-tight">{hospName}</h1>
                                    {hospHeading && <p className="text-[11px] font-bold text-orange-600 mt-0.5">{hospHeading}</p>}
                                    {hospAddress && <p className="text-[9.5px] text-slate-600 font-medium max-w-md mt-0.5">{hospAddress}</p>}
                                    {(hospReg || hospGst) && (
                                      <p className="text-[8.5px] text-slate-500 font-bold mt-0.5">
                                        {hospReg && `Reg No: ${hospReg}`}{hospReg && hospGst && ' | '}{hospGst && `GSTIN: ${hospGst}`}
                                      </p>
                                    )}
                                  </div>
                                </div>
                                <div className="text-right text-[9.5px] text-slate-600 space-y-0.5">
                                  {contactNumbers.length > 0 && <p className="font-extrabold text-slate-900">📞 {contactNumbers.join(', ')}</p>}
                                  {hospEmail && <p className="font-medium">✉ {hospEmail}</p>}
                                  {hospWebsite && <p className="font-medium text-blue-600">🌐 {hospWebsite}</p>}
                                </div>
                              </div>
                            )}

                            <div className="grid grid-cols-12 border-b-2 border-slate-800 pb-3 items-start gap-4 text-[11px]">
                              <div className="col-span-6 space-y-1 text-slate-800">
                                <h2 className="text-sm font-extrabold text-slate-900 leading-tight">{patient.patientName || 'Patient'}</h2>
                                <div className="grid grid-cols-12 leading-relaxed">
                                  <span className="col-span-4 font-bold text-slate-500">Age / Sex</span>
                                  <span className="col-span-8 font-black text-slate-900">: {ageStr} / {genderStr}</span>
                                  <span className="col-span-4 font-bold text-slate-500">Referred by</span>
                                  <span className="col-span-8 font-black text-slate-900">: {selectedReportForPrint.remarks || 'Self'}</span>
                                  <span className="col-span-4 font-bold text-slate-500">Reg. no.</span>
                                  <span className="col-span-8 font-black text-slate-900">: {selectedReportForPrint.labId ? (selectedReportForPrint.labId.startsWith('#') ? selectedReportForPrint.labId : `#${selectedReportForPrint.labId}`) : '—'}</span>
                                </div>
                              </div>
                              <div className="col-span-6 flex flex-col items-end justify-start text-[11px]">
                                <div className="w-full max-w-xs grid grid-cols-12 leading-relaxed text-slate-700 font-bold">
                                  <span className="col-span-5 text-right pr-2">Registered</span>
                                  <span className="col-span-7 text-slate-900 font-extrabold">: {regDateStr}</span>
                                  <span className="col-span-5 text-right pr-2">Collected</span>
                                  <span className="col-span-7 text-slate-900 font-extrabold">: {collectedDateStr}</span>
                                  <span className="col-span-5 text-right pr-2">Received</span>
                                  <span className="col-span-7 text-slate-900 font-extrabold">: {receivedDateStr}</span>
                                  <span className="col-span-5 text-right pr-2">Reported</span>
                                  <span className="col-span-7 text-slate-900 font-extrabold">: {reportDateStr}</span>
                                </div>
                              </div>
                            </div>

                            <div className="py-2 flex flex-col items-center justify-center border-b border-slate-200 text-center">
                              <h3 className="text-xs font-black tracking-widest text-slate-900 border-b-2 border-slate-900 pb-0.5 uppercase">{matchedTest?.department || selectedReportForPrint.category || 'DEPARTMENT OF PATHOLOGY'}</h3>
                              {selectedReportForPrint.report?.testHeadingPrintMap?.[tName] !== false && (
                                <div className="text-[11px] font-extrabold text-orange-600 mt-1 uppercase tracking-wide">{matchedTest?.reportTitle || tName}</div>
                              )}
                            </div>

                            <div className="border border-slate-300 rounded-lg overflow-hidden">
                              <table className="w-full text-left border-collapse text-[11px] leading-relaxed">
                                <thead>
                                  <tr className="bg-slate-50 border-b border-slate-300 text-slate-800 font-extrabold uppercase text-[10px]">
                                    <th className="py-2 px-4 w-2/5">TEST</th>
                                    <th className="py-2 px-4 w-1/5">VALUE</th>
                                    <th className="py-2 px-4 w-1/5">UNIT</th>
                                    <th className="py-2 px-4 w-1/5">REFERENCE</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {String(tName || '').toLowerCase().includes('widal') ? (
                                    <tr>
                                      <td colSpan="4" className="p-4 bg-white">
                                        <p className="text-[11px] font-semibold text-slate-700 mb-2">Tube agglutination test for Salmonella group of organisms reveal following titers.</p>
                                        {(() => {
                                          const dilutions = getWidalDilutions(tName);
                                          let widalGrid = getWidalDefaultGrid(tName);
                                          const widalParam = selectedReportForPrint.report?.parameters?.find(rp => rp.name === 'widal_matrix_json');
                                          if (widalParam && widalParam.value) { try { widalGrid = typeof widalParam.value === 'string' ? JSON.parse(widalParam.value) : widalParam.value; } catch (e) { } }
                                          const commentParam = selectedReportForPrint.report?.parameters?.find(rp => rp.name === 'widal_comment' || rp.name === 'Result' || rp.name === 'Comment');
                                          let commentVal = commentParam?.value ? commentParam.value.replace(/^WIDAL TEST\s*/i, '').trim() : 'POSITIVE';
                                          if (!commentVal) commentVal = 'POSITIVE';
                                          return (
                                            <div className="space-y-2.5">
                                              <table className="w-full border-collapse border border-slate-400 text-center text-[10.5px]">
                                                <thead>
                                                  <tr className="bg-slate-100/80 border-b border-slate-400 font-extrabold text-slate-800">
                                                    <th className="py-1.5 px-3 text-left border border-slate-300 w-1/4">Antigen</th>
                                                    {dilutions.map((dil) => <th key={dil} className="py-1.5 px-2 border border-slate-300 w-[15%]">{dil}</th>)}
                                                    <th className="py-1.5 px-3 border border-slate-300 w-1/4">Result</th>
                                                  </tr>
                                                </thead>
                                                <tbody>
                                                  {Object.keys(widalGrid).map((antigen) => {
                                                    const posDils = dilutions.filter(d => (widalGrid[antigen]?.[d] || '').includes('+'));
                                                    const highestTiter = posDils.length > 0 ? posDils[posDils.length - 1] : 'Non-Reactive';
                                                    const displayVal = highestTiter !== 'Non-Reactive' ? (highestTiter.startsWith('1:') ? `${highestTiter} (+)` : `1:${highestTiter.replace('1/', '')} (+)`) : 'Non-Reactive';
                                                    return (
                                                      <tr key={antigen} className="border-b border-slate-200">
                                                        <td className="py-1.5 px-3 border border-slate-300 text-left font-bold text-slate-900">{antigen}</td>
                                                        {dilutions.map((dil) => <td key={dil} className={`py-1.5 px-2 border border-slate-300 ${widalGrid[antigen]?.[dil]?.includes('+') ? 'text-orange-600 font-black' : 'text-slate-600'}`}>{widalGrid[antigen]?.[dil] || '—'}</td>)}
                                                        <td className={`py-1.5 px-3 border border-slate-300 font-black ${displayVal !== 'Non-Reactive' ? 'text-orange-600' : 'text-emerald-700'}`}>{displayVal}</td>
                                                      </tr>
                                                    );
                                                  })}
                                                </tbody>
                                              </table>
                                              <div className="text-xs font-bold text-slate-900">Comment: <span className="text-orange-600 font-black">WIDAL TEST {commentVal}</span></div>
                                              <div className="text-[10px] text-slate-500 italic leading-relaxed">{getWidalNote(tName)}</div>
                                            </div>
                                          );
                                        })()}
                                      </td>
                                    </tr>
                                  ) : (
                                    (() => {
                                      let lastGroup = null;
                                      const filledParams = testParams.filter((p) => {
                                        const rVal = selectedReportForPrint.report?.parameters?.find(rp => rp.name === p.name);
                                        const valStr = rVal ? String(rVal.value ?? '').trim() : '';
                                        return valStr !== '' && valStr !== '-';
                                      });
                                      return filledParams.map((p, pIdx) => {
                                        const rVal = selectedReportForPrint.report?.parameters?.find(rp => rp.name === p.name);
                                        const valText = rVal ? rVal.value : '';
                                        const isBad = isOutOfRange(p.name, valText, p, selectedReportForPrint.report?.patientId || selectedReportForPrint.patientId) || (rVal && rVal.isAbnormal);
                                        const effectiveGroup = rVal?.group !== undefined ? rVal.group : p.group;
                                        const isGroupHeaderNeeded = effectiveGroup && effectiveGroup !== lastGroup;
                                        if (effectiveGroup) lastGroup = effectiveGroup;
                                        const effectiveRef = rVal?.referenceRange || p.referenceRange || p.normalRange || (p.min !== undefined && p.max !== undefined ? `${p.min} - ${p.max}` : '—');
                                        const effectiveUnit = rVal?.unit || p.unit || '—';
                                        return (
                                          <React.Fragment key={pIdx}>
                                            {isGroupHeaderNeeded && (
                                              <tr className="bg-slate-100/70 border-t border-slate-200">
                                                <td colSpan="4" className="py-1 px-4 font-black text-slate-800 uppercase text-[10px] tracking-wide">{effectiveGroup}</td>
                                              </tr>
                                            )}
                                            <tr className={`hover:bg-slate-50/30 transition-colors ${isBad ? 'font-black text-slate-950' : ''}`}>
                                              <td className={`py-2 px-4 ${isBad ? 'font-black text-slate-950' : 'font-semibold text-slate-800'}`}>{rVal?.displayName || p.displayName || p.name}{rVal?.remarks && <div className="text-[9px] text-slate-500 font-normal italic">Note: {rVal.remarks}</div>}</td>
                                              <td className={`py-2 px-4 ${isBad ? 'font-black text-slate-950' : 'font-medium text-slate-900'}`}>{valText || '—'}</td>
                                              <td className={`py-2 px-4 ${isBad ? 'font-black text-slate-950' : 'text-slate-500 font-medium'}`}>{effectiveUnit}</td>
                                              <td className={`py-2 px-4 whitespace-pre-wrap ${isBad ? 'font-black text-slate-950' : 'text-slate-600 font-medium'}`}>{effectiveRef}</td>
                                            </tr>
                                          </React.Fragment>
                                        );
                                      });
                                    })()
                                  )}
                                </tbody>
                              </table>
                            </div>

                            {(() => {
                              const hasSavedCustomSecsArray = Array.isArray(selectedReportForPrint.report?.customSections);
                              const candidateNames = [tName, matchedTest?.title, matchedTest?.test]
                                .filter(Boolean)
                                .map(n => String(n).trim().toLowerCase());
                              const matchesThisTest = (sec) => {
                                const st = String(sec?.testName || '').trim().toLowerCase();
                                if (!st) return testsToRender.length === 1 || tIdx === testsToRender.length - 1;
                                return candidateNames.includes(st);
                              };
                              const reportSecs = hasSavedCustomSecsArray
                                ? selectedReportForPrint.report.customSections.filter(s =>
                                    s.print !== false &&
                                    String(s?.text || '').trim() !== '' &&
                                    matchesThisTest(s)
                                  )
                                : [];
                              const tplSecs = !hasSavedCustomSecsArray && Array.isArray(matchedTest?.customSections)
                                ? matchedTest.customSections.filter(s => s.print !== false && String(s?.text || '').trim() !== '')
                                : [];
                              const customSecs = reportSecs.length > 0 ? reportSecs : tplSecs;
                              if (customSecs.length > 0) {
                                return (
                                  <div className="grid grid-cols-12 gap-y-1.5 pt-3 text-[11px] leading-relaxed border-t border-slate-200">
                                    {customSecs.map((sec, sIdx) => {
                                      const rawSecText = String(sec.text || '').trim();
                                      const isHtmlSec = /<(div|table|p|tr|td|th|ul|ol|li|b|strong|br)\b/i.test(rawSecText);
                                      return (
                                        <React.Fragment key={sIdx}>
                                          {!isHtmlSec && (
                                            <div className="col-span-12 font-black text-slate-900 italic">{String(sec.heading || 'NOTE:').trim()}</div>
                                          )}
                                          {isHtmlSec ? (
                                            <div className="col-span-12 text-slate-800 mb-1" dangerouslySetInnerHTML={{ __html: rawSecText }} />
                                          ) : (
                                            <div className="col-span-12 font-bold text-slate-800 italic whitespace-pre-wrap mb-1">{rawSecText}</div>
                                          )}
                                        </React.Fragment>
                                      );
                                    })}
                                  </div>
                                );
                              }
                              if (hasSavedCustomSecsArray || testsToRender.length > 1) return null;
                              const notesTxt = String(selectedReportForPrint.report?.notes || '').trim();
                              const remarksTxt = String(selectedReportForPrint.report?.remarks || '').trim();
                              const adviceTxt = String(selectedReportForPrint.report?.advice || '').trim();
                              let hospHeadings = {};
                              try {
                                const rawHeadings = typeof window !== 'undefined' ? localStorage.getItem(`lab_section_headings_${user?.hospitalId || 'default'}`) : null;
                                if (rawHeadings) hospHeadings = JSON.parse(rawHeadings) || {};
                              } catch { }
                              const notesLbl = String(selectedReportForPrint.report?.notesLabel || hospHeadings.notesLabel || 'NOTE:').trim() || 'NOTE:';
                              const remarksLbl = String(selectedReportForPrint.report?.remarksLabel || hospHeadings.remarksLabel || 'Remarks').trim() || 'Remarks';
                              const adviceLbl = String(selectedReportForPrint.report?.adviceLabel || hospHeadings.adviceLabel || 'Comment').trim() || 'Comment';
                              if (!notesTxt && !remarksTxt && !adviceTxt) return null;
                              return (
                                <div className="grid grid-cols-12 gap-y-1.5 pt-3 text-[11px] leading-relaxed border-t border-slate-200">
                                  {notesTxt && <><span className="col-span-2 font-black text-slate-900 italic">{notesLbl}</span><span className="col-span-10 font-bold text-slate-800 italic">: {notesTxt}</span></>}
                                  {remarksTxt && <><span className="col-span-2 font-black text-slate-900 italic">{remarksLbl}</span><span className="col-span-10 font-bold text-slate-800 italic">: {remarksTxt}</span></>}
                                  {adviceTxt && <><span className="col-span-2 font-black text-slate-900 italic">{adviceLbl}</span><span className="col-span-10 font-bold text-slate-800 italic">: {adviceTxt}</span></>}
                                </div>
                              );
                            })()}

                            {hasInterpretation && (
                              <div className="pt-3 border-t border-slate-200 text-[11px] leading-relaxed">
                                <h4 className="font-extrabold text-slate-900 mb-1 uppercase tracking-wide">{String(selectedReportForPrint.report?.interpretationLabel || 'Interpretation').trim()}:</h4>
                                <div className="text-slate-800 space-y-2 [&_table]:w-full [&_table]:border-collapse [&_table]:my-2.5 [&_th]:border [&_th]:border-slate-300 [&_th]:p-1.5 [&_th]:bg-slate-50 [&_th]:font-bold [&_td]:border [&_td]:border-slate-300 [&_td]:p-1.5 leading-normal" dangerouslySetInnerHTML={{ __html: testInterpretation }} />
                              </div>
                            )}

                            <div className="mt-8 pt-4 flex items-end justify-between">
                              {techSig ? (
                                <div className="text-center min-w-[160px] space-y-1">
                                  {techSig.signatureImageUrl && <img src={techSig.signatureImageUrl} alt="Technician Signature" className="max-h-12 max-w-[150px] object-contain mx-auto mb-1.5" />}
                                  <div className="font-extrabold text-slate-900 text-xs">{techSig.name}</div>
                                  <div className="text-[10px] text-slate-500 font-semibold">{techSig.designation}</div>
                                </div>
                              ) : (
                                <div className="text-center min-w-[160px] space-y-1">
                                  <div className="font-extrabold text-slate-900 text-xs">Technician</div>
                                </div>
                              )}
                              {sig && (
                                <div className="text-center min-w-[160px] space-y-1">
                                  {sig.signatureImageUrl && <img src={sig.signatureImageUrl} alt="Doctor Signature" className="max-h-12 max-w-[150px] object-contain mx-auto mb-1.5" />}
                                  <div className="font-extrabold text-slate-900 text-xs">{sig.name}</div>
                                  <div className="text-[10px] text-slate-500 font-semibold">{sig.designation}</div>
                                </div>
                              )}
                            </div>

                            <div className="flex items-center justify-center pt-4">
                              <span className="text-[10px] font-bold text-slate-400 tracking-wider">~~~ End of report ~~~</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          );
        })()}

        {/* Modal for filling test parameters & generating report */}
        {showProcessModal && selectedRequest && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto space-y-5">

              {/* Modal Header */}
              <div className="flex items-start justify-between pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 tracking-tight">
                    Process Lab Request
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Enter test values for parameter fields defined by Lab Admin
                  </p>
                </div>
                <button onClick={() => setShowProcessModal(false)} className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Test Fields Form */}
              <div className="space-y-5">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
                  <div>
                    <span className="text-slate-500">Ordered Tests: </span>
                    <span className="font-bold text-slate-800">{selectedRequest.tests?.join(', ')}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">UHID: </span>
                    <span className="font-bold text-orange-600">{selectedRequest.patientId?.uhid}</span>
                  </div>
                </div>

                {/* Dynamic Parameter Input Fields */}
                <div className="space-y-3">
                  <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Diagnostic Parameter Results
                  </h4>

                  {Object.keys(parameterValues).length === 0 ? (
                    <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center gap-2">
                      <Info className="w-4 h-4 shrink-0 text-amber-600" />
                      <span>No pre-configured parameters found for these tests. You can enter remarks below{isAdminUser ? <span className="cursor-pointer underline font-bold ml-1" onClick={() => router.push('/admin')}>or add parameters in Lab Admin Portal</span> : '.'}</span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3">
                      {Object.keys(parameterValues).map((pName) => {
                        let refRange = '';
                        let unit = '';
                        let matchedParamObj = null;

                        const currentReqTests = (selectedRequest?.tests && selectedRequest.tests.length > 0)
                          ? selectedRequest.tests
                          : [selectedRequest?.testName || selectedRequest?.testId?.name || selectedRequest?.testId?.title || ''];

                        for (const tName of currentReqTests) {
                          if (!tName) continue;
                          const matched = findMatchedTest(tName);
                          if (matched && Array.isArray(matched.parameters)) {
                            const p = matched.parameters.find(p => p.name === pName || (p.displayName && p.displayName === pName));
                            if (p) {
                              matchedParamObj = p;
                              break;
                            }
                          }
                        }

                        if (!matchedParamObj) {
                          for (const t of availableLabTests) {
                            if (Array.isArray(t.parameters)) {
                              const p = t.parameters.find(p => p.name === pName || (p.displayName && p.displayName === pName));
                              if (p) {
                                matchedParamObj = p;
                                break;
                              }
                            }
                          }
                        }

                        if (matchedParamObj) {
                          refRange = matchedParamObj.referenceRange || '';
                          unit = matchedParamObj.unit || '';
                        }

                        return (
                          <div key={pName} className="p-3 bg-white border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
                            <div className="sm:w-1/2">
                              <label className="block text-xs font-bold text-slate-800">{pName}</label>
                              {(refRange || unit) && (
                                <span className="text-[11px] text-slate-500">
                                  {refRange ? `Ref: ${refRange}` : ''} {unit ? `(${unit})` : ''}
                                </span>
                              )}
                            </div>
                            <div className="sm:w-1/2">
                              <input
                                type="text"
                                placeholder={`Enter ${pName} result...`}
                                value={parameterValues[pName] || ''}
                                onChange={(e) => handleParamValueChange(pName, e.target.value)}
                                className="w-full px-3.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Technician Remarks */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Report Remarks & Notes</label>
                  <textarea
                    rows="3"
                    value={reportRemarks}
                    onChange={(e) => setReportRemarks(e.target.value)}
                    placeholder="Enter technician remarks, clinical notes, or observations..."
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                {/* Action Buttons */}
                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-150">
                  <button
                    type="button"
                    onClick={() => handleSaveReport('completed')}
                    disabled={savingReport}
                    className="px-5 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer flex items-center gap-1.5"
                  >
                    {savingReport && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>Save</span>
                  </button>
                </div>
              </div>

            </div>
          </div>
        )}

        {/* Modal for Viewing & Printing Bill Receipt matching Screenshot 1 */}
        {viewingReceiptData && (
          <LabBillReceipt
            billData={viewingReceiptData}
            onClose={() => setViewingReceiptData(null)}
          />
        )}

        {/* Modal for Payment Collection */}
        {showPaymentModal && selectedBillForPayment && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-2xl max-w-md w-full space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="text-base font-extrabold text-slate-900">Record Payment</h3>
                <button onClick={() => setShowPaymentModal(false)} className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleReceivePaymentSubmit} className="space-y-4 text-xs font-semibold text-slate-700">
                <div>
                  <label className="block mb-1 text-slate-500">Patient Name</label>
                  <span className="block text-sm font-bold text-slate-800">{selectedBillForPayment.patientId?.patientName || 'Patient'}</span>
                </div>
                <div>
                  <label className="block mb-1 text-slate-500">Due Amount (₹)</label>
                  <span className="block text-base font-black text-red-600">₹{(selectedBillForPayment.dueAmount || selectedBillForPayment.totalAmount || 0).toLocaleString('en-IN')}</span>
                </div>
                <div>
                  <label className="block mb-1 text-slate-500">Amount Received (₹)</label>
                  <input
                    type="number"
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg outline-none font-bold text-slate-900 focus:bg-white focus:border-emerald-500"
                    required
                  />
                </div>
                <div>
                  <label className="block mb-1 text-slate-500">Payment Mode</label>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg outline-none font-bold text-slate-900 focus:bg-white cursor-pointer"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Credit Card">Credit Card</option>
                    <option value="Debit Card">Debit Card</option>
                  </select>
                </div>
                <div>
                  <label className="block mb-1 text-slate-500">Transaction Reference No (Optional)</label>
                  <input
                    type="text"
                    value={paymentRef}
                    onChange={(e) => setPaymentRef(e.target.value)}
                    placeholder="UPI Transaction ID / Card Ref ID..."
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg outline-none font-bold text-slate-900 focus:bg-white"
                  />
                </div>
                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowPaymentModal(false)}
                    className="px-4 py-2 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingPayment}
                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    {submittingPayment ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                    <span>Record Payment</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </>
    );
}
