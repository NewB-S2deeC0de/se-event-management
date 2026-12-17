import { Link, Outlet } from "react-router-dom";
import type { UserRole } from "../types/api";
import { useAuth } from "./AuthProvider";
export function RoleGuard({ role }: { role: UserRole }) {
  const { state } = useAuth();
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
