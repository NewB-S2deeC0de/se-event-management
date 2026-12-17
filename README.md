# Hệ thống Đăng ký Workshop và Quản lý Danh sách chờ Tự động (FIFO)

Nền tảng web hỗ trợ sinh viên và các đơn vị tổ chức (Khoa, Câu lạc bộ, Đoàn - Hội) tối ưu hóa quy trình đăng ký workshop, tự động hóa điều phối danh sách chờ theo nguyên tắc FIFO (First-In, First-Out) và ngăn ngừa lãng phí suất tham dự.

---

## 1. Vấn đề và Giải pháp

### Bối cảnh & Vấn đề thực tế
Tại các trường đại học, thông tin workshop thường bị phân mảnh trên nhiều kênh mạng xã hội, gây khó khăn cho sinh viên trong việc tiếp cận kịp thời. Quy trình đăng ký hiện tại chủ yếu sử dụng các biểu mẫu trực tuyến (Google Forms, Microsoft Forms) với nhiều bất cập lớn:
- **Biểu mẫu tự động đóng khi đủ số lượng:** Những sinh viên đến sau mất hoàn toàn cơ hội tham gia.
- **Không có cơ chế chuyển suất minh bạch khi có người hủy:** Sinh viên đã đăng ký nhưng bận đột xuất không có cách hủy thuận tiện, dẫn đến tình trạng "cháy vé ảo" nhưng ghế hội trường thực tế bị bỏ trống.
- **Tốn nhiều công sức đối soát thủ công:** Ban tổ chức phải tự lọc danh sách, liên hệ từng người để bù chỗ.

### Giải pháp của hệ thống
Hệ thống cung cấp một giải pháp phần mềm tập trung giải quyết triệt để các vấn đề trên:
- **Nền tảng tra cứu tập trung:** Cung cấp cổng thông tin workshop thống nhất, cho phép tìm kiếm, lọc theo chuyên mục, thời gian và trạng thái tiếp nhận.
- **Cơ chế Danh sách chờ tự động (Automated FIFO Waiting List):** Khi một workshop đạt giới hạn sức chứa, sinh viên vẫn có thể đăng ký vào danh sách chờ.
- **Tự động thăng hạng suất tham dự (Auto-promotion):** Khi sinh viên chính thức hủy hợp lệ hoặc Ban tổ chức tăng sức chứa trước giờ bắt đầu, hệ thống sẽ tự động kích hoạt chuyển suất cho sinh viên đứng đầu danh sách chờ theo thứ tự thời gian (FIFO), bảo đảm tối đa hóa số người tham dự và không bao giờ vượt quá sức chứa quy định.

---

## 2. Các Tính năng Chính

### 2.1. Dành cho Sinh viên
* **Khám phá & Tra cứu:** Xem danh mục các workshop đang mở, sắp diễn ra; tìm kiếm theo từ khóa; lọc theo chủ đề và thời gian.
* **Xem thông tin chi tiết:** Xem nội dung chương trình, diễn giả, thời gian, địa điểm, sức chứa và số lượng suất còn lại.
* **Đăng ký linh hoạt:**
  * Đăng ký nhận vé chính thức khi workshop còn chỗ trống.
  * Xác nhận đồng ý vào danh sách chờ khi đã hết suất (`accept_waitlist=true`); sau đó tự động được đôn lên khi có suất hợp lệ, không xác nhận lại.
