import { NavLink } from 'react-router-dom';

const ORGANIZER_LINKS = [
  { to: '/organizer/workshops', label: 'Workshop phụ trách', end: true },
  { to: '/organizer/workshops/new', label: 'Tạo Workshop mới', end: true },
  { to: '/', label: 'Quay lại trang Sinh viên', end: true },
] as const;

export function OrganizerSidebar() {
  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-teal text-white'
        : 'text-ink hover:bg-bg'
    }`;

  return (
    <aside className="w-full shrink-0 lg:w-64" aria-label="Menu Ban tổ chức">
      <div className="rounded-xl border border-border bg-surface p-4 shadow-xs">
        <p className="mb-3 px-2 text-xs font-bold uppercase tracking-wider text-muted">
          Ban Tổ Chức (BTC)
        </p>
        <nav className="flex flex-row flex-wrap gap-1.5 lg:flex-col">
          {ORGANIZER_LINKS.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={linkClass}>
              {item.label}
            </NavLink>
          ))}
        </nav>
      </div>
    </aside>
  );
}
