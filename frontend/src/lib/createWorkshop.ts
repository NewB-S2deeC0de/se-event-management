import { apiFetch, ApiError } from "./api";
import type { ApiErrorDetail, ApiSuccess, Workshop } from "../types/api";
export type CreateWorkshopInput = {
  title: string;
  description: string;
  location: string;
  category: string;
  capacity: number;
  start_at: string;
  end_at: string;
  registration_deadline: string;
  speaker?: string | null;
  eligibility_notes?: string | null;
};
export type CreateErrors = Partial<
  Record<keyof CreateWorkshopInput | "file", string>
>;
export function validateCreate(
  input: CreateWorkshopInput,
  now = Date.now(),
): CreateErrors {
  const errors: CreateErrors = {};
  for (const [key, max] of [
    ["title", 200],
    ["description", 10000],
    ["location", 200],
    ["category", 100],
  ] as const) {
    const n = [...input[key].trim()].length;
    if (n < 1 || n > max) errors[key] = `Yêu cầu 1–${max} ký tự.`;
  }
  if (
    input.speaker !== null &&
    input.speaker !== undefined &&
    ([...input.speaker.trim()].length < 1 ||
      [...input.speaker.trim()].length > 200)
  )
    errors.speaker = "Diễn giả cần 1–200 ký tự hoặc để trống.";
  const eligibility = input.eligibility_notes?.trim() ?? "";
  const seen = new Set<string>();
  if (
    [...eligibility].length > 1000 ||
    (eligibility !== "" &&
      eligibility !== "ALL" &&
      !eligibility.split(";").every((rule) => {
        const i = rule.indexOf("=");
        const key = rule.slice(0, i);
        if (
          i < 0 ||
          !["FACULTY", "STUDENT_PREFIX"].includes(key) ||
          !rule.slice(i + 1).trim() ||
          seen.has(key)
        )
          return false;
        seen.add(key);
        return true;
      }))
  )
    errors.eligibility_notes =
      "Dùng ALL hoặc FACULTY=…;STUDENT_PREFIX=… (mỗi khóa một lần).";
  if (
    !Number.isInteger(input.capacity) ||
    input.capacity < 1 ||
    input.capacity > 2147483647
  )
    errors.capacity = "Sức chứa cần là số nguyên từ 1 đến 2147483647.";
  const start = Date.parse(input.start_at),
    end = Date.parse(input.end_at),
    deadline = Date.parse(input.registration_deadline);
  if (!Number.isFinite(start) || start <= now)
    errors.start_at = "Giờ bắt đầu phải ở tương lai.";
  if (!Number.isFinite(end) || end <= start)
    errors.end_at = "Giờ kết thúc phải sau giờ bắt đầu.";
  if (!Number.isFinite(deadline) || deadline <= now || deadline > start)
    errors.registration_deadline =
      "Hạn đăng ký phải ở tương lai và không sau giờ bắt đầu.";
  return errors;
}
export function localToUtc(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "" : date.toISOString();
}
export type Submission = {
  phase: "idle" | "pending" | "created" | "banner-retry" | "uncertain";
  workshopId?: string;
  message?: string;
  details?: ApiErrorDetail[];
};
type Port = {
  create: (input: CreateWorkshopInput) => Promise<string>;
  banner: (id: string, file: File) => Promise<void>;
};
const definiteFailure = (e: unknown) =>
  e instanceof ApiError &&
  [400, 401, 403, 404, 409, 413, 415].includes(e.status);
export function createSubmission(port: Port) {
  let state: Submission = { phase: "idle" };
  return {
    snapshot: () => state,
    async submit(
      input: CreateWorkshopInput,
      file: File | null,
      onChange: (s: Submission) => void,
    ) {
      if (
        state.phase === "pending" ||
        state.phase === "uncertain" ||
        state.phase === "created"
      )
        return;
      const existingId = state.workshopId;
      state = { phase: "pending", workshopId: existingId };
      onChange(state);
      let id = existingId;
      try {
        if (!id) id = await port.create(input);
        if (file) await port.banner(id, file);
        state = {
          phase: "created",
          workshopId: id,
          message: "Workshop đã được tạo.",
        };
      } catch (error) {
        state = {
          phase: definiteFailure(error)
            ? id
              ? "banner-retry"
              : "idle"
            : "uncertain",
          workshopId: id,
          details: error instanceof ApiError ? error.details : undefined,
          message: definiteFailure(error)
            ? error instanceof Error
              ? error.message
              : "Yêu cầu thất bại."
            : "Chưa xác định kết quả lưu. Không gửi lại; hãy nhờ ban tổ chức kiểm tra trạng thái trước khi tiếp tục.",
        };
      }
      onChange(state);
    },
  };
}
export function createWorkshopApi(token: string, signal: AbortSignal): Port {
  const options = { headers: { Authorization: `Bearer ${token}` }, signal };
  return {
    async create(input) {
      const { data } = await apiFetch<ApiSuccess<Workshop>>("/workshops", {
        ...options,
        method: "POST",
        body: input,
      });
      if (
        !data ||
        typeof data.id !== "string" ||
        !/^[1-9]\d*$/.test(data.id) ||
        data.id.length > 19 ||
        BigInt(data.id) > 9223372036854775807n
      )
        throw new Error("Unknown create outcome.");
      return data.id;
    },
    async banner(id, file) {
      const form = new FormData();
      form.append("file", file);
      const { data } = await apiFetch<
        ApiSuccess<{ workshop_id: string; banner_url: string }>
      >(`/workshops/${id}/banner`, { ...options, method: "POST", body: form });
      if (
        !data ||
        data.workshop_id !== id ||
        typeof data.banner_url !== "string"
      )
        throw new Error("Unknown banner outcome.");
    },
  };
}
