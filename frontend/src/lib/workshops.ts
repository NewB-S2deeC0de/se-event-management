import type {
  ApiListResponse,
  ApiSuccess,
  ListWorkshopsQuery,
  Workshop,
  WorkshopSummary,
} from '../types/api';
import { apiFetch, USE_MOCK, type QueryParams } from './api';
import { fetchMockWorkshopById, fetchMockWorkshops } from './mockWorkshops';

export type BadgeTone = 'open' | 'full' | 'closed';

export interface WorkshopBadge {
  label: string;
  tone: BadgeTone;
}

/** Fetches paginated workshops from the API or local mock fixtures when VITE_USE_MOCK=true. */
export async function listWorkshops(
  query: ListWorkshopsQuery = {},
  signal?: AbortSignal,
): Promise<ApiListResponse<WorkshopSummary>> {
  if (USE_MOCK) {
    return fetchMockWorkshops(query);
  }
  return apiFetch<ApiListResponse<WorkshopSummary>>('/workshops', {
    query: query as QueryParams,
    signal,
  });
}

/** Fetches a single workshop detail from the API or local mock fixtures when VITE_USE_MOCK=true. */
export async function getWorkshopById(
  id: string,
  signal?: AbortSignal,
): Promise<ApiSuccess<Workshop>> {
  if (USE_MOCK) {
    return fetchMockWorkshopById(id);
  }
  return apiFetch<ApiSuccess<Workshop>>(`/workshops/${encodeURIComponent(id)}`, {
    signal,
  });
}

/** Maps a WorkshopSummary's lifecycle and capacity state into the UI status badge. */
export function getWorkshopBadge(workshop: WorkshopSummary): WorkshopBadge {
  if (workshop.event_status === 'cancelled') {
    return { label: 'Đã hủy', tone: 'closed' };
  }
  if (!workshop.is_registration_available) {
    return { label: 'Đã đóng đăng ký', tone: 'closed' };
  }
  if (workshop.remaining_slots === 0) {
    return { label: 'Đủ sức chứa · Mở chờ', tone: 'full' };
  }
  return { label: 'Đang mở đăng ký', tone: 'open' };
}

export type SlotTextTone = 'open' | 'full' | 'muted';

export interface WorkshopSlotText {
  text: string;
  tone: SlotTextTone;
}

/** Formats slot/waitlist status text, avoiding misleading open counts when closed or cancelled. */
export function getWorkshopSlotText(workshop: WorkshopSummary): WorkshopSlotText {
  if (workshop.event_status === 'cancelled') {
    return { text: 'Đã hủy', tone: 'muted' };
  }
  if (!workshop.is_registration_available) {
    return { text: 'Ngừng tiếp nhận', tone: 'muted' };
  }
  if (workshop.remaining_slots > 0) {
    return { text: `Còn ${workshop.remaining_slots} suất`, tone: 'open' };
  }
  return { text: `Hàng chờ: ${workshop.waitlist_count}`, tone: 'full' };
}

const dateTimeFormatter = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const timeOnlyFormatter = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/** Formats an ISO 8601 UTC timestamp in the user's local timezone (vi-VN). */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : dateTimeFormatter.format(date);
}

/** Formats a workshop start–end interval compactly, omitting the second date if on the same local day. */
export function formatTimeRange(startIso: string, endIso: string): string {
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return `${startIso} – ${endIso}`;
  }

  const sameDay =
    start.getFullYear() === end.getFullYear() &&
    start.getMonth() === end.getMonth() &&
    start.getDate() === end.getDate();

  return sameDay
    ? `${dateTimeFormatter.format(start)} – ${timeOnlyFormatter.format(end)}`
    : `${dateTimeFormatter.format(start)} – ${dateTimeFormatter.format(end)}`;
}
