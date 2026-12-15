import type { ApiListResponse, ListWorkshopsQuery, WorkshopSummary } from '../types/api';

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
  const items = filtered.slice(offset, offset + limit);

  return {
    data: items,
    pagination: {
      page,
      limit,
      total: filtered.length,
    },
  };
}
