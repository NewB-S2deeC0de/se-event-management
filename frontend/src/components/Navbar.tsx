import { DEV_PREVIEW_ROLE } from "../dev/preview";
import { useAuth } from "../auth/AuthProvider";
import { useState } from "react";
import { Link, NavLink } from "react-router-dom";

const NAV_ITEMS = [
  { to: "/", label: "Khám phá Workshop", end: true },
  { to: "/my-workshops", label: "Workshop của tôi", end: false },
  { to: "/organizer/workshops", label: "Khu vực BTC", end: false },
] as const;

export function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { state, logout, canLogout } = useAuth();
  const items = NAV_ITEMS.filter(
    (item) =>
      item.to === "/" ||
      (state.status === "ready" &&
        (item.to === "/my-workshops"
          ? state.profile.role === "student"
          : state.profile.role === "organizer")),
  );
  const account = (
    <div className="flex flex-wrap items-center gap-2">
      {state.status === "ready" ? (
        <>
          <Link to="/auth" className="max-w-48 truncate px-3 py-3 text-sm">
            {state.profile.display_name}
          </Link>
        </>
      ) : (
        <Link
          to="/auth"
          className="inline-block min-h-11 rounded-lg border border-white/25 px-3.5 py-3 text-sm font-semibold"
        >
          {state.status === "loading"
            ? "Đang xác minh…"
            : "Tài khoản / Đăng nhập"}
        </Link>
      )}
      {canLogout && (
        <button
          disabled={state.status === "signing-out"}
          className="min-h-11 rounded-lg border border-white/25 px-3 text-sm"
          onClick={() => {
            void logout().catch(() => {});
          }}
        >
          {state.status === "signing-out"
            ? "Đang đăng xuất…"
            : state.status === "logout-failed"
              ? "Thử đăng xuất lại"
              : "Đăng xuất"}
        </button>
      )}
    </div>
  );

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
      isActive
        ? "bg-teal text-white"
        : "text-white/85 hover:bg-white/10 hover:text-white"
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-navy text-white shadow-sm">
      {DEV_PREVIEW_ROLE && <div className="bg-teal px-4 py-2 text-center text-sm">
        Dữ liệu mẫu / DEV preview ({DEV_PREVIEW_ROLE}) — <Link className="underline" to={DEV_PREVIEW_ROLE === 'student' ? '/dev-preview/my-workshops' : '/dev-preview/organizer/workshops'}>Mở scaffold preview</Link>
      </div>}
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
        <Link
          to="/"
          className="flex items-center gap-2.5"
          onClick={() => setMenuOpen(false)}
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal text-sm font-bold tracking-tight text-white">
            WMS
          </span>
          <div className="leading-tight">
            <span className="block text-sm font-bold tracking-wide sm:text-base">
              Workshop Portal
            </span>
            <span className="hidden text-[11px] text-white/70 sm:block">
              Đăng ký &amp; Hàng chờ FIFO
            </span>
          </div>
        </Link>

        <nav
          className="hidden items-center gap-1 md:flex"
          aria-label="Điều hướng chính"
        >
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={linkClass}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">{account}</div>

        <button
          type="button"
          className="inline-flex items-center justify-center rounded-lg p-2 text-white/90 hover:bg-white/10 md:hidden"
          aria-expanded={menuOpen}
          aria-label="Mở menu điều hướng"
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          <svg
            className="h-6 w-6"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            aria-hidden="true"
          >
            {menuOpen ? (
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            ) : (
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 6h16M4 12h16M4 18h16"
              />
            )}
          </svg>
        </button>
      </div>

      {state.status === "logout-failed" && (
        <p role="alert" className="px-4 pb-3 text-sm">
          {state.status === "logout-failed" ? state.message : ""}
        </p>
      )}
      {menuOpen ? (
        <div className="border-t border-white/10 bg-navy-hover px-4 py-3 md:hidden">
          <nav className="flex flex-col gap-1" aria-label="Menu di động">
            {items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={linkClass}
                onClick={() => setMenuOpen(false)}
              >
                {item.label}
              </NavLink>
            ))}
            {account}
          </nav>
        </div>
      ) : null}
    </header>
  );
}