* **Theo dõi trạng thái cá nhân (My Workshops):**
  * Xem trạng thái vé của mình (Chính thức, Danh sách chờ, Đã hủy).
  * Hiển thị trực quan số thứ tự hiện tại trong hàng chờ (ví dụ: *Bạn đang ở vị trí #2*).
* **Hủy đăng ký chủ động:** Cho phép sinh viên hủy vé chính thức hoặc rút khỏi danh sách chờ khi thay đổi lịch trình cá nhân.

### 2.2. Dành cho Ban Tổ Chức (Khoa / Câu lạc bộ)
* **Quản lý Workshop:** Tạo mới workshop, chỉnh sửa thông tin, tải lên hình ảnh banner, cập nhật sức chứa và thời hạn đăng ký.
* **Kiểm soát tiếp nhận:** Chủ động đóng hoặc mở lại cổng đăng ký khi cần thiết; hủy tổ chức workshop nếu có trường hợp bất khả kháng.
* **Quản trị người tham gia:**
  * Theo dõi danh sách đăng ký chính thức và số lượng thực tế so với sức chứa.
  * Theo dõi danh sách chờ theo đúng thứ tự thời gian đăng ký (FIFO).
  * Tìm kiếm sinh viên và xuất danh sách điểm danh phục vụ khâu check-in thực tế.

### 2.3. Tính năng Hệ thống & Đảm bảo Tính nhất quán
* **Bảo đảm sức chứa & Chống xung đột (Concurrency):** Xử lý an toàn khi nhiều sinh viên cùng bấm đăng ký vào giây cuối cùng, tuyệt đối không để xảy ra tình trạng vượt sức chứa (overbooking) hoặc đăng ký trùng.
* **Thuật toán FIFO chuẩn xác:** Quản lý hàng đợi dựa trên timestamp chuẩn, cập nhật trạng thái tức thời khi có biến động về chỗ trống.
* **Xác thực & Phân quyền (RBAC):** Kiểm soát quyền truy cập chặt chẽ giữa vai trò Sinh viên và Ban tổ chức.

---

## 3. Kiến trúc & Công nghệ

> **Ghi chú:** Thông tin chi tiết về các framework, ngôn ngữ lập trình, kiến trúc triển khai và hướng dẫn cài đặt môi trường phát triển sẽ được cập nhật đầy đủ sau khi nhóm hoàn tất giai đoạn thiết kế kỹ thuật.

## Baseline v1 và trạng thái triển khai

Quyết định người dùng đã chốt ngày 14/12/2026; contract đã được xác nhận thông qua. [API Contract](docs/API_CONTRACT.md) quy định HTTP; tài liệu thiết kế và kiểm thử ghi các yêu cầu triển khai và bằng chứng còn thiếu. Schema đã khởi tạo trên Supabase test; Backend chưa nghiệm thu runtime.

- Demo cho sinh viên tự signup/login Email/Password, role student mặc định; organizer và khoa/MSSV được quản trị provision tin cậy. Microsoft OAuth tích hợp ở giai đoạn sau, không là gate demo.
- V1 có roster và CSV, API điểm danh trực tuyến chuyển sang giai đoạn sau; cột check-in chỉ dự phòng.
- Backend là cổng dữ liệu nghiệp vụ; mutation cốt lõi kể cả tạo workshop qua RPC-only với caller runtime riêng. Giữ grants chuyển tiếp đến khi routine thay thế đã test.
- FIFO `(joined_at,id)`; đóng cổng/hết hạn chỉ chặn người mới, không chặn promotion trước start. Eligibility dùng parser chung; admission thất bại rollback cả tentative promotion. Legacy key thiếu payload được bảo toàn, replay trả 409.
- Workshop tạo qua API published/open, category bắt buộc, speaker nullable. ID workshop/registration dùng chuỗi bigint chính xác.

Database được bàn giao ở PR #17 (schema/ERD/seed/migrations và harness local). Supabase project readiness, runtime role, Auth, FIFO/concurrency cần bằng chứng riêng; expected scenario không phải kết quả chạy.

## Tài liệu WMS chuẩn theo phạm vi

- [API Contract](docs/API_CONTRACT.md): HTTP, business semantics, precedence, AS IDs.
- [Thiết kế](docs/TAI_LIEU_THIET_KE.md#architecture-decisions): architecture decisions, DB Foundation, consistency, FE/Storage.
- [Backend interfaces](backend/README.md#wms-interfaces): proposed TS/SQL signatures và error registry.
- [Delivery coordination](docs/PROPOSAL.md#wms-delivery): dependency DAG, ownership proposals, IC-01–IC-11.
- [Kiểm thử](docs/TAI_LIEU_KIEM_THU.md#wms-verification): invariants, POC-01–POC-06, G0–G8 và evidence requirements.

47 quyết định A1–A6 và 12 refinements đã được người phụ trách dự án duyệt. Exact interfaces còn Proposed; runtime/PoC chưa được chứng minh bởi đợt cập nhật tài liệu này. Baseline và phản hồi review local là input lịch sử, không phải specification thứ hai.
