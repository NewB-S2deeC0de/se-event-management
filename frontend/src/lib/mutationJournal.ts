export type MutationMarker = {
  version: 1;
  revision?: number;
  intent: string;
  phase:
    | "pending-create"
    | "created"
    | "pending-banner"
    | "banner-retry"
    | "uncertain"
    | "complete";
  workshopId?: string;
  startedAt: string;
};
export interface MutationJournal {
  read(): MutationMarker | null;
  write(value: MutationMarker): void;
  clear(intent: string): void;
  exclusive<T>(work: () => Promise<T>): Promise<T>;
}
const phases = [
  "pending-create",
  "created",
  "pending-banner",
  "banner-retry",
  "uncertain",
  "complete",
];
export function validWorkshopId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[1-9]\d*$/.test(value) &&
    value.length <= 19 &&
    BigInt(value) <= 9223372036854775807n
  );
}
export function parseMarker(raw: string | null): MutationMarker | null {
  if (raw === null) return null;
  const value = JSON.parse(raw) as MutationMarker;
  if (
    !value ||
    value.version !== 1 ||
    (value.revision !== undefined && (!Number.isSafeInteger(value.revision) || value.revision < 1)) ||
    typeof value.intent !== "string" ||
    !phases.includes(value.phase) ||
    typeof value.startedAt !== "string" ||
    Number.isNaN(Date.parse(value.startedAt)) ||
    (value.workshopId !== undefined && !validWorkshopId(value.workshopId)) ||
    Object.keys(value).some(
      (k) =>
        !["version", "revision", "intent", "phase", "workshopId", "startedAt"].includes(k),
    )
  )
    throw new Error("Trạng thái lưu chưa xác minh; không gửi yêu cầu mới.");
  if (
    ["created", "pending-banner", "banner-retry", "complete"].includes(
      value.phase,
    ) &&
    !value.workshopId
  )
    throw new Error("Thiếu ID trong marker; cần xác minh trạng thái.");
  return value;
}
export function browserMutationJournal(actor: string): MutationJournal {
  const key = `wms:mutation:v1:${actor}:create-workshop`;
  return {
    read() {
      return parseMarker(localStorage.getItem(key));
    },
    write(value) {
      try {
        const raw = JSON.stringify(value);
        localStorage.setItem(key, raw);
        if (localStorage.getItem(key) !== raw) throw new Error();
      } catch {
        throw new Error(
          "Không thể lưu marker intent; không gửi mutation. Cho phép bộ nhớ rồi xác minh trạng thái trước khi thử lại.",
        );
      }
    },
    clear(intent) {
      const current = this.read();
      if (current?.intent !== intent)
        throw new Error("Intent đã thay đổi; cần xác minh lại.");
      localStorage.removeItem(key);
      if (localStorage.getItem(key) !== null)
        throw new Error("Không thể xóa marker đã xác minh.");
    },
    async exclusive(work) {
      if (typeof navigator === "undefined" || !navigator.locks)
        throw new Error(
          "Trình duyệt không hỗ trợ Web Locks; không thể gửi mutation an toàn.",
        );
      return navigator.locks.request(
        key,
        { mode: "exclusive", ifAvailable: true },
        async (lock) => {
          if (!lock) throw new Error("Một tab khác đang xử lý intent này.");
          return work();
        },
      );
    },
  };
}
// In-memory journal for isolated workflow tests/injected ports only; production UI always uses browserMutationJournal.
export function memoryMutationJournal(): MutationJournal {
  let marker: MutationMarker | null = null;
  let busy = false;
  return {
    read: () => marker,
    write: (value) => {
      marker = { ...value };
    },
    clear(intent) {
      if (marker?.intent !== intent) throw Error("Intent changed");
      marker = null;
    },
    async exclusive(work) {
      if (busy) throw Error("Intent busy");
      busy = true;
      try {
        return await work();
      } finally {
        busy = false;
      }
    },
  };
}
