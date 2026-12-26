import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ShieldAlert,
  Search,
  RefreshCw,
  Eye,
  Edit3,
  X,
  AlertTriangle,
  Clock,
  CheckCircle2,
  User,
  Calendar
} from 'lucide-react';
import client from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useHeader } from '../../context/HeaderContext';
import SkeletonTable from '../../components/Skeleton/SkeletonTable';
import PaginationFooter from '../../components/PaginationFooter';
import { formatUhid } from '../../utils/uhid';
import { formatDateTimeIST } from '../../utils/dateFormat';

const INCIDENT_TYPES = [
  'RTA',
  'Assault',
  'Poisoning',
  'Burn',
  'Fall',
  'Suicide/Self-Harm',
  'Animal Bite',
  'Industrial',
  'Unknown',
  'Other'
];

const MLC_STATUSES = [
  'Draft',
  'Registered',
  'Under Examination',
  'MLR Signed',
  'Police Intimated',
  'Closed'
];

const statusBadgeStyles = {
  'Draft': 'bg-gray-100 text-gray-700 border-gray-200',
  'Registered': 'bg-red-50 text-red-700 border-red-200',
  'Under Examination': 'bg-amber-50 text-amber-800 border-amber-200',
  'MLR Signed': 'bg-blue-50 text-blue-700 border-blue-200',
  'Police Intimated': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'Closed': 'bg-emerald-50 text-emerald-700 border-emerald-200'
};

