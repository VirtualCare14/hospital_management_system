'use client';

import React from 'react';
import { ArrowLeft, CheckCircle2, Edit3, FlaskConical, Phone, Plus, Receipt, Search, Trash2, UserCheck, Users, X } from 'lucide-react';
import DashboardLayout from '../DashboardLayout';

export default function ReferralDoctorsView({
  docForm,
  editingDocId,
  filteredReferralDoctors,
  handleDeleteReferralDoctor,
  handleEditReferralDoctor,
  handleSaveReferralDoctor,
  labRequests,
  refDocSearchQuery,
  referralDoctors,
  renderSharedModals,
  router,
  setDocForm,
  setEditingDocId,
  setRefDocSearchQuery,
  setShowAddDocModal,
  showAddDocModal
}) {

  const totalDoctorsCount = referralDoctors.length;
  const activeDoctorsCount = referralDoctors.filter(d => d.name !== 'Self').length;

  // Calculate total tests referred across all doctors
  const getReferredCount = (docName) => {
    if (!docName) return 0;
    return labRequests.filter(r => {
      const refText = r.remarks?.includes('Referred by:') ? r.remarks.split('Referred by:')[1].trim() : (r.doctorId?.doctorName || '');
      return refText.toLowerCase().includes(docName.toLowerCase()) || docName.toLowerCase().includes(refText.toLowerCase());
    }).length;
  };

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
                  <UserCheck className="w-5 h-5 text-indigo-600" /> Referral Doctors & Clinics
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200 inline-flex items-center gap-1">
                  <span>★</span>
                  <span>Referred By Options</span>
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium mt-1">
                Manage the doctors and healthcare providers that appear in the &quot;Referred by&quot; dropdown when booking tests and generating new lab bills.
              </p>
            </div>
          </div>

          {/* Top Action Buttons */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditingDocId(null);
                setDocForm({ name: '', specialty: '', phone: '', hospital: '', commission: '10%' });
                setShowAddDocModal(true);
              }}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>+ Add Referral Doctor</span>
            </button>
            <button
              type="button"
              onClick={() => router.push('/new-bill')}
              className="px-3.5 py-2 border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-all"
            >
              <Receipt className="w-3.5 h-3.5 text-slate-500" />
              <span>Create Report</span>
            </button>
          </div>
        </div>

        {/* TOP METRICS SUMMARY CARDS */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
          {/* Card 1: Total Referral Sources */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-1">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Total Referrers</span>
              <UserCheck className="w-4 h-4 text-indigo-500" />
            </div>
            <div className="text-2xl font-black text-slate-900">{totalDoctorsCount}</div>
            <p className="text-[10px] text-slate-400 font-semibold">Available in New Bill selection</p>
          </div>

          {/* Card 2: External Doctors */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-1">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600">Active Doctors</span>
              <Users className="w-4 h-4 text-blue-500" />
            </div>
            <div className="text-2xl font-black text-blue-700">{activeDoctorsCount}</div>
            <p className="text-[10px] text-slate-400 font-semibold">External doctors & clinics</p>
          </div>

          {/* Card 3: Total Tests Referred */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-1">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-600">Referred Cases</span>
              <FlaskConical className="w-4 h-4 text-amber-500" />
            </div>
            <div className="text-2xl font-black text-amber-700">{labRequests.length}</div>
            <p className="text-[10px] text-slate-400 font-semibold">Orders tracked to referrers</p>
          </div>

          {/* Card 4: Two-Way Synchronization */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-1">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600">Sync Status</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            </div>
            <div className="text-sm font-black text-emerald-700 mt-1 flex items-center gap-1">
              <span>● 100% Synchronized</span>
            </div>
            <p className="text-[10px] text-slate-400 font-semibold">Instantly updates &quot;Referred by&quot;</p>
          </div>
        </div>

        {/* CONTROLS & SEARCH BAR */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={refDocSearchQuery}
              onChange={(e) => setRefDocSearchQuery(e.target.value)}
              placeholder="Search referral doctor by name, specialty, clinic/hospital, or phone..."
              className="w-full h-9 pl-9 pr-8 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 focus:bg-white transition-all"
            />
            {refDocSearchQuery && (
              <button
                type="button"
                onClick={() => setRefDocSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-medium">
              Showing <strong className="text-slate-900 font-bold">{filteredReferralDoctors.length}</strong> of {totalDoctorsCount} Referral Doctors
            </span>
          </div>
        </div>

        {/* REFERRAL DOCTORS TABLE */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                  <th className="p-4">Code / ID</th>
                  <th className="p-4">Doctor / Clinic Name</th>
                  <th className="p-4">Specialty / Department</th>
                  <th className="p-4">Hospital / Clinic</th>
                  <th className="p-4">Contact Phone</th>
                  <th className="p-4 text-center">Cases Referred</th>
                  <th className="p-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {filteredReferralDoctors.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="p-12 text-center text-slate-400">
                      <UserCheck className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                      <p className="font-bold text-slate-700">No Referral Doctors Found</p>
                      <p className="text-xs text-slate-400 mt-1">Click &quot;+ Add Referral Doctor&quot; to register a new doctor.</p>
                    </td>
                  </tr>
                ) : (
                  filteredReferralDoctors.map((doc) => {
                    const isSelf = doc.name === 'Self';
                    const referredCount = getReferredCount(doc.name);

                    return (
                      <tr key={doc.id} className="hover:bg-indigo-50/20 transition-colors">
                        {/* 1. Code / ID */}
                        <td className="p-4 font-mono text-xs font-bold text-indigo-700">
                          <span className="bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100">
                            ID: {doc.codeId || doc.id}
                          </span>
                        </td>

                        {/* 2. Doctor Name */}
                        <td className="p-4">
                          <div className="flex items-center gap-3">
                            <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-xs shrink-0 ${isSelf ? 'bg-slate-100 text-slate-700' : 'bg-indigo-100 text-indigo-700 border border-indigo-200'
                              }`}>
                              {doc.name.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <span className="font-bold text-slate-900 block text-sm">{doc.name}</span>
                              <span className="text-[11px] text-slate-400 font-medium">
                                {isSelf ? 'Default Walk-in' : 'External / OPD Referrer'}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* 3. Specialty */}
                        <td className="p-4">
                          <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700">
                            {doc.specialty || 'General'}
                          </span>
                        </td>

                        {/* 4. Hospital / Clinic */}
                        <td className="p-4 text-xs text-slate-600">
                          {doc.hospital || '—'}
                        </td>

                        {/* 5. Contact Phone */}
                        <td className="p-4 text-xs text-slate-600">
                          {doc.phone ? (
                            <span className="flex items-center gap-1 font-mono font-medium text-slate-700">
                              <Phone className="w-3 h-3 text-slate-400" />
                              {doc.phone}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>

                        {/* 6. Cases Referred */}
                        <td className="p-4 text-center">
                          <span className="px-2.5 py-1 rounded-full text-xs font-extrabold bg-blue-50 text-blue-700 border border-blue-100">
                            {referredCount} cases
                          </span>
                        </td>

                        {/* 7. Action Buttons */}
                        <td className="p-4 text-center">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleEditReferralDoctor(doc)}
                              className="p-1.5 hover:bg-slate-100 text-slate-600 hover:text-indigo-600 rounded-lg cursor-pointer transition-colors"
                              title="Edit Doctor Details"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>

                            {!isSelf && (
                              <button
                                type="button"
                                onClick={() => handleDeleteReferralDoctor(doc.id)}
                                className="p-1.5 hover:bg-red-50 text-slate-400 hover:text-red-600 rounded-lg cursor-pointer transition-colors"
                                title="Remove Doctor"
                              >
                                <Trash2 className="w-4 h-4" />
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

        {/* ADD / EDIT REFERRAL DOCTOR MODAL */}
        {showAddDocModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
            <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl overflow-hidden animate-in zoom-in-95">

              {/* Modal Header */}
              <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50/80">
                <div className="flex items-center gap-2">
                  <UserCheck className="w-5 h-5 text-indigo-600" />
                  <h3 className="font-bold text-slate-900 text-sm">
                    {editingDocId ? 'Edit Referral Doctor' : 'Add New Referral Doctor'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddDocModal(false);
                    setEditingDocId(null);
                  }}
                  className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Form */}
              <form onSubmit={handleSaveReferralDoctor} className="p-5 space-y-4 text-xs font-semibold text-slate-700">

                {/* Doctor Name */}
                <div className="space-y-1">
                  <label className="block">
                    * Doctor / Clinic Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={docForm.name}
                    onChange={(e) => setDocForm({ ...docForm, name: e.target.value })}
                    placeholder="e.g. Dr. Rajiv Kapoor (Orthopedic) or City Clinic"
                    className="w-full h-9 px-3 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  />
                  <p className="text-[10px] text-slate-400 font-normal">This name will appear in the &quot;Referred by&quot; dropdown in New Bill.</p>
                </div>

                {/* Specialty */}
                <div className="space-y-1">
                  <label className="block">Specialty / Qualification</label>
                  <input
                    type="text"
                    value={docForm.specialty}
                    onChange={(e) => setDocForm({ ...docForm, specialty: e.target.value })}
                    placeholder="e.g. Cardiologist, MD Medicine, General Physician"
                    className="w-full h-9 px-3 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                {/* Hospital / Clinic */}
                <div className="space-y-1">
                  <label className="block">Hospital / Clinic Affiliation</label>
                  <input
                    type="text"
                    value={docForm.hospital}
                    onChange={(e) => setDocForm({ ...docForm, hospital: e.target.value })}
                    placeholder="e.g. Apollo Hospital, City Clinic, In-house"
                    className="w-full h-9 px-3 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                {/* Phone Number */}
                <div className="space-y-1">
                  <label className="block">Contact Mobile Number</label>
                  <input
                    type="tel"
                    value={docForm.phone}
                    onChange={(e) => setDocForm({ ...docForm, phone: e.target.value })}
                    placeholder="e.g. 9876543210"
                    className="w-full h-9 px-3 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                {/* Commission % */}
                <div className="space-y-1">
                  <label className="block">Referral Incentive / Commission %</label>
                  <input
                    type="text"
                    value={docForm.commission}
                    onChange={(e) => setDocForm({ ...docForm, commission: e.target.value })}
                    placeholder="e.g. 10%"
                    className="w-full h-9 px-3 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                {/* Buttons */}
                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddDocModal(false);
                      setEditingDocId(null);
                    }}
                    className="px-4 py-2 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold cursor-pointer transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold cursor-pointer shadow-xs transition-colors"
                  >
                    {editingDocId ? 'Update Doctor' : 'Save & Add Doctor'}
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
