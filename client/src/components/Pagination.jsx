import { ChevronLeft, ChevronRight } from 'lucide-react';

const getPageNumbers = (currentPage, totalPages) => {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }

  const pages = [1];

  if (currentPage <= 3) {
    pages.push(2, 3, 4, 'ellipsis-end', totalPages);
    return pages;
  }

  if (currentPage >= totalPages - 2) {
    pages.push('ellipsis-start', totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
    return pages;
  }

  pages.push(
    'ellipsis-start',
    currentPage - 1,
    currentPage,
    currentPage + 1,
    'ellipsis-end',
    totalPages
  );
  return pages;
};

const Pagination = ({
  page = 1,
  totalPages = 0,
  total = 0,
  onPageChange,
  itemLabel = 'mục',
  disabled = false,
  hideWhenSinglePage = false,
}) => {
  const safeTotal = Number(total) || 0;
  const safeTotalPages = Math.max(0, Number(totalPages) || 0);

  if (safeTotal <= 0 || safeTotalPages <= 0) return null;
  if (hideWhenSinglePage && safeTotalPages <= 1) return null;

  const safePage = Math.min(Math.max(1, Number(page) || 1), safeTotalPages);
  const isSinglePage = safeTotalPages <= 1;
  const pageItems = getPageNumbers(safePage, safeTotalPages);

  const handleChange = (nextPage) => {
    if (disabled || !onPageChange) return;
    if (nextPage < 1 || nextPage > safeTotalPages || nextPage === safePage) return;
    onPageChange(nextPage);
  };

  return (
    <nav
      aria-label="Phân trang"
      className="bg-white border border-slate-200 rounded-xl shadow-sm px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-3"
    >
      <p className="text-xs font-medium text-slate-500">
        Trang <strong className="text-slate-900">{safePage}</strong> /{' '}
        <strong className="text-slate-900">{safeTotalPages}</strong>
        <span className="mx-1.5 text-slate-300">·</span>
        Tổng <strong className="text-slate-900">{safeTotal}</strong> {itemLabel}
      </p>

      <div className="flex items-center flex-wrap justify-center gap-1.5">
        <button
          type="button"
          disabled={disabled || isSinglePage || safePage <= 1}
          onClick={() => handleChange(safePage - 1)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-[#f8fafc] text-slate-700 hover:border-rose-300 hover:text-rose-600 disabled:opacity-40 disabled:hover:border-slate-200 disabled:hover:text-slate-700 disabled:cursor-not-allowed transition-all duration-200"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Trước</span>
        </button>

        {pageItems.map((item) => {
          if (typeof item === 'string') {
            return (
              <span
                key={item}
                className="px-2 py-1 text-xs font-semibold text-slate-400 select-none"
              >
                …
              </span>
            );
          }

          const isActive = item === safePage;
          return (
            <button
              key={item}
              type="button"
              disabled={disabled || isSinglePage}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => handleChange(item)}
              className={`min-w-[32px] h-8 px-2 rounded-lg text-xs font-bold border transition-all duration-200 ${
                isActive
                  ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                  : 'bg-[#f8fafc] text-slate-700 border-slate-200 hover:border-rose-300 hover:text-rose-600'
              } disabled:cursor-not-allowed ${!isActive && disabled ? 'opacity-40' : ''}`}
            >
              {item}
            </button>
          );
        })}

        <button
          type="button"
          disabled={disabled || isSinglePage || safePage >= safeTotalPages}
          onClick={() => handleChange(safePage + 1)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-[#f8fafc] text-slate-700 hover:border-rose-300 hover:text-rose-600 disabled:opacity-40 disabled:hover:border-slate-200 disabled:hover:text-slate-700 disabled:cursor-not-allowed transition-all duration-200"
        >
          <span>Sau</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </nav>
  );
};

export default Pagination;
