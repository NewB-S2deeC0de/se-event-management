import { ApiError } from "../../middleware/errorHandler.js";
// Frozen for Issue #3; never infer business codes from generic constraint failures.
const entries = [
  [409, "WORKSHOP_FULL"],
  [409, "WORKSHOP_STARTED"],
  [409, "WORKSHOP_CANCELLED"],
  [409, "ALREADY_REGISTERED"],
  [403, "ELIGIBILITY_NOT_MET"],
  [409, "IDEMPOTENCY_KEY_REUSED"],
  [409, "REGISTRATION_NOT_OPEN"],
  [409, "ELIGIBILITY_CHANGE_NOT_ALLOWED"],
  [409, "REGISTRATION_DEADLINE_PASSED"],
  [409, "REGISTRATION_CLOSED"],
  [409, "CAPACITY_BELOW_CONFIRMED"],
  [409, "CANCELLATION_NOT_ALLOWED"],
  [403, "FORBIDDEN"],
  [404, "NOT_FOUND"],
  [400, "VALIDATION_ERROR"],
] as const;
export const databaseErrors = Object.fromEntries(
  entries.map(([status, code], i) => [`W${1001 + i}`, { status, code }]),
) as Record<string, { status: number; code: string }>;
export function mapDatabaseError(error: unknown): ApiError {
  const code =
    error && typeof error === "object" && "code" in error
      ? String(error.code)
      : "";
  const mapped = Object.hasOwn(databaseErrors, code)
    ? databaseErrors[code]
    : undefined;
  return mapped
    ? new ApiError(mapped.status, mapped.code, "Không thể thực hiện yêu cầu.")
    : new ApiError(500, "INTERNAL_ERROR", "Lỗi máy chủ.");
}
// Only these allowlisted SQL exceptions prove the single-call mutation rolled back.
export function isConfirmedRollback(error: unknown): boolean {
  return (
    !!error &&
    typeof error === "object" &&
    "code" in error &&
    Object.hasOwn(databaseErrors, String(error.code))
  );
}
