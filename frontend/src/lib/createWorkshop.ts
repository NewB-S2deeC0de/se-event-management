import {
  memoryMutationJournal,
  validWorkshopId,
  type MutationJournal,
  type MutationMarker,
} from "./mutationJournal";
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
  /** Opaque observation bound to the rendered action, never an authorization token. */
  observation?: string;
  phase: "idle" | "pending" | "created" | "banner-retry" | "uncertain";
  workshopId?: string;
  intent?: string;
  startedAt?: string;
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
function restored(marker: MutationMarker | null): Submission {
  if (!marker) return { phase: "idle" };
  if (marker.phase === "complete")
    return {
      phase: "created",
      intent: marker.intent,
      startedAt: marker.startedAt,
      workshopId: marker.workshopId,
      message:
        "Workshop đã hoàn tất; chọn intent mới nếu muốn tạo workshop khác.",
    };
  if (marker.phase === "created" || marker.phase === "banner-retry")
    return {
      phase: "banner-retry",
      intent: marker.intent,
      startedAt: marker.startedAt,
      workshopId: marker.workshopId,
      message:
        "Workshop đã tạo. Chỉ tải lại banner khi thất bại đã được xác định.",
    };
  return {
    phase: "uncertain",
    intent: marker.intent,
    startedAt: marker.startedAt,
    workshopId: marker.workshopId,
    message:
      "Có intent chưa xác minh từ phiên/tab trước. Không gửi lại; cần người được ủy quyền xác minh kết quả.",
  };
}
export type Reconciliation = {
  outcome: "not-created" | "banner-rejected" | "completed";
  workshopId?: string;
  reference: string;
  confirmed: boolean;
};
export function createSubmission(
  port: Port,
  journal: MutationJournal = memoryMutationJournal(),
) {
  let state: Submission;
  let observed: MutationMarker | null = null;
  try {
    observed = journal.read();
    state = restored(observed);
  } catch {
    state = {
      phase: "uncertain",
      message:
        "Không đọc được bộ nhớ intent; không gửi mutation. Hãy khôi phục bộ nhớ và xác minh với người phụ trách.",
    };
  }
  state = { ...state, observation: JSON.stringify(observed) };
  const persist = (marker: MutationMarker) => {
    const current = journal.read();
    const next = {
      ...marker,
      revision: (current?.intent === marker.intent ? current.revision ?? 0 : 0) + 1,
    };
    journal.write(next);
    observed = next;
  };
  const publish = (
    value: Submission,
    onChange: (value: Submission) => void,
  ) => {
    state = { ...value, observation: JSON.stringify(observed) };
    onChange(state);
  };
  return {
    snapshot: () => state,
    refresh(onChange: (s: Submission) => void) {
      if (state.phase !== "pending") {
        try {
          observed = journal.read();
          publish(restored(observed), onChange);
        } catch {
          publish(
            {
              phase: "uncertain",
              message: "Không đọc được marker; không thể gửi mutation.",
            },
            onChange,
          );
        }
      }
    },
    async submit(
      input: CreateWorkshopInput,
      file: File | null,
      onChange: (s: Submission) => void,
      expected = state.observation,
    ) {
      if (["pending", "uncertain", "created"].includes(state.phase)) return;
      try {
        await journal.exclusive(async () => {
          // Re-read under the browser-wide actor lock, not only at component mount.
          const previous = journal.read();
          const current = restored(previous);
          if (expected !== JSON.stringify(previous)) {
            observed = previous;
            publish(current, onChange);
            return;
          }
          if (current.phase === "uncertain" || current.phase === "created") {
            publish(current, onChange);
            return;
          }
          if (previous?.workshopId && !file) {
            publish(
              {
                ...current,
                message:
                  "Chọn banner để thử tải lại; không tạo workshop lần nữa.",
              },
              onChange,
            );
            return;
          }
          const marker: MutationMarker = previous ?? {
            version: 1,
            intent: crypto.randomUUID(),
            phase: "pending-create",
            startedAt: new Date().toISOString(),
          };
          let id = marker.workshopId;
          publish(
            {
              phase: "pending",
              intent: marker.intent,
              startedAt: marker.startedAt,
              workshopId: id,
            },
            onChange,
          );
          try {
            if (!id) {
              persist({ ...marker, phase: "pending-create" });
              id = await port.create(input);
              if (!validWorkshopId(id))
                throw new Error("Unknown create output.");
              publish(
                {
                  phase: "pending",
                  intent: marker.intent,
                  startedAt: marker.startedAt,
                  workshopId: id,
                },
                onChange,
              );
              // Persist successful create BEFORE any optional banner attempt.
              persist({ ...marker, phase: "created", workshopId: id });
            }
            if (file) {
              persist({
                ...marker,
                phase: "pending-banner",
                workshopId: id,
              });
              await port.banner(id, file);
            }
            persist({ ...marker, phase: "complete", workshopId: id });
            publish(
              {
                phase: "created",
                intent: marker.intent,
                startedAt: marker.startedAt,
                workshopId: id,
                message: "Workshop đã được tạo.",
              },
              onChange,
            );
          } catch (error) {
            if (definiteFailure(error)) {
              if (id)
                persist({
                  ...marker,
                  phase: "banner-retry",
                  workshopId: id,
                });
              else {
                journal.clear(marker.intent);
                observed = null;
              }
            } else
              persist({ ...marker, phase: "uncertain", workshopId: id });
            publish(
              {
                intent: marker.intent,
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
                  : "Chưa xác định kết quả lưu. Không gửi lại; hãy nhờ người được ủy quyền kiểm tra trước khi tiếp tục.",
              },
              onChange,
            );
          }
        });
      } catch (error) {
        publish(
          {
            phase: "uncertain",
            workshopId: state.workshopId,
            message:
              error instanceof Error
                ? error.message
                : "Không thể khóa/lưu intent; mutation bị chặn.",
          },
          onChange,
        );
      }
    },
    async startNew(onChange: (s: Submission) => void, expected = state.observation) {
      await journal.exclusive(async () => {
        const marker = journal.read();
        if (expected !== JSON.stringify(marker)) {
          observed = marker;
          publish(restored(marker), onChange);
          throw new Error("Intent đã thay đổi; hãy kiểm tra rồi thao tác lại.");
        }
        if (marker?.phase !== "complete")
          throw new Error("Intent chưa hoàn tất; cần reconciliation.");
        journal.clear(marker.intent);
        observed = null;
        publish({ phase: "idle" }, onChange);
      });
    },
    async reconcile(
      proof: Reconciliation,
      onChange: (s: Submission) => void,
      expected = state.observation,
    ) {
      if (!proof.confirmed || !proof.reference.trim())
        throw new Error(
          "Cần xác nhận từ người được ủy quyền và mã tham chiếu xác minh.",
        );
      await journal.exclusive(async () => {
        const marker = journal.read();
        if (JSON.stringify(marker) !== expected || marker?.phase === "complete") {
          observed = marker;
          publish(restored(marker), onChange);
          throw new Error("Intent đã thay đổi; cần xác minh lại.");
        }
        if (!marker) throw new Error("Không có marker để đối chiếu.");
        if (proof.outcome === "not-created") {
          if (marker.workshopId)
            throw new Error(
              "Đã biết workshop ID; không thể reset thành create mới.",
            );
          journal.clear(marker.intent);
          observed = null;
          publish(
            {
              phase: "idle",
              message:
                "Đã ghi nhận xác minh không tạo workshop. Bạn có thể chủ động gửi intent mới.",
            },
            onChange,
          );
          return;
        }
        const id = marker.workshopId ?? proof.workshopId;
        if (
          !validWorkshopId(id) ||
          (marker.workshopId &&
            proof.workshopId &&
            marker.workshopId !== proof.workshopId)
        )
          throw new Error("Workshop ID xác minh không khớp.");
        const next: MutationMarker = {
          ...marker,
          workshopId: id,
          phase: proof.outcome === "completed" ? "complete" : "banner-retry",
        };
        persist(next);
        publish(restored(next), onChange);
      });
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
