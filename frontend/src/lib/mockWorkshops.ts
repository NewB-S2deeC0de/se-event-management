import type {
  ApiListResponse,
  ApiSuccess,
  ListWorkshopsQuery,
  Registration,
  Workshop,
  WorkshopSummary,
} from '../types/api';
import { ApiError } from './api';

const DEFAULT_ORGANIZER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const MAX_BIGINT_ID = 9223372036854775807n;

interface MockWorkshopExtra {
  organizer_id: string;
  description: string;
  speaker: string | null;
  eligibility_notes: string | null;
  created_at: string;
  updated_at: string;
}

const MOCK_WORKSHOP_EXTRAS: Record<string, MockWorkshopExtra> = {
  '101': {
    organizer_id: DEFAULT_ORGANIZER_ID,
    description:
      'Workshop hướng dẫn sinh viên ứng dụng các công cụ AI tạo sinh vào việc tóm tắt tài liệu học thuật, lập dàn ý nghiên cứu và kiểm chứng trích dẫn khoa học một cách có trách nhiệm.',
    speaker: 'TS. Nguyễn Minh Khoa — Khoa Công nghệ Thông tin',
    eligibility_notes: 'FACULTY=CNTT;STUDENT_PREFIX=23',
    created_at: '2026-12-01T02:00:00Z',
    updated_at: '2026-12-10T04:00:00Z',
  },
  '102': {
    organizer_id: DEFAULT_ORGANIZER_ID,
    description:
      'Thực hành thiết kế REST API chuẩn hóa, xử lý giao dịch đồng thời (concurrency control) với khóa bi quan FOR UPDATE trên PostgreSQL và cơ chế Idempotency-Key chống gửi trùng.',
    speaker: 'ThS. Trần Hoàng Nam — Kiến trúc sư Hệ thống',
    eligibility_notes: 'ALL',
    created_at: '2026-12-02T03:00:00Z',
    updated_at: '2026-12-11T05:30:00Z',
  },
  '103': {
    organizer_id: DEFAULT_ORGANIZER_ID,
    description:
      'Rèn luyện kỹ năng trình bày mạch lạc, thiết kế slide trực quan và xử lý câu hỏi phản biện từ hội đồng khi bảo vệ đồ án môn học và khóa luận tốt nghiệp.',
    speaker: 'Cô Lê Thảo Vy — Trung tâm Kỹ năng Sinh viên',
    eligibility_notes: null,
    created_at: '2026-12-03T01:00:00Z',
    updated_at: '2026-12-09T08:00:00Z',
  },
  '104': {
    organizer_id: DEFAULT_ORGANIZER_ID,
    description:
      'Hướng dẫn viết CV kỹ thuật súc tích theo chuẩn nhà tuyển dụng và thực hành phỏng vấn thử (mock interview) các câu hỏi cấu trúc dữ liệu, hệ thống và tình huống.',
    speaker: 'Anh Phạm Quốc Bảo — Senior Engineering Manager',
    eligibility_notes: 'STUDENT_PREFIX=23',
    created_at: '2026-12-04T04:00:00Z',
    updated_at: '2026-12-12T06:00:00Z',
  },
  '105': {
    organizer_id: DEFAULT_ORGANIZER_ID,
    description:
      'Xây dựng wireframe, luồng người dùng và hệ thống design tokens nhất quán trên Figma để phối hợp mượt mà giữa Designer và Frontend Developer.',
    speaker: 'Chị Đặng Thu Hà — Product Designer',
    eligibility_notes: null,
    created_at: '2026-12-05T02:30:00Z',
    updated_at: '2026-12-12T09:00:00Z',
  },
  '106': {
    organizer_id: DEFAULT_ORGANIZER_ID,
    description:
      'Chuẩn hóa cấu trúc bài báo khoa học, phương pháp trích dẫn tài liệu theo chuẩn IEEE và tránh các lỗi đạo văn phổ biến trong báo cáo nghiên cứu sinh viên.',
    speaker: 'PGS.TS. Võ Thành Đạt',
    eligibility_notes: null,
    created_at: '2026-12-06T03:00:00Z',
    updated_at: '2026-12-11T07:00:00Z',
  },
  '107': {
    organizer_id: DEFAULT_ORGANIZER_ID,
    description:
      'Giới thiệu lộ trình nghề nghiệp mảng Data Engineering, Cloud Computing và các kỹ năng nền tảng cần chuẩn bị ngay từ năm nhất, năm hai.',
    speaker: null,
    eligibility_notes: null,
    created_at: '2026-12-07T02:00:00Z',
    updated_at: '2026-12-12T03:00:00Z',
  },
  '108': {
    organizer_id: DEFAULT_ORGANIZER_ID,
    description:
      'Workshop chuyên sâu về kiến trúc Microservices, phân tách service boundary và kiểm thử tải cao. Sự kiện tạm hủy do thay đổi lịch công tác của diễn giả.',
    speaker: 'Anh Nguyễn Hữu Tín',
    eligibility_notes: 'FACULTY=CNTT',
    created_at: '2026-12-08T01:00:00Z',
    updated_at: '2026-12-13T04:00:00Z',
  },
  '9007199254740993': {
    organizer_id: DEFAULT_ORGANIZER_ID,
    description:
      'Áp dụng mô hình Agile/Scrum, phân chia công việc theo Issue/PR và quản lý thời gian hiệu quả cho các nhóm đồ án môn Nhập môn Công nghệ Phần mềm.',
    speaker: 'ThS. Huỳnh Gia Huy',
    eligibility_notes: null,
    created_at: '2026-12-09T02:00:00Z',
    updated_at: '2026-12-13T08:00:00Z',
  },
};

