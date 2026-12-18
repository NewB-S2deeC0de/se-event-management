import { PreviewPage } from "./dev/PreviewPage";
import { AuthProvider } from "./auth/AuthProvider";
import { RoleGuard } from "./auth/RoleGuard";
import { AuthPage } from "./pages/AuthPage";
import { CreateWorkshopPage } from "./pages/CreateWorkshopPage";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { OrganizerLayout } from "./components/OrganizerLayout";
import { StudentLayout } from "./components/StudentLayout";
import { PlaceholderPage } from "./pages/PlaceholderPage";
import { WorkshopDetailPage } from "./pages/WorkshopDetailPage";
import { WorkshopListPage } from "./pages/WorkshopListPage";

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<StudentLayout />}>
            <Route index element={<WorkshopListPage />} />
            <Route path="/dev-preview/my-workshops" element={<PreviewPage role="student" />} />
            <Route path="/dev-preview/organizer/workshops" element={<PreviewPage role="organizer" />} />
            <Route path="/dev-preview/organizer/workshops/:id/roster" element={<PreviewPage role="organizer" roster />} />
            <Route path="/workshops/:id" element={<WorkshopDetailPage />} />
            <Route element={<RoleGuard role="student" />}>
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
            </Route>
            <Route path="/auth" element={<AuthPage />} />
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

          <Route element={<RoleGuard role="organizer" />}>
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
              <Route path="workshops/new" element={<CreateWorkshopPage />} />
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
          </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
