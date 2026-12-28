'use client';

import React from 'react';
import { ArrowLeft, Loader2, Plus, Trash2, UserCheck } from 'lucide-react';
import DashboardLayout from '../DashboardLayout';

export default function SignatoriesView({
  router,
  editingSignatoryId,
  setEditingSignatoryId,
  signatoryForm,
  setSignatoryForm,
  handleSaveSignatory,
  uploadingSign,
  handleSignatureUpload,
  savingSignatory,
  signatories,
  loadingSignatories,
  handleEditSignatory,
  handleDeleteSignatory,
  renderSharedModals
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
                <UserCheck className="w-5 h-5 text-blue-600" /> Authorized Signatories
              </h1>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                Configure doctors, pathologists, and specialists authorized to review and sign lab reports
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingSignatoryId(null);
              setSignatoryForm({ name: '', roleType: 'doctor', designation: '', qualification: '', signatureImageUrl: '' });
            }}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer transition-all shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Signatory</span>
          </button>
        </div>

        <div className="flex flex-col lg:flex-row gap-6">
          {/* Left Side: Signatory Form Card */}
          <div className="w-full lg:w-96 bg-white border border-slate-200 rounded-2xl p-6 shadow-xs h-fit space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {editingSignatoryId ? 'Edit Signatory Profile' : 'Create Signatory Profile'}
              </h3>
              <p className="text-[11px] text-slate-500 font-medium">Specify credentials and upload signature stamp</p>
            </div>

            <form onSubmit={handleSaveSignatory} className="space-y-4 text-xs font-semibold text-slate-700">
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold text-slate-700">Role Type <span className="text-red-500">*</span></label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSignatoryForm({ ...signatoryForm, roleType: 'doctor' })}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      (signatoryForm.roleType || 'doctor') === 'doctor'
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Doctor (Right Side)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSignatoryForm({ ...signatoryForm, roleType: 'technician' })}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      signatoryForm.roleType === 'technician'
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Technician (Left Side)
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-700">
                  {signatoryForm.roleType === 'technician' ? 'Technician Name' : 'Doctor / Pathologist Name'} <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={signatoryForm.name}
                  onChange={(e) => setSignatoryForm({ ...signatoryForm, name: e.target.value })}
                  placeholder={signatoryForm.roleType === 'technician' ? 'e.g. Rahul Sharma (DMLT)' : 'e.g. Dr. Satish Kumar'}
                  className="w-full h-9 px-3 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:border-blue-500"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-700">Designation / Role <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  required
                  value={signatoryForm.designation}
                  onChange={(e) => setSignatoryForm({ ...signatoryForm, designation: e.target.value })}
                  placeholder={signatoryForm.roleType === 'technician' ? 'e.g. Lab Technician (DMLT)' : 'e.g. Consultant Pathologist'}
                  className="w-full h-9 px-3 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:border-blue-500"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-[11px] font-bold text-slate-700">Signature Stamp Image</label>
                <div className="relative w-44 h-24 border-2 border-dashed border-slate-300 bg-slate-50 rounded-xl flex flex-col items-center justify-center overflow-hidden">
                  {uploadingSign ? (
                    <div className="flex flex-col items-center gap-1">
                      <Loader2 className="w-5 h-5 animate-spin text-blue-500" />
                      <span className="text-[10px] text-slate-400 font-bold">Uploading...</span>
                    </div>
                  ) : signatoryForm.signatureImageUrl ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={signatoryForm.signatureImageUrl}
                        alt="Signature Preview"
                        className="w-full h-full object-contain p-2"
                      />
                      <button
                        type="button"
                        onClick={() => setSignatoryForm({ ...signatoryForm, signatureImageUrl: '' })}
                        className="absolute top-1 right-1 p-1 bg-red-100 hover:bg-red-200 text-red-600 rounded-lg border border-red-200 cursor-pointer shadow-xs"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  ) : (
                    <div className="flex flex-col items-center text-slate-400 text-center p-2 gap-1">
                      <UserCheck className="w-6 h-6 text-slate-300" />
                      <span className="text-[9px] font-bold text-slate-400">No Image Uploaded</span>
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleSignatureUpload}
                    className="hidden"
                    id="signatory-file-picker"
                  />
                  <label
                    htmlFor="signatory-file-picker"
                    className="inline-block px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-[11px] font-bold cursor-pointer transition-all border border-blue-200/50"
                  >
                    Choose Signature File
                  </label>
                  <p className="text-[10px] text-slate-400 font-medium">Supported file formats: jpeg, jpg, png (Max 200kb)</p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 pt-2">
                {editingSignatoryId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSignatoryId(null);
                      setSignatoryForm({ name: '', roleType: 'doctor', designation: '', qualification: '', signatureImageUrl: '' });
                    }}
                    className="flex-1 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  disabled={savingSignatory}
                  className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold cursor-pointer transition-all disabled:opacity-50"
                >
                  {savingSignatory ? 'Saving...' : editingSignatoryId ? 'Update Profile' : 'Save Signatory'}
                </button>
              </div>
            </form>
          </div>

          {/* Right Side: Active Signatories Directory Grid */}
          <div className="flex-1 bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">Signatories Directory</h3>
              <span className="text-xs text-slate-500 font-semibold">{signatories.length} Active Profiles</span>
            </div>

            {loadingSignatories ? (
              <div className="py-16 text-center">
                <Loader2 className="w-8 h-8 animate-spin text-blue-600 mx-auto" />
                <p className="text-xs text-slate-500 font-semibold mt-2">Loading signatory list...</p>
              </div>
            ) : signatories.length === 0 ? (
              <div className="py-16 text-center text-slate-400">
                <UserCheck className="w-12 h-12 mx-auto text-slate-300 mb-2" />
                <p className="font-bold text-slate-700 text-xs">No Authorized Signatories Found</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Please add a signatory profile using the left config card.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {signatories.map((sig) => (
                  <div
                    key={sig._id}
                    className="border border-slate-200 hover:border-blue-400 rounded-2xl p-4 shadow-2xs transition-all flex flex-col justify-between"
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center text-blue-600 font-black text-sm shrink-0 border border-blue-100">
                        {sig.name?.[0] || 'D'}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-slate-900 text-sm truncate leading-tight">{sig.name}</h4>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                            sig.roleType === 'technician'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-blue-50 text-blue-700 border border-blue-200'
                          }`}>
                            {sig.roleType === 'technician' ? 'Technician' : 'Doctor'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 font-semibold mt-0.5 truncate">{sig.designation}</p>
                        <p className="text-[11px] text-slate-400 font-medium truncate">{sig.qualification}</p>
                      </div>
                    </div>

                    {sig.signatureImageUrl && (
                      <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-center bg-slate-50/50 rounded-xl p-2 h-14">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={sig.signatureImageUrl}
                          alt="Signature image"
                          className="max-h-full object-contain"
                        />
                      </div>
                    )}

                    <div className="mt-3 pt-3 border-t border-slate-150 flex items-center justify-end gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleEditSignatory(sig)}
                        className="text-xs font-bold text-blue-600 hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                      <span className="text-slate-300">|</span>
                      <button
                        type="button"
                        onClick={() => handleDeleteSignatory(sig._id)}
                        className="text-xs font-bold text-red-600 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
      {renderSharedModals()}
    </DashboardLayout>
  );
}