const MOCK_WORKSHOPS: readonly WorkshopSummary[] = [
  {
    id: '101',
    title: 'Kỹ năng ứng dụng AI trong Học tập & Nghiên cứu',
    location: 'Hội trường I, Cơ sở Linh Trung',
    category: 'Công nghệ thông tin',
    banner_url: null,
    start_at: '2026-12-20T02:00:00Z',
    end_at: '2026-12-20T04:30:00Z',
    registration_deadline: '2026-12-19T16:59:00Z',
    capacity: 60,
    confirmed_count: 60,
    remaining_slots: 0,
    waitlist_count: 8,
    registration_status: 'open',
    event_status: 'active',
    is_registration_available: true,
  },
  {
    id: '102',
    title: 'Thiết kế REST API & Xử lý Đồng thời với PostgreSQL',
    location: 'Phòng E402, Tòa E',
    category: 'Công nghệ thông tin',
    banner_url: null,
    start_at: '2026-12-21T07:00:00Z',
    end_at: '2026-12-21T09:30:00Z',
    registration_deadline: '2026-12-20T16:59:00Z',
    capacity: 45,
    confirmed_count: 31,
    remaining_slots: 14,
    waitlist_count: 0,
    registration_status: 'open',
    event_status: 'active',
    is_registration_available: true,
  },
  {
    id: '103',
    title: 'Kỹ năng Thuyết trình & Bảo vệ Đồ án Tự tin',
    location: 'Phòng B104, Tòa B',
    category: 'Kỹ năng mềm',
    banner_url: null,
    start_at: '2026-12-22T01:30:00Z',
    end_at: '2026-12-22T04:00:00Z',
    registration_deadline: '2026-12-21T12:00:00Z',
    capacity: 40,
    confirmed_count: 25,
    remaining_slots: 15,
    waitlist_count: 0,
    registration_status: 'open',
    event_status: 'active',
    is_registration_available: true,
  },
  {
    id: '104',
    title: 'Review CV & Phỏng vấn Kỹ thuật cho Sinh viên năm 3',
    location: 'Hội trường C, Tòa Điều hành',
    category: 'Nghề nghiệp',
    banner_url: null,
    start_at: '2026-12-23T06:30:00Z',
    end_at: '2026-12-23T09:00:00Z',
    registration_deadline: '2026-12-22T16:59:00Z',
    capacity: 80,
    confirmed_count: 80,
    remaining_slots: 0,
    waitlist_count: 12,
    registration_status: 'open',
    event_status: 'active',
    is_registration_available: true,
  },
  {
    id: '105',
    title: 'UI/UX Wireframing & Design System Thực chiến với Figma',
    location: 'Phòng Lab C201',
    category: 'Thiết kế',
    banner_url: null,
    start_at: '2026-12-24T02:00:00Z',
    end_at: '2026-12-24T05:00:00Z',
    registration_deadline: '2026-12-22T10:00:00Z',
    capacity: 35,
    confirmed_count: 29,
    remaining_slots: 6,
    waitlist_count: 0,
    registration_status: 'closed',
    event_status: 'active',
    is_registration_available: false,
  },
  {
    id: '106',
    title: 'Phương pháp Viết Báo cáo Khoa học & Trích dẫn Chuẩn IEEE',
    location: 'Thư viện Trung tâm, Tầng 3',
    category: 'Học thuật',
    banner_url: null,
    start_at: '2026-12-26T02:00:00Z',
    end_at: '2026-12-26T04:00:00Z',
    registration_deadline: '2026-12-25T16:59:00Z',
    capacity: 50,
    confirmed_count: 18,
    remaining_slots: 32,
    waitlist_count: 0,
    registration_status: 'open',
    event_status: 'active',
    is_registration_available: true,
  },
  {
    id: '107',
    title: 'Định hướng Nghề nghiệp Data & Cloud cho Tân sinh viên',
    location: 'Hội trường A',
    category: 'General',
    banner_url: null,
    start_at: '2026-12-27T07:00:00Z',
    end_at: '2026-12-27T09:00:00Z',
    registration_deadline: '2026-12-25T12:00:00Z',
    capacity: 120,
    confirmed_count: 105,
    remaining_slots: 15,
    waitlist_count: 0,
    registration_status: 'open',
    event_status: 'active',
    is_registration_available: false,
  },
  {
    id: '108',
    title: 'Kiến trúc Microservices & Kiểm thử Tải Cao (Đã hủy)',
    location: 'Phòng E301, Tòa E',
    category: 'Công nghệ thông tin',
    banner_url: null,
    start_at: '2026-12-28T02:00:00Z',
    end_at: '2026-12-28T04:30:00Z',
    registration_deadline: '2026-12-27T16:59:00Z',
    capacity: 50,
    confirmed_count: 0,
    remaining_slots: 50,
    waitlist_count: 0,
    registration_status: 'closed',
    event_status: 'cancelled',
    is_registration_available: false,
  },
  {
    id: '9007199254740993',
    title: 'Quản lý Thời gian & Làm việc Nhóm Hiệu quả trong Dự án Phần mềm',
    location: 'Phòng F102, Cơ sở 2',
    category: 'Kỹ năng mềm',
    banner_url: null,
    start_at: '2026-12-29T01:30:00Z',
    end_at: '2026-12-29T04:00:00Z',
    registration_deadline: '2026-12-28T16:59:00Z',
    capacity: 40,
    confirmed_count: 12,
    remaining_slots: 28,
    waitlist_count: 0,
    registration_status: 'open',
    event_status: 'active',
    is_registration_available: true,
  },
];

