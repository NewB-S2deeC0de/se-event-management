export interface PaginationProps {
  page: number;
  limit: number;
  total: number;
  onPageChange: (nextPage: number) => void;
}

function getVisiblePages(current: number, totalPages: number): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(totalPages - 1, current + 1);
  if (start > 2) pages.push('ellipsis');
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < totalPages - 1) pages.push('ellipsis');
  pages.push(totalPages);
  return pages;
}

export function Pagination({ page, limit, total, onPageChange }: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  if (total === 0) return null;

  const startItem = Math.min(total, (page - 1) * limit + 1);
  const endItem = Math.min(total, page * limit);
  const pages = getVisiblePages(page, totalPages);

  return (
    <nav
      aria-label="Phân trang"
      className="mt-6 flex flex-col items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 sm:flex-row"
    >
      <p className="text-xs text-muted sm:text-sm">
        Hiển thị <span className="font-semibold text-ink">{startItem}–{endItem}</span> trên tổng{' '}
        <span className="font-semibold text-ink">{total}</span> workshop
      </p>

      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-bg disabled:cursor-not-allowed disabled:opacity-45 sm:text-sm"
        >
          Trước
        </button>

        {pages.map((item, idx) =>
          item === 'ellipsis' ? (
            <span key={`e-${idx}`} className="px-2 text-xs text-muted">
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              aria-current={item === page ? 'page' : undefined}
              onClick={() => onPageChange(item)}
              className={`min-w-[2.25rem] rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
                item === page
                  ? 'bg-navy text-white'
                  : 'border border-border text-ink hover:bg-bg'
              }`}
            >
              {item}
            </button>
          ),
        )}

        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-bg disabled:cursor-not-allowed disabled:opacity-45 sm:text-sm"
        >
          Sau
        </button>
      </div>
    </nav>
  );
}
