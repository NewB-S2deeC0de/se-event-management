import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Pagination } from '../components/Pagination';
import { WorkshopCard } from '../components/WorkshopCard';
import { useVisibilityPolling } from '../hooks/useVisibilityPolling';
import { ApiError, USE_MOCK } from '../lib/api';
import { listWorkshops } from '../lib/workshops';
import type { Pagination as PaginationMeta, WorkshopSummary } from '../types/api';

const PAGE_SIZE = 6;
const POLL_INTERVAL_MS = 5000;

function parsePageParam(raw: string | null): number {
  if (!raw || !/^\d+$/.test(raw)) return 1;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : 1;
}

export function WorkshopListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = parsePageParam(searchParams.get('page'));

  const [workshops, setWorkshops] = useState<WorkshopSummary[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page,
    limit: PAGE_SIZE,
    total: 0,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const loadWorkshops = useCallback(
    async (opts: { background?: boolean } = {}) => {
      const { background = false } = opts;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      if (background) {
        setRefreshing(true);
      } else {
        setLoading(true);
        setError(null);
      }

      try {
        const res = await listWorkshops({ page, limit: PAGE_SIZE }, controller.signal);
        if (controller.signal.aborted) return;
        setWorkshops(res.data);
        setPagination(res.pagination);
        setError(null);
      } catch (err) {
        if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        const message =
          err instanceof ApiError
            ? err.message
            : 'Không thể tải danh sách workshop. Vui lòng thử lại.';
        if (!background) {
          setError(message);
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [page],
  );

  useEffect(() => {
    void loadWorkshops();
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, [loadWorkshops]);

  const pollRefresh = useCallback(() => {
    void loadWorkshops({ background: true });
  }, [loadWorkshops]);

  useVisibilityPolling(pollRefresh, POLL_INTERVAL_MS);

  const handlePageChange = (nextPage: number) => {
    const nextParams = new URLSearchParams(searchParams);
    if (nextPage <= 1) {
      nextParams.delete('page');
    } else {
      nextParams.set('page', String(nextPage));
    }
    setSearchParams(nextParams);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <section aria-labelledby="workshop-list-heading">
      <div className="mb-6 flex flex-col justify-between gap-4 rounded-xl border border-border bg-surface p-5 shadow-xs sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 id="workshop-list-heading" className="text-xl font-bold text-ink sm:text-2xl">
              Khám phá Workshop
            </h1>
            {USE_MOCK ? (
              <span className="rounded-full bg-badge-full-bg px-2.5 py-0.5 text-xs font-semibold text-badge-full-text">
                Dữ liệu mẫu (Mock)
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-muted">
            Danh sách các workshop hiện có, hỗ trợ đăng ký chính thức và hàng chờ tự động FIFO.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadWorkshops({ background: workshops.length > 0 })}
          disabled={loading || refreshing}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-border bg-bg px-3.5 py-2 text-sm font-medium text-ink transition-colors hover:bg-border/40 disabled:opacity-60"
        >
          <svg
            className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
            />
          </svg>
          {refreshing ? 'Đang cập nhật…' : 'Làm mới'}
        </button>
      </div>

      {loading ? (
        <div
          className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3"
          aria-busy="true"
          aria-label="Đang tải danh sách workshop"
        >
          {Array.from({ length: PAGE_SIZE }).map((_, idx) => (
            <div
              key={idx}
              className="flex h-80 animate-pulse flex-col overflow-hidden rounded-xl border border-border bg-surface"
            >
              <div className="h-36 bg-border/60" />
              <div className="flex flex-1 flex-col gap-3 p-4">
                <div className="h-4 w-24 rounded bg-border/70" />
                <div className="h-5 w-4/5 rounded bg-border/70" />
                <div className="h-3 w-2/3 rounded bg-border/50" />
                <div className="mt-auto h-9 w-full rounded-lg bg-border/60" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-xl border border-badge-closed-text/30 bg-badge-closed-bg p-6 text-center"
        >
          <p className="text-sm font-semibold text-badge-closed-text">{error}</p>
          <button
            type="button"
            onClick={() => void loadWorkshops()}
            className="mt-3 rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy-hover"
          >
            Thử lại
          </button>
        </div>
      ) : workshops.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface p-10 text-center">
          <p className="text-base font-semibold text-ink">Chưa có workshop nào để hiển thị</p>
          <p className="mt-1 text-sm text-muted">
            {page > 1
              ? 'Trang này không có dữ liệu. Bạn có thể quay lại trang đầu tiên.'
              : 'Hiện chưa có workshop được công bố trên hệ thống.'}
          </p>
          {page > 1 ? (
            <button
              type="button"
              onClick={() => handlePageChange(1)}
              className="mt-4 rounded-lg bg-teal px-4 py-2 text-sm font-semibold text-white hover:bg-teal-hover"
            >
              Về trang 1
            </button>
          ) : null}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {workshops.map((workshop) => (
              <WorkshopCard key={workshop.id} workshop={workshop} />
            ))}
          </div>

          <Pagination
            page={pagination.page}
            limit={pagination.limit}
            total={pagination.total}
            onPageChange={handlePageChange}
          />
        </>
      )}
    </section>
  );
}
