import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { useVisibilityPolling } from '../hooks/useVisibilityPolling';
import { ApiError, USE_MOCK } from '../lib/api';
import {
  createIdempotencyKey,
  formatEligibilityNotes,
  registerForWorkshop,
} from '../lib/registrations';
import {
  formatDateTime,
  formatTimeRange,
  getWorkshopBadge,
  getWorkshopById,
  getWorkshopSlotText,
} from '../lib/workshops';
import type { Registration, Workshop } from '../types/api';

const POLL_INTERVAL_MS = 5000;

interface FeedbackBanner {
  type: 'error' | 'auth' | 'already_registered';
  message: string;
}

function mapRegistrationError(err: unknown): FeedbackBanner {
  if (!(err instanceof ApiError)) {
    return {
      type: 'error',
      message: 'Không thể gửi yêu cầu đăng ký. Vui lòng kiểm tra kết nối và thử lại.',
    };
  }

  if (err.status === 401 || err.code === 'UNAUTHENTICATED') {
    return {
      type: 'auth',
      message: 'Vui lòng đăng nhập bằng tài khoản sinh viên để đăng ký workshop.',
    };
  }

  if (err.code === 'ALREADY_REGISTERED') {
    return {
      type: 'already_registered',
      message: err.message || 'Bạn đã có đăng ký đang hoạt động cho workshop này.',
    };
  }

  return {
    type: 'error',
    message: err.message || 'Đăng ký không thành công. Vui lòng thử lại.',
  };
}

export function WorkshopDetailPage() {
  const { state: auth } = useAuth();
  const { id } = useParams<{ id: string }>();
  const actor = USE_MOCK
    ? 'mock-demo'
    : auth.status === 'ready' ? `${auth.profile.id}:${auth.profile.role}` : null;
  return (
    <ScopedWorkshopDetail
      key={`${actor ?? 'guest'}:${id ?? ''}`}
      actor={actor}
      student={USE_MOCK || (auth.status === 'ready' && auth.profile.role === 'student')}
    />
  );
}

