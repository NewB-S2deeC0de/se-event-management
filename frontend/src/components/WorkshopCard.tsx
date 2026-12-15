import { Link } from 'react-router-dom';
import { formatDateTime, formatTimeRange, getWorkshopBadge, getWorkshopSlotText, type SlotTextTone } from '../lib/workshops';
import type { WorkshopSummary } from '../types/api';
import { StatusBadge } from './StatusBadge';

const SLOT_TONE_CLASSES: Record<SlotTextTone, string> = {
  open: 'text-teal',
  full: 'text-badge-full-text',
  muted: 'text-muted',
};

export interface WorkshopCardProps {
  workshop: WorkshopSummary;
}

export function WorkshopCard({ workshop }: WorkshopCardProps) {
  const badge = getWorkshopBadge(workshop);
  const slotStatus = getWorkshopSlotText(workshop);
  const fillPercent =
    workshop.capacity > 0
      ? Math.min(100, Math.round((workshop.confirmed_count / workshop.capacity) * 100))
      : 0;

  return (
    <article className="flex h-full flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-xs transition-shadow hover:shadow-md">
      <div className="relative h-36 w-full overflow-hidden bg-gradient-to-br from-navy to-teal">
        {workshop.banner_url ? (
          <img
            src={workshop.banner_url}
            alt={`Banner ${workshop.title}`}
            className="h-full w-full object-cover"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full flex-col justify-between p-4 text-white">
            <span className="inline-block w-fit rounded-md bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide backdrop-blur-xs">
              {workshop.category}
            </span>
            <p className="text-xs font-medium text-white/80">WMS · Workshop</p>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-md bg-bg px-2 py-0.5 text-xs font-medium text-muted">
            {workshop.category}
          </span>
          <StatusBadge label={badge.label} tone={badge.tone} />
        </div>

        <h2 className="mb-3 line-clamp-2 text-base font-bold leading-snug text-ink">
          <Link to={`/workshops/${workshop.id}`} className="hover:text-teal transition-colors">
            {workshop.title}
          </Link>
        </h2>

        <dl className="mb-4 space-y-1.5 text-xs text-muted">
          <div className="flex items-start gap-2">
            <dt className="sr-only">Thời gian</dt>
            <svg className="mt-0.5 h-4 w-4 shrink-0 text-teal" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            <dd className="text-ink">{formatTimeRange(workshop.start_at, workshop.end_at)}</dd>
          </div>

          <div className="flex items-start gap-2">
            <dt className="sr-only">Địa điểm</dt>
            <svg className="mt-0.5 h-4 w-4 shrink-0 text-teal" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            <dd className="line-clamp-1">{workshop.location}</dd>
          </div>

          <div className="flex items-start gap-2">
            <dt className="sr-only">Hạn đăng ký</dt>
            <svg className="mt-0.5 h-4 w-4 shrink-0 text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <dd>Hạn ĐK: {formatDateTime(workshop.registration_deadline)}</dd>
          </div>
        </dl>

        <div className="mt-auto space-y-3 border-t border-border pt-3">
          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-medium text-ink">
                Đã đăng ký: {workshop.confirmed_count}/{workshop.capacity}
              </span>
              <span className={`font-semibold ${SLOT_TONE_CLASSES[slotStatus.tone]}`}>
                {slotStatus.text}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-bg">
              <div
                className={`h-full rounded-full transition-all ${
                  slotStatus.tone === 'muted'
                    ? 'bg-muted/40'
                    : workshop.remaining_slots === 0
                      ? 'bg-badge-full-text'
                      : 'bg-teal'
                }`}
                style={{ width: `${fillPercent}%` }}
              />
            </div>
          </div>

          <Link
            to={`/workshops/${workshop.id}`}
            className="block w-full rounded-lg bg-navy px-3.5 py-2 text-center text-sm font-semibold text-white transition-colors hover:bg-navy-hover"
          >
            Xem chi tiết
          </Link>
        </div>
      </div>
    </article>
  );
}
