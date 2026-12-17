import type { ApiSuccess, Registration } from '../types/api';
import { apiFetch, USE_MOCK } from './api';
import { registerMockWorkshop } from './mockWorkshops';

export interface RegisterWorkshopOptions {
  acceptWaitlist?: boolean;
  idempotencyKey: string;
  signal?: AbortSignal;
}

/** Generates a UUID v4 Idempotency-Key required by POST /api/v1/workshops/{id}/registrations. */
export function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Fallback UUID v4 generator for environments without crypto.randomUUID
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Registers the current student for a workshop (confirmed when slots remain, or waitlisted when
 * acceptWaitlist=true and the workshop is full).
 */
export async function registerForWorkshop(
  workshopId: string,
  options: RegisterWorkshopOptions,
): Promise<ApiSuccess<Registration>> {
  const { acceptWaitlist = false, idempotencyKey, signal } = options;

  if (USE_MOCK) {
    return registerMockWorkshop(workshopId, { acceptWaitlist, idempotencyKey });
  }

  return apiFetch<ApiSuccess<Registration>>(
    `/workshops/${encodeURIComponent(workshopId)}/registrations`,
    {
      method: 'POST',
      idempotencyKey,
      body: { accept_waitlist: acceptWaitlist },
      signal,
    },
  );
}

/** Formats eligibility_notes rules (ALL, FACULTY=..., STUDENT_PREFIX=...) into readable Vietnamese text. */
export function formatEligibilityNotes(notes: string | null): string {
  const trimmed = notes?.trim();
  if (!trimmed || trimmed.toUpperCase() === 'ALL') {
    return 'Không giới hạn đối tượng tham gia';
  }

  const parts = trimmed
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean);

  const labels = parts.map((part) => {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) return part;
    const key = part.slice(0, eqIdx).trim();
    const value = part.slice(eqIdx + 1).trim();
    if (key === 'FACULTY') return `Khoa: ${value}`;
    if (key === 'STUDENT_PREFIX') return `Tiền tố MSSV: ${value}`;
    return part;
  });

  return labels.join(' · ');
}
