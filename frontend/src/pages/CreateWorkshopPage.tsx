import { Link } from "react-router-dom";
import { verificationDetails } from "../lib/verificationDetails";
import { browserMutationJournal } from "../lib/mutationJournal";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useAuth } from "../auth/AuthProvider";
import {
  createSubmission,
  createWorkshopApi,
  localToUtc,
  validateCreate,
  type CreateErrors,
  type CreateWorkshopInput,
  type Submission,
} from "../lib/createWorkshop";
import { WORKSHOP_CATEGORIES } from "../types/api";
const fields = [
  ["title", "Tên workshop", "text"],
  ["location", "Địa điểm", "text"],
  ["category", "Chuyên mục", "text"],
  ["capacity", "Sức chứa", "number"],
  ["start_at", "Giờ bắt đầu", "datetime-local"],
  ["end_at", "Giờ kết thúc", "datetime-local"],
  ["registration_deadline", "Hạn đăng ký", "datetime-local"],
  ["speaker", "Diễn giả (tùy chọn)", "text"],
] as const;
export function CreateWorkshopPage() {
  const { state: auth } = useAuth();
  const latestAuth = useRef(auth);
  latestAuth.current = auth;
  const userId = auth.status === "ready" ? auth.profile.id : null;
  const workflow = useMemo(() => {
    if (!userId) return null;
    const port = () => {
      const current = latestAuth.current;
      if (
        current.status !== "ready" ||
        current.profile.id !== userId ||
        current.signal.aborted
      )
        throw new Error("Phiên đã thay đổi; cần kiểm tra kết quả yêu cầu cũ.");
      return createWorkshopApi(current.accessToken, current.signal);
    };
    return createSubmission(
      {
        create: (input) => port().create(input),
        banner: (id, file) => port().banner(id, file),
      },
      browserMutationJournal(userId),
    );
  }, [userId]);
  const [submission, setSubmission] = useState<Submission>(
    () => workflow?.snapshot() ?? { phase: "idle" },
  );
  const [errors, setErrors] = useState<CreateErrors>({});
  const [file, setFile] = useState<File | null>(null);
  const [reconcileError, setReconcileError] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  useEffect(() => {
    if (!workflow) return;
    setSubmission(workflow.snapshot());
    const changed = (event: StorageEvent) => {
      if (
        event.key === `wms:mutation:v1:${userId}:create-workshop` ||
        event.key === null
      )
        workflow.refresh(setSubmission);
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [workflow, userId]);
  if (auth.status !== "ready" || !workflow) return null;
  const pending = submission.phase === "pending";
  const created = !!submission.workshopId;
  const blocked =
    pending ||
    submission.phase === "uncertain" ||
    submission.phase === "created";
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!workflow || blocked) return;
    const form = new FormData(e.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "").trim();
    const input: CreateWorkshopInput = {
      title: value("title"),
      description: value("description"),
      location: value("location"),
      category: value("category"),
      capacity: Number(value("capacity")),
      speaker: value("speaker") || null,
      eligibility_notes: value("eligibility_notes") || null,
      start_at: localToUtc(value("start_at")),
      end_at: localToUtc(value("end_at")),
      registration_deadline: localToUtc(value("registration_deadline")),
    };
    const validation = created ? {} : validateCreate(input);
    if (
      file &&
      (!["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
        file.size > 5242880)
    )
      validation.file = "Chọn ảnh JPEG/PNG/WebP tối đa 5 MiB.";
    setErrors(validation);
    if (Object.keys(validation).length) return;
    await workflow.submit(input, file, (value) => {
      setSubmission(value);
      if (value.details) {
        const fields: CreateErrors = {};
        for (const detail of value.details) {
          const key = detail.field.replace(/^body\./, "") as keyof CreateErrors;
          if (
            [
              "title",
              "description",
              "location",
              "category",
              "capacity",
              "speaker",
              "eligibility_notes",
              "start_at",
              "end_at",
              "registration_deadline",
              "file",
            ].includes(key)
          )
            fields[key] = detail.message;
        }
        setErrors(fields);
      }
    }, submission.observation);
  }
  return (
    <section className="max-w-3xl">
      <p className="text-sm font-semibold text-teal">Ban tổ chức</p>
      <h1 className="mt-2 text-3xl font-bold text-navy">Tạo workshop mới</h1>
      <p className="my-4 text-sm text-muted">
        Ngày giờ theo múi giờ thiết bị:{" "}
        {Intl.DateTimeFormat().resolvedOptions().timeZone}. Hệ thống lưu giờ
        UTC.
      </p>
      {submission.message && (
        <div
          role={submission.phase === "created" ? "status" : "alert"}
          className="my-5 rounded-lg border border-border bg-surface p-4"
        >
          <p>{submission.message}</p>
          {submission.workshopId && (
            <p className="mt-2 break-all font-semibold">
              Mã workshop: {submission.workshopId}
            </p>
          )}
        </div>
      )}
      {submission.phase === "uncertain" && <aside className="my-4 rounded-lg border border-border p-4">
        <h2 className="font-bold">Kết quả cần được xác minh</h2>
        <p className="my-2">{submission.workshopId
          ? `Workshop ${submission.workshopId} đã được ghi nhận; kết quả banner chưa chắc chắn. Banner có thể đã được lưu. Không tải lại trước khi xác minh.`
          : 'Workshop có thể đã được lưu dù trình duyệt không nhận được kết quả. Không tạo lại để tránh trùng workshop.'}</p>
        <p>Nhờ người được ủy quyền xác minh bản ghi và thao tác còn đang chạy. Danh sách trống hoặc chờ lâu không chứng minh thao tác thất bại.</p>
        <button type="button" className="my-3 min-h-11 rounded-lg border border-border px-4" onClick={() => {
          void Promise.resolve().then(() => navigator.clipboard.writeText(verificationDetails(userId!, submission)))
            .then(() => setCopyStatus('Đã sao chép thông tin xác minh tối thiểu.'))
            .catch(() => setCopyStatus('Không thể sao chép; xem actor/intent/thời điểm trong mục xác minh.'));
        }}>Sao chép thông tin xác minh</button>
        {copyStatus && <p role="status">{copyStatus}</p>}
        <nav className="flex flex-wrap gap-4"><Link to="/">Xem workshop công khai</Link><Link to="/auth">Tài khoản</Link></nav>
      </aside>}
      {submission.phase === "banner-retry" && (
        <p role="status" className="mb-5">
          Workshop đã tạo. Bạn có thể chọn ảnh và chỉ thử tải banner lại; không
          tạo workshop lần nữa.
        </p>
      )}
      {submission.phase === "created" && (
        <button
          type="button"
          className="mb-5 min-h-11 rounded-lg border border-border px-4"
          onClick={() => {
            void workflow
              .startNew(setSubmission, submission.observation)
              .catch((e) => setReconcileError(e.message));
          }}
        >
          Tạo workshop khác bằng intent mới
        </button>
      )}
      {(submission.phase === "uncertain" ||
        submission.phase === "banner-retry") && (
        <details className="my-5 rounded-lg border border-border p-4">
          <summary className="cursor-pointer font-semibold">
            Xác minh intent với người được ủy quyền
          </summary>
          <p className="mt-3 text-sm">
            Không dùng reload hoặc timeout làm bằng chứng thất bại. Gửi actor
            ID, intent và thời điểm cho người phụ trách DB qua kênh được nhóm
            cho phép. Họ phải đối chiếu workshop của đúng owner và banner
            reference đã commit, xác nhận không tạo workshop, banner đã rollback
            hoặc thao tác đã hoàn tất. Không xóa object Storage còn được tham
            chiếu. Chỉ ghi nhận sau khi nhận xác nhận; không có API
            reconciliation tự động.
          </p>
          <p className="my-3 break-all text-xs">
            Actor: {userId}; intent:{" "}
            {submission.intent ??
              "Không đọc được marker — cần khôi phục bộ nhớ trước"}
            ; thời điểm: {submission.startedAt ?? "chưa đọc được"}
          </p>
          <form
            key={submission.observation}
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const values = new FormData(e.currentTarget);
              void workflow
                .reconcile(
                  {
                    outcome: String(values.get("outcome")) as
                      "not-created" | "banner-rejected" | "completed",
                    workshopId:
                      String(values.get("workshop_id") ?? "").trim() ||
                      undefined,
                    reference: String(values.get("reference") ?? ""),
                    confirmed: values.get("confirmed") === "on",
                  },
                  setSubmission,
                  submission.observation,
                )
                .then(() => setReconcileError(""))
                .catch((err) => setReconcileError(err.message));
            }}
          >
            <label className="block text-sm">
              Kết quả người phụ trách đã xác minh
              <select
                name="outcome"
                className="block min-h-11 w-full border border-border p-2"
              >
                {!submission.workshopId && (
                  <option value="not-created">
                    Xác nhận không tạo workshop
                  </option>
                )}
                <option value="banner-rejected">
                  Workshop đã tạo; xác nhận banner chưa commit / đã rollback
                </option>
                <option value="completed">Đã xác nhận thao tác hoàn tất</option>
              </select>
            </label>
            <label className="block text-sm">
              Workshop ID đã xác minh (nếu có)
              <input
                name="workshop_id"
                defaultValue={submission.workshopId}
                readOnly={!!submission.workshopId}
                className="block min-h-11 w-full border border-border px-2"
              />
            </label>
            <label className="block text-sm">
              Mã tham chiếu xác nhận (không lưu)
              <input
                name="reference"
                required
                className="block min-h-11 w-full border border-border px-2"
              />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input required type="checkbox" name="confirmed" />
              Tôi đã nhận xác nhận từ người được ủy quyền, không suy đoán từ lỗi
              mạng.
            </label>
            <button
              type="submit"
              className="min-h-11 rounded-lg border border-border px-4"
            >
              Ghi nhận xác minh thủ công
            </button>
          </form>
        </details>
      )}
      {reconcileError && (
        <p role="alert" className="my-3 text-badge-closed-text">
          {reconcileError}
        </p>
      )}
      <form
        onSubmit={submit}
        className="space-y-6 rounded-xl border border-border bg-surface p-5 sm:p-8"
      >
        <fieldset
          disabled={pending || created || submission.phase === "uncertain"}
          className="grid gap-5 sm:grid-cols-2"
        >
          <legend className="mb-4 text-lg font-bold">Thông tin workshop</legend>
          {fields.map(([name, label, type]) => (
            <label key={name} className="block text-sm font-semibold">
              {label}
              <input
                name={name}
                type={type}
                required={name !== "speaker"}
                min={type === "number" ? 1 : undefined}
                max={type === "number" ? 2147483647 : undefined}
                step={type === "number" ? 1 : undefined}
                list={name === "category" ? "categories" : undefined}
                aria-invalid={!!errors[name]}
                aria-describedby={errors[name] ? `${name}-error` : undefined}
                className="mt-2 block min-h-11 w-full rounded-lg border border-border px-3 font-normal focus:outline-teal"
              />
              {errors[name] && (
                <span
                  id={`${name}-error`}
                  className="mt-1 block text-badge-closed-text"
                >
                  {errors[name]}
                </span>
              )}
            </label>
          ))}
          <datalist id="categories">
            {WORKSHOP_CATEGORIES.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <label className="block text-sm font-semibold sm:col-span-2">
            Mô tả
            <textarea
              name="description"
              required
              rows={5}
              aria-invalid={!!errors.description}
              aria-describedby={
                errors.description ? "description-error" : undefined
              }
              className="mt-2 block w-full rounded-lg border border-border p-3 font-normal focus:outline-teal"
            />
            {errors.description && (
              <span id="description-error" className="text-badge-closed-text">
                {errors.description}
              </span>
            )}
          </label>
          <label className="block text-sm font-semibold sm:col-span-2">
            Điều kiện tham gia (tùy chọn)
            <input
              name="eligibility_notes"
              placeholder="ALL hoặc FACULTY=CNTT;STUDENT_PREFIX=24"
              aria-invalid={!!errors.eligibility_notes}
              aria-describedby="eligibility-help eligibility-error"
              className="mt-2 block min-h-11 w-full rounded-lg border border-border px-3 font-normal focus:outline-teal"
            />
            <span
              id="eligibility-help"
              className="mt-1 block text-xs font-normal text-muted"
            >
              Để trống nếu không giới hạn đối tượng.
            </span>
            {errors.eligibility_notes && (
              <span id="eligibility-error" className="text-badge-closed-text">
                {errors.eligibility_notes}
              </span>
            )}
          </label>
        </fieldset>
        <label className="block text-sm font-semibold">
          Banner (tùy chọn)
          <input
            type="file"
            name="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={blocked}
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="mt-2 block min-h-11 w-full py-2 font-normal"
          />
          <span className="block text-xs font-normal text-muted">
            JPEG, PNG hoặc WebP, tối đa 5 MiB.
          </span>
          {errors.file && (
            <span role="alert" className="text-badge-closed-text">
              {errors.file}
            </span>
          )}
        </label>
        <button
          disabled={blocked || (submission.phase === "banner-retry" && !file)}
          className="min-h-11 w-full rounded-lg bg-teal px-5 font-semibold text-white transition-colors hover:bg-teal-hover disabled:opacity-50 sm:w-auto"
        >
          {pending
            ? "Đang lưu…"
            : submission.phase === "banner-retry"
              ? "Thử tải banner lại"
              : submission.phase === "created"
                ? "Đã tạo workshop"
                : submission.phase === "uncertain"
                  ? "Cần xác minh kết quả"
                  : "Tạo workshop"}
        </button>
      </form>
    </section>
  );
}
