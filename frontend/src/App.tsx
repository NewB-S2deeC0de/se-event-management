import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { OrganizerLayout } from './components/OrganizerLayout';
import { StudentLayout } from './components/StudentLayout';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { WorkshopListPage } from './pages/WorkshopListPage';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<StudentLayout />}>
          <Route index element={<WorkshopListPage />} />
          <Route
            path="/workshops/:id"
            element={
              <PlaceholderPage
                title="Chi tiết Workshop & Đăng ký"
                issueNumber="#5 / #10"
                description="Màn hình chi tiết workshop và luồng đăng ký/hàng chờ FIFO đang được triển khai ở Issue #5."
              />
            }
          />
          <Route
            path="/my-workshops"
            element={
              <PlaceholderPage
                title="Workshop của tôi"
                issueNumber="#10"
                description="Theo dõi vé Chính thức, Hàng chờ, Đã hủy và hủy đăng ký đang được triển khai ở Issue #10."
              />
            }
          />
          <Route
            path="/auth"
            element={
              <PlaceholderPage
                title="Đăng nhập / Đăng ký"
                issueNumber="#3"
                description="Xác thực Email/Password qua Supabase Auth SDK đang được triển khai ở Issue #3."
              />
            }
          />
          <Route
            path="*"
            element={
              <PlaceholderPage
                title="Không tìm thấy trang"
                issueNumber="404"
                description="Đường dẫn bạn truy cập không tồn tại hoặc đã được thay đổi."
              />
            }
          />
        </Route>

        <Route path="/organizer" element={<OrganizerLayout />}>
          <Route
            path="workshops"
            element={
              <PlaceholderPage
                title="Quản lý Workshop phụ trách"
                issueNumber="#8"
                description="Danh sách, chỉnh sửa, đóng/mở cổng đăng ký và hủy workshop của BTC đang được triển khai ở Issue #8."
              />
            }
          />
          <Route
            path="workshops/new"
            element={
              <PlaceholderPage
                title="Tạo Workshop mới"
                issueNumber="#3"
                description="Biểu mẫu tạo workshop và upload banner đang được triển khai ở Issue #3."
              />
            }
          />
          <Route
            path="workshops/:id/roster"
            element={
              <PlaceholderPage
                title="Danh sách người tham gia & Xuất CSV"
                issueNumber="#9"
                description="Roster sinh viên chính thức/hàng chờ và xuất CSV điểm danh đang được triển khai ở Issue #9."
              />
            }
          />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
