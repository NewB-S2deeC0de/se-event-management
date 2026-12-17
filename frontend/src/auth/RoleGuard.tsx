import { Link, Outlet } from "react-router-dom";
import type { UserRole } from "../types/api";
import { useAuth } from "./AuthProvider";
export function RoleGuard({ role }: { role: UserRole }) {
  const { state, logout, canLogout } = useAuth();
  if (state.status === "loading")
    return (
      <p role="status" className="p-8">
        Đang xác minh phiên đăng nhập…
      </p>
    );
  if (state.status === "guest")
    return (
      <div className="p-8">
        <h1 className="text-xl font-bold">Vui lòng đăng nhập</h1>
        <Link to="/auth" className="inline-block py-3 text-teal underline">
          Đăng nhập tài khoản
        </Link>
      </div>
    );
  if (
    state.status === "disabled" ||
    state.status === "signing-out" ||
    state.status === "logout-failed"
  )
    return (
      <div className="p-8">
        <h1 className="text-xl font-bold">Phiên chưa khả dụng</h1>
        <p role={state.status === "logout-failed" ? "alert" : "status"}>
          {state.status === "signing-out" ? "Đang đăng xuất…" : state.message}
        </p>
        {canLogout && (
          <button
            disabled={state.status === "signing-out"}
            className="my-3 min-h-11 rounded-lg border border-border px-4"
            onClick={() => {
              void logout().catch(() => {});
            }}
          >
            Thử đăng xuất lại
          </button>
        )}
        <Link to="/auth" className="block py-3 text-teal underline">
          Quay lại tài khoản
        </Link>
      </div>
    );
  if (state.status === "error")
    return (
      <div role="alert" className="p-8">
        <h1 className="text-xl font-bold">Chưa thể truy cập</h1>
        <p>{state.message}</p>
        <Link to="/auth" className="inline-block py-3 text-teal underline">
          Quay lại tài khoản
        </Link>
      </div>
    );
  if (state.profile.role !== role)
    return (
      <div role="alert" className="p-8">
        <h1 className="text-xl font-bold">Bạn không có quyền truy cập</h1>
        <Link to="/" className="inline-block py-3 text-teal underline">
          Khám phá workshop
        </Link>
      </div>
    );
  // Account change unmounts every protected subtree, including pending form state.
  return <Outlet key={state.profile.id} />;
}
