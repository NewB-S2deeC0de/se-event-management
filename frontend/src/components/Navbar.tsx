import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';

const NAV_ITEMS = [
  { to: '/', label: 'Khám phá Workshop', end: true },
  { to: '/my-workshops', label: 'Workshop của tôi', end: false },
  { to: '/organizer/workshops', label: 'Khu vực BTC', end: false },
] as const;

export function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-teal text-white'
        : 'text-white/85 hover:bg-white/10 hover:text-white'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-navy text-white shadow-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5" onClick={() => setMenuOpen(false)}>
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

        <nav className="hidden items-center gap-1 md:flex" aria-label="Điều hướng chính">
          {NAV_ITEMS.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={linkClass}>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <Link
            to="/auth"
            className="rounded-lg border border-white/25 bg-white/10 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/20"
          >
            Đăng nhập
          </Link>
        </div>

        <button
          type="button"
          className="inline-flex items-center justify-center rounded-lg p-2 text-white/90 hover:bg-white/10 md:hidden"
          aria-expanded={menuOpen}
          aria-label="Mở menu điều hướng"
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
            {menuOpen ? (
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            ) : (
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            )}
          </svg>
        </button>
      </div>

      {menuOpen ? (
        <div className="border-t border-white/10 bg-navy-hover px-4 py-3 md:hidden">
          <nav className="flex flex-col gap-1" aria-label="Menu di động">
            {NAV_ITEMS.map((item) => (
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
            <Link
              to="/auth"
              onClick={() => setMenuOpen(false)}
              className="mt-2 rounded-lg border border-white/25 bg-white/10 px-3 py-2 text-center text-sm font-semibold text-white hover:bg-white/20"
            >
              Đăng nhập
            </Link>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
