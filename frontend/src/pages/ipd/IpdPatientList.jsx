import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Search,
  User,
  RefreshCw,
  Eye,
  FileText,
  CreditCard,
  Stethoscope,
  Clock,
  Filter,
  X,
  ChevronDown,
  ChevronUp,
  Building2,
  Bed,
  Phone,
  CalendarDays,
  Loader2,
  Users,
  Syringe,
  Pill,
  Scissors,
  DoorOpen,
  CheckCircle,
  MoreVertical,
  ShieldCheck
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useHeader } from '../../context/HeaderContext';
import client from '../../api/client';
import SkeletonTable from '../../components/Skeleton/SkeletonTable';
import PaginationFooter from '../../components/PaginationFooter';
import { formatUhid } from '../../utils/uhid';
import { formatDateIST } from '../../utils/dateFormat';

const statusColors = {
  'Admitted': 'bg-red-100 text-red-800',
  'Under Observation': 'bg-yellow-100 text-yellow-800',
  'Shifted': 'bg-blue-100 text-blue-800',
  'Discharged': 'bg-gray-200 text-gray-800'
};

const StatusBadge = ({ status }) => (
  <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold leading-tight ${statusColors[status] || 'bg-gray-100 text-gray-700'}`}>
    {status !== 'Discharged' && <Clock className="h-3 w-3" />}
    {status}
  </span>
);

const IpdPatientList = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [admissions, setAdmissions] = useState([]);
  const [filteredAdmissions, setFilteredAdmissions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [activeMenuId, setActiveMenuId] = useState(null);
  const [menuPos, setMenuPos] = useState({ top: null, bottom: null, right: 0 });

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (!e.target.closest('.action-menu-container')) {
        setActiveMenuId(null);
      }
    };
    const handleScrollOrResize = () => setActiveMenuId(null);
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, []);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');

  // Filter states
  const [filters, setFilters] = useState({
    status: '',
    roomType: '',
    bedType: '',
    doctorId: '',
    fromDate: '',
    toDate: ''
  });

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [totalRecords, setTotalRecords] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Room types, bed types, and doctors for filters
  const [roomTypes, setRoomTypes] = useState([]);
  const [bedTypes, setBedTypes] = useState([]);
  const [doctorsList, setDoctorsList] = useState([]);

  const loadAdmissions = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (filters.status) params.append('status', filters.status);
      if (filters.roomType) params.append('roomType', filters.roomType);
      if (filters.bedType) params.append('bedType', filters.bedType);
      if (filters.doctorId) params.append('doctorId', filters.doctorId);
      if (filters.fromDate) params.append('fromDate', filters.fromDate);
      if (filters.toDate) params.append('toDate', filters.toDate);
      params.append('page', currentPage);
      params.append('limit', pageSize);

      const { data } = await client.get(`/ipd/patients?${params.toString()}`);
      if (Array.isArray(data)) {
        // Filter out discharged patients by default unless filter specified
        const list = filters.status ? data : data.filter(a => a.status !== 'Discharged');
        setAdmissions(list);
        setFilteredAdmissions(list);
        setTotalRecords(list.length);
        setTotalPages(1);
      } else {
        const list = filters.status ? (data.admissions || []) : (data.admissions || []).filter(a => a.status !== 'Discharged');
        setAdmissions(list);
        setFilteredAdmissions(list);
        setTotalRecords(data.totalRecords || list.length);
        setTotalPages(data.totalPages || 1);
      }
    } catch (err) {
      toast.error('Failed to load IPD patient list');
      setAdmissions([]);
      setFilteredAdmissions([]);
      setTotalRecords(0);
      setTotalPages(1);
    } finally {
      setLoading(false);
    }
  }, [searchQuery, filters, currentPage, pageSize]);

  const loadFilterOptions = async () => {
    try {
      const { data: rooms } = await client.get('/rooms');
      const types = [...new Set(rooms.map(r => r.roomType))];
      setRoomTypes(types);
      const bTypes = [];
      rooms.forEach(r => {
        r.bedConfigurations?.forEach(c => {
          if (!bTypes.includes(c.bedType)) bTypes.push(c.bedType);
        });
      });
      setBedTypes(bTypes);

      const { data: docs } = await client.get('/admin/doctors');
      setDoctorsList(docs || []);
    } catch (err) {
      console.warn('Could not load filter options:', err.message);
    }
  };

  useEffect(() => {
    loadAdmissions();
    loadFilterOptions();
  }, []);

  // Re-filter when search or filters change
  useEffect(() => {
    // Filter out discharged patients by default from the patient list
    let results = admissions.filter(a => a.status !== 'Discharged');

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      results = results.filter(a => {
        const patient = a.patientId || {};
        return (
          (patient.patientName || '').toLowerCase().includes(q) ||
          (patient.uhid || '').toLowerCase().includes(q) ||
          (patient.mobile || '').includes(q) ||
          (a.ipdNumber || '').toLowerCase().includes(q) ||
          (a.pidNumber || '').toLowerCase().includes(q)
        );
      });
    }

    if (filters.status) {
      results = results.filter(a => a.status === filters.status);
    }
    if (filters.roomType) {
      results = results.filter(a => a.roomId?.roomType === filters.roomType);
    }
    if (filters.bedType) {
      results = results.filter(a => a.bedId?.bedType === filters.bedType);
    }
    if (filters.fromDate) {
      const from = new Date(filters.fromDate);
      results = results.filter(a => new Date(a.admissionDate) >= from);
    }
    if (filters.toDate) {
      const to = new Date(filters.toDate);
      to.setHours(23, 59, 59, 999);
      results = results.filter(a => new Date(a.admissionDate) <= to);
    }

    setFilteredAdmissions(results);
    setCurrentPage(1);
  }, [admissions, searchQuery, filters]);

  const handleSearch = (e) => {
    e.preventDefault();
    loadAdmissions();
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    setFilters({ status: '', roomType: '', bedType: '', fromDate: '', toDate: '' });
  };

  const handleFilterChange = (key, value) => {
    setFilters(prev => ({ ...prev, [key]: value }));
  };

  const handleViewPatient = (admission) => {
    navigate(`/ipd/patient/${admission._id}`);
  };

  const handleViewServices = (admission) => {
    navigate(`/ipd/patient/${admission._id}?tab=services`);
  };

  const handleOpenOt = (admission) => {
    // Open OT Workflow page - starts with consultation form first, not operative report
    navigate(`/ipd/ot-flow/${admission._id}`);
  };

  const handleDischarge = (admission) => {
    if (admission.status === 'Discharged') {
      navigate(`/ipd/discharge/${admission._id}?view=true`);
    } else {
      navigate(`/ipd/discharge/${admission._id}`);
    }
  };

  useHeader({ onRefresh: loadAdmissions });

  return (
    <div className="space-y-6">
      {/* Search & Filters */}
      <div className="card p-4 space-y-4">
        <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search by Patient Name, UHID, PID, IPD Number, or Mobile..."
              className="input pl-9 py-2.5"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-2 p-1 text-gray-400 hover:text-gray-600"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <button type="submit" className="btn py-2.5 px-6">
            <Search className="h-4 w-4" /> Search
          </button>
          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            className={`btn-secondary py-2.5 px-4 ${showFilters ? 'bg-orange-50 border-orange-300' : ''}`}
          >
            <Filter className="h-4 w-4" /> Filters {showFilters ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
        </form>

        {/* Filter Panel */}
        {showFilters && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-orange-100">
            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-gray-500">Status</label>
              <select
                className="input py-2 text-xs"
                value={filters.status}
                onChange={(e) => handleFilterChange('status', e.target.value)}
              >
                <option value="">All Statuses</option>
                <option value="Admitted">Admitted</option>
                <option value="Under Observation">Under Observation</option>
                <option value="Shifted">Shifted</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-gray-500">Room Type</label>
              <select
                className="input py-2 text-xs"
                value={filters.roomType}
                onChange={(e) => handleFilterChange('roomType', e.target.value)}
              >
                <option value="">All Rooms</option>
                {roomTypes.map(type => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-gray-500">Bed Type</label>
              <select
                className="input py-2 text-xs"
                value={filters.bedType}
                onChange={(e) => handleFilterChange('bedType', e.target.value)}
              >
                <option value="">All Bed Types</option>
                {bedTypes.map(type => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-gray-500">Consultant / Referring Doctor</label>
              <select
                className="input py-2 text-xs font-medium"
                value={filters.doctorId}
                onChange={(e) => handleFilterChange('doctorId', e.target.value)}
              >
                <option value="">All Doctors</option>
                {doctorsList.map(doc => (
                  <option key={doc._id} value={doc._id}>
                    Dr. {doc.doctorName || doc.username} {doc.specialization ? `(${doc.specialization})` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <label className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-gray-500">From</label>
                <input
                  type="date"
                  className="input py-2 text-xs"
                  value={filters.fromDate}
                  onChange={(e) => handleFilterChange('fromDate', e.target.value)}
                />
              </div>
              <div className="flex-1">
                <label className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-gray-500">To</label>
                <input
                  type="date"
                  className="input py-2 text-xs"
                  value={filters.toDate}
                  onChange={(e) => handleFilterChange('toDate', e.target.value)}
                />
              </div>
            </div>
            <div className="flex items-end col-span-full sm:col-span-1">
              <button
                type="button"
                onClick={handleClearSearch}
                className="btn-secondary py-2 text-xs w-full"
              >
                <X className="h-3 w-3" /> Clear All
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Patient Count */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm text-gray-600">
          <Users className="h-4 w-4" />
          <span className="font-bold">{filteredAdmissions.length}</span> patients found
          {filteredAdmissions.length !== admissions.length && (
            <span className="text-gray-400">(filtered from {admissions.length})</span>
          )}
        </div>
        {totalPages > 1 && (
          <span className="text-xs text-gray-500">
            Page {currentPage} of {totalPages}
          </span>
        )}
      </div>

      {/* Patient Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-gradient-to-r from-orange-50 to-amber-50 text-xs font-bold uppercase text-gray-600 border-b border-orange-100">
                <th className="p-3 pl-4">Patient</th>
                <th className="p-3">UHID</th>
                <th className="p-3">PID / IPD No.</th>
                <th className="p-3">Gender</th>
                <th className="p-3">Mobile</th>
                <th className="p-3">Consultant</th>
                <th className="p-3">Room / Bed</th>
                <th className="p-3">Admission Date</th>
                <th className="p-3">Status / Discharge Date</th>
                <th className="p-3 pr-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-orange-50">
              {loading ? (
                <tr>
                  <td colSpan="10" className="p-8">
                    <SkeletonTable rows={4} columns={10} className="w-full" />
                  </td>
                </tr>
              ) : filteredAdmissions.length === 0 ? (
                <tr>
                  <td colSpan="10" className="p-12 text-center">
                    <div className="flex flex-col items-center gap-2 text-gray-400">
                      <User className="h-10 w-10" />
                      <p className="font-bold text-gray-500">No patients found</p>
                      <p className="text-xs">Try adjusting your search or filters</p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredAdmissions.map((admission) => {
                  const patient = admission.patientId || {};
                  return (
                    <tr
                      key={admission._id}
                      className={`hover:bg-orange-50/30 transition-all ${
                        admission.status === 'Discharged' ? 'bg-gray-50/40 text-gray-500' : 'bg-white'
                      }`}
                    >
                      <td className="p-3 pl-4">
                        <button
                          type="button"
                          onClick={() => handleViewPatient(admission)}
                          className="flex items-center gap-2 text-left group bg-transparent border-none p-0 cursor-pointer focus:outline-none"
                          title="Click to view full patient details"
                        >
                          <div className={`p-1.5 rounded-lg transition-colors ${
                            admission.status === 'Discharged' ? 'bg-gray-100 group-hover:bg-gray-200' : 'bg-orange-100 group-hover:bg-orange-200'
                          }`}>
                            <User className={`h-4 w-4 ${admission.status === 'Discharged' ? 'text-gray-400' : 'text-orange-600'}`} />
                          </div>
                          <span className={`font-bold transition-colors ${
                            admission.status === 'Discharged' ? 'text-gray-600 group-hover:text-orange-600' : 'text-gray-900 group-hover:text-orange-600 group-hover:underline'
                          }`}>
                            {patient.patientName || 'N/A'}
                          </span>
                        </button>
                        {(admission.isMlc || admission.mlcDocStatus) && (
                          <div className="flex flex-wrap items-center gap-1 mt-1 pl-8">
                            <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-800 border border-red-300 text-[10px] font-black uppercase">
                              MLC CASE
                            </span>
                            {admission.mlcDocStatus && (
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                admission.mlcDocStatus === 'Completed'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : admission.mlcDocStatus === 'In Progress'
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-red-50 text-red-700 border-red-200'
                              }`}>
                                {admission.mlcDocStatus}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="p-3">
                        <span className="font-mono text-orange-700 text-xs font-bold">
                          {formatUhid(patient.uhid) || 'N/A'}
                        </span>
                      </td>
                      <td className="p-3">
                        <span className="font-mono text-xs font-bold text-gray-700">{admission.pidNumber || 'N/A'}</span>
                        <span className="block text-[10px] text-gray-400">IPD: {admission.ipdNumber || 'N/A'}</span>
                      </td>
                      <td className="p-3 text-xs">{patient.gender || 'N/A'}</td>
                      <td className="p-3 text-xs">
                        <div className="flex items-center gap-1">
                          <Phone className="h-3 w-3 text-gray-400" />
                          {patient.mobile || 'N/A'}
                        </div>
                      </td>
                      <td className="p-3 text-xs">
                        <div className="flex items-center gap-1">
                          <Stethoscope className="h-3 w-3 text-gray-400" />
                          <span>Dr. {admission.doctorInCharge?.doctorName || admission.doctorInCharge?.username || 'N/A'}</span>
                        </div>
                      </td>
                      <td className="p-3">
                        {admission.roomId ? (
                          <div className="flex flex-col">
                            <span className="text-xs font-bold text-gray-700">{admission.roomId.roomType}</span>
                            <span className="text-[10px] text-gray-500 font-mono">
                              <Bed className="h-3 w-3 inline mr-0.5 text-gray-400" />
                              {admission.bedId?.bedNumber || 'N/A'} (₹{admission.bedId?.pricePerDay || 0}/day)
                            </span>
                          </div>
                        ) : (
                          <span className="inline-flex px-2 py-0.5 rounded text-[9px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                            <Clock className="h-2.5 w-2.5 mr-1" /> Pending Bed Allocation
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-xs">
                        <CalendarDays className="h-3 w-3 inline mr-1 text-gray-400" />
                        {formatDateIST(admission.admissionDate)}
                      </td>
                      <td className="p-3">
                        <div className="flex flex-col gap-1 items-start">
                           {admission.status === 'Discharged' ? (
                            <span className="text-xs text-gray-500">
                              {admission.dischargeDate
                                ? formatDateIST(admission.dischargeDate)
                                : '-'
                              }
                            </span>
                          ) : (
                            <StatusBadge status={admission.status} />
                          )}
                          {admission.otStatus === 'In Progress' && (
                            <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black tracking-wider uppercase bg-red-100 text-red-700 animate-pulse border border-red-200">
                              <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-ping" />
                              OT is going on
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-3 pr-4 text-center relative action-menu-container">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (activeMenuId === admission._id) {
                              setActiveMenuId(null);
                              return;
                            }
                            const rect = e.currentTarget.getBoundingClientRect();
                            const menuHeight = 230;
                            const spaceBelow = window.innerHeight - rect.bottom;
                            const openUpwards = spaceBelow < menuHeight && rect.top > spaceBelow;
                            setMenuPos({
                              top: openUpwards ? null : rect.bottom + 6,
                              bottom: openUpwards ? window.innerHeight - rect.top + 6 : null,
                              right: Math.max(12, window.innerWidth - rect.right)
                            });
                            setActiveMenuId(admission._id);
                          }}
                          className="p-1.5 hover:bg-orange-100/70 text-gray-700 hover:text-orange-700 rounded-lg transition-colors border border-orange-200/80 bg-white shadow-sm inline-flex items-center justify-center cursor-pointer"
                          title="Actions"
                        >
                          <MoreVertical className="h-4 w-4" />
                        </button>

                        {activeMenuId === admission._id && (
                          <div
                            style={{
                              top: menuPos.top !== null ? `${menuPos.top}px` : 'auto',
                              bottom: menuPos.bottom !== null ? `${menuPos.bottom}px` : 'auto',
                              right: `${menuPos.right}px`
                            }}
                            className="fixed z-[9999] w-48 max-h-[80vh] overflow-y-auto bg-white rounded-2xl shadow-2xl border border-orange-100 py-1.5 space-y-0.5 animate-in fade-in zoom-in-95 duration-100 text-left"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setActiveMenuId(null);
                                handleViewPatient(admission);
                              }}
                              className="w-full px-3 py-1.5 text-xs font-bold text-gray-700 hover:bg-orange-50 hover:text-orange-600 flex items-center gap-2 text-left transition-colors cursor-pointer"
                            >
                              <Eye className="h-3.5 w-3.5 text-blue-600" /> View Details
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setActiveMenuId(null);
                                handleViewServices(admission);
                              }}
                              className="w-full px-3 py-1.5 text-xs font-bold text-gray-700 hover:bg-orange-50 hover:text-orange-600 flex items-center gap-2 text-left transition-colors cursor-pointer"
                            >
                              <Syringe className="h-3.5 w-3.5 text-purple-600" /> IPD Services
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setActiveMenuId(null);
                                handleOpenOt(admission);
                              }}
                              className="w-full px-3 py-1.5 text-xs font-bold text-gray-700 hover:bg-orange-50 hover:text-orange-600 flex items-center gap-2 text-left transition-colors cursor-pointer"
                            >
                              <Scissors className="h-3.5 w-3.5 text-indigo-600" /> OT Form
                            </button>

                            <div className="border-t border-orange-50 my-1"></div>

                            <button
                              type="button"
                              onClick={() => {
                                setActiveMenuId(null);
                                handleDischarge(admission);
                              }}
                              className="w-full px-3 py-1.5 text-xs font-bold text-gray-700 hover:bg-orange-50 hover:text-orange-600 flex items-center gap-2 text-left transition-colors cursor-pointer"
                            >
                              {admission.status === 'Discharged' ? (
                                <>
                                  <CheckCircle className="h-3.5 w-3.5 text-green-600" /> View Discharge
                                </>
                              ) : (
                                <>
                                  <DoorOpen className="h-3.5 w-3.5 text-red-600" /> Discharge Patient
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <PaginationFooter
          currentPage={currentPage}
          pageSize={pageSize}
          totalRecords={totalRecords}
          totalPages={totalPages}
          onPageChange={(p) => setCurrentPage(p)}
          onPageSizeChange={(s) => {
            setPageSize(s);
            setCurrentPage(1);
          }}
          loading={loading}
          itemLabel="patients"
        />
      </div>
    </div>
  );
};

export default IpdPatientList;