/**
 * Simulates GET /api/v1/workshops locally according to docs/API_CONTRACT.md §5
 * (including lossless BigInt ID tie-break sorting and effective registration_status filtering).
 */
export async function fetchMockWorkshops(
  query: ListWorkshopsQuery = {},
): Promise<ApiListResponse<WorkshopSummary>> {
  const page = query.page && query.page >= 1 ? Math.floor(query.page) : 1;
  const limit = query.limit && query.limit >= 1 && query.limit <= 100 ? Math.floor(query.limit) : 20;

  const qLower = query.q?.trim().toLowerCase();
  const categoryLower = query.category?.trim().toLowerCase();
  const fromMs = query.from ? Date.parse(query.from) : undefined;
  const toMs = query.to ? Date.parse(query.to) : undefined;

  const filtered = MOCK_WORKSHOPS.filter((w) => {
    if (qLower && !w.title.toLowerCase().includes(qLower)) {
      return false;
    }
    if (categoryLower && w.category.toLowerCase() !== categoryLower) {
      return false;
    }
    if (query.registration_status === 'open' && !w.is_registration_available) {
      return false;
    }
    if (query.registration_status === 'closed' && w.is_registration_available) {
      return false;
    }
    const startMs = Date.parse(w.start_at);
    if (fromMs !== undefined && !Number.isNaN(fromMs) && startMs < fromMs) {
      return false;
    }
    if (toMs !== undefined && !Number.isNaN(toMs) && startMs >= toMs) {
      return false;
    }
    return true;
  }).sort((a, b) => {
    const timeDiff = Date.parse(a.start_at) - Date.parse(b.start_at);
    if (timeDiff !== 0) return timeDiff;
    const idA = BigInt(a.id);
    const idB = BigInt(b.id);
    return idA < idB ? -1 : idA > idB ? 1 : 0;
  });

  const offset = (page - 1) * limit;
  const items = filtered.slice(offset, offset + limit).map((w) => ({
    ...w,
    ...mockRuntimeState.get(w.id),
  }));

  return {
    data: items,
    pagination: {
      page,
      limit,
      total: filtered.length,
    },
  };
}

const mockRuntimeState = new Map<
  string,
  Pick<WorkshopSummary, 'confirmed_count' | 'remaining_slots' | 'waitlist_count'>
>();
const mockRegistrationsByWorkshop = new Map<string, Registration>();
const mockIdempotencyCache = new Map<string, { acceptWaitlist: boolean; registration: Registration }>();
let nextMockRegistrationId = 5001;

function isValidBigIntId(id: string): boolean {
  if (!/^[1-9]\d{0,18}$/.test(id)) return false;
  return BigInt(id) <= MAX_BIGINT_ID;
}