function ScopedWorkshopDetail({ actor, student }: { actor: string | null; student: boolean }) {
  const { id } = useParams<{ id: string }>();

  const [workshop, setWorkshop] = useState<Workshop | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [waitlistModalOpen, setWaitlistModalOpen] = useState(false);
  const [registrationResult, setRegistrationResult] = useState<Registration | null>(null);
  const [feedback, setFeedback] = useState<FeedbackBanner | null>(null);

  const registrationController = useRef<AbortController | null>(null);

  const activeControllerRef = useRef<AbortController | null>(null);

  const loadWorkshop = useCallback(
    async (opts: { background?: boolean } = {}) => {
      if (!id) {
        setNotFound(true);
        setLoading(false);
        return;
      }

      const { background = false } = opts;
      activeControllerRef.current?.abort();
      const controller = new AbortController();
      activeControllerRef.current = controller;

      if (background) {
        setRefreshing(true);
      } else {
        setLoading(true);
        setLoadError(null);
        setNotFound(false);
      }

      try {
        const res = await getWorkshopById(id, controller.signal);
        if (controller.signal.aborted) return;
        setWorkshop(res.data);
        setLoadError(null);
        setNotFound(false);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        if (err instanceof ApiError && err.status === 404) {
          setWorkshop(null);
          setNotFound(true);
          return;
        }
        if (!background) {
          setLoadError(
            err instanceof ApiError
              ? err.message
              : 'Không thể tải thông tin workshop. Vui lòng thử lại.',
          );
        }
      } finally {
        if (activeControllerRef.current === controller) {
          activeControllerRef.current = null;
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [id],
  );

  useEffect(() => {
    setRegistrationResult(null);
    setFeedback(null);
    setWaitlistModalOpen(false);
    void loadWorkshop();

    return () => {
      activeControllerRef.current?.abort();
      registrationController.current?.abort();
    };
  }, [loadWorkshop]);

  const pollRefresh = useCallback(() => {
    if (!notFound) {
      void loadWorkshop({ background: true });
    }
  }, [loadWorkshop, notFound]);

  useVisibilityPolling(pollRefresh, POLL_INTERVAL_MS, Boolean(id) && !notFound);

  const handleRegister = async (acceptWaitlist: boolean) => {
    if (!id || submitting || !actor || !student) return;
    const request = new AbortController();
    registrationController.current = request;

    setSubmitting(true);
    setFeedback(null);

    try {
      const idempotencyKey = createIdempotencyKey();
      const res = await registerForWorkshop(id, {
        acceptWaitlist,
        idempotencyKey,
        signal: request.signal,
      });
      if (request.signal.aborted) return;

      setRegistrationResult(res.data);
      setWaitlistModalOpen(false);
      await loadWorkshop({ background: true });
    } catch (err) {
      if (request.signal.aborted) return;
      if (err instanceof ApiError && err.code === 'WORKSHOP_FULL' && !acceptWaitlist) {
        setWaitlistModalOpen(true);
        await loadWorkshop({ background: true });
        return;
      }

      setWaitlistModalOpen(false);
      setFeedback(mapRegistrationError(err));

      if (err instanceof ApiError && err.status === 409) {
        await loadWorkshop({ background: true });
      }
    } finally {
      if (!request.signal.aborted) setSubmitting(false);
    }
  };

  const handlePrimaryClick = () => {
    const isClosedNow =
      !workshop || workshop.event_status === 'cancelled' || !workshop.is_registration_available;
    const isRegisteredNow =
      registrationResult !== null || feedback?.type === 'already_registered';
    if (isClosedNow || isRegisteredNow || submitting) return;
    if (workshop.remaining_slots === 0) {
      setFeedback(null);
      setWaitlistModalOpen(true);
      return;
    }
    void handleRegister(false);
  };

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Đang tải chi tiết workshop">
        <div className="h-5 w-44 animate-pulse rounded bg-border/70" />
        <div className="overflow-hidden rounded-xl border border-border bg-surface">
          <div className="h-52 animate-pulse bg-border/60 sm:h-64" />
          <div className="grid gap-6 p-6 lg:grid-cols-3">
            <div className="space-y-4 lg:col-span-2">
              <div className="h-7 w-3/4 animate-pulse rounded bg-border/70" />
              <div className="h-4 w-1/2 animate-pulse rounded bg-border/60" />
              <div className="h-24 w-full animate-pulse rounded bg-border/50" />
            </div>
            <div className="h-48 animate-pulse rounded-xl bg-border/50" />
          </div>
        </div>
      </div>
    );
  }

  if (notFound) {
    return (
      <section className="mx-auto max-w-xl rounded-xl border border-border bg-surface p-8 text-center shadow-xs">
        <span className="inline-block rounded-full bg-badge-closed-bg px-3 py-1 text-xs font-semibold text-badge-closed-text">
          404 · Không tìm thấy
        </span>
        <h1 className="mt-3 text-xl font-bold text-ink">Workshop không tồn tại</h1>
        <p className="mt-2 text-sm text-muted">
          Workshop bạn tìm kiếm không tồn tại, chưa được công bố hoặc đường dẫn không hợp lệ.
        </p>
        <Link
          to="/"
          className="mt-5 inline-flex rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-navy-hover"
        >
          Quay lại danh sách Workshop
        </Link>
      </section>
    );
  }

  if (loadError || !workshop) {
    return (
      <section
        role="alert"
        className="mx-auto max-w-xl rounded-xl border border-badge-closed-text/30 bg-badge-closed-bg p-6 text-center"
      >
        <p className="text-sm font-semibold text-badge-closed-text">
          {loadError || 'Không thể tải thông tin workshop.'}
        </p>
        <div className="mt-4 flex justify-center gap-3">
          <button
            type="button"
            onClick={() => void loadWorkshop()}
            className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy-hover"
          >
            Thử lại
          </button>
          <Link
            to="/"
            className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-semibold text-ink hover:bg-bg"
          >
            Về danh sách
          </Link>
        </div>
      </section>
    );
  }

  const badge = getWorkshopBadge(workshop);
  const slotInfo = getWorkshopSlotText(workshop);
  const fillPercent =
    workshop.capacity > 0
      ? Math.min(100, Math.round((workshop.confirmed_count / workshop.capacity) * 100))
      : 0;

  const isClosed = workshop.event_status === 'cancelled' || !workshop.is_registration_available;
  const isAlreadyRegistered =
    registrationResult !== null || feedback?.type === 'already_registered';
  const isWaitlistMode = !isClosed && !isAlreadyRegistered && workshop.remaining_slots === 0;
  const isActionDisabled = isClosed || isAlreadyRegistered || submitting || !student;

  const primaryButtonLabel = submitting
    ? 'Đang xử lý…'
    : workshop.event_status === 'cancelled'
      ? 'Workshop đã hủy'
      : registrationResult?.status === 'confirmed'
        ? 'Đã đăng ký (Vé chính thức)'
        : registrationResult?.status === 'waitlisted'
          ? 'Đã vào danh sách chờ'
          : feedback?.type === 'already_registered'
            ? 'Đã có đăng ký đang hoạt động'
            : !workshop.is_registration_available
              ? 'Đã đóng đăng ký'
              : isWaitlistMode
                ? 'Đăng ký vào danh sách chờ'
                : 'Đăng ký tham gia';

  return (
    <section aria-labelledby="workshop-detail-heading" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm text-muted">
          <Link to="/" className="font-medium text-teal hover:underline">
            ← Danh sách Workshop
          </Link>
          <span aria-hidden="true">/</span>
          <span className="line-clamp-1 text-ink">Chi tiết #{workshop.id}</span>
        </nav>

        <div className="flex items-center gap-2">
          {USE_MOCK ? (
            <span className="rounded-full bg-badge-full-bg px-2.5 py-0.5 text-xs font-semibold text-badge-full-text">
              Dữ liệu mẫu (Mock)
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => void loadWorkshop({ background: true })}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-bg disabled:opacity-60 sm:text-sm"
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
      </div>

      <article className="overflow-hidden rounded-xl border border-border bg-surface shadow-xs">
        <div className="relative h-48 w-full overflow-hidden bg-gradient-to-br from-navy to-teal sm:h-64">
          {workshop.banner_url ? (
            <img
              src={workshop.banner_url}
              alt={`Banner ${workshop.title}`}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full flex-col justify-between p-6 text-white">
              <span className="inline-block w-fit rounded-md bg-white/15 px-3 py-1 text-xs font-semibold tracking-wide backdrop-blur-xs">
                {workshop.category}
              </span>
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-white/75">
                  Workshop Management System
                </p>
                <p className="mt-1 line-clamp-2 text-lg font-bold text-white/95 sm:text-xl">
                  {workshop.title}
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="grid gap-8 p-5 sm:p-7 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <div>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-bg px-2.5 py-1 text-xs font-medium text-muted">
                  {workshop.category}
                </span>
                <StatusBadge label={badge.label} tone={badge.tone} />
              </div>

              <h1 id="workshop-detail-heading" className="text-2xl font-bold leading-snug text-ink sm:text-3xl">
                {workshop.title}
              </h1>
            </div>

            <dl className="grid gap-4 rounded-xl border border-border bg-bg/60 p-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Thời gian diễn ra
                </dt>
                <dd className="mt-1 font-medium text-ink">
                  {formatTimeRange(workshop.start_at, workshop.end_at)}
                </dd>
              </div>

              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Hạn chót đăng ký
                </dt>
                <dd className="mt-1 font-medium text-ink">
                  {formatDateTime(workshop.registration_deadline)}
                </dd>
              </div>

              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Địa điểm
                </dt>
                <dd className="mt-1 font-medium text-ink">{workshop.location}</dd>
              </div>

              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Diễn giả
                </dt>
                <dd className="mt-1 font-medium text-ink">
                  {workshop.speaker || 'Đang cập nhật'}
                </dd>
              </div>

              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Điều kiện tham gia
                </dt>
                <dd className="mt-1 font-medium text-ink">
                  {formatEligibilityNotes(workshop.eligibility_notes)}
                </dd>
              </div>
            </dl>

            <div>
              <h2 className="mb-2 text-base font-bold text-ink">Nội dung chương trình</h2>
              <p className="whitespace-pre-line text-sm leading-relaxed text-ink/90">
                {workshop.description}
              </p>
            </div>
          </div>

          <aside className="space-y-4">
            <div className="rounded-xl border border-border bg-bg/50 p-5 space-y-4">
              <div>
                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold text-ink">
                    Đã xác nhận: {workshop.confirmed_count}/{workshop.capacity}
                  </span>
                  <span
                    className={`font-semibold ${
                      slotInfo.tone === 'open'
                        ? 'text-teal'
                        : slotInfo.tone === 'full'
                          ? 'text-badge-full-text'
                          : 'text-muted'
                    }`}
                  >
                    {slotInfo.text}
                  </span>
                </div>

                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-border/60">
                  <div
                    className={`h-full rounded-full transition-all ${
                      workshop.remaining_slots === 0 ? 'bg-badge-full-text' : 'bg-teal'
                    }`}
                    style={{ width: `${fillPercent}%` }}
                  />
                </div>

                <p className="mt-2 text-xs text-muted">
                  Danh sách chờ hiện tại: <strong className="text-ink">{workshop.waitlist_count}</strong> sinh viên
                </p>
              </div>

              {registrationResult ? (
                <div
                  role="status"
                  className={`rounded-lg border p-3.5 text-sm ${
                    registrationResult.status === 'confirmed'
                      ? 'border-badge-open-text/30 bg-badge-open-bg text-badge-open-text'
                      : 'border-badge-full-text/30 bg-badge-full-bg text-badge-full-text'
                  }`}
                >
                  {registrationResult.status === 'confirmed' ? (
                    <>
                      <p className="font-bold">Đăng ký thành công (Vé chính thức)</p>
                      {registrationResult.ticket ? (
                        <p className="mt-1 text-xs">
                          Mã vé: <span className="font-mono font-semibold">#{registrationResult.ticket.registration_id}</span>
                        </p>
                      ) : null}
                    </>
                  ) : (
                    <>
                      <p className="font-bold">Đã ghi nhận vào danh sách chờ FIFO</p>
                      <p className="mt-1 text-xs">
                        Bạn đang ở vị trí{' '}
                        <span className="font-bold">#{registrationResult.queue_position ?? '-'}</span>.
                        Hệ thống sẽ tự động chuyển suất nếu có người hủy trước giờ bắt đầu.
                      </p>
                    </>
                  )}
                  <Link
                    to="/my-workshops"
                    className="mt-2.5 inline-block text-xs font-semibold underline"
                  >
                    Xem trong Workshop của tôi →
                  </Link>
                </div>
              ) : null}

              {feedback ? (
                <div
                  role="alert"
                  className="rounded-lg border border-badge-closed-text/30 bg-badge-closed-bg p-3.5 text-xs text-badge-closed-text"
                >
                  <p className="font-semibold">{feedback.message}</p>
                  {feedback.type === 'auth' ? (
                    <Link to="/auth" className="mt-2 inline-block font-bold underline">
                      Đi tới trang Đăng nhập →
                    </Link>
                  ) : null}
                  {feedback.type === 'already_registered' ? (
                    <Link to="/my-workshops" className="mt-2 inline-block font-bold underline">
                      Xem trạng thái tại Workshop của tôi →
                    </Link>
                  ) : null}
                </div>
              ) : null}

              {!USE_MOCK && !student ? (
                <p role="status" className="text-sm text-muted">
                  {actor ? 'Chỉ tài khoản sinh viên được đăng ký workshop.' : (
                    <Link to="/auth">Đăng nhập bằng tài khoản sinh viên để đăng ký.</Link>
                  )}
                </p>
              ) : null}
              <button
                type="button"
                disabled={isActionDisabled}
                onClick={handlePrimaryClick}
                className={`w-full rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${
                  isClosed || isAlreadyRegistered
                    ? 'bg-muted'
                    : isWaitlistMode
                      ? 'bg-navy hover:bg-navy-hover'
                      : 'bg-teal hover:bg-teal-hover'
                }`}
              >
                {primaryButtonLabel}
              </button>

              <p className="text-xs leading-relaxed text-muted">
                Hệ thống tự động điều phối hàng chờ theo thứ tự FIFO (First-In, First-Out) khi có sinh viên hủy hợp lệ hoặc BTC tăng sức chứa.
              </p>
            </div>
          </aside>
        </div>
      </article>

      <Modal
        open={waitlistModalOpen}
        onClose={() => {
          if (!submitting) setWaitlistModalOpen(false);
        }}
        title={
          isClosed
            ? workshop.event_status === 'cancelled'
              ? 'Workshop đã bị hủy'
              : 'Cổng đăng ký đã đóng'
            : 'Xác nhận vào danh sách chờ (FIFO)'
        }
        footer={
          isClosed ? (
            <button
              type="button"
              onClick={() => setWaitlistModalOpen(false)}
              className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy-hover"
            >
              Đóng
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setWaitlistModalOpen(false)}
                className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-bg disabled:opacity-50"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleRegister(true)}
                className="rounded-lg bg-teal px-4 py-2 text-sm font-semibold text-white hover:bg-teal-hover disabled:opacity-50"
              >
                {submitting ? 'Đang gửi…' : 'Đồng ý vào hàng chờ'}
              </button>
            </>
          )
        }
      >
        {isClosed ? (
          <div
            role="alert"
            className="rounded-lg border border-badge-closed-text/30 bg-badge-closed-bg p-3.5 text-sm text-badge-closed-text"
          >
            {workshop.event_status === 'cancelled' ? (
              <p>
                Workshop <strong>{workshop.title}</strong> vừa bị Ban tổ chức hủy. Hệ thống đã ngừng
                tiếp nhận đăng ký và danh sách chờ.
              </p>
            ) : (
              <p>
                Cổng đăng ký của workshop <strong>{workshop.title}</strong> vừa đóng hoặc đã hết hạn
                đăng ký. Bạn không thể tiếp tục tham gia danh sách chờ.
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <p>
              Workshop <strong className="text-ink">{workshop.title}</strong> hiện đã đủ sức chứa
              chính thức (
              <strong>
                {workshop.confirmed_count}/{workshop.capacity}
              </strong>
              ).
            </p>
            <p className="text-muted">
              Hiện đang có <strong className="text-ink">{workshop.waitlist_count}</strong> sinh viên
              trong danh sách chờ. Nếu bạn đồng ý, hệ thống sẽ xếp bạn vào cuối hàng chờ theo thứ tự
              thời gian (FIFO) và <strong className="text-ink">tự động chuyển thành vé chính thức</strong>{' '}
              ngay khi có suất trống hợp lệ mà không cần xác nhận lại.
            </p>
          </div>
        )}
      </Modal>
    </section>
  );
}
