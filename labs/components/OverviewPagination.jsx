'use client';

export function getPaginatedSlice(list, currentPageRaw, pageSize) {
  const safeList = Array.isArray(list) ? list : [];
  const totalPages = Math.max(1, Math.ceil(safeList.length / pageSize));
  const currentPage = Math.min(currentPageRaw || 1, totalPages);
  const startIdx = (currentPage - 1) * pageSize;
  return {
    items: safeList.slice(startIdx, startIdx + pageSize),
    currentPage,
    totalPages,
    startNum: safeList.length === 0 ? 0 : startIdx + 1,
    endNum: Math.min(startIdx + pageSize, safeList.length)
  };
}

export default function OverviewPagination({
  totalItems,
  currentPage,
  totalPages,
  startNum,
  endNum,
  pageSize,
  onPageChange,
  onPageSizeChange
}) {
  if (!totalItems || totalItems === 0) return null;

  return (
    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
      <div className="flex items-center gap-3">
        <span>
          Showing <strong>{startNum}–{endNum}</strong> of <strong>{totalItems}</strong>
        </span>
        <label className="inline-flex items-center gap-1.5 text-slate-500 font-semibold">
          <span>Rows:</span>
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="border border-slate-200 rounded-lg px-2 py-1 bg-white text-slate-700 font-bold text-xs cursor-pointer"
          >
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
        </label>
      </div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-bold text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          Prev
        </button>
        <span className="px-2.5 py-1 rounded-lg bg-slate-100 font-bold text-slate-700">
          Page {currentPage} / {totalPages}
        </span>
        <button
          type="button"
          disabled={currentPage >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-bold text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          Next
        </button>
      </div>
    </div>
  );
}