function buildMockWorkshop(summary: WorkshopSummary): Workshop {
  const counts = mockRuntimeState.get(summary.id);
  const extra = MOCK_WORKSHOP_EXTRAS[summary.id] ?? {
    organizer_id: DEFAULT_ORGANIZER_ID,
    description: 'Thông tin chi tiết workshop đang được cập nhật.',
    speaker: null,
    eligibility_notes: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  };

  return {
    ...summary,
    ...counts,
    ...extra,
  };
}

/**
 * Simulates GET /api/v1/workshops/{id} locally according to docs/API_CONTRACT.md §5.
 */
export async function fetchMockWorkshopById(id: string): Promise<ApiSuccess<Workshop>> {
  if (!isValidBigIntId(id)) {
    throw new ApiError(404, 'NOT_FOUND', 'Không tìm thấy workshop.');
  }
  const found = MOCK_WORKSHOPS.find((w) => w.id === id);
  if (!found) {
    throw new ApiError(404, 'NOT_FOUND', 'Không tìm thấy workshop.');
  }
  return { data: buildMockWorkshop(found) };
}

/**
 * Simulates POST /api/v1/workshops/{id}/registrations locally according to docs/API_CONTRACT.md §6.
 */
export async function registerMockWorkshop(
  workshopId: string,
  options: { acceptWaitlist: boolean; idempotencyKey: string },
): Promise<ApiSuccess<Registration>> {
  const { acceptWaitlist, idempotencyKey } = options;

  if (!isValidBigIntId(workshopId)) {
    throw new ApiError(404, 'NOT_FOUND', 'Không tìm thấy workshop.');
  }
  const base = MOCK_WORKSHOPS.find((w) => w.id === workshopId);
  if (!base) {
    throw new ApiError(404, 'NOT_FOUND', 'Không tìm thấy workshop.');
  }

  const cacheKey = `${workshopId}:${idempotencyKey}`;
  const cached = mockIdempotencyCache.get(cacheKey);
  if (cached) {
    if (cached.acceptWaitlist !== acceptWaitlist) {
      throw new ApiError(
        409,
        'IDEMPOTENCY_KEY_REUSED',
        'Idempotency-Key đã được sử dụng với tham số khác.',
      );
    }
    return { data: cached.registration };
  }

  const current = buildMockWorkshop(base);
  if (current.event_status === 'cancelled') {
    throw new ApiError(409, 'WORKSHOP_CANCELLED', 'Workshop đã bị hủy.');
  }
  if (!current.is_registration_available) {
    throw new ApiError(409, 'REGISTRATION_CLOSED', 'Cổng đăng ký hiện đã đóng.');
  }
  if (mockRegistrationsByWorkshop.has(workshopId)) {
    throw new ApiError(409, 'ALREADY_REGISTERED', 'Bạn đã có đăng ký đang hoạt động cho workshop này.');
  }

  const nowIso = new Date().toISOString();
  const registrationId = String(nextMockRegistrationId++);

  if (current.remaining_slots > 0) {
    const registration: Registration = {
      id: registrationId,
      workshop_id: workshopId,
      status: 'confirmed',
      registered_at: nowIso,
      confirmed_at: nowIso,
      cancelled_at: null,
      cancellation_reason: null,
      queue_position: null,
      ticket: { registration_id: registrationId },
    };
    mockRuntimeState.set(workshopId, {
      confirmed_count: current.confirmed_count + 1,
      remaining_slots: current.remaining_slots - 1,
      waitlist_count: current.waitlist_count,
    });
    mockRegistrationsByWorkshop.set(workshopId, registration);
    mockIdempotencyCache.set(cacheKey, { acceptWaitlist, registration });
    return { data: registration };
  }

  if (!acceptWaitlist) {
    throw new ApiError(
      409,
      'WORKSHOP_FULL',
      'Workshop đã đủ sức chứa. Xác nhận vào danh sách chờ để tiếp tục.',
    );
  }

  const nextWaitlistCount = current.waitlist_count + 1;
  const registration: Registration = {
    id: registrationId,
    workshop_id: workshopId,
    status: 'waitlisted',
    registered_at: nowIso,
    confirmed_at: null,
    cancelled_at: null,
    cancellation_reason: null,
    queue_position: nextWaitlistCount,
    ticket: null,
  };
  mockRuntimeState.set(workshopId, {
    confirmed_count: current.confirmed_count,
    remaining_slots: 0,
    waitlist_count: nextWaitlistCount,
  });
  mockRegistrationsByWorkshop.set(workshopId, registration);
  mockIdempotencyCache.set(cacheKey, { acceptWaitlist, registration });
  return { data: registration };
}

/** Resets in-memory mock registration state (intended for unit tests). */
export function resetMockWorkshopState(): void {
  mockRuntimeState.clear();
  mockRegistrationsByWorkshop.clear();
  mockIdempotencyCache.clear();
  nextMockRegistrationId = 5001;
}
