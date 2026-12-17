import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
function authMessage(error: unknown) {
  const code =
    error && typeof error === "object" && "code" in error
      ? String(error.code)
      : "";
  if (code === "email_not_confirmed")
    return "Vui lòng xác nhận email trước khi đăng nhập.";
  if (["invalid_credentials", "user_not_found"].includes(code))
    return "Email hoặc mật khẩu không đúng.";
  if (["over_request_rate_limit", "over_email_send_rate_limit"].includes(code))
    return "Bạn thao tác quá nhanh. Vui lòng thử lại sau.";
  if (code === "otp_expired")
    return "Liên kết xác nhận đã hết hạn. Vui lòng yêu cầu email xác nhận mới.";
  return error instanceof Error
    ? error.message
    : "Không thể kết nối dịch vụ xác thực.";
}
export function AuthPage() {
  const { state, signIn, signUp, logout, canLogout } = useAuth();
  const busy = useRef(false);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(() => {
    if (typeof window === "undefined") return "";
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const code =
      params.get("error_code") ??
      new URLSearchParams(window.location.search).get("error_code");
    return code === "otp_expired"
      ? "Liên kết xác nhận đã hết hạn. Vui lòng yêu cầu email xác nhận mới."
      : code === "access_denied"
        ? "Không thể xác nhận email từ liên kết này. Vui lòng thử lại với liên kết mới."
        : "";
  });
  useEffect(() => {
    if (["disabled", "signing-out", "logout-failed"].includes(state.status)) {
      setMessage("");
      setError("");
    }
  }, [state.status]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email")).trim();
    const password = String(data.get("password"));
    const name = String(data.get("display_name") ?? "").trim();
    if (
      mode === "register" &&
      ([...name].length < 1 || [...name].length > 100)
    ) {
      setError("Tên hiển thị cần 1–100 ký tự.");
      return;
    }
    busy.current = true;
    setPending(true);
    setError("");
    setMessage("");
    try {
      if (mode === "register") {
        const confirmation = await signUp(email, password, name);
        setMessage(
          confirmation
            ? "Đã tiếp nhận yêu cầu. Hãy kiểm tra email xác nhận rồi đăng nhập."
            : "Đã tạo phiên đăng nhập. Đang kiểm tra hồ sơ.",
        );
      } else {
        const ready = await signIn(email, password);
        setMessage(
          ready
            ? "Đã đăng nhập và xác minh hồ sơ."
            : "Phiên provider đã được thiết lập; quyền truy cập ứng dụng chưa sẵn sàng.",
        );
      }
      form.reset();
    } catch (e) {
      setError(authMessage(e));
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  return (
    <section className="mx-auto max-w-lg py-6 sm:py-12">
      <p className="mb-2 text-sm font-semibold text-teal">
        Tài khoản Workshop Portal
      </p>
      <h1 className="text-3xl font-bold text-navy">
        {state.status === "ready"
          ? "Tài khoản của bạn"
          : mode === "login"
            ? "Đăng nhập"
            : "Đăng ký sinh viên"}
      </h1>
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-lg bg-badge-closed-bg p-4 text-badge-closed-text"
        >
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="mt-4 rounded-lg bg-badge-open-bg p-4">
          {message}
        </p>
      )}
      {["disabled", "signing-out", "logout-failed"].includes(state.status) && (
        <div className="mt-5 space-y-4 rounded-lg border border-border p-4">
          <p>
            {state.status === "signing-out"
              ? "Đang dọn phiên đăng nhập…"
              : state.status === "disabled" || state.status === "logout-failed"
                ? state.message
                : ""}
          </p>
          {canLogout && (
            <button
              disabled={state.status === "signing-out"}
              className="min-h-11 rounded-lg bg-navy px-4 text-white"
              onClick={() => {
                void logout().catch(() => {});
              }}
            >
              Thử đăng xuất lại
            </button>
          )}
        </div>
      )}
      {state.status === "ready" ? (
        <div className="mt-6 space-y-4 rounded-xl border border-border bg-surface p-6">
          <p className="font-semibold">{state.profile.display_name}</p>
          <p className="break-all">{state.profile.email}</p>
          <p>
            {state.profile.role === "organizer" ? "Ban tổ chức" : "Sinh viên"}
          </p>
          {state.profile.role === "organizer" && (
            <Link
              to="/organizer/workshops/new"
              className="inline-block py-3 text-teal underline"
            >
              Tạo workshop mới
            </Link>
          )}
          <button
            disabled={pending}
            className="block min-h-11 rounded-lg bg-navy px-5 text-white disabled:opacity-50"
            onClick={async () => {
              setPending(true);
              try {
                await logout();
                setMessage("Đã đăng xuất trên thiết bị này.");
              } catch (e) {
                void e;
              } finally {
                setPending(false);
              }
            }}
          >
            Đăng xuất
          </button>
        </div>
      ) : ["guest", "error", "loading"].includes(state.status) ? (
        <>
          {state.status === "error" && canLogout && (
            <button
              type="button"
              className="my-3 min-h-11 rounded-lg border border-border px-4"
              onClick={() => {
                void logout().catch(() => {});
              }}
            >
              Đăng xuất phiên provider
            </button>
          )}
          {state.status === "error" && (
            <p role="alert" className="mt-4">
              {state.message}
            </p>
          )}
          <div className="my-6 flex gap-2" aria-label="Chọn thao tác tài khoản">
            {(["login", "register"] as const).map((v) => (
              <button
                type="button"
                key={v}
                aria-pressed={mode === v}
                onClick={() => {
                  setMode(v);
                  setError("");
                  setMessage("");
                }}
                className={`min-h-11 rounded-lg px-4 font-semibold ${mode === v ? "bg-navy text-white" : "border border-border"}`}
              >
                {v === "login" ? "Đăng nhập" : "Đăng ký"}
              </button>
            ))}
          </div>
          <form
            onSubmit={submit}
            className="space-y-5 rounded-xl border border-border bg-surface p-6 shadow-xs"
          >
            {mode === "register" && (
              <label className="block text-sm font-semibold">
                Tên hiển thị
                <input
                  required
                  name="display_name"
                  autoComplete="name"
                  className="mt-2 block min-h-11 w-full rounded-lg border border-border px-3"
                />
              </label>
            )}
            <label className="block text-sm font-semibold">
              Email
              <input
                required
                type="email"
                name="email"
                autoComplete="email"
                className="mt-2 block min-h-11 w-full rounded-lg border border-border px-3"
              />
            </label>
            <label className="block text-sm font-semibold">
              Mật khẩu
              <input
                required
                type="password"
                name="password"
                minLength={mode === "register" ? 6 : 1}
                autoComplete={
                  mode === "register" ? "new-password" : "current-password"
                }
                className="mt-2 block min-h-11 w-full rounded-lg border border-border px-3"
              />
            </label>
            {mode === "register" && (
              <p className="text-sm text-muted">
                Đăng ký công khai chỉ tạo tài khoản sinh viên. Quyền ban tổ chức
                do quản trị viên cấp.
              </p>
            )}
            <button
              disabled={pending || state.status === "loading"}
              className="min-h-11 w-full rounded-lg bg-teal px-4 font-semibold text-white transition-colors hover:bg-teal-hover disabled:opacity-50"
            >
              {pending
                ? "Đang xử lý…"
                : mode === "login"
                  ? "Đăng nhập"
                  : "Tạo tài khoản sinh viên"}
            </button>
          </form>
        </>
      ) : null}
    </section>
  );
}
