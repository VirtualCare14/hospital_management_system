'use client';

import React from 'react';
import {
  ArrowLeft,
  Building,
  CheckCircle2,
  Edit3,
  FlaskConical,
  Layers,
  MapPin,
  Phone,
  Plus,
  Receipt,
  Search,
  Trash2,
  X
} from 'lucide-react';
import DashboardLayout from '../DashboardLayout';

export default function CollectionCentresView({
  router,
  collectionCentresList,
  filteredCollectionCentres,
  centreSearchQuery,
  setCentreSearchQuery,
  setEditingCentreId,
  setCentreForm,
  setShowAddCentreModal,
  handleEditCentre,
  handleDeleteCentre,
  showAddCentreModal,
  editingCentreId,
  centreForm,
  handleSaveCentre,
  renderSharedModals
}) {
  const totalCentresCount = collectionCentresList.length;
  const activeCentresCount = collectionCentresList.filter(c => c.status === 'Active').length;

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
                  <Building className="w-5 h-5 text-amber-600" /> Collection Centres & Branches
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200 inline-flex items-center gap-1">
                  <span>★</span>
                  <span>Collection Centers</span>
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium mt-1">
                Add, edit, and manage sample collection branches, satellite centers, and lab locations used when generating new bills.
              </p>
            </div>
          </div>

          {/* Top Action Buttons */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditingCentreId(null);
                setCentreForm({ name: '', code: '', address: '', phone: '', incharge: '', status: 'Active' });
                setShowAddCentreModal(true);
              }}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>+ Add Collection Centre</span>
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
          {/* Card 1: Total Centres */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-1">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Total Centres</span>
              <Building className="w-4 h-4 text-amber-500" />
            </div>
            <div className="text-2xl font-black text-slate-900">{totalCentresCount}</div>
            <p className="text-[10px] text-slate-400 font-semibold">Available for test collection</p>
          </div>

          {/* Card 2: Active Centres */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-1">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600">Active Centres</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            </div>
            <div className="text-2xl font-black text-emerald-700">{activeCentresCount}</div>
            <p className="text-[10px] text-slate-400 font-semibold">Operational branches</p>
          </div>

          {/* Card 3: Main Lab Location */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-1">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600">Primary Center</span>
              <FlaskConical className="w-4 h-4 text-blue-500" />
            </div>
            <div className="text-sm font-black text-slate-900 truncate mt-1">Main Hospital Lab</div>
            <p className="text-[10px] text-slate-400 font-semibold">Central processing facility</p>
          </div>

          {/* Card 4: Synchronization Status */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-1">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">Sync Status</span>
              <Layers className="w-4 h-4 text-indigo-500" />
            </div>
            <div className="text-sm font-black text-emerald-700 mt-1 flex items-center gap-1">
              <span>● 100% Synchronized</span>
            </div>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={centreSearchQuery}
              onChange={(e) => setCentreSearchQuery(e.target.value)}
              placeholder="Search collection centre by name, code, address, incharge, or phone..."
              className="w-full h-9 pl-9 pr-8 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-amber-500 focus:bg-white transition-all"
            />
            {centreSearchQuery && (
              <button
                type="button"
                onClick={() => setCentreSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-medium">
              Showing <strong className="text-slate-900 font-bold">{filteredCollectionCentres.length}</strong> of {totalCentresCount} Collection Centres
            </span>
          </div>
        </div>

        {/* COLLECTION CENTRES TABLE */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                  <th className="p-4">Centre Code</th>
                  <th className="p-4">Collection Centre Name</th>
                  <th className="p-4">Location / Address</th>
                  <th className="p-4">Incharge / Supervisor</th>
                  <th className="p-4">Contact Phone</th>
                  <th className="p-4 text-center">Status</th>
                  <th className="p-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {filteredCollectionCentres.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="p-12 text-center text-slate-400">
                      <Building className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                      <p className="font-bold text-slate-700">No Collection Centres Found</p>
                      <p className="text-xs text-slate-400 mt-1">Click &quot;+ Add Collection Centre&quot; to add a new center.</p>
                    </td>
                  </tr>
                ) : (
                  filteredCollectionCentres.map((centre) => {
                    const isMain = centre.name === 'Main Hospital Lab';

                    return (
                      <tr key={centre.id} className="hover:bg-amber-50/20 transition-colors">
                        <td className="p-4 font-mono text-xs font-bold text-amber-700">
                          <span className="bg-amber-50 px-2 py-0.5 rounded border border-amber-100">
                            {centre.code || `CC-${centre.id}`}
                          </span>
                        </td>

                        <td className="p-4">
                          <div className="flex items-center gap-3">
                            <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-xs shrink-0 ${
                              isMain ? 'bg-blue-100 text-blue-700 border border-blue-200' : 'bg-amber-100 text-amber-700 border border-amber-200'
                            }`}>
                              <Building className="w-4 h-4" />
                            </div>
                            <div>
                              <span className="font-bold text-slate-900 block text-sm">{centre.name}</span>
                              <span className="text-[11px] text-slate-400 font-medium">
                                {isMain ? 'Primary Central Lab' : 'Branch Collection Hub'}
                              </span>
                            </div>
                          </div>
                        </td>

                        <td className="p-4 text-xs text-slate-600">
                          <div className="flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{centre.address || '—'}</span>
                          </div>
                        </td>

                        <td className="p-4 text-xs text-slate-700 font-semibold">
                          {centre.incharge || '—'}
                        </td>

                        <td className="p-4 text-xs text-slate-600">
                          {centre.phone ? (
                            <span className="flex items-center gap-1 font-mono font-medium text-slate-700">
                              <Phone className="w-3 h-3 text-slate-400" />
                              {centre.phone}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>

                        <td className="p-4 text-center">
                          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            centre.status === 'Active' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                          }`}>
                            {centre.status || 'Active'}
                          </span>
                        </td>

                        <td className="p-4 text-center">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleEditCentre(centre)}
                              className="p-1.5 hover:bg-slate-100 text-slate-600 hover:text-amber-600 rounded-lg cursor-pointer transition-colors"
                              title="Edit Collection Centre"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>

                            {!isMain && (
                              <button
                                type="button"
                                onClick={() => handleDeleteCentre(centre.id)}
                                className="p-1.5 hover:bg-red-50 text-slate-400 hover:text-red-600 rounded-lg cursor-pointer transition-colors"
                                title="Delete Collection Centre"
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

        {/* ADD / EDIT COLLECTION CENTRE MODAL */}
        {showAddCentreModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
            <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl overflow-hidden animate-in zoom-in-95">
              <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50/80">
                <div className="flex items-center gap-2">
                  <Building className="w-5 h-5 text-amber-600" />
                  <h3 className="font-bold text-slate-900 text-sm">
                    {editingCentreId ? 'Edit Collection Centre' : 'Add New Collection Centre'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddCentreModal(false);
                    setEditingCentreId(null);
                  }}
                  className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveCentre} className="p-5 space-y-4 text-xs font-semibold text-slate-700">
                <div className="space-y-1">
                  <label className="block">
                    * Collection Centre Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={centreForm.name}
                    onChange={(e) => setCentreForm({ ...centreForm, name: e.target.value })}
                    placeholder="e.g. North City Collection Branch"
                    className="w-full h-9 px-3 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500"
                  />
                  <p className="text-[10px] text-slate-400 font-normal">This name appears in the Collection Centre dropdown in New Bill.</p>
                </div>

                <div className="space-y-1">
                  <label className="block">Centre Code / Identifier</label>
                  <input
                    type="text"
                    value={centreForm.code}
                    onChange={(e) => setCentreForm({ ...centreForm, code: e.target.value })}
                    placeholder="e.g. CC-05"
                    className="w-full h-9 px-3 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block">Address / Location Details</label>
                  <input
                    type="text"
                    value={centreForm.address}
                    onChange={(e) => setCentreForm({ ...centreForm, address: e.target.value })}
                    placeholder="e.g. Plot 12, Sector 14, Main Road"
                    className="w-full h-9 px-3 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block">Centre Incharge / Supervisor</label>
                  <input
                    type="text"
                    value={centreForm.incharge}
                    onChange={(e) => setCentreForm({ ...centreForm, incharge: e.target.value })}
                    placeholder="e.g. Dr. Amit Sharma / Phlebotomist"
                    className="w-full h-9 px-3 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block">Contact Mobile Number</label>
                  <input
                    type="tel"
                    value={centreForm.phone}
                    onChange={(e) => setCentreForm({ ...centreForm, phone: e.target.value })}
                    placeholder="e.g. 9876543210"
                    className="w-full h-9 px-3 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block">Operating Status</label>
                  <select
                    value={centreForm.status}
                    onChange={(e) => setCentreForm({ ...centreForm, status: e.target.value })}
                    className="w-full h-9 px-3 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 outline-none focus:border-amber-500 cursor-pointer"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddCentreModal(false);
                      setEditingCentreId(null);
                    }}
                    className="px-4 py-2 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold cursor-pointer transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold cursor-pointer shadow-xs transition-colors"
                  >
                    {editingCentreId ? 'Update Centre' : 'Save & Add Centre'}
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
