import {Link} from 'react-router-dom';
import {DEV_PREVIEW_ROLE} from './preview';
export function PreviewPage({role, roster = false}: {role:'student'|'organizer';roster?:boolean}) {
  if (DEV_PREVIEW_ROLE !== role) return <p role="status">DEV preview không khả dụng.</p>;
  return <section aria-label="DEV preview">
    <h1 className="text-2xl font-bold">Dữ liệu mẫu / DEV preview</h1>
    <p className="my-4">{role === 'student' ? 'Workshop của tôi — scaffold #10' : roster ? 'Roster — scaffold #9' : 'Quản lý workshop — scaffold #8'}</p>
    <p>Không có phiên xác thực hoặc quyền truy cập dữ liệu thật. Các màn hình này chỉ là khung để owner tích hợp fixture adapters.</p>
    {role === 'organizer' && <nav className="my-4 flex gap-4">
      <Link to="/dev-preview/organizer/workshops">Workshop mẫu</Link>
      <Link to="/dev-preview/organizer/workshops/101/roster">Roster mẫu</Link>
    </nav>}
    <p>Chưa hỗ trợ thao tác tạo/sửa/export trong scaffold.</p>
  </section>;
}
