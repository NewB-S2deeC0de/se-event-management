import { Outlet } from 'react-router-dom';
import { OrganizerSidebar } from './OrganizerSidebar';

/** Public shell is outside RoleGuard; this private sidebar/content is inside. */
export function OrganizerLayout() {
  return (
    <div className="flex flex-col gap-6 lg:flex-row">
      <OrganizerSidebar />
      <section className="min-w-0 flex-1" aria-label="Nội dung Ban tổ chức">
        <Outlet />
      </section>
    </div>
  );
}
