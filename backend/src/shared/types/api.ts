export type WorkshopId = string;
export type RegistrationId = string;
export type UserId = string;
export type PaginationInput = { page: number; limit: number };
export type Pagination = PaginationInput & { total: number };
export type ApiResponse<T> = { data: T };
export type PaginatedResponse<T> = { data: T[]; pagination: Pagination };
export type ApiErrorResponse = {
  error: {
    code: string;
    message: string;
    details?: Array<{ field: string; message: string }>;
  };
};
export type Db = ReturnType<typeof import("../../config/db.js").createDatabase>;
