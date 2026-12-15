import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiFetch, buildUrl } from './api';
import { fetchMockWorkshops } from './mockWorkshops';
import { getWorkshopBadge, getWorkshopSlotText } from './workshops';
import type { WorkshopSummary } from '../types/api';

const baseWorkshop: WorkshopSummary = {
  id: '1',
  title: 'Workshop Test',
  location: 'Phòng A',
  category: 'General',
  banner_url: null,
  start_at: '2026-12-20T02:00:00Z',
  end_at: '2026-12-20T04:00:00Z',
  registration_deadline: '2026-12-19T17:00:00Z',
  capacity: 10,
  confirmed_count: 4,
  remaining_slots: 6,
  waitlist_count: 0,
  registration_status: 'open',
  event_status: 'active',
  is_registration_available: true,
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('buildUrl', () => {
  it('encodes defined query parameters and skips empty or undefined values', () => {
    const url = buildUrl('/workshops', {
      q: 'AI',
      category: '',
      page: 2,
      from: undefined,
    });
    expect(url).toContain('/workshops?');
    expect(url).toContain('q=AI');
    expect(url).toContain('page=2');
    expect(url).not.toContain('category=');
    expect(url).not.toContain('from=');
  });
});

describe('apiFetch', () => {
  it('attaches Idempotency-Key and parses error envelope into ApiError', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: 'WORKSHOP_FULL',
            message: 'Workshop đã đủ sức chứa.',
            details: [{ field: 'accept_waitlist', message: 'Cần xác nhận vào hàng chờ.' }],
          },
        }),
        { status: 409, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      apiFetch('/workshops/1/registrations', {
        method: 'POST',
        body: { accept_waitlist: false },
        idempotencyKey: '550e8400-e29b-41d4-a716-446655440000',
        skipAuth: true,
      }),
    ).rejects.toMatchObject({
      name: 'ApiError',
      status: 409,
      code: 'WORKSHOP_FULL',
      message: 'Workshop đã đủ sức chứa.',
    });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = init.headers as Headers;
    expect(headers.get('Idempotency-Key')).toBe('550e8400-e29b-41d4-a716-446655440000');
    expect(headers.get('Content-Type')).toBe('application/json');
  });

  it('handles non-JSON error responses safely', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('Bad Gateway', { status: 502 })),
    );

    try {
      await apiFetch('/workshops', { skipAuth: true });
      expect.unreachable('Expected ApiError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).status).toBe(502);
      expect((err as ApiError).code).toBe('INTERNAL_ERROR');
    }
  });

  it('returns undefined on 204 No Content without parsing JSON', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
    const result = await apiFetch<void>('/noop', { skipAuth: true });
    expect(result).toBeUndefined();
  });
});

describe('getWorkshopBadge', () => {
  it('returns closed tone for cancelled workshops', () => {
    expect(
      getWorkshopBadge({ ...baseWorkshop, event_status: 'cancelled', is_registration_available: false }),
    ).toEqual({ label: 'Đã hủy', tone: 'closed' });
  });

  it('returns closed tone when registration is unavailable', () => {
    expect(
      getWorkshopBadge({ ...baseWorkshop, is_registration_available: false }),
    ).toEqual({ label: 'Đã đóng đăng ký', tone: 'closed' });
  });

  it('returns full tone when available with 0 remaining slots', () => {
    expect(
      getWorkshopBadge({ ...baseWorkshop, confirmed_count: 10, remaining_slots: 0, waitlist_count: 3 }),
    ).toEqual({ label: 'Đủ sức chứa · Mở chờ', tone: 'full' });
  });

  it('returns open tone when slots remain', () => {
    expect(getWorkshopBadge(baseWorkshop)).toEqual({
      label: 'Đang mở đăng ký',
      tone: 'open',
    });
  });
});

describe('getWorkshopSlotText', () => {
  it('returns muted Đã hủy for cancelled workshops even if remaining_slots > 0', () => {
    expect(
      getWorkshopSlotText({ ...baseWorkshop, event_status: 'cancelled', is_registration_available: false }),
    ).toEqual({ text: 'Đã hủy', tone: 'muted' });
  });

  it('returns muted Ngừng tiếp nhận when registration is closed even if remaining_slots > 0', () => {
    expect(
      getWorkshopSlotText({ ...baseWorkshop, is_registration_available: false, remaining_slots: 6 }),
    ).toEqual({ text: 'Ngừng tiếp nhận', tone: 'muted' });
  });

  it('returns open remaining slot text when available with slots', () => {
    expect(getWorkshopSlotText(baseWorkshop)).toEqual({
      text: 'Còn 6 suất',
      tone: 'open',
    });
  });

  it('returns waitlist count when available with 0 slots remaining', () => {
    expect(
      getWorkshopSlotText({ ...baseWorkshop, confirmed_count: 10, remaining_slots: 0, waitlist_count: 4 }),
    ).toEqual({ text: 'Hàng chờ: 4', tone: 'full' });
  });
});

describe('fetchMockWorkshops', () => {
  it('paginates deterministically, preserves >MAX_SAFE_INTEGER string IDs, and returns [] out of range', async () => {
    const page1 = await fetchMockWorkshops({ page: 1, limit: 6 });
    const page2 = await fetchMockWorkshops({ page: 2, limit: 6 });
    const page99 = await fetchMockWorkshops({ page: 99, limit: 6 });

    expect(page1.data).toHaveLength(6);
    expect(page1.pagination).toEqual({ page: 1, limit: 6, total: 9 });
    expect(page2.data).toHaveLength(3);
    expect(page2.data.some((w) => w.id === '9007199254740993')).toBe(true);
    expect(page99.data).toEqual([]);
    expect(page99.pagination.total).toBe(9);
  });

  it('filters by effective registration_status and case-insensitive category', async () => {
    const openOnly = await fetchMockWorkshops({ registration_status: 'open' });
    expect(openOnly.data.every((w) => w.is_registration_available)).toBe(true);

    const closedOnly = await fetchMockWorkshops({ registration_status: 'closed' });
    expect(closedOnly.data.every((w) => !w.is_registration_available)).toBe(true);

    const tech = await fetchMockWorkshops({ category: 'công nghệ thông tin' });
    expect(tech.data.length).toBeGreaterThan(0);
    expect(tech.data.every((w) => w.category === 'Công nghệ thông tin')).toBe(true);
  });
});
