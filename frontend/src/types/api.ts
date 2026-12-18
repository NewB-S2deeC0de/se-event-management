export type UserRole = 'student' | 'organizer';

export interface UserProfile {
  id: string;
  email: string;
  display_name: string;
  role: UserRole;
}

export interface StudentSummary {
  id: string;
  display_name: string;
  email: string;
}

export type RegistrationStatus = 'open' | 'closed';
export type EventStatus = 'active' | 'cancelled';

export interface WorkshopSummary {
  id: string;
  title: string;
  location: string;
  category: string;
  banner_url: string | null;
  start_at: string;
  end_at: string;
  registration_deadline: string;
  capacity: number;
  confirmed_count: number;
  remaining_slots: number;
  waitlist_count: number;
  registration_status: RegistrationStatus;
  event_status: EventStatus;
  is_registration_available: boolean;
}

export interface Workshop extends WorkshopSummary {
  organizer_id: string;
  description: string;
  speaker: string | null;
  eligibility_notes: string | null;
  created_at: string;
  updated_at: string;
}

export type StudentRegistrationStatus = 'confirmed' | 'waitlisted' | 'cancelled';
export type CancellationReason = 'student_cancelled' | 'workshop_cancelled';

export interface RegistrationTicket {
  registration_id: string;
}

export interface Registration {
  id: string;
  workshop_id: string;
  status: StudentRegistrationStatus;
  registered_at: string;
  confirmed_at: string | null;
  cancelled_at: string | null;
  cancellation_reason: CancellationReason | null;
  queue_position: number | null;
  ticket: RegistrationTicket | null;
}

export interface MyRegistration extends Registration {
  workshop: WorkshopSummary;
}

export interface RosterRegistration extends Registration {
  student: StudentSummary;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
}

export interface ApiSuccess<T> {
  data: T;
}

export interface ApiListResponse<T> {
  data: T[];
  pagination: Pagination;
}

export type ApiErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'ELIGIBILITY_NOT_MET'
  | 'WORKSHOP_FULL'
  | 'IDEMPOTENCY_KEY_REUSED'
  | 'REGISTRATION_NOT_OPEN'
  | 'ELIGIBILITY_CHANGE_NOT_ALLOWED'
  | 'ALREADY_REGISTERED'
  | 'WORKSHOP_CANCELLED'
  | 'WORKSHOP_STARTED'
  | 'REGISTRATION_DEADLINE_PASSED'
  | 'REGISTRATION_CLOSED'
  | 'CAPACITY_BELOW_CONFIRMED'
  | 'CANCELLATION_NOT_ALLOWED'
  | 'PAYLOAD_TOO_LARGE'
  | 'FILE_TOO_LARGE'
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'INTERNAL_ERROR';

export interface ApiErrorDetail {
  field: string;
  message: string;
}

export interface ApiErrorBody {
  error: {
    code: ApiErrorCode | string;
    message: string;
    details?: ApiErrorDetail[];
  };
}

export interface ListWorkshopsQuery {
  q?: string;
  category?: string;
  registration_status?: RegistrationStatus;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

export const WORKSHOP_CATEGORIES = [
  'General',
  'Công nghệ thông tin',
  'Kỹ năng mềm',
  'Nghề nghiệp',
  'Học thuật',
  'Thiết kế',
] as const;
