# NHẬP MÔN CÔNG NGHỆ PHẦN MỀM

## MỤC LỤC

- [1. Bảng đánh giá thành viên](#1-bảng-đánh-giá-thành-viên)
- [2. Kế hoạch kiểm thử](#2-kế-hoạch-kiểm-thử)
  - [2.1. Mục tiêu và phạm vi kiểm thử](#21-mục-tiêu-và-phạm-vi-kiểm-thử)
  - [2.2. Chiến lược và cấp độ kiểm thử](#22-chiến-lược-và-cấp-độ-kiểm-thử)
  - [2.3. Môi trường và dữ liệu kiểm thử](#23-môi-trường-và-dữ-liệu-kiểm-thử)
  - [2.4. Tiêu chí bắt đầu và nghiệm thu](#24-tiêu-chí-bắt-đầu-và-nghiệm-thu)
- [3. Danh sách và đặc tả Test Case](#3-danh-sách-và-đặc-tả-test-case)
  - [3.1. Danh sách các test case](#31-danh-sách-các-test-case)
  - [3.2. Đặc tả các test case trọng tâm](#32-đặc-tả-các-test-case-trọng-tâm)
    - [3.2.1. Test case 1: Kiểm soát phân quyền RBAC và quyền sở hữu dữ liệu](#321-test-case-1-kiểm-soát-phân-quyền-rbac-và-quyền-sở-hữu-dữ-liệu)
    - [3.2.2. Test case 2: Chống gửi trùng giao dịch đăng ký bằng Idempotency-Key](#322-test-case-2-chống-gửi-trùng-giao-dịch-đăng-ký-bằng-idempotency-key)
    - [3.2.3. Test case 3: Xử lý tranh chấp đồng thời (Concurrency) vào suất cuối cùng](#323-test-case-3-xử-lý-tranh-chấp-đồng-thời-concurrency-vào-suất-cuối-cùng)
    - [3.2.4. Test case 4: Tìm kiếm, lọc workshop và đăng ký thành công khi còn suất](#324-test-case-4-tìm-kiếm-lọc-workshop-và-đăng-ký-thành-công-khi-còn-suất)
      - [3.2.4.1. Dữ liệu kiểm thử tìm kiếm và lọc](#3241-dữ-liệu-kiểm-thử-tìm-kiếm-và-lọc)
    - [3.2.5. Test case 5: Xác nhận vào danh sách chờ khi workshop hết suất](#325-test-case-5-xác-nhận-vào-danh-sách-chờ-khi-workshop-hết-suất)
    - [3.2.6. Test case 6: Sinh viên hủy đăng ký chính thức và tự động chuyển suất FIFO](#326-test-case-6-sinh-viên-hủy-đăng-ký-chính-thức-và-tự-động-chuyển-suất-fifo)
    - [3.2.7. Test case 7: Cập nhật tăng sức chứa workshop và tự động đôn danh sách chờ](#327-test-case-7-cập-nhật-tăng-sức-chứa-workshop-và-tự-động-đôn-danh-sách-chờ)
    - [3.2.8. Test case 8: Kiểm tra điều kiện tham gia khi đăng ký và chuyển suất](#328-test-case-8-kiểm-tra-điều-kiện-tham-gia-khi-đăng-ký-và-chuyển-suất)
    - [3.2.9. Test case 9: Ban tổ chức hủy workshop và hủy hàng loạt lượt đăng ký hiệu lực](#329-test-case-9-ban-tổ-chức-hủy-workshop-và-hủy-hàng-loạt-lượt-đăng-ký-hiệu-lực)
    - [3.2.10. Test case 10: Xem danh sách tham gia và xuất CSV](#3210-test-case-10-xem-danh-sách-tham-gia-và-xuất-csv)
- [4. Bổ sung baseline và traceability nghiệm thu](#4-bổ-sung-baseline-và-traceability-nghiệm-thu)
- [5. WMS verification, PoC và release gates](#5-wms-verification-poc-và-release-gates)
  - [5.1. Six early PoC groups (R-D12; all NOT RUN independently)](#51-six-early-poc-groups-r-d12-all-not-run-independently)
  - [5.2. Invariants / acceptance examples](#52-invariants--acceptance-examples)
  - [5.3. Verification matrix and release gates](#53-verification-matrix-and-release-gates)
- [6. Issue #3 evidence boundary](#6-issue-3-evidence-boundary)
  - [6.1. PR #25 review regression boundaries](#61-pr-25-review-regression-boundaries)


**TÀI LIỆU KIỂM THỬ: Workshop Management System**

<a id="bảng-đánh-giá-thành-viên"></a>

<a id="1-bảng-đánh-giá-thành-viên"></a>

## 1. Bảng đánh giá thành viên

| MSSV | Họ Tên | % đóng góp (tối đa 100%) | 
| :--- | :--- | :--- |
| 24120164 | Nguyễn Thế Anh | 25% | 
| 24120172 | Bùi Quốc Đạt | 25% | 
| 24120469 | Chế Nguyễn Thùy Trang | 25% | 
| 24120370 | Trần Thị Lợi | 25% | 

<a id="kế-hoạch-kiểm-thử"></a>

<a id="2-kế-hoạch-kiểm-thử"></a>

## 2. Kế hoạch kiểm thử

<a id="21-mục-tiêu-và-phạm-vi-kiểm-thử"></a>

### 2.1. Mục tiêu và phạm vi kiểm thử

Kiểm thử hệ thống Workshop Management System (WMS) theo các yêu cầu chức năng (`FR-01`–`FR-12`), yêu cầu phi chức năng (`NFR-01`–`NFR-06`), quy định nghiệp vụ (`BR-01`–`BR-08`) trong tài liệu *Phân tích yêu cầu* và kiến trúc trong *Tài liệu Thiết kế*.

* **Phạm vi kiểm thử (In-Scope):**
  * Xác thực phiên qua Supabase Auth Email/Password demo (OAuth giai đoạn sau) và kiểm soát phân quyền RBAC (`student`, `organizer`, khách vãng lai).
  * Khám phá, tìm kiếm, lọc và xem chi tiết workshop (`UC-01`–`UC-03`).
  * Luồng đăng ký chính thức, xác nhận vào danh sách chờ (`UC-05`, `UC-06`), chống trùng giao dịch (`Idempotency-Key`), kiểm tra điều kiện tham gia (`eligibility_notes`) và hủy đăng ký (`UC-08`).
  * Cơ chế chuyển suất tự động theo nguyên tắc FIFO khi có lượt hủy hợp lệ hoặc khi Ban tổ chức tăng sức chứa (`FR-06`, `BR-04`, `BR-05`).
  * Quản lý vòng đời workshop của Ban tổ chức: tạo, sửa, upload banner, đóng/mở đăng ký, hủy sự kiện hàng loạt, roster và xuất báo cáo CSV (`UC-09`–`UC-13`, `FR-11`).
  * Kiểm thử chịu tải tranh chấp đồng thời (Concurrency) tại điểm giới hạn sức chứa (`NFR-04`).
* **Ngoài phạm vi kiểm thử (Out-of-Scope):**
  * Các tính năng chưa thuộc phạm vi phiên bản hiện tại như thông báo qua email/push notification tự động, quét mã QR check-in và kết nối WebSocket thời gian thực.

<a id="22-chiến-lược-và-cấp-độ-kiểm-thử"></a>

### 2.2. Chiến lược và cấp độ kiểm thử

| Cấp độ / Loại kiểm thử | Phương pháp & Nội dung thực hiện | Công cụ hỗ trợ |
| :--- | :--- | :--- |
| **Kiểm thử API & Tích hợp (Integration Testing)** | Kiểm thử các endpoint nghiệp vụ `/api/v1` theo hợp đồng API Contract: kiểm tra mã trạng thái HTTP (`200`, `201`, `400`, `401`, `403`, `404`, `409`, `413`, `415`), cấu trúc JSON envelope `data`/`error`, quy tắc ánh xạ dữ liệu và giao dịch PostgreSQL/RPC. | Postman / Newman, cURL |
| **Kiểm thử Toàn vẹn CSDL (Database Testing)** | Kiểm tra hoạt động của các trigger (`wms_update_confirmed_count`, `wms_sync_waiting_list`), ràng buộc `CHECK (0 <= confirmed_count <= capacity)`, partial unique index chống đăng ký trùng và chính sách bảo mật RLS. | Actual runtime/owner connections trên test; SQL Editor chỉ hỗ trợ inventory |
| **Kiểm thử Tranh chấp Đồng thời (Concurrency Testing)** | Mô phỏng 20–50 request gửi đồng thời vào 1 workshop chỉ còn 1 suất trống (và kịch bản hủy vé song song với đăng ký mới) để xác minh khóa dòng `FOR UPDATE` và thứ tự FIFO `(joined_at, id)`. | K6 / Apache JMeter / Script bất đồng bộ |
| **Kiểm thử Hệ thống Đầu–Cuối (End-to-End UI Testing)** | Kiểm thử luồng thao tác thực tế của Sinh viên và Ban tổ chức trên giao diện web responsive (máy tính và thiết bị di động), bao gồm cơ chế polling cập nhật dữ liệu mỗi 5 giây. | Trình duyệt Chrome / Edge (DevTools Responsive) |

<a id="23-môi-trường-và-dữ-liệu-kiểm-thử"></a>

### 2.3. Môi trường và dữ liệu kiểm thử

* **Môi trường triển khai:**
  * Frontend: Render Static Site (hoặc môi trường staging cục bộ kết nối HTTPS).
  * Backend: Render Web Service (REST API `/api/v1`).
  * Database & Auth & Storage: Supabase PostgreSQL, Supabase Auth và Supabase Storage (public-read banner bucket sau POC-06).
* **Dữ liệu kiểm thử chuẩn (Fixture từ `database/seed.sql`):**
  * `wms-organizer@example.com` (vai trò `organizer`): Tài khoản Ban tổ chức sở hữu các workshop mẫu.
  * `wms-student-a@example.com` (`WMS-TEST-A`, `Khoa Kiem Thu`, vai trò `student`): Sinh viên đã có suất `confirmed` trong workshop mẫu `[WMS Seed] FIFO`.
  * `wms-student-b@example.com` (`WMS-TEST-B`, `Khoa Kiem Thu`, vai trò `student`): Sinh viên đứng vị trí số 1 trong `waiting_list`.
  * `wms-student-c@example.com` (`WMS-TEST-C`, `Khoa Kiem Thu`, vai trò `student`): Sinh viên đứng vị trí số 2 trong `waiting_list`.
  * Hai workshop mẫu: `[WMS Seed] FIFO` (sức chứa 1, đã đầy, có 2 người chờ) và `[WMS Seed] Last Seat` (sức chứa 1, còn trống 1 chỗ để kiểm thử tranh chấp).

<a id="24-tiêu-chí-bắt-đầu-và-nghiệm-thu"></a>

### 2.4. Tiêu chí bắt đầu và nghiệm thu

* **Tiêu chí bắt đầu (Entry Criteria):** Đã hoàn tất hợp nhất PR #16 (API Contract) và PR #17 (Database Schema) lên nhánh `main`; migration CSDL và dữ liệu mẫu `seed.sql` đã được nạp thành công trên môi trường kiểm thử.
* **Tiêu chí nghiệm thu (Exit Criteria):** 100% test case trọng tâm (`TC-01` đến `TC-10`) đạt trạng thái **Passed**; không tồn tại lỗi nghiêm trọng (Critical/High) liên quan đến vượt sức chứa (overbooking), sai thứ tự FIFO, lộ thông tin cá nhân (PII) hoặc vượt quyền truy cập.

<a id="test-case"></a>

<a id="3-danh-sách-và-đặc-tả-test-case"></a>

## 3. Danh sách và đặc tả Test Case

<a id="danh-sách-các-test-case"></a>

<a id="31-danh-sách-các-test-case"></a>

### 3.1. Danh sách các test case

| STT | Mã TC | Tên test case | Đối tượng test | Người review | Ý nghĩa |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `TC-01` | Kiểm soát phân quyền RBAC và quyền sở hữu dữ liệu | Backend Auth / RBAC & RLS (`FR-09`, `BR-08`, `NFR-05`) | Bùi Quốc Đạt | Đảm bảo khách vãng lai, sinh viên và ban tổ chức khác không thể truy cập hoặc chỉnh sửa trái phép dữ liệu ngoài phạm vi quyền hạn. |
| 2 | `TC-02` | Chống gửi trùng giao dịch đăng ký bằng `Idempotency-Key` | API `POST /workshops/{id}/registrations` (`BR-01`, `NFR-04`) | Chế Nguyễn Thùy Trang | Xác minh hệ thống không tạo nhiều bản ghi đăng ký khi người dùng nhấn đúp hoặc gửi lại yêu cầu do rớt mạng. |
| 3 | `TC-03` | Xử lý tranh chấp đồng thời (Concurrency) vào suất cuối cùng | Transaction Lock & Trigger (`FR-05`, `NFR-04`, `NFR-06`) | Chế Nguyễn Thùy Trang | Đảm bảo khi 30 sinh viên đăng ký cùng lúc vào 1 suất trống, chỉ có đúng 1 người được `confirmed` và 29 người vào `waiting_list`, không vượt sức chứa. |
| 4 | `TC-04` | Tìm kiếm, lọc workshop và đăng ký thành công khi còn suất | UI & API `GET /workshops`, `POST /workshops/{id}/registrations` (`UC-02`, `UC-05`) | Bùi Quốc Đạt | Xác minh sinh viên tìm được workshop phù hợp và nhận vé chính thức kèm `confirmed_at` khi còn chỗ. |
| 5 | `TC-05` | Xác nhận vào danh sách chờ khi workshop hết suất | UI & API `POST /workshops/{id}/registrations` (`UC-06`, `FR-05`) | Bùi Quốc Đạt | Xác minh khi workshop đã đầy nhưng cổng đăng ký vẫn mở, sinh viên được xếp vào cuối hàng chờ kèm thứ tự chính xác. |
| 6 | `TC-06` | Sinh viên hủy đăng ký chính thức và tự động chuyển suất FIFO | API `POST /registrations/{id}/cancel` (`UC-08`, `FR-06`, `BR-05`) | Bùi Quốc Đạt | Xác minh khi người đã xác nhận hủy trước giờ bắt đầu, người đứng đầu hàng chờ `(joined_at, id)` tự động được đôn lên `confirmed` và giữ nguyên mã đăng ký. |
| 7 | `TC-07` | Cập nhật tăng sức chứa workshop và tự động đôn danh sách chờ | API `PATCH /workshops/{id}` (`UC-10`, `FR-10`, `BR-05`) | Chế Nguyễn Thùy Trang | Xác minh khi Ban tổ chức tăng `capacity`, hệ thống tự động chuyển các lượt chờ đủ điều kiện lên `confirmed` cho đến khi hết chỗ trống. |
| 8 | `TC-08` | Kiểm tra điều kiện tham gia (`eligibility_notes`) khi đăng ký & chuyển suất | Service Validation & FIFO Engine (`FR-03`, `BR-02`) | Chế Nguyễn Thùy Trang | Xác minh hệ thống từ chối (`403 ELIGIBILITY_NOT_MET`) sinh viên không thỏa quy tắc `FACULTY` / `STUDENT_PREFIX` và bỏ qua lượt không đủ điều kiện khi xét FIFO. |
| 9 | `TC-09` | Ban tổ chức hủy workshop và hủy hàng loạt lượt đăng ký hiệu lực | API `POST /workshops/{id}/cancel` (`UC-11`, `BR-07`) | Trần Thị Lợi | Xác minh khi workshop bị hủy, toàn bộ vé `confirmed` và `waiting` chuyển sang `cancelled` với lý do `workshop_cancelled` và không kích hoạt chuyển suất FIFO. |
| 10 | `TC-10` | Xem danh sách tham gia và xuất CSV | Roster & `GET .../export` (`FR-11`) | Trần Thị Lợi | Xác minh Ban tổ chức xem roster và xuất file CSV đúng định dạng UTF-8, không chứa người chờ và chống lỗi CSV Formula Injection. |

<a id="đặc-tả-các-test-case"></a>

<a id="32-đặc-tả-các-test-case-trọng-tâm"></a>

### 3.2. Đặc tả các test case trọng tâm

Người soạn thảo TC-01–TC-10: Nguyễn Thế Anh (24120164). Mỗi test case chạy trên fixture độc lập hoặc được khôi phục trước khi chạy; ID trong đường dẫn là ID thực tế. Mỗi đăng ký mới sử dụng UUID v4 riêng. Các tài khoản bổ sung và dữ liệu biến thể phải được tạo trên môi trường kiểm thử. Kết quả thực tế chưa được xác nhận.

<a id="test-case-1"></a>

<a id="321-test-case-1-kiểm-soát-phân-quyền-rbac-và-quyền-sở-hữu-dữ-liệu"></a>

#### 3.2.1. Test case 1: Kiểm soát phân quyền RBAC và quyền sở hữu dữ liệu

| Trường đặc tả | Nội dung chi tiết |
| :--- | :--- |
| **Test case** | `TC-01`: Kiểm soát phân quyền RBAC và quyền sở hữu dữ liệu |
| **Related Use case** | `UC-04` (Đăng nhập), `UC-10` (Chỉnh sửa workshop), `UC-13` (Quản lý danh sách tham gia) — Đáp ứng `FR-09`, `BR-08`, `NFR-05` |
| **Context** | Hệ thống đã có tài khoản `wms-organizer@example.com` (sở hữu workshop `[WMS Seed] FIFO` có ID thực tế `{fifo_id}`), một tài khoản tổ chức khác `wms-organizer-2@example.com` (không sở hữu `{fifo_id}`), và tài khoản sinh viên `wms-student-a@example.com`. |
| **Input Data** | 1. Request không gửi token gọi `GET /api/v1/me/registrations`.<br>2. Token của `wms-student-a@example.com` gọi `POST /api/v1/workshops` với payload tạo workshop hợp lệ.<br>3. Token của `wms-organizer-2@example.com` gọi `GET /api/v1/workshops/{fifo_id}/registrations` và `PATCH /api/v1/workshops/{fifo_id}`.<br>4. Truy vấn trực tiếp bảng `public.registrations` bằng `anon` key của Supabase. |
| **Expected Output** | 1. Request thiếu token trả về HTTP `401 UNAUTHENTICATED`.<br>2. Sinh viên gọi API tạo workshop trả về HTTP `403 FORBIDDEN`.<br>3. Ban tổ chức khác không phải chủ sở hữu `{fifo_id}` gọi xem roster hoặc chỉnh sửa `{fifo_id}` trả về HTTP `403 FORBIDDEN`.<br>4. Truy vấn trực tiếp bằng `anon` key bị từ chối bởi grants/RLS; service_role bypass RLS không chứng minh caller runtime riêng đã đúng quyền. |
| **Test steps** | 1. Gửi request `GET /api/v1/me/registrations` không kèm header `Authorization`.<br>2. Đăng nhập bằng `wms-student-a@example.com`, lấy `access_token` và gửi `POST /api/v1/workshops`.<br>3. Dùng tài khoản chủ sở hữu xác minh workshop FIFO tồn tại (GET chi tiết trả 200), lưu ID thực tế `{fifo_id}` và đối chiếu quyền sở hữu trong CSDL. Xác minh organizer thứ hai không sở hữu workshop. Đăng nhập bằng `wms-organizer-2@example.com`, lấy `access_token` và lần lượt gọi `GET /api/v1/workshops/{fifo_id}/registrations` cùng `PATCH /api/v1/workshops/{fifo_id}` với payload chỉnh sửa hợp lệ; đối chiếu dữ liệu trước/sau để bảo đảm không thay đổi.<br>4. Gọi REST API trực tiếp của Supabase (`/rest/v1/registrations`) bằng `anon` key để kiểm tra RLS.<br>5. Đối chiếu mã trạng thái HTTP và nội dung JSON lỗi trả về. |
| **Actual Output** | *Chưa thực hiện kiểm thử.* |
| **Result** | *Not Run (chưa kiểm thử)* |

<a id="test-case-2"></a>

<a id="322-test-case-2-chống-gửi-trùng-giao-dịch-đăng-ký-bằng-idempotency-key"></a>

#### 3.2.2. Test case 2: Chống gửi trùng giao dịch đăng ký bằng `Idempotency-Key`

| Trường đặc tả | Nội dung chi tiết |
| :--- | :--- |
| **Test case** | `TC-02`: Chống gửi trùng giao dịch đăng ký bằng `Idempotency-Key` |
| **Related Use case** | `UC-05` (Đăng ký tham gia workshop) — Đáp ứng `BR-01`, `NFR-04`, `NFR-06` |
| **Context** | Workshop `[WMS Seed] Last Seat` đang mở đăng ký, có `capacity = 1`, `confirmed_count = 0`. Sinh viên `wms-student-a@example.com` chưa có lượt đăng ký nào cho workshop này. |
| **Input Data** | - Tài khoản: `wms-student-a@example.com` (Bearer JWT hợp lệ).<br>- Endpoint: `POST /api/v1/workshops/{last_seat_id}/registrations`.<br>- Header `Idempotency-Key`: `550e8400-e29b-41d4-a716-446655440000` (UUID v4 cố định cho cả 2 lần gửi).<br>- Một request thứ 3 gửi với `Idempotency-Key` mới: `660e8400-e29b-41d4-a716-446655440111`. |
| **Expected Output** | - **Lần 1:** Trả về HTTP `201 Created`, tạo 1 bản ghi trong `registrations` với `status = 'confirmed'`, `confirmed_count` của workshop tăng lên `1`.<br>- **Lần 2 (gửi lại cùng khóa):** Trả về HTTP `200 OK` với đúng `id` bản ghi đã tạo ở lần 1, không tạo thêm dòng mới trong `registrations` hay `waiting_list`.<br>- **Lần 3 (gửi khóa mới khi đã có vé hiệu lực):** Trả về HTTP `409 ALREADY_REGISTERED`. |
| **Test steps** | 1. Gửi request `POST /api/v1/workshops/{last_seat_id}/registrations` kèm header `Idempotency-Key: 550e8400-e29b-41d4-a716-446655440000`.<br>2. Ngay lập tức gửi lại chính xác request trên (cùng token và cùng `Idempotency-Key`) để mô phỏng trình duyệt tự động retry khi mất kết nối.<br>3. Gửi tiếp request thứ 3 với một `Idempotency-Key` mới.<br>4. Kiểm tra phản hồi HTTP của cả 3 lần gọi và truy vấn bảng `registrations` cùng `workshops` trong PostgreSQL. |
| **Actual Output** | *Chưa thực hiện kiểm thử.* |
| **Result** | *Not Run (chưa kiểm thử)* |

<a id="test-case-3"></a>

<a id="323-test-case-3-xử-lý-tranh-chấp-đồng-thời-concurrency-vào-suất-cuối-cùng"></a>

#### 3.2.3. Test case 3: Xử lý tranh chấp đồng thời (Concurrency) vào suất cuối cùng

| Trường đặc tả | Nội dung chi tiết |
| :--- | :--- |
| **Test case** | `TC-03`: Xử lý tranh chấp đồng thời (Concurrency) vào suất cuối cùng |
| **Related Use case** | `UC-05` (Đăng ký workshop), `UC-06` (Đăng ký danh sách chờ) — Đáp ứng `FR-04`, `FR-05`, `FR-12`, `NFR-04` |
| **Context** | Workshop `[WMS Seed] Last Seat` đang ở trạng thái `published`, `registration_enabled = true`, chưa tới hạn đăng ký, có `capacity = 1` và `confirmed_count = 0` (còn duy nhất 1 chỗ trống). |
| **Input Data** | - 30 tài khoản sinh viên hợp lệ khác nhau (`student_01` đến `student_30`), mỗi tài khoản sở hữu Bearer JWT riêng và một `Idempotency-Key` UUID v4 duy nhất.<br>- 30 request `POST /api/v1/workshops/{last_seat_id}/registrations` với body {"accept_waitlist":true} được gửi đồng thời (concurrent burst). |
| **Expected Output** | - Tất cả 30 request đều trả về HTTP `201 Created` (không có lỗi `500` hay deadlock).<br>- Có 1 sinh viên nhận phản hồi `status = 'confirmed'` kèm thông tin vé (`ticket`).<br>- 29 sinh viên còn lại nhận phản hồi `status = 'waitlisted'` với `queue_position` là các số nguyên liên tiếp từ `1` đến `29` không trùng lặp.<br>- Trong CSDL: `workshops.confirmed_count = 1` (thỏa `confirmed_count <= capacity`), bảng `registrations` có 1 dòng `confirmed` và 29 dòng `waiting`, bảng `waiting_list` có đúng 29 dòng xếp theo thứ tự `(joined_at ASC, id ASC)`. |
| **Test steps** | 1. Chuẩn bị 30 token đăng nhập của 30 tài khoản sinh viên hợp lệ trên môi trường kiểm thử.<br>2. Sử dụng công cụ kiểm thử đồng thời (K6 hoặc script bất đồng bộ) gửi đồng loạt 30 request `POST /api/v1/workshops/{last_seat_id}/registrations` tại cùng một mili-giây.<br>3. Thu thập toàn bộ 30 JSON response để thống kê số lượng trạng thái `confirmed`, `waitlisted` và kiểm tra tính duy nhất của `queue_position`.<br>4. Truy vấn bảng `workshops`, `registrations` và `waiting_list` trên Supabase PostgreSQL để xác minh không xảy ra overbooking. |
| **Actual Output** | *Chưa thực hiện kiểm thử.* |
| **Result** | *Not Run (chưa kiểm thử)* |

<a id="test-case-4"></a>

<a id="324-test-case-4-tìm-kiếm-lọc-workshop-và-đăng-ký-thành-công-khi-còn-suất"></a>

#### 3.2.4. Test case 4: Tìm kiếm, lọc workshop và đăng ký thành công khi còn suất

| Trường đặc tả | Nội dung chi tiết |
| :--- | :--- |
| **Test case** | `TC-04`: Tìm kiếm, lọc workshop và đăng ký thành công khi còn suất |
| **Related Use case** | `UC-02`, `UC-05` — `FR-01`–`FR-04` |
| **Context** | Tạo fixture riêng tại mục 3.2.4.1; W-A đang công bố, mở đăng ký, còn 1 suất, không giới hạn đối tượng; A chưa đăng ký. Tất cả ID được lấy từ dữ liệu thực tế. |
| **Input Data** | Từ khóa `Python`; chuyên mục `Công nghệ`; khoảng ngày tổ chức 19/12/2026–25/12/2026 (UTC+07:00); trạng thái mở đăng ký; JWT của A; UUID v4 mới; ID thực tế W-A. |
| **Expected Output** | Khi kết hợp tất cả bộ lọc, chỉ W-A và W-B xuất hiện; W-C đến W-G bị loại theo bảng fixture. Từ khóa `ZZZ-NO-MATCH` trả danh sách rỗng và giao diện thông báo không có kết quả. Chi tiết W-A đúng dữ liệu. POST trả `201 Created`, `status = confirmed`, có `ticket`; CSDL có một lượt `confirmed`, `confirmed_at` có giá trị, `confirmed_count = 1`, không có mục chờ của A. Giao diện Workshop của tôi hiển thị vé. |
| **Test steps** | Mở danh sách, tìm theo từ khóa và áp dụng lần lượt các bộ lọc, sau đó kiểm tra kết quả kết hợp; thử từ khóa không khớp và khôi phục bộ lọc ban đầu; đối chiếu `GET /api/v1/workshops` và `GET /api/v1/workshops/{id}`. Mở chi tiết W-A, đăng nhập A, bấm đăng ký một lần; kiểm tra `POST /api/v1/workshops/{id}/registrations`, `GET /api/v1/me/registrations` và CSDL. |
| **Actual Output** | *Chưa thực hiện kiểm thử.* |
| **Result** | *Not Run (chưa kiểm thử)* |

<a id="3241-dữ-liệu-kiểm-thử-tìm-kiếm-và-lọc"></a>

##### 3.2.4.1. Dữ liệu kiểm thử tìm kiếm và lọc

Dữ liệu đề xuất, không phải seed đã xác minh. Chạy trên môi trường cô lập với thời điểm kiểm thử 18/12/2026, múi giờ UTC+07:00; nếu chạy ngày khác, dịch đồng thời các mốc ngày theo cùng độ lệch. Các workshop đều có dữ liệu bắt buộc hợp lệ, chưa bắt đầu, hạn đăng ký trước giờ bắt đầu và sau thời điểm kiểm thử. W-A có capacity = 1, confirmed_count = 0. Các mã W-A–W-G là nhãn fixture, không phải ID API.

| Nhãn | Tên workshop | Chuyên mục | Ngày bắt đầu | Trạng thái | Kết quả khi lọc kết hợp |
| :--- | :--- | :--- | :--- | :--- | :--- |
| W-A | Python cơ bản | Công nghệ | 20/12/2026 | published, mở | Xuất hiện |
| W-B | Python nâng cao | Công nghệ | 22/12/2026 | published, mở | Xuất hiện |
| W-C | Python ứng dụng | Công nghệ | 05/01/2027 | published, mở | Loại: ngoài khoảng ngày |
| W-D | Python trong kinh doanh | Kinh doanh | 21/12/2026 | published, mở | Loại: sai chuyên mục |
| W-E | Kỹ năng giao tiếp | Công nghệ | 21/12/2026 | published, mở | Loại: không khớp từ khóa |
| W-F | Python thực hành | Công nghệ | 23/12/2026 | draft | Loại: chưa công bố |
| W-G | Python dữ liệu | Công nghệ | 24/12/2026 | published, đóng | Loại: đóng đăng ký |

Khoảng ngày được kiểm tra từ 00:00 ngày 19/12 đến trước 00:00 ngày 26/12 theo UTC+07:00. Tên tham số lọc API cần đối chiếu hợp đồng triển khai; không tự đặt tên tham số trong test case.

<a id="test-case-5"></a>

<a id="325-test-case-5-xác-nhận-vào-danh-sách-chờ-khi-workshop-hết-suất"></a>

#### 3.2.5. Test case 5: Xác nhận vào danh sách chờ khi workshop hết suất

| Trường đặc tả | Nội dung chi tiết |
| :--- | :--- |
| **Test case** | `TC-05`: Xác nhận vào danh sách chờ khi workshop hết suất |
| **Related Use case** | `UC-06` — `FR-05` |
| **Context** | Fixture FIFO: A confirmed, B và C đang chờ theo thứ tự, sức chứa 1; cổng đăng ký mở; sinh viên D đủ điều kiện chưa đăng ký. |
| **Input Data** | JWT D, UUID v4 mới cho mỗi thao tác, ID workshop FIFO; body {"accept_waitlist":true} sau khi xác nhận. |
| **Expected Output** | HTTP `201 Created`, API `status = waitlisted`, `queue_position = 3`; CSDL `status = waiting`, đúng một mục chờ mới sau B và C, `confirmed_count = 1`. Phải có consent trước khi vào chờ; đã ở queue thì chuyển suất không cần xác nhận lại. Giao diện hiển thị trạng thái chờ. |
| **Test steps** | Ghi nhận thứ tự `(joined_at, id)` trước khi chạy. D đăng ký mặc định false khi full nhận 409 WORKSHOP_FULL, chưa tạo lượt; xác nhận vào chờ rồi gửi key mới và body accept_waitlist=true. Kiểm tra phản hồi POST, giao diện và `GET /api/v1/me/registrations`; truy vấn `registrations`, `waiting_list`, `workshops`. |
| **Actual Output** | *Chưa thực hiện kiểm thử.* |
| **Result** | *Not Run (chưa kiểm thử)* |

<a id="test-case-6"></a>

<a id="326-test-case-6-sinh-viên-hủy-đăng-ký-chính-thức-và-tự-động-chuyển-suất-fifo"></a>

#### 3.2.6. Test case 6: Sinh viên hủy đăng ký chính thức và tự động chuyển suất FIFO

| Trường đặc tả | Nội dung chi tiết |
| :--- | :--- |
| **Test case** | `TC-06`: Sinh viên hủy đăng ký chính thức và tự động chuyển suất FIFO |
| **Related Use case** | `UC-08` — `FR-06`, `BR-04`, `BR-05` |
| **Context** | Fixture FIFO độc lập, chưa bắt đầu; A confirmed, B và C đủ điều kiện đang chờ. |
| **Input Data** | `access_token_A`, `registration_id_A`; `access_token_C`, `registration_id_C` lấy từ fixture FIFO và xác minh thuộc C, trạng thái waiting; token B/C để quan sát UI; biến thể cổng đăng ký đóng hoặc đã qua hạn nhưng chưa bắt đầu; biến thể C rút khỏi hàng chờ; biến thể tại giờ bắt đầu. |
| **Expected Output** | Hủy A trả `200 OK`, A cancelled với `student_cancelled` và `cancelled_at`; B confirmed giữ nguyên ID, có `confirmed_at`, mục chờ B bị xóa; C còn chờ vị trí 1; bộ đếm vẫn 1. Đóng cổng hoặc hết hạn không ngăn chuyển suất. Rút C trả 200, C cancelled với `student_cancelled`, mục chờ C bị xóa; A vẫn confirmed, B vẫn waiting vị trí 1, confirmed_count = 1, không chuyển suất. Hủy lượt còn hiệu lực tại giờ bắt đầu bị từ chối `409 CANCELLATION_NOT_ALLOWED`. |
| **Test steps** | Lưu ID và thứ tự ban đầu; mở phiên trình duyệt độc lập của B và C, giữ màn hình quan sát hiển thị (không để tab bị ẩn). Gọi `POST /api/v1/registrations/{registration_id_A}/cancel` bằng token A. Ghi t0 tại thời điểm giao dịch commit từ log/trace Backend hoặc CSDL; ghi tB và tC khi UI tự hiển thị B confirmed và C ở vị trí 1, không reload thủ công. Kiểm tra tB − t0 và tC − t0 đều ≤ 10 giây; dùng đồng hồ đồng bộ. Nếu không đo được commit, ghi rõ giới hạn đo và chưa kết luận đạt tiêu chí thời gian. Khôi phục fixture trước từng biến thể; riêng biến thể rút C gọi `POST /api/v1/registrations/{registration_id_C}/cancel` bằng token C; đối chiếu trạng thái, bộ đếm, lịch sử. |
| **Actual Output** | *Chưa thực hiện kiểm thử.* |
| **Result** | *Not Run (chưa kiểm thử)* |

<a id="test-case-7"></a>

<a id="327-test-case-7-cập-nhật-tăng-sức-chứa-workshop-và-tự-động-đôn-danh-sách-chờ"></a>

#### 3.2.7. Test case 7: Cập nhật tăng sức chứa workshop và tự động đôn danh sách chờ

| Trường đặc tả | Nội dung chi tiết |
| :--- | :--- |
| **Test case** | `TC-07`: Cập nhật tăng sức chứa workshop và tự động đôn danh sách chờ |
| **Related Use case** | `UC-10` — `FR-06`, `FR-10`, `BR-05` |
| **Context** | Fixture FIFO; chủ sở hữu có JWT organizer; B/C đủ điều kiện; workshop chưa bắt đầu. |
| **Input Data** | `PATCH /api/v1/workshops/{id}` với `{"capacity": 3}`; biến thể tăng lên 4, giảm dưới số confirmed, đóng cổng trước khi tăng. |
| **Expected Output** | Tăng lên 3: B/C confirmed theo FIFO, giữ ID, có `confirmed_at`, hàng chờ rỗng, bộ đếm 3. Tăng lên 4 trên fixture ban đầu: bộ đếm 3, còn 1 suất. Giảm dưới số confirmed bị từ chối, dữ liệu không đổi. Đóng cổng không ngăn chuyển suất. |
| **Test steps** | Ghi nhận ID và thứ tự hàng chờ; gửi PATCH bằng chủ sở hữu; kiểm tra phản hồi thành công, capacity, bộ đếm, trạng thái và mục chờ. Khôi phục fixture cho từng biến thể; đối chiếu dữ liệu trước/sau và xác minh không vượt sức chứa. |
| **Actual Output** | *Chưa thực hiện kiểm thử.* |
| **Result** | *Not Run (chưa kiểm thử)* |

<a id="test-case-8"></a>

<a id="328-test-case-8-kiểm-tra-điều-kiện-tham-gia-khi-đăng-ký-và-chuyển-suất"></a>

#### 3.2.8. Test case 8: Kiểm tra điều kiện tham gia khi đăng ký và chuyển suất

| Trường đặc tả | Nội dung chi tiết |
| :--- | :--- |
| **Test case** | `TC-08`: Kiểm tra điều kiện tham gia khi đăng ký và chuyển suất |
| **Related Use case** | `FR-03`, `BR-02`, `FR-06` |
| **Context** | Workshop còn mở, quy tắc `FACULTY=Khoa Kiem Thu;STUDENT_PREFIX=WMS-TEST-`. Chuẩn bị sinh viên đủ cả hai điều kiện, sai khoa, sai tiền tố và thiếu dữ liệu. Fixture FIFO biến thể có B không còn đủ điều kiện, C đủ điều kiện. |
| **Input Data** | JWT riêng từng sinh viên, UUID v4 mới; quy tắc hợp lệ trên; biến thể `ALL`, NULL, chuỗi rỗng và quy tắc sai `ALL;FACULTY=Khoa Kiem Thu`. |
| **Expected Output** | Sinh viên đủ cả hai điều kiện được đăng ký theo sức chứa; sai hoặc thiếu một điều kiện trả `403 ELIGIBILITY_NOT_MET`, không tạo lượt/mục chờ. Khi A hủy, B vẫn waiting với ID và joined_at cũ; C confirmed giữ ID; bộ đếm 1. ALL/NULL/rỗng không giới hạn; quy tắc sai bị từ chối. |
| **Test steps** | Thử POST đăng ký từng tài khoản trên fixture phù hợp; kiểm tra HTTP và CSDL. Chuẩn bị B không đủ điều kiện sau khi vào hàng chờ bằng fixture kiểm thử; A hủy; đối chiếu B/C và thứ tự. Thử các biến thể quy tắc bằng chủ sở hữu và kiểm tra kết quả. |
| **Actual Output** | *Chưa thực hiện kiểm thử.* |
| **Result** | *Not Run (chưa kiểm thử)* |

<a id="test-case-9"></a>

<a id="329-test-case-9-ban-tổ-chức-hủy-workshop-và-hủy-hàng-loạt-lượt-đăng-ký-hiệu-lực"></a>

#### 3.2.9. Test case 9: Ban tổ chức hủy workshop và hủy hàng loạt lượt đăng ký hiệu lực

| Trường đặc tả | Nội dung chi tiết |
| :--- | :--- |
| **Test case** | `TC-09`: Ban tổ chức hủy workshop và hủy hàng loạt lượt đăng ký hiệu lực |
| **Related Use case** | `UC-11` — `BR-07` |
| **Context** | Fixture FIFO chưa bắt đầu, có A confirmed, B/C waiting và một lượt cancelled lịch sử (nếu cần tạo thêm). |
| **Input Data** | JWT chủ sở hữu; `POST /api/v1/workshops/{id}/cancel`; biến thể organizer khác và workshop đã bắt đầu. |
| **Expected Output** | Workshop `cancelled`, `registration_enabled = false`, `confirmed_count = 0`; A/B/C cancelled với `workshop_cancelled`, có `cancelled_at`, giữ ID; hàng chờ rỗng, không có promotion; lượt lịch sử không đổi. Đăng ký mới bị từ chối. Organizer khác và hủy sau khi bắt đầu bị từ chối, không thay đổi dữ liệu. |
| **Test steps** | Lưu snapshot các bảng; gọi API hủy bằng chủ sở hữu; kiểm tra phản hồi và toàn bộ bản ghi, thử đăng ký mới bằng D. Khôi phục fixture để thử hai biến thể bị từ chối; đối chiếu snapshot trước/sau. |
| **Actual Output** | *Chưa thực hiện kiểm thử.* |
| **Result** | *Not Run (chưa kiểm thử)* |

<a id="test-case-10"></a>

<a id="3210-test-case-10-xem-danh-sách-tham-gia-và-xuất-csv"></a>

#### 3.2.10. Test case 10: Xem danh sách tham gia và xuất CSV

| Trường đặc tả | Nội dung chi tiết |
| :--- | :--- |
| **Test case** | `TC-10`: Xem danh sách tham gia và xuất CSV |
| **Related Use case** | `UC-13` — `FR-11`, `BR-08` |
| **Context** | Workshop có A confirmed, B waiting và một lượt cancelled; chủ sở hữu và organizer khác. Tên dữ liệu có ký tự công thức, đủ sức chứa. |
| **Input Data** | GET /api/v1/workshops/{id}/registrations và /registrations/export; JWT organizer; q hiện hành; tên =TEST, +TEST, -TEST, @TEST. Không gọi check-in API v1. |
| **Expected Output** | Owner xem active roster và xuất toàn bộ confirmed khớp q, UTF-8, không giới hạn phân trang; escaping và chống CSV formula injection. Organizer khác bị từ chối, người chờ/cancelled không có trong CSV. |
| **Test steps** | So sánh roster/pagination với CSV toàn bộ có/không q; thử dữ liệu Unicode/quote/newline/formula và organizer khác; kiểm tra raw CSV. Check-in online giữ cho giai đoạn sau và không là tiêu chí v1. |
| **Actual Output** | *Chưa thực hiện kiểm thử.* |
| **Result** | *Not Run (chưa kiểm thử)* |




<a id="bổ-sung-baseline-và-traceability-nghiệm-thu"></a>
<a id="4-bổ-sung-baseline-và-traceability-nghiệm-thu"></a>

## 4. Bổ sung baseline và traceability nghiệm thu

Các test API trong tài liệu chưa chạy, không chuyển Not Run thành Passed. Demo #3 có signup/login Email/Password, public signup student, profile/JWT/confirmation; OAuth và check-in online ở giai đoạn sau. Fixture DB local và kiểm tra migration không thay thế nghiệm thu HTTP/concurrency hay Supabase Auth.

TC-02 replay chỉ 200 khi payload chuẩn hóa đã biết và khớp; mismatch/legacy unknown trả 409 kể cả cancelled. TC-03 nếu tất cả true thì 1 confirmed, còn lại waiting; chế độ false thì còn lại FULL và không tạo queue. TC-04 còn suất chấp nhận omitted body/false. TC-05 phải xác nhận consent trước khi queue, sau đó tự đôn không xác nhận lại.

Các dòng dưới đây là tiêu chí cho triển khai, tất cả expected/chưa chạy. AS-26–AS-33 giữ nguyên ID do file hướng dẫn review trước cung cấp, không ngụ ý có bộ lịch sử AS-01–AS-25. Các scenario cũ không có ID giữ nguyên tên để đối chiếu diff; không đánh lại số hoặc xóa scenario. Dùng tiền tố FR-F01/FR-F02/FR-F03/FR-F05 cho scenario mới của final review, duy nhất trong tài liệu. Nhãn Demo #3 và OAuth giai đoạn sau tách mốc nghiệm thu. Kết quả chạy thực tế phải được ghi riêng khi thực hiện các Issue tương ứng.

| Tình huống | Kết quả mong đợi |
| :--- | :--- |
| Speaker bị bỏ qua/null khi POST, bỏ qua/null/rỗng khi PATCH | Kết quả đúng [API Contract §4 — Workshop](API_CONTRACT.md#workshop-detail-createupdatestatuscancel-response), giữ hoặc xóa diễn giả đúng ý định. |
| Tạo workshop qua API | Lưu đủ thời điểm mở, `published/true`, phản hồi `active/open`, không lỗi NOT NULL hoặc CHECK. |
| Request xử lý trùng mốc hết hạn | Từ chối theo `decision_at`, không ghi dữ liệu một phần. |
| Workshop chưa đến giờ mở hoặc đang draft | Chưa mở trả lỗi theo [API Contract §5/§8](API_CONTRACT.md#8-error-matrix-và-precedence). Draft không xuất hiện ở API v1. |
| Category bị bỏ qua/null/rỗng khi POST/PATCH | Theo [API Contract §4 — Workshop](API_CONTRACT.md#workshop-detail-createupdatestatuscancel-response) đã được người dùng chốt: POST thiếu/null/rỗng trả 400; PATCH bỏ qua giữ nguyên, null/rỗng trả 400. Chờ nhóm review và implementation. |
| Suất cuối vừa hết, người dùng chưa đồng ý vào chờ | `WORKSHOP_FULL`, không tạo lượt chờ. Sinh viên có thể từ chối. |
| Đồng ý vào chờ và gửi lại vì timeout | Chỉ một lượt đăng ký, giữ nguyên ID. |
| Đã ở hàng chờ, có suất do hủy hợp lệ hoặc tăng capacity | Tự động chuyển lượt đủ điều kiện theo `(joined_at, id)` lên confirmed, giữ ID, không cần xác nhận lại; vẫn áp dụng khi đóng cổng hoặc quá hạn đăng ký, không áp dụng khi workshop đã hủy hoặc bắt đầu. |
| Gửi lại khóa của lượt đã hủy | Chỉ trả 200 cùng ID, cancelled và ticket:null khi payload đã biết khớp; payload khác hoặc legacy thiếu payload không xác minh được trả 409 IDEMPOTENCY_KEY_REUSED, không tạo lượt mới. |
| Người đầu hàng chờ thiếu điều kiện | Bỏ qua trong lần xét và giữ thứ tự. Xét người đủ điều kiện tiếp theo, không vượt capacity. |
| Eligibility sai cấu trúc hoặc hồ sơ thiếu thông tin | Sai cấu trúc trả `400`. Đăng ký mới thiếu điều kiện trả `403 ELIGIBILITY_NOT_MET`. |
| ID lớn hơn giới hạn số nguyên an toàn của JavaScript nhưng còn trong bigint | Vẫn đọc đúng tài nguyên và serialize đúng ID. Ngoài bigint trả `404`, không lỗi cast `500`. |
| [OAuth giai đoạn sau, không thuộc demo #3] Thiếu tên hiển thị, đăng nhập lại | Hồ sơ vẫn đáp ứng `full_name`, role mặc định student và không bị tạo trùng hoặc đổi tên ngoài ý muốn. |
| CSV theo phạm vi v1 | Chỉ owner xuất toàn bộ confirmed phù hợp filter, escape CSV và xử lý formula injection theo contract. |

Các tình huống bổ sung có ID theo review (tất cả **expected, chưa chạy**, không đánh dấu Passed):

| ID đề xuất | Tình huống | Kết quả mong đợi |
| :--- | :--- | :--- |
| AS-26 | Promotion thử rồi admission FULL: capacity=2, A confirmed, B waiting vừa đủ điều kiện, C accept_waitlist=false | Rollback cả promotion và admission theo giới hạn v1 đã chốt tại [API Contract §7](API_CONTRACT.md#7-fifo-lifecycle-và-tính-nguyên-tử); B vẫn waiting, còn một suất, không lưu key của C. |
| AS-27 | Replay key legacy thiếu payload | Theo phương án bảo toàn đã chốt tại [API Contract §7](API_CONTRACT.md#7-fifo-lifecycle-và-tính-nguyên-tử); không suy diễn payload. Nếu không xác minh được, 409 IDEMPOTENCY_KEY_REUSED là ngoại lệ replay 200. |
| AS-28 | PATCH eligibility tương đương khi còn active registration | Không bị chặn chỉ vì khác biểu diễn; parser so sánh ngữ nghĩa theo [API Contract §4 — Eligibility](API_CONTRACT.md#eligibility-và-patch-điều-kiện) và [§7](API_CONTRACT.md#7-fifo-lifecycle-và-tính-nguyên-tử). Thay đổi thực sự mới trả 409 theo [API Contract §7](API_CONTRACT.md#7-fifo-lifecycle-và-tính-nguyên-tử) đã được người dùng chọn, chờ review nhóm và triển khai. |
| AS-29 | PATCH deadline vi phạm opens_at | 400 VALIDATION_ERROR trên merged resource, không đổi dữ liệu. |
| AS-30 | Reopen đúng hoặc sau deadline | 409 REGISTRATION_DEADLINE_PASSED nếu không có lỗi ưu tiên cao hơn (cancelled/started). |
| AS-31 | Client giả mạo actor/role | Không vượt quyền; field lạ/read-only bị xử lý theo contract; quyền dựa trên identity đã xác minh và kiểm tra role/owner. |
| AS-32 | Hai request cùng key khác payload đồng thời | Nếu một request thành công, request còn lại 409 IDEMPOTENCY_KEY_REUSED; tối đa một registration cho key. Nếu chưa có request nào thành công, không giả định đã lưu key. |
| AS-33 | Auth provisioning lỗi | Với trigger đồng giao dịch, signup rollback, không tạo identity/profile một phần; hồ sơ cũ thiếu có quy trình backfill tin cậy, không tự cấp organizer. |

Các tình huống bổ sung khác (expected, chưa chạy):

| Tình huống | Kết quả mong đợi |
| :--- | :--- |
| Cùng key, payload khác sau thành công | 409 IDEMPOTENCY_KEY_REUSED; không tạo lượt mới |
| Body bỏ qua và false dùng cùng key | 200 cùng ID sau lần thành công có payload xác minh được; legacy thiếu payload theo [API Contract §7 / AS-27](API_CONTRACT.md#7-fifo-lifecycle-và-tính-nguyên-tử) |
| Hủy confirmed đồng thời register/capacity edit | Không vượt capacity; queue đủ điều kiện được ưu tiên |
| Promotion lỗi giữa giao dịch | Rollback cả hủy, counter và queue |
| Thay eligibility khi có active registration | Thay đổi ngữ nghĩa mới trả 409 theo [API Contract §7](API_CONTRACT.md#7-fifo-lifecycle-và-tính-nguyên-tử) đã chốt; biểu diễn tương đương theo AS-28 không bị chặn |
| Queue chỉ có người không đủ điều kiện | Không cấp suất sai; có thể còn suất trống |
| [Demo #3] Auth user cũ, signup Email/Password mới | Profile idempotent, role student mặc định, không tự cấp organizer; backfill tin cậy cho hồ sơ cũ thiếu. Trường hợp OAuth thiếu tên giữ ở scenario giai đoạn sau phía trên. |
| Anon/authenticated truy cập bảng hoặc RPC ghi trực tiếp | Bị từ chối; Backend role thực hiện đúng quyền |
| Migration sạch và nâng cấp (nếu có) | Schema, constraints, grants và triggers khớp snapshot |
| Upload lỗi hoặc commit không rõ | Không xóa banner đang được tham chiếu |
| Đọc roster trong lúc promotion | Count, rank, total và list nhất quán trong response |

Các scenario final review bổ sung, **expected, chưa chạy**:

| ID | Mốc / tình huống | Expected |
| :--- | :--- | :--- |
| FR-F01-AUTH | Demo #3: public signup/login Email/Password, JWT, role và profile | Student tự đăng ký, profile idempotent, role student; JWT sai/hết hạn bị từ chối; không tự cấp organizer; thiếu profile trả 403 và sửa bằng backfill tin cậy. Giữ test lỗi trigger AS-33. |
| FR-F01-EMAIL | Demo #3: email confirmation và nguồn email | Khi bật confirmation, chưa xác nhận không có quyền app/session hợp lệ, UI hướng dẫn xác nhận rồi login; link hợp lệ/hết hạn xử lý đúng. Email lấy từ Auth server; nếu cấu hình tắt confirmation không tự coi email là verified. |
| FR-F02-ROLE | Runtime role RPC-only positive/negative | Kết nối đúng role, EXECUTE authorized RPC thành công; actor không đủ quyền bị từ chối; DML trực tiếp, SET ROLE owner/admin và sửa function/schema bị từ chối. |
| FR-F02-RLS | Read/RLS dưới caller và function owner thực tế | SELECT/read routine đúng quyền và không lộ owner khác; non-BYPASSRLS owner có policy/cơ chế đọc ghi được giải trình, thiếu policy bị chặn; DEFINER không tự bypass RLS. Kiểm thử đúng transport cấu hình được kiểm chứng ở issue triển khai. |
| FR-F03-TIME | Registration mới, promotion, cancel | created_at/confirmed_at khi nhận chính thức dùng cùng decision_at; promote/cancel giữ lịch sử và thỏa thứ tự timestamp cho dữ liệu hợp lệ. joined_at vẫn do trigger, FIFO không đổi. |
| FR-F03-CLOCK | Clock regression được mô phỏng trên DB test nếu khả thi | Theo policy đề xuất: decision_at thấp hơn mốc registration cần bảo toàn thì rollback toàn bộ, không fabricate timestamp; nếu chưa mô phỏng được ghi chưa kiểm chứng, không Passed. Không chỉnh giờ DB thật. |
| FR-F05-LEGACY | Replay key đã cancelled với payload khác hoặc legacy thiếu payload | 409 IDEMPOTENCY_KEY_REUSED cho cả hai; known payload khớp mới 200 cùng registration cancelled. |
| FR-F05-BODY | Omitted body, {}, object accept_waitlist=false, JSON null, media sai và malformed JSON | Omitted/{}/object accept_waitlist=false chuẩn hóa false; JSON literal false là scalar không hợp lệ trả 400; JSON null và sai cấu trúc trả 400; media sai khi có body trả 415; JSON lỗi/whitespace-only trả 400. Không mutation/lưu key khi thất bại. |

Các yêu cầu polling, banner, snapshot và rollback đã Approved; runtime vẫn NOT RUN. Expected HTTP/business scenarios được sở hữu tại API Contract §9; bảng trên là traceability kiểm thử, không tạo semantics mới. #1 đã closed ở snapshot 17/12/2026; không suy ra Foundation đã Verified. #12–#14 sở hữu E2E/concurrency/regression.

<a id="wms-verification"></a>
<a id="wms-verification-poc-và-release-gates"></a>
<a id="5-wms-verification-poc-và-release-gates"></a>

## 5. WMS verification, PoC và release gates

Approved = quyết định được người phụ trách dự án duyệt; không đồng nghĩa cả nhóm đã duyệt. Proposed = tên/chữ ký/phân công cần cross-review. Implemented = có mã/migration trong commit xác định. Verified = có bằng chứng chạy đúng môi trường/role. Không suy ra Verified từ Approved hoặc merged. HTTP/business semantics và AS IDs chỉ được định nghĩa tại [API Contract](API_CONTRACT.md); migrations là implementation tái hiện được, schema.sql là snapshot cần kiểm tra drift. Khi có xung đột phải ghi section/Decision ID và giải quyết qua review, không tự đổi quyết định.

| ID | Quyết định |
|---|---|
| R-D02 | Thêm Issue #15 và G8 Production Readiness; production chỉ chạy verification an toàn. |
| R-D12 | Chạy sáu nhóm Supabase PoC sớm, lưu migration tái hiện được và cho phép phát triển song song theo dependency gates. |

<a id="56-six-early-poc-groups-r-d12-all-not-run-independently"></a>
<a id="51-six-early-poc-groups-r-d12-all-not-run-independently"></a>

### 5.1. Six early PoC groups (R-D12; all NOT RUN independently)

| ID | Evidence required on Supabase test | Dependency gate |
|---|---|---|
| POC-01 | Inventory runtime role; provision LOGIN secret ngoài repo nếu cần; chạy chính `createDatabase`/onConnect và check:db; TLS, current_user/session_user, bigint exact, kết nối lại. Ưu tiên Session pooler 5432 cho Express long-lived; direct 5432 nếu mạng hỗ trợ; transaction pooler 6543 chỉ sau test tương thích | G2 / Foundation |
| POC-02 | Tạo NOLOGIN owners, chuyển function ownership bằng deployment role thực tế; kiểm tra quyền CREATE schema/role membership cần lúc deploy, thu hồi quyền dư; không có runtime SET ROLE path; function vẫn chạy sau revoke | G2 / Foundation |
| POC-03 | Public/protected read và mutation fixture hoặc routine thật; owner grants/RLS positive/negative; runtime từ chối direct SELECT/DML/TRUNCATE/DDL/unauthorized EXECUTE/SET ROLE; deny PUBLIC/browser; kiểm tra trigger owner và column ACL | G2 / Foundation |
| POC-04 | Auth signup tạo profile student, metadata giả không nâng role, AS-33 rollback, trusted backfill; owner provisioning riêng nếu khả thi | G3 / #3 |
| POC-05 | Minimal UUID/email projection từ Auth; read owner đúng quyền, runtime không đọc auth.users, không lộ password hash; q/email/total cùng snapshot | G4 / #9 |
| POC-06 | Hai subchecks độc lập: Storage public-read banner, server-only write và safe compensation (#3/#8); counter column grants, trigger compatibility, FOR NO KEY UPDATE và lock order/profile concurrency (#11/#13, phần quyền cơ bản G2) | G2/G3/G4/G6 theo phần liên quan |

Dùng DB test đã được nhóm cấp quyền, không dùng production cho thử nghiệm phá hủy. POC-01–03 là gate Foundation; chạy POC-04–06 sớm song song, chỉ chặn module cần kết quả tương ứng. Ghi evidence: commit/migration IDs, DB version/transport, role, sanitized commands/results, positive/negative assertion, PASS/FAIL/NOT RUN/BLOCKED, cleanup fixtures. Không đưa connection URL chứa password, JWT hoặc secret vào log. Role provisioning secrets riêng môi trường; migration tái hiện schema/role attributes/ACL, inventory drift, clean install + upgrade. Không tự tuyên bố PoC đã pass từ review tĩnh hoặc từ smoke log #20.

<a id="62-invariants--acceptance-examples"></a>
<a id="wms-invariants"></a>
<a id="52-invariants--acceptance-examples"></a>

### 5.2. Invariants / acceptance examples

| ID | Expected invariant/test |
|---|---|
| INV-01 | 0 <= confirmed_count <= capacity; remaining_slots = capacity - confirmed_count |
| INV-02 | At most one active registration per (student, workshop); no simultaneously confirmed/waitlisted |
| INV-03 | Queue rows exactly correspond to DB waiting registrations, FK identity maintained |
| INV-04 | Promotion preserves registration ID and registered_at, sets confirmed_at, ticket only confirmed, clears rank; cancellation preserves history |
| INV-05 | Terminal event cancellation leaves no active registrations; no promotion |
| INV-06 | Old eligible queue served before new arrival; skip ineligible without removing rank |
| INV-07 | Key uniqueness per (student, workshop, key), replay same known normalized payload returns same ID; legacy mismatch 409; rollback retains no new key |
| INV-08 | All tentative writes rollback on business/unexpected failure, including AS-26 |
| INV-09 | Deadline/start decided at post-lock time; timestamp regression cannot corrupt history |
| INV-10 | Counts, rank, total, data from same read snapshot and read_at |

AS-26 regression: capacity=2, A confirmed, B waiting eligible, C accept_waitlist=false. Tentatively promote B, C sees FULL -> 409, entire transaction rolls back; B remains waiting, one slot remains. This is approved v1 behavior, not an invitation to split promotion into a background transaction.

<a id="9-verification-matrix-and-release-gates"></a>
<a id="53-verification-matrix-and-release-gates"></a>

### 5.3. Verification matrix and release gates

| Gate | Required evidence | Owner |
|---|---|---|
| G0 Architecture | 47 decisions + 12 refinements preserved, IC-01–11 freeze or explicit blocked owners/criteria, docs reviewed | team |
| G1 Core | PR #20 merged, #6 closed; P2/P3 resolved by static review; author reports 17/17 tests + build, earlier smoke logs. Independent runtime/CI verification not established by merge | #6 / integration |
| G2 Foundation | POC-01–03, actual runtime/owner RLS and grants, denied base SELECT/DML/TRUNCATE/SET ROLE/DDL/unauthorized EXECUTE, PUBLIC/browser denial, counter ACL + trigger behavior, schema migration clean/upgrade | foundation |
| G3 Sprint 1 | Auth valid/invalid/expired, guest public optional token, profile missing, provisioning/AS-33/backfill POC-04, banner storage subcheck POC-06, two owners isolation where applicable, actual create/list/detail runtime | #3/#5/#7 |
| G4 Module | per-RPC positive/negative permissions, scoped read and errors, role recheck, same snapshot, rollback, idempotency, CSV/email/banner, POC-05/06 relevant subchecks, CORS exposed header | #8/#9/#10/#11 |
| G5 E2E | full FIFO loop, UI refetch, two sessions <=10s commit-to-visible, cancellation/close/reopen, no PII exposure | #12 |
| G6 Stress | 20–50 competitors, both consent cases, same key/different key concurrency, lock cutoff, invariants, sanitized concurrency report | #13 |
| G7 Regression | empty queue/withdraw/retry, Unicode/filter, malformed JSON, >256KiB PAYLOAD_TOO_LARGE, wrong media, banner boundary, stale response, logout, responsive; clock regression simulation if feasible (otherwise explicitly unverified) | #14 and module owners |
| G8 Production Readiness | #13/#14 accepted; reviewed migration versions, runtime secret + roles/grants/RLS inventory, TLS/pooler, CORS_ORIGIN, SUPABASE_BANNER_BUCKET/public access, safe health/Auth/read and isolated authorized mutation smoke, demo seed, deployment URL and rollback procedure; no destructive tests | #15 / whole team |

A mock test may prove HTTP mapping, not actual DB permissions. DB test must connect using wms_app_runtime, inspect actual function owners and exercise success + denied operations (including wrong actor/owner in allowed routine). Do not test by using service_role and assume runtime works. Run full negative permission tests only in test/staging DB with isolated fixtures and safe rollback. Production G8 uses read-only catalog/effective privilege checks and controlled smoke on isolated demo fixtures where approved; no destructive DML/DDL probes, stress test, clock changes or broad user operations on production. Verify deployment env secrets (not in FE bundle/repo), demo data free of real PII, record sanitized evidence and cleanup/rollback plan. Use at least two students, two organizers and guest, distinct ownership, fixture data and deterministic assertions. For actual runtime failure, report error ID and evidence without credentials. If environment missing, mark BLOCKED/NOT RUN. No approval of runtime merely from design, code inspection or author-provided smoke logs.

Trạng thái consolidation: POC-01–POC-06 NOT RUN; G0 tài liệu đã tích hợp nhưng IC chưa freeze và còn cross-review; G1 merge confirmed, runtime chưa independently verified; G2–G8 NOT RUN/BLOCKED theo dependency. Không chạy database PoC hoặc production checks trong thay đổi docs này.

## 6. Issue #3 evidence boundary

Implementation baseline: `8b468c6`. The project user froze the #3 interfaces documented in [backend README §6](../backend/README.md#6-issue-3-integration-status); full G0 cross-review remains pending. Unit/HTTP tests with injected dependencies and browser tests with HTTP fixtures verify only application behavior, never actual PostgreSQL permissions, signup provisioning or Storage configuration.

Read-only TEST catalog inventory on 17/12/2026: PostgreSQL 17.12; all four WMS tables have RLS enabled; named Foundation roles, `wms` routines and provisioning triggers on `auth.users` were absent. The inventory connection was not the runtime login. No schema/ACL/Auth/Storage changes or application-data queries were performed during inventory. G2/POC-01–03 and G3/POC-04/POC-06 remain BLOCKED pending the Foundation owner, roles/RPCs and test actors/configuration. POC-06 Storage and DB subchecks must have separate evidence; POC-05 is not a #3 blocker.

`backend/test/issue3.test.mjs` covers token/profile/role/ownership errors, middleware precedence, create validation/Unicode/time/capacity, bigint limits, parameterized RPC calls, response projection, error mapping and banner compensation/uncertain commits. Existing core HTTP regression remains in `core.test.mjs`. Frontend tests cover auth generations/logout/account scope, create validation, double-submit and banner-only retry/unknown outcome. Browser fixtures exercise SDK login/signup, confirmation, guards, form, retry and responsive widths. See [verification commands](../backend/README.md#62-verification-commands); actual run results belong in the local implementation report/review evidence, not a new canonical report specification.

The opt-in runtime scaffold must report BLOCKED for missing approved credentials/fixtures. A future PASS from that subset is insufficient for AS-33 rollback, all G2 privileges, full POC-06 compatibility or full G3 (#5/#7 list/detail are outside #3 scope). No production probes are part of this implementation.


### 6.1. PR #25 review regression boundaries

Review remediation adds application-level checks for F01–F06: dual deployment activation flags with strict no-store handshake; durable per-actor pending/unknown intent and Web Locks; logout suspension/retry/reload/cross-tab token isolation; exact TEST target binding with dedicated server; bounded full image/frame decoding, PNG integrity and native timeout/queue cleanup; single mobile HTML alert with no DOM nesting warning. The user approved the operational limits in [backend README §6.3](../backend/README.md#63-pr-25-remediation-activation-durable-state-and-image-safety), including sharp, 16,000,000 total frame pixels, 5s hard decode deadline and 2 active/2 queued jobs with 2s queue wait. These limits supplement safe upload validation without editing API Contract or the frozen SQL interfaces.

Keep all 17 core regressions and original frontend cases. Test fixture PNG formerly labeled valid was found corrupt by strict decoding: retain it as a negative case and use an encoder-generated valid PNG for positive/max-size cases. Actual commands/results and per-finding evidence are recorded only in the local review report. No real Auth signup, Storage operation, database mutation or migration is authorized merely by passing these tests; G2/G3 and Issue #3 remain incomplete.

PR #25 final follow-up adds stale-click compare-and-set tests (including same intent/phase with newer revision), delayed peer logout-removal delivery after replacement login, explicit rejection of intact/corrupt one-/multi-frame APNG with separate default image, exact decoded frame-stack dimensions, and merged PR #21 Chromium catalog/detail/registration tests. Combined browser regression checks guest/organizer denial, student booking, explicit waitlist consent, account-switch ticket isolation, pending response abort/ignore and default-off mock demo preservation. Runtime gates remain BLOCKED.

PR #25 hardening R25-06–08: SPA A→B→A under the same actor must remount registration scope by workshop ID; late success/error/finally cannot alter the successor, even if transport ignores abort. `backend/test/deadlines.test.mjs` uses real loopback HTTP and the locked Storage SDK for trickle/stall/disconnect, abort/response-body deadlines, scheduler recovery and cleanup after disconnected RPC. A controlled PostgreSQL wire fixture tests the actual pg driver’s timeout/socket retirement/replacement; it does not prove real PostgreSQL rollback or pooler statement cancellation. Body total/inactivity 15s/5s, upload/cleanup 15s/5s, client DB deadline 10s, connection acquisition 5s; server-side statement_timeout/CancelRequest through pooler remains BLOCKED pending isolated TEST verification. Existing image/size/precedence/compensation regressions remain mandatory.

R25-09 security tooling baseline: Node24 with Vitest/@vitest/mocker **4.1.12** (stable, supports the existing Vite **6.4.6**). Tinypool is no longer in the resolved tree; no forced transitive override or unrelated production/Vite/React/TypeScript upgrade. The existing 50 frontend unit cases run unchanged. Verify all four GHSA-82fw-gwwq-j7x9, GHSA-qxg6-89mg-rqv8, GHSA-5gmw-xhrv-c9v3, GHSA-85c8-ppgw-ccpr against both the resolved tree and a fresh full audit, as well as production-only audits for both packages. Registry unavailability is BLOCKED, not an audit PASS.

R25-10: `.github/workflows/ci.yml` runs secret-free Linux/Node24 backend and frontend jobs on pull requests and pushes to main: clean installs, backend strict build/unit/HTTP/transport regressions, frontend typecheck/unit/build, native sharp import and full/production audits. Official checkout/setup-node actions are pinned to immutable v6 commit SHAs, read-only contents permission, persisted checkout credentials disabled and 15-minute job bounds. No runtime Supabase/PG, browser job, deployment or repository-policy changes. All three Chromium fixture suites remain mandatory local evidence; only successful GitHub check runs at the final HEAD count as CI PASS.

PR #25 reviewer follow-up R25-11–15: retain baseline tests; real pg wire fixtures repeat30 ordinary PostgreSQL errors and prove bounded reuse after idle ReadyForQuery, distinguish actual server errors from EPIPE/timeout/fatal/class08 and await pool-owned local retirement. Connection disposition must not widen business rollback mapping. New browser suite `frontend/test/browser-wp0.mjs` checks one public shell around organizer loading/denied/disabled/error/logout states, absent private children, mobile single alert, minimal clipboard details with no mutation, blocked unknown reload, selected-role DEV-only fixtures/API+SDK isolation and production-negative preview. Windows CI must run actual sharp child worker tests, not only parent import; report exact-head native evidence separately from Linux simulation. Global G0/G2/G3 remain gated.

Unified draft review regressions U26-01/02/U28-01: disposable clean/upgrade suites deliberately reproduce global PUBLIC EXECUTE despite schema-local REVOKE, verify atomic explicit ACL for the actual deployer and each proposed creator, reject preexisting membership/attribute/ownership/table/column/function drift, and compare ECMAScript whitespace/code-point normalization with SQL eligibility/provision/backfill. PASS LOCAL does not certify Supabase defaults, all Unicode collations, submicrosecond policy or G2/G3. No remote mutations are authorized.

Trang T26 local regression adds explicit counter INSERT(default0)/UPDATE denial, default omission positive control, exact FIFO registration identities for joined_at ties/re-ranking/inactive exclusion, draft/absent projection candidate and actual profile writer/blocker observation. Managed non-super CREATEROLE auto-membership drift and Auth trigger installer TRIGGER/EXECUTE/dispatcher privileges are local PoCs only. T26-01 projection contract and T26-04 profile UPDATE/locking remain proposed pending owner/consumer review; no shared freeze or actual Supabase readiness follows.
WP5 independent verification adds secret-free Chromium orchestration/CI for four suites and production-negative DEV preview, fail-closed internal evidence/configuration integrity preflight (not actual readiness), a50-request loopback scheduler harness and real default-off server-process SIGTERM smoke. Existing Linux jobs/Windows worker remain. Local fixture/load/shutdown proof must not be labeled Render/production capacity, actual business-process shutdown, Supabase PoC or G2/G3. Preflight requires operator-reviewed target-specific evidence and does not activate features. See backend README§6.5 for invocation and nominal stage/proxy budget limitations.

U27-01 regression: readiness evidence is bound to exact project/revision/host/port/transport/TLS. Negative fixtures cover same-project direct/session/transaction mismatch, require/missing/duplicate/conflicting TLS modes, stale artifact revision, migration duplication/order and checksum drift. Metadata/hash integrity is not actual readiness or G2/G3 evidence; operator-reviewed remote tests remain BLOCKED.

Trang T28-01/02 application follow-up: all six Create Workshop text fields reject NUL/unpaired UTF-16 surrogates before RPC, preserving valid emoji/trim/optional/null/role precedence. Shared field validator is available for future edit consumers; no generic database-error remapping. Multipart compound regression is split into labeled media/query, JPEG/WebP, truncated image, exact5MiB and oversized/over-framing cases, consuming successful responses. Windows HTTP CI runs these actual routes on Node24.16.0 and supported Node24. Windows24.16/current24 independently reproduced ECONNRESET on6MiB over-framing input. Bounded overflow discard retains original clocks/admission and never buffers or parses discarded input; finite oversize returns413, hard discard-cap/stalled/disconnected input aborts explicitly. No retry/swallow or file/memory limit increase; see backend README. Actual Supabase runtime remains blocked.


D26-01b local candidate coverage: reproduce the exact broad public-function REVOKE42501 and retain owner/grantor/current/session/effective ACL before/after; compare authorized existing-owner narrow ACL phase with exact-deny alternative under unchanged preflight and same-transaction assertions. Adversarial EXECUTE/PUBLIC/default/membership/counter-column grants reject; non-super020/030 installation, trigger/backfill, final RLS/ACL/schema and success/failure cleanup are asserted. Accepted010 and historical migrations remain unchanged; both policies require owner approval. Managed040 and actual Supabase verification are separate NOT RUN/blocked scopes.

Unified WP3/WP4 local evidence is maintained by `node backend/tools/local-foundation.mjs --issue3`: four frozen SQL drafts on actual runtime login, clean/upgrade, exact JSONB/text IDs, guard precedence, atomic failures and explicit observed workshop lock waits/role/lifecycle recheck. Baseline FK/counter checks under both lock modes do not freeze R-D09; profile locks/grants remain owner review items. Real local HTTP→RPC integration uses explicitly fake Auth/Storage; invalid post-commit output preserves the referenced fixture object. Local SQL/cancel success is not actual Supabase Auth/AS-33/pooler/Storage or G2/G3. Drafts remain outside applied migrations and require Foundation/IC approval before integration.

WP4/WP6 operator preparation: `backend/tools/poc-readonly.mjs --plan` and the SQL draft operator handoff cover POC01–04, separate POC06 Storage/DB, server/pooler and provider controls. Approved read-only mode validates isolated target/transport/TLS and pre-existing verified actors; it contains no signup, Storage write, migration or provider mutation and always reports partial subchecks. Actual signup/AS33/backfill, Storage write/anon denial, owner transfer, remote lock/cancel proof and full runtime acceptance require operator-approved fixtures/evidence and remain BLOCKED. Trusted reconciliation requires settled transaction and DB reference evidence; absence/stale list/preview is never rollback proof, and known-ID journal cannot be reset into a new create. Automatic recovery/cross-device exactly-once need separate contract approval.

U28-01/02 regressions: actual create SQL is compared with TS for whitespace/code-point boundaries and six-digit timestamps; finer PostgreSQL rounding is documented rather than changing HTTP precision. Read-only approval rejects another checkout SHA, absent deployed-DB attestation, target/TLS mismatch, dirty or stale source/build receipt and changed dist bytes before connection. CLI negative test runs without remote configuration. Receipt/source provenance is distinct from operator-attested database deployment; G2/G3 remain BLOCKED.

U28-03: ordinary backend build must pass from an isolated source context without Git and delete stale dist/receipt. The separate `build:verified` command must create valid provenance from a clean Git fixture; missing/stale/tampered/dirty provenance and changed output reject. Actual read-only CLI negative tests instrument DB socket/Auth fetch transports and require zero connection attempts. After any ordinary build, operator must rerun verified build. These are local provenance regressions, not remote runtime certification. Stacked integration procedure is in the Issue3 operator handoff; shared target helper is identical to #27 and both appended test-documentation sections must survive integration.

Trang T28 SQL clean/upgrade: invalid PostgreSQL text must return400 with no create RPC/new row; valid emoji and ordinary control return201. Direct wrong-owner banner mutation retains banner_path/updated_at. Counter/FK compatibility observes actual writer/blocker before releasing either candidate lock, not fixed80ms. Timestamp matrix intentionally records current TS/SQL differences; Z+seconds+max6 proposal is not enforced before shared approval. Actual Auth/Storage remain fixture-only; G2/G3 blocked.


DEC-04 approved parity regression: public API/sharedTS/040 require uppercase UTCZ+seconds+optional1–6 fraction, valid Gregorian0001–9999; reject offsets/minute/lowercase/whitespace/7+ fractions/calendar/time/null/type errors. HTTP rejects before RPC/no new row; direct SQL clean/upgrade W1015/no new row; exact microsecond order/round-trip, equivalent trailing zero instants and deadline=start retained. from/to/edit and other modules receive shared-validator handoff, not claimed implemented. DEC-06 inventory config/provenance/target gates and local read-only catalog DRIFT classification are tested without remote access. Managed Exact-deny LOCAL CANDIDATE040 now joins010/020/030 on clean/upgrade, runtime-role HTTP+fake Auth/Storage after cleanup, phase ledger/failed040 rollback and residual lifecycle checks; actual hosted inventory/040/G2/G3 remain blocked.


### Issue #3 candidate verification delta — 21/12/2026

The completion review bundle is the per-run evidence source; historical green CI is not reused for the new source. Targeted strict JSON/manifest, helper-context, collector guards, gate records and rollback rehearsal tests precede final full regression. Full backend/frontend/build and four Chromium fixtures cover the accepted app slice; Chromium fake endpoints are not actual Auth/DB acceptance. Windows worker/two HTTP jobs require new exact-HEAD CI and cannot be certified from Linux. Default flags stay false.

| Coverage | Local candidate assertion | Actual TEST status |
|---|---|---|
| L1/H04 | Restricted creator, exact four ADMIN-only edges, temporary authority cleanup and credential lifecycle | BLOCKED_AUTHORITY; fixture superuser is not a provider actor |
| L2/H01 | Exact helper/body/context binding; changed wrapper/CREATE/claims/dependencies fail closed; raw DRIFT retained | E1.7.4 private body/path review required |
| L3/H02 | Event analogue before/revoke/restore, exact PUBLIC-only projection and rollback rehearsal | Separate E4/E5 approvals, actual expected dependency/effective-right delta required |
| L4/AS33 | NEW-only provisioning and local failed Auth-table insert rollback; forged role ignored | Actual provider failed-signup AS33 NOT_RUN |
| L5 | Old true/NULL dry runs → trusted count-only SQL; false → separate operator insert/idempotency; private runtime/browser bridge absent | Backfill authorization and historical count/cleanup required |
| L6 | Committed trigger compensation analogue is distinct from signup rollback | Supported actor over actual auth.users not proven |
| L7/POC01–03 | Accepted and managed candidate clean/historical010→040; runtime RPC/ACL/counter/profile locks | G2 NOT_RUN |
| POC04/06/B08/B09 | Existing local Auth/Storage transport, HTTP→RPC, lock/deadline tests reused | Provider signup/isolation, real Storage and pooler remote termination/visibility NOT_RUN |

No test is relabeled as Hosted PASS. Global FIFO, other issue APIs and production/load acceptance remain with their original owners. See [operator handoff](../database/drafts/issue3/OPERATOR_HANDOFF.md#issue3-completion-candidate) and completion evidence for exact commands, failures and limitations.