const MlcRegister = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { setHeaderTitle } = useHeader() || {};

  useEffect(() => {
    if (setHeaderTitle) {
      setHeaderTitle('Medico-Legal Case (MLC) Register');
    }
  }, [setHeaderTitle]);

  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Search & Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [incidentTypeFilter, setIncidentTypeFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [totalRecords, setTotalRecords] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const fetchCases = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const params = {
        page: currentPage,
        limit: pageSize
      };
      if (search.trim()) params.search = search.trim();
      if (statusFilter) params.status = statusFilter;
      if (incidentTypeFilter) params.incidentType = incidentTypeFilter;
      if (fromDate) params.fromDate = fromDate;
      if (toDate) params.toDate = toDate;

      const { data } = await client.get('/mlc/cases', { params });
      setCases(Array.isArray(data?.cases) ? data.cases : []);
      setTotalRecords(data?.totalRecords || 0);
      setTotalPages(data?.totalPages || 1);
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to load MLC cases.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [currentPage, pageSize, search, statusFilter, incidentTypeFilter, fromDate, toDate]);

  useEffect(() => {
    fetchCases();
  }, [fetchCases]);

  const handleResetFilters = () => {
    setSearch('');
    setStatusFilter('');
    setIncidentTypeFilter('');
    setFromDate('');
    setToDate('');
    setCurrentPage(1);
  };

  const hasActiveFilters = Boolean(search || statusFilter || incidentTypeFilter || fromDate || toDate);

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl p-6 text-gray-900 border border-gray-100 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <span className="p-2 bg-red-50 rounded-xl border border-red-100">
              <ShieldAlert className="h-6 w-6 text-red-600" />
            </span>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-gray-900">Medico-Legal Case (MLC) Register</h1>
          </div>
          <p className="text-gray-500 text-xs sm:text-sm font-medium">
            View and track registered medico-legal cases across Emergency &amp; IPD ({user?.role?.toUpperCase()} view).
          </p>
        </div>

        <button
          type="button"
          onClick={fetchCases}
          disabled={loading}
          className="flex items-center gap-1.5 px-4 py-2 bg-orange-50 hover:bg-orange-100 text-orange-700 rounded-xl text-xs font-bold transition-colors cursor-pointer border border-orange-200 self-start sm:self-auto"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Filters Bar */}
      <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search by MLC Number, UHID, or Patient Name..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full h-10 pl-9 pr-8 rounded-xl border border-gray-200 text-xs font-semibold text-gray-800 placeholder-gray-400 focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setCurrentPage(1);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full h-10 px-3 rounded-xl border border-gray-200 text-xs font-semibold text-gray-800 bg-white focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
          >
            <option value="">All Statuses</option>
            {MLC_STATUSES.map(st => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>

          <select
            value={incidentTypeFilter}
            onChange={(e) => {
              setIncidentTypeFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full h-10 px-3 rounded-xl border border-gray-200 text-xs font-semibold text-gray-800 bg-white focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
          >
            <option value="">All Incident Types</option>
            {INCIDENT_TYPES.map(t => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setCurrentPage(1);
              }}
              title="From Date"
              className="w-full h-10 px-2.5 rounded-xl border border-gray-200 text-xs font-semibold text-gray-800 focus:outline-none focus:border-orange-500"
            />
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setCurrentPage(1);
              }}
              title="To Date"
              className="w-full h-10 px-2.5 rounded-xl border border-gray-200 text-xs font-semibold text-gray-800 focus:outline-none focus:border-orange-500"
            />
          </div>
        </div>

        <div className="flex items-center justify-between pt-1 border-t border-gray-100 text-xs text-gray-500">
          <div className="flex items-center gap-2">
            <span className="font-bold text-gray-700">Total MLC Cases:</span>
            <span className="px-2 py-0.5 bg-red-50 text-red-700 rounded-md font-black border border-red-100">
              {totalRecords}
            </span>
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="text-orange-600 hover:text-orange-700 font-bold underline cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* Table / Loading / Error / Empty */}
      <div className="bg-white rounded-2xl shadow-2xs border border-gray-100 overflow-hidden">
        {loading ? (
          <div className="p-6">
            <SkeletonTable rows={6} />
          </div>
        ) : errorMsg ? (
          <div className="p-10 text-center flex flex-col items-center justify-center gap-2">
            <AlertTriangle className="h-9 w-9 text-red-500" />
            <p className="text-sm font-bold text-gray-800">{errorMsg}</p>
            <button
              type="button"
              onClick={fetchCases}
              className="mt-2 px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-xl cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : cases.length === 0 ? (
          <div className="p-12 text-center flex flex-col items-center justify-center gap-2.5">
            <div className="p-4 bg-red-50 rounded-full">
              <ShieldAlert className="h-10 w-10 text-red-400" />
            </div>
            <p className="text-base font-bold text-gray-800">No MLC Cases Found</p>
            <p className="text-xs text-gray-500 max-w-md">
              {hasActiveFilters
                ? 'Try adjusting your search or date/status filters.'
                : 'MLC cases registered during Emergency or IPD intake will appear here.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50/80 border-b border-gray-100 text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                  <th className="py-3 px-4">MLC Number</th>
                  <th className="py-3 px-4">Patient &amp; UHID</th>
                  <th className="py-3 px-4">Incident Type</th>
                  <th className="py-3 px-4">MLC Date &amp; Time</th>
                  <th className="py-3 px-4">Flags</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-xs">
                {cases.map((c) => {
                  const pat = c.patientId || {};
                  const userRole = user?.role?.toLowerCase?.().trim?.() || '';
                  const currentUserId = String(user?._id || user?.id || '');
                  const isEditableStatus = !c.isSigned && ['Draft', 'Registered', 'Under Examination'].includes(c.status);
                  const isAssignedDoc = Boolean(
                    userRole === 'doctor' &&
                    currentUserId &&
                    c.examiningDoctorId &&
                    String(c.examiningDoctorId?._id || c.examiningDoctorId) === currentUserId
                  );
                  const canEditRow = isEditableStatus && (['admin', 'ipd'].includes(userRole) || isAssignedDoc);
                  return (
                    <tr key={c._id} className="hover:bg-orange-50/40 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-black text-red-700">
                        {c.mlcNumber}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-gray-900 flex items-center gap-1.5">
                          <User className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                          <span>{pat.patientName || 'Unknown'}</span>
                        </div>
                        <div className="text-[11px] text-gray-500 font-mono mt-0.5">
                          {formatUhid(pat.uhid)}
                          {pat.gender ? ` • ${pat.gender}` : ''}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-orange-50 text-orange-800 border border-orange-200 font-bold text-[11px]">
                          {c.incidentType}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-gray-700 font-medium">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                          <span>{formatDateTimeIST(c.mlcDateTime)}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap gap-1">
                          {c.isUnknownPatient && (
                            <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-bold">
                              Unknown
                            </span>
                          )}
                          {c.isBroughtDead && (
                            <span className="px-2 py-0.5 rounded bg-red-100 text-red-800 border border-red-200 text-[10px] font-black">
                              Brought Dead
                            </span>
                          )}
                          {!c.isUnknownPatient && !c.isBroughtDead && (
                            <span className="text-gray-400 text-[11px]">—</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                            statusBadgeStyles[c.status] || 'bg-gray-100 text-gray-700 border-gray-200'
                          }`}
                        >
                          {c.status === 'Closed' ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <Clock className="h-3 w-3" />
                          )}
                          {c.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => navigate(`/ipd/mlc/${c._id}`)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 font-bold text-xs transition-colors cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>View</span>
                          </button>
                          {canEditRow && (
                            <button
                              type="button"
                              onClick={() => navigate(`/ipd/mlc/${c._id}?edit=true`)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold text-xs transition-colors cursor-pointer"
                              title="Edit MLC Case Details"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              <span>Edit</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {totalRecords > 0 && (
          <div className="p-4 border-t border-gray-100">
            <PaginationFooter
              currentPage={currentPage}
              totalPages={totalPages}
              pageSize={pageSize}
              totalRecords={totalRecords}
              onPageChange={(page) => setCurrentPage(page)}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setCurrentPage(1);
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
};

export default MlcRegister;
