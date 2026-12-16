import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './api';
import {
  fetchMockWorkshopById,
  registerMockWorkshop,
  resetMockWorkshopState,
} from './mockWorkshops';
import { createIdempotencyKey, formatEligibilityNotes } from './registrations';

beforeEach(() => {
  resetMockWorkshopState();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('createIdempotencyKey', () => {
  it('generates valid UUID v4 strings', () => {
    const key = createIdempotencyKey();
    expect(key).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  });
});

describe('formatEligibilityNotes', () => {
  it('formats null, empty, and ALL as unrestricted', () => {
    expect(formatEligibilityNotes(null)).toBe('Không giới hạn đối tượng tham gia');
    expect(formatEligibilityNotes('   ')).toBe('Không giới hạn đối tượng tham gia');
    expect(formatEligibilityNotes('ALL')).toBe('Không giới hạn đối tượng tham gia');
  });

  it('formats FACULTY and STUDENT_PREFIX rules into readable Vietnamese labels', () => {
    expect(formatEligibilityNotes('FACULTY=CNTT;STUDENT_PREFIX=23')).toBe(
      'Khoa: CNTT · Tiền tố MSSV: 23',
    );
  });
});

describe('fetchMockWorkshopById', () => {
  it('returns workshop details including >MAX_SAFE_INTEGER string IDs', async () => {
    const res = await fetchMockWorkshopById('9007199254740993');
    expect(res.data.id).toBe('9007199254740993');
    expect(res.data.organizer_id).toBeTruthy();
    expect(res.data.description).toBeTruthy();
  });

  it('throws 404 ApiError for invalid, out-of-range, or missing workshop IDs', async () => {
    await expect(fetchMockWorkshopById('abc')).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    });
    await expect(fetchMockWorkshopById('0')).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    });
    await expect(fetchMockWorkshopById('9223372036854775808')).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    });
    await expect(fetchMockWorkshopById('999999')).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    });
  });
});

describe('registerMockWorkshop', () => {
  it('creates a confirmed registration with ticket when slots remain and updates counts', async () => {
    const key = createIdempotencyKey();
    const res = await registerMockWorkshop('102', {
      acceptWaitlist: false,
      idempotencyKey: key,
    });

    expect(res.data.status).toBe('confirmed');
    expect(res.data.ticket).toEqual({ registration_id: res.data.id });
    expect(res.data.queue_position).toBeNull();

    const updated = await fetchMockWorkshopById('102');
    expect(updated.data.confirmed_count).toBe(32);
    expect(updated.data.remaining_slots).toBe(13);

    // Same idempotencyKey + same payload returns existing registration without duplicate
    const replay = await registerMockWorkshop('102', {
      acceptWaitlist: false,
      idempotencyKey: key,
    });
    expect(replay.data.id).toBe(res.data.id);
  });

  it('throws 409 WORKSHOP_FULL when full and acceptWaitlist=false, then waitlists on new key with true', async () => {
    const firstKey = createIdempotencyKey();
    await expect(
      registerMockWorkshop('101', { acceptWaitlist: false, idempotencyKey: firstKey }),
    ).rejects.toMatchObject({
      status: 409,
      code: 'WORKSHOP_FULL',
    });

    const secondKey = createIdempotencyKey();
    const waitlisted = await registerMockWorkshop('101', {
      acceptWaitlist: true,
      idempotencyKey: secondKey,
    });

    expect(waitlisted.data.status).toBe('waitlisted');
    expect(waitlisted.data.ticket).toBeNull();
    expect(waitlisted.data.queue_position).toBe(9);

    const updated = await fetchMockWorkshopById('101');
    expect(updated.data.waitlist_count).toBe(9);
  });

  it('throws 409 WORKSHOP_CANCELLED or REGISTRATION_CLOSED for unavailable workshops', async () => {
    try {
      await registerMockWorkshop('108', {
        acceptWaitlist: false,
        idempotencyKey: createIdempotencyKey(),
      });
      expect.unreachable('Expected ApiError');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).status).toBe(409);
      expect((err as ApiError).code).toBe('WORKSHOP_CANCELLED');
    }

    await expect(
      registerMockWorkshop('105', {
        acceptWaitlist: false,
        idempotencyKey: createIdempotencyKey(),
      }),
    ).rejects.toMatchObject({
      status: 409,
      code: 'REGISTRATION_CLOSED',
    });
  });
});
