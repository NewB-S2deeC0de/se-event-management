# NHẬP MÔN CÔNG NGHỆ PHẦN MỀM

## MỤC LỤC

- [1. Bảng đánh giá thành viên](#1-bảng-đánh-giá-thành-viên)
- [2. Mô hình quan niệm](#2-mô-hình-quan-niệm)
  - [2.1. Sơ đồ thực thể nghiệp vụ](#21-sơ-đồ-thực-thể-nghiệp-vụ)
  - [2.2. Quan hệ và lực lượng kết hợp](#22-quan-hệ-và-lực-lượng-kết-hợp)
  - [2.3. Ràng buộc nghiệp vụ](#23-ràng-buộc-nghiệp-vụ)
- [3. Thiết kế kiến trúc](#3-thiết-kế-kiến-trúc)
  - [3.1. Kiến trúc tổng thể](#31-kiến-trúc-tổng-thể)
  - [3.2. Cây phân rã hệ thống theo chiều dọc](#32-cây-phân-rã-hệ-thống-theo-chiều-dọc)
  - [3.3. Mô tả các thành phần và giao tiếp](#33-mô-tả-các-thành-phần-và-giao-tiếp)
  - [3.4. Các điểm đặc biệt trong kiến trúc](#34-các-điểm-đặc-biệt-trong-kiến-trúc)
  - [3.5. Đáp ứng yêu cầu phi chức năng](#35-đáp-ứng-yêu-cầu-phi-chức-năng)
  - [3.6. Bảng đối chiếu và chuẩn hóa thiết kế với tài liệu yêu cầu](#36-bảng-đối-chiếu-và-chuẩn-hóa-thiết-kế-với-tài-liệu-yêu-cầu)
- [4. Thiết kế dữ liệu](#4-thiết-kế-dữ-liệu)
  - [4.1. Sơ đồ dữ liệu](#41-sơ-đồ-dữ-liệu)
    - [4.1.1. Cơ sở và định hướng thiết kế dữ liệu](#411-cơ-sở-và-định-hướng-thiết-kế-dữ-liệu)
    - [4.1.2. Sơ đồ thực thể – liên kết (ERD)](#412-sơ-đồ-thực-thể--liên-kết-erd)
    - [4.1.3. Phân tích các mối quan hệ giữa các bảng](#413-phân-tích-các-mối-quan-hệ-giữa-các-bảng)
    - [4.1.4. Phân tích các quyết định thiết kế dữ liệu](#414-phân-tích-các-quyết-định-thiết-kế-dữ-liệu)
    - [4.1.5. Các ràng buộc toàn vẹn dữ liệu](#415-các-ràng-buộc-toàn-vẹn-dữ-liệu)
    - [4.1.6. Đối chiếu mô hình dữ liệu với yêu cầu hệ thống](#416-đối-chiếu-mô-hình-dữ-liệu-với-yêu-cầu-hệ-thống)
  - [4.2. Đặc tả dữ liệu](#42-đặc-tả-dữ-liệu)
    - [4.2.1. Bảng users — hồ sơ và vai trò người dùng](#421-bảng-users--hồ-sơ-và-vai-trò-người-dùng)
    - [4.2.2. Bảng workshops — thông tin workshop](#422-bảng-workshops--thông-tin-workshop)
    - [4.2.3. Bảng registrations — lượt đăng ký của người dùng](#423-bảng-registrations--lượt-đăng-ký-của-người-dùng)
    - [4.2.4. Bảng waiting_list — mục hàng chờ FIFO](#424-bảng-waiting_list--mục-hàng-chờ-fifo)
    - [4.2.5. Chỉ mục, trigger và quyền truy cập](#425-chỉ-mục-trigger-và-quyền-truy-cập)
    - [4.2.6. Quy tắc phối hợp xử lý giữa CSDL và tầng Backend/RPC](#426-quy-tắc-phối-hợp-xử-lý-giữa-csdl-và-tầng-backendrpc)
  - [4.3. Trạng thái schema và runtime](#43-trạng-thái-schema-và-runtime)
- [5. Kiến trúc được duyệt và ranh giới tin cậy](#5-kiến-trúc-được-duyệt-và-ranh-giới-tin-cậy)
  - [5.1. System architecture](#51-system-architecture)
- [6. Database Foundation và quyền truy cập](#6-database-foundation-và-quyền-truy-cập)
  - [6.1. Target roles and access matrix](#61-target-roles-and-access-matrix)
  - [6.2. RLS and SECURITY DEFINER](#62-rls-and-security-definer)
  - [6.3. Auth email projection (blocking PoC for #9)](#63-auth-email-projection-blocking-poc-for-9)
  - [6.4. Migration stages](#64-migration-stages)
  - [6.5. Auth profile provisioning (R-D04/R-D05)](#65-auth-profile-provisioning-r-d04r-d05)
- [7. Consistency, snapshot và transaction protocol](#7-consistency-snapshot-và-transaction-protocol)
  - [7.1. Mutation transaction protocol](#71-mutation-transaction-protocol)
  - [7.2. Read snapshot protocol](#72-read-snapshot-protocol)
- [8. Frontend lifecycle và Storage adapter](#8-frontend-lifecycle-và-storage-adapter)
  - [8.1. Storage compensation](#81-storage-compensation)
  - [8.2. Frontend integration contract](#82-frontend-integration-contract)


**TÀI LIỆU THIẾT KẾ — Workshop Management System**

<a id="bảng-đánh-giá-thành-viên"></a>

<a id="1-bảng-đánh-giá-thành-viên"></a>

## 1. Bảng đánh giá thành viên

| MSSV | Họ Tên | % đóng góp (tối đa 100%) | Chữ ký |
| :--- | :--- | :--- | :--- |
| 24120164 | Nguyễn Thế Anh | 25% | |
| 24120172 | Bùi Quốc Đạt | 25% | |
| 24120469 | Chế Nguyễn Thùy Trang | 25% | |
| 24120370 | Trần Thị Lợi | 25% | |

<a id="mô-hình-quan-niệm"></a>

<a id="2-mô-hình-quan-niệm"></a>

## 2. Mô hình quan niệm

> **Người thực hiện: Bùi Quốc Đạt — 24120172.**

<a id="21-sơ-đồ-thực-thể-nghiệp-vụ"></a>

### 2.1. Sơ đồ thực thể nghiệp vụ

Mô hình mô tả cách sinh viên đăng ký workshop, cách người phụ trách quản lý workshop và cách hệ thống theo dõi từng lượt đăng ký. Sinh viên và người phụ trách là hai vai trò người dùng trong phạm vi mô hình.

```mermaid
erDiagram
    SINH_VIEN ||..o{ DANG_KY : "tạo"
    WORKSHOP ||..o{ DANG_KY : "tiếp nhận"
    NGUOI_PHU_TRACH ||..o{ WORKSHOP : "quản lý"
```

*Hình 2.1. Mô hình quan niệm của hệ thống quản lý workshop. `||` biểu thị đúng một và `o{` biểu thị từ không đến nhiều. Đường nét đứt (`..`) biểu thị quan hệ không định danh.*

| Thực thể | Ý nghĩa và thông tin chính |
| :--- | :--- |
| Sinh viên | Người có thể đăng ký workshop và theo dõi trạng thái các lượt đăng ký của mình. |
| Người phụ trách | Người dùng có vai trò Ban tổ chức, được quyền quản lý các workshop do mình phụ trách. |
| Workshop | Sự kiện có tên, thời gian, địa điểm, đơn vị tổ chức, sức chứa, điều kiện tham gia và thời hạn đăng ký. Khoa hoặc câu lạc bộ được ghi ở thuộc tính Đơn vị tổ chức. |
| Đăng ký | Một lượt yêu cầu tham gia của một sinh viên vào một workshop. Lượt đăng ký có thời điểm ghi nhận và trạng thái **Chính thức**, **Đang chờ** hoặc **Đã hủy**. Lượt đang chờ có thời điểm vào hàng. Lượt đã hủy được giữ trong lịch sử cùng lý do hủy. Với lượt **Chính thức**, mô hình cho phép ghi nhận việc tham dự khi workshop diễn ra, gồm thời điểm và người thực hiện điểm danh. Phạm vi triển khai chức năng điểm danh còn chờ nhóm xác nhận. |

<a id="22-quan-hệ-và-lực-lượng-kết-hợp"></a>

### 2.2. Quan hệ và lực lượng kết hợp

| Quan hệ | Diễn giải |
| :--- | :--- |
| Sinh viên tạo Đăng ký | Một sinh viên có thể có từ không đến nhiều lượt đăng ký. Mỗi lượt đăng ký thuộc đúng một sinh viên. |
| Workshop tiếp nhận Đăng ký | Một workshop có thể có từ không đến nhiều lượt đăng ký. Mỗi lượt đăng ký thuộc đúng một workshop. |
| Người phụ trách quản lý Workshop | Một người phụ trách có thể quản lý từ không đến nhiều workshop. Mỗi workshop thuộc phạm vi quản lý của đúng một người phụ trách. |

<a id="23-ràng-buộc-nghiệp-vụ"></a>

### 2.3. Ràng buộc nghiệp vụ

1. **Lịch sử đăng ký.** Một sinh viên có thể có nhiều lượt đăng ký trong lịch sử cho cùng một workshop, nhưng có tối đa một lượt còn hiệu lực tại một thời điểm. Lượt còn hiệu lực có trạng thái **Chính thức** hoặc **Đang chờ**. Nếu sinh viên tự hủy rồi đăng ký lại hợp lệ, hệ thống tạo lượt mới và giữ lượt đã hủy trong lịch sử.
2. **Sức chứa và hàng chờ.** Số lượt **Chính thức** của workshop không vượt quá sức chứa. Khi workshop còn tiếp nhận và sinh viên đáp ứng điều kiện tham gia, hệ thống ưu tiên xử lý các lượt **đang chờ** theo thứ tự FIFO. Nếu vẫn còn suất, hệ thống ghi nhận lượt đăng ký mới ở trạng thái Chính thức. Nếu hết suất, chỉ ghi vào cuối hàng chờ khi accept_waitlist=true đã được sinh viên xác nhận; false trả WORKSHOP_FULL và rollback. Đã ở queue thì chuyển suất không yêu cầu xác nhận lại.
3. **Chuyển suất theo FIFO.** Sinh viên chỉ được hủy lượt đăng ký **Chính thức** hoặc rút khỏi hàng chờ trước giờ workshop bắt đầu. Khi có lượt đăng ký chính thức được hủy hợp lệ hoặc khi Ban tổ chức tăng sức chứa, hệ thống tự động chuyển các lượt đủ điều kiện sang **Chính thức** theo thứ tự FIFO cho đến khi hết suất trống hoặc hết người chờ đủ điều kiện, với điều kiện workshop chưa bị hủy và chưa bắt đầu. Các lượt chưa đủ điều kiện được bỏ qua trong lần xét hiện tại và giữ nguyên trạng thái **Đang chờ**. Sinh viên được chuyển suất giữ nguyên lượt đăng ký ban đầu. Việc rút khỏi hàng chờ chỉ loại lượt đó khỏi hàng và không giải phóng suất chính thức.
4. **Hủy workshop.** Ban tổ chức chỉ được hủy workshop mình phụ trách trước giờ workshop bắt đầu. Khi workshop bị hủy, hệ thống ngừng nhận lượt đăng ký mới và dừng chuyển suất cho workshop đó. Các lượt **Chính thức** và **Đang chờ** của workshop được chuyển sang **Đã hủy** với lý do *Workshop bị hủy*. Hệ thống giữ lịch sử đăng ký.

**Ví dụ đối chiếu.** Workshop có một suất. An đã có suất chính thức và Bình đang chờ. Nếu An hủy hợp lệ và workshop còn cho phép bổ sung, lượt của An chuyển sang **Đã hủy** và lượt hiện tại của Bình chuyển sang **Chính thức**. Nếu Ban tổ chức hủy workshop, các lượt còn hiệu lực của workshop đó chuyển sang **Đã hủy** và không có lượt nào được chuyển suất.

<a id="thiết-kế-kiến-trúc"></a>

<a id="3-thiết-kế-kiến-trúc"></a>

## 3. Thiết kế kiến trúc

> **Người thực hiện: Nguyễn Thế Anh — 24120164.**

<a id="31-kiến-trúc-tổng-thể"></a>

### 3.1. Kiến trúc tổng thể

Workshop Management System là ứng dụng web theo kiến trúc Client–Server, được tổ chức thành ba tầng logic: Presentation (Frontend), Business (Backend) và Data (PostgreSQL trên nền tảng Supabase). Thiết kế này cụ thể hóa kiến trúc hệ thống đã đề xuất trong tài liệu *Project Proposal*, kết hợp hợp đồng giao tiếp REST API và mô hình dữ liệu quan hệ nhằm đáp ứng đầy đủ các yêu cầu chức năng (`FR-01`–`FR-12`), yêu cầu phi chức năng (`NFR-01`–`NFR-06`) và quy định nghiệp vụ (`BR-01`–`BR-08`).

```mermaid
flowchart TB
    ST["Sinh viên"] --> FE["Frontend web responsive"]
    ORG["Ban tổ chức"] --> FE
    FE <-->|"Supabase Auth SDK: session, JWT (Email/Password demo; OAuth sau)"| AUTH["Supabase Auth"]
    FE <-->|"HTTPS / REST / JSON / Bearer JWT"| BE["Backend web service"]
    BE <-->|"Xác minh token và ánh xạ identity"| AUTH
    BE <-->|"Truy vấn / DB transaction & atomic RPC"| DB[("Supabase PostgreSQL")]
    BE <-->|"Upload / dọn ảnh banner"| STORE["Object Storage (Supabase Storage)"]
```

*Hình 3.1. Kiến trúc tổng thể của hệ thống Workshop Management System. Mũi tên giữa Backend và Supabase Auth thể hiện việc xác minh chữ ký JWT theo cấu hình định danh và đồng bộ hồ sơ người dùng khi cần.*

* **Tầng Presentation (Frontend):** Giao diện web responsive chạy trên trình duyệt, tương tác trực tiếp với Supabase Auth SDK để xử lý đăng nhập, quản lý phiên và làm mới token. Đối với toàn bộ dữ liệu nghiệp vụ, Frontend chỉ giao tiếp qua REST API của Backend và tuyệt đối không truy cập trực tiếp vào cơ sở dữ liệu.
* **Tầng Business (Backend):** Đóng vai trò trung tâm điều phối nghiệp vụ, xác thực JWT, kiểm tra phân quyền theo vai trò (`student` / `organizer`) và quyền sở hữu dữ liệu, thực thi đăng ký, FIFO và roster/CSV; điểm danh online hoãn sau v1.
* **Tầng Data & Dịch vụ hỗ trợ:** Sử dụng PostgreSQL trên Supabase để lưu trữ dữ liệu có cấu trúc kèm các ràng buộc toàn vẹn ở mức CSDL; sử dụng Supabase Storage (Object Storage) làm dịch vụ lưu trữ tệp ảnh banner của workshop dưới sự kiểm soát của Backend.

| Thành phần triển khai | Công nghệ / Phương án kỹ thuật | Căn cứ thiết kế |
| :--- | :--- | :--- |
| Frontend | Website responsive; triển khai trên Render Static Site | Đáp ứng `NFR-01`, `NFR-02` |
| Backend | REST API chuẩn `/api/v1` (modular monolith); triển khai trên Render Web Service | Đáp ứng `FR-01`–`FR-12`, `NFR-03` |
| Xác thực & Định danh | Supabase Auth SDK (Email/Password demo; Microsoft OAuth giai đoạn sau); Backend xác minh Bearer JWT | Đáp ứng `FR-09`, `NFR-05` |
| Cơ sở dữ liệu | Supabase PostgreSQL (khóa ngoại, chỉ mục, ràng buộc CHECK, trigger đồng bộ và Row Level Security) | Đáp ứng `NFR-04`–`NFR-06` |
| Lưu trữ tệp tin | Supabase Storage (Public-read bucket banner sau POC-06) | Đáp ứng `FR-03`, `FR-10` |

Ba tầng trên thể hiện sự phân tách trách nhiệm logic của hệ thống. Backend được tổ chức theo mô hình đơn khối phân module (modular monolith) nhằm bảo đảm toàn bộ luồng xử lý tranh chấp suất và chuyển đổi danh sách chờ FIFO diễn ra trong cùng một phạm vi giao dịch nhất quán.

---

<a id="32-cây-phân-rã-hệ-thống-theo-chiều-dọc"></a>

### 3.2. Cây phân rã hệ thống theo chiều dọc

```mermaid
flowchart TD
    SYS["Workshop Management System"]
    SYS --> FE["1. Frontend"]
    SYS --> BE["2. Backend"]
    SYS --> DATA["3. Dữ liệu và dịch vụ hỗ trợ"]
    FE --> F1["1.1. Layout chung, đăng nhập / đăng ký tài khoản"]
    FE --> F2["1.2. Danh sách, tìm kiếm, lọc và xem chi tiết workshop"]
    FE --> F3["1.3. Đăng ký, theo dõi danh sách chờ, hủy và Workshop của tôi"]
    FE --> F4["1.4. Tạo/sửa workshop, upload banner, đóng/mở đăng ký, hủy sự kiện"]
    FE --> F5["1.5. Quản lý danh sách tham gia và xuất CSV"]
    BE --> B1["2.1. REST API core, validation, error handler, health check"]
    BE --> B2["2.2. Xác thực JWT, phân quyền RBAC và kiểm tra sở hữu"]
    BE --> B3["2.3. Quản lý vòng đời workshop và kiểm tra điều kiện tham gia"]
    BE --> B4["2.4. Đăng ký, kiểm soát sức chứa và chống trùng (Idempotency)"]
    BE --> B5["2.5. Điều phối danh sách chờ FIFO và tự động chuyển suất"]
    BE --> B6["2.6. Quản lý danh sách tham gia và xuất báo cáo CSV"]
    BE --> B7["2.7. Data Access (pg.Pool / Read & Mutation RPC, Storage Adapter)"]
    DATA --> AUTH["3.1. Supabase Auth (auth.users)"]
    DATA --> DB["3.2. PostgreSQL"]
    DATA --> STORAGE["3.3. Supabase Storage"]
    DB --> U["users"]
    DB --> W["workshops"]
    DB --> R["registrations"]
    DB --> Q["waiting_list"]
```

*Hình 3.2. Cây phân rã chức năng hệ thống theo chiều dọc. `auth.users` là bảng định danh do Supabase Auth quản lý, tách biệt với bốn bảng nghiệp vụ của ứng dụng.*

---

<a id="33-mô-tả-các-thành-phần-và-giao-tiếp"></a>

### 3.3. Mô tả các thành phần và giao tiếp

Toàn bộ các endpoint nghiệp vụ sử dụng tiền tố `/api/v1` (ngoại trừ endpoint kiểm tra trạng thái hệ thống `/health` và các lệnh gọi trực tiếp tới Supabase Auth SDK). Dữ liệu trao đổi sử dụng định dạng JSON UTF-8 theo quy ước đặt tên `snake_case`, bọc trong cấu trúc chuẩn `{"data": ...}`, danh sách đi kèm đối tượng `pagination` (`page`, `limit`, `total`), và thông báo lỗi chuẩn hóa gồm `error.code`, `error.message` cùng mảng chi tiết `error.details` (nếu có). Mọi mốc thời gian sử dụng chuẩn ISO 8601 UTC và được chuyển đổi sang múi giờ địa phương tại giao diện người dùng.

| Thành phần | Trách nhiệm và giao tiếp API | Yêu cầu đáp ứng |
| :--- | :--- | :--- |
| **Frontend – Tài khoản** | Giao tiếp Supabase Auth SDK (`signUp`, `signInWithPassword`, `refreshSession`, `signOut`); gọi `GET /auth/me` để lấy hồ sơ và vai trò. | `FR-09` |
| **Frontend – Khám phá** | Hiển thị danh sách phân trang, tìm kiếm theo từ khóa, lọc theo chuyên mục/thời gian/trạng thái mở đăng ký và xem chi tiết workshop (`GET /workshops`, `GET /workshops/{id}`). | `FR-01`–`FR-03` |
| **Frontend – Đăng ký** | Điều phối thao tác đăng ký (kèm header `Idempotency-Key`), theo dõi 3 trạng thái đăng ký và hủy đăng ký (`POST /workshops/{id}/registrations`, `GET /me/registrations`, `POST /registrations/{id}/cancel`). | `FR-04`–`FR-08` |
| **Frontend – Quản lý** | Hiển thị danh sách workshop phụ trách, biểu mẫu tạo/cập nhật, tải ảnh banner, đóng/mở đăng ký, hủy workshop, xem roster và tải tệp CSV; điểm danh online giai đoạn sau. | `FR-10`–`FR-11` |
| **Backend – API Core** | Cung cấp endpoint `/health`, kiểm tra tính hợp lệ của dữ liệu đầu vào (validation), phân trang, chuẩn hóa mã lỗi HTTP (`400`, `401`, `403`, `404`, `409`, `413`, `415`, `500`) và cấu hình CORS cho phép header `Idempotency-Key`. | `NFR-03`, `NFR-05` |
| **Backend – Auth & RBAC** | Xác minh chữ ký và thời hạn JWT từ Supabase Auth, ánh xạ `auth.users` sang `public.users`, kiểm tra vai trò và quyền sở hữu workshop/đăng ký. | `FR-09`, `BR-08`, `NFR-05` |
| **Backend – Workshop** | Xử lý vòng đời workshop (`GET /organizer/workshops`, `POST /workshops`, `PATCH /workshops/{id}`, `PATCH /workshops/{id}/registration-status`, `POST /workshops/{id}/cancel`, `POST /workshops/{id}/banner`), kiểm tra ràng buộc thời gian, sức chứa và điều kiện tham gia. | `FR-10`, `BR-02` |
| **Backend – Registration & FIFO** | Kiểm tra điều kiện tham gia, chống đăng ký trùng, cấp suất chính thức hoặc đưa vào danh sách chờ, xử lý hủy đăng ký và tự động chuyển suất theo thứ tự FIFO trong giao dịch nguyên tử. | `FR-04`–`FR-08`, `FR-12`, `BR-01`–`BR-07` |
| **Backend – Roster & CSV** | Cung cấp danh sách người tham gia (`GET /workshops/{id}/registrations`), xuất danh sách điểm danh định dạng CSV (`GET /workshops/{id}/registrations/export`). | `FR-11`, `BR-08` |
| **Backend – Data Access** | Đóng gói truy vấn qua Read/Mutation RPC bằng pg.Pool, thực thi mutation nguyên tử tại DB và điều phối lưu trữ tệp ảnh qua Storage Adapter. | `FR-12`, `NFR-04`, `NFR-06` |
| **PostgreSQL** | Lưu trữ 4 bảng nghiệp vụ, duy trì tính toàn vẹn qua khóa ngoại, chỉ mục, ràng buộc CHECK, trigger đồng bộ bộ đếm/hàng chờ và Row Level Security (RLS). | `NFR-04`–`NFR-06` |

---

<a id="34-các-điểm-đặc-biệt-trong-kiến-trúc"></a>

### 3.4. Các điểm đặc biệt trong kiến trúc

Các quy định kỹ thuật được sở hữu tại các phần sau, tránh định nghĩa lại ở phần tổng quan:

- [§5 Kiến trúc và trust boundary](#architecture-decisions): module, identity/actor, backend authorization.
- [§6 Database Foundation](#database-foundation): Read/Mutation RPC, roles, ACL/RLS, provisioning và migration.
- [§7 Consistency](#consistency-protocol): atomic mutation, FIFO locks, snapshot và decision_at; [API Contract §6–§9](API_CONTRACT.md) sở hữu lifecycle, admission/promotion, replay, error precedence và AS scenarios.
- [§8 Frontend/Storage](#frontend-storage): polling, stale responses, banner resolver và compensation, CORS CSV.
- [Backend README](../backend/README.md#wms-interfaces): Proposed source tree, TS/SQL signatures và shared registry.

<a id="35-đáp-ứng-yêu-cầu-phi-chức-năng"></a>

### 3.5. Đáp ứng yêu cầu phi chức năng

| Mã yêu cầu | Giải pháp thiết kế và tiêu chí kiểm chứng |
| :--- | :--- |
| **NFR-01, NFR-02** | Giao diện web thiết kế responsive tương thích máy tính và thiết bị di động; bố cục nhất quán và hiển thị đúng chức năng theo vai trò người dùng. |
| **NFR-03** | Áp dụng phân trang chuẩn (`limit` mặc định 20, tối đa 100), tối ưu truy vấn bằng các chỉ mục trên khóa ngoại và trạng thái, bảo đảm thời gian phản hồi các thao tác thông thường $\le 3$ giây. |
| **NFR-04** | Sử dụng giao thức khóa dòng workshop chung; ưu tiên `FOR NO KEY UPDATE` chỉ sau khi POC-06 xác nhận tương thích (R-D09). Kết hợp giao dịch nguyên tử, ràng buộc duy nhất có điều kiện và khóa `Idempotency-Key` để xử lý chính xác kịch bản 20–50 sinh viên đăng ký đồng thời vào 1 suất cuối cùng mà không xảy ra vượt sức chứa. |
| **NFR-05** | Bảo mật kết nối qua HTTPS, xác thực JWT kết hợp RBAC ở Backend, bật RLS và thu hồi quyền truy cập bảng trực tiếp ở PostgreSQL, che giấu thông tin nhạy cảm và mã khóa dịch vụ khỏi phía client. |
| **NFR-06** | Bảo toàn tính nhất quán dữ liệu thông qua khóa ngoại ghép, ràng buộc `CHECK`, trigger đồng bộ bộ đếm/hàng chờ và cơ chế rollback toàn bộ giao dịch khi phát sinh lỗi hệ thống. |

---

<a id="36-bảng-đối-chiếu-và-chuẩn-hóa-thiết-kế-với-tài-liệu-yêu-cầu"></a>

### 3.6. Bảng đối chiếu và chuẩn hóa thiết kế với tài liệu yêu cầu

Bảng dưới đây tổng hợp các quyết định chuẩn hóa giữa **Tài liệu Phân tích yêu cầu (Google Docs)**, **Đặc tả API Contract** và **Thiết kế cơ sở dữ liệu** nhằm bảo đảm tính thống nhất xuyên suốt trước khi triển khai mã nguồn:

| Hạng mục | Quy định tại Tài liệu Yêu cầu (Docs) | Phương án chuẩn hóa trong Thiết kế Kiến trúc & Dữ liệu |
| :--- | :--- | :--- |
| **Luồng đăng ký hàng chờ (`UC-06`)** | Bản Requirement Analysis hiện tại yêu cầu sinh viên xác nhận trước khi ghi nhận vào danh sách chờ. | Frontend POST registration kèm key và accept_waitlist theo consent. Full false trả FULL chưa tạo lượt; true tạo waitlisted. Sau khi đã chờ, tự đôn khi có suất hợp lệ, không xác nhận lại. |
| **Chuyển suất khi tăng sức chứa (`FR-06`, `FR-10`, `BR-05`)** | Proposal đã đồng bộ cả hủy confirmed hợp lệ và tăng capacity theo FR-06. | Khi Ban tổ chức tăng sức chứa, Backend tự động chuyển người chờ đủ điều kiện theo FIFO cho đến khi hết suất trống hoặc hết người chờ đủ điều kiện, phù hợp API Contract. Proposal và UC-10 được đồng bộ trường hợp này theo baseline. |
| **Phương thức đăng nhập (`FR-09`)** | Ưu tiên tích hợp tài khoản Microsoft của trường; hỗ trợ xác thực thử nghiệm khi chưa kết nối hệ thống trường. | Sử dụng Supabase Auth Email/Password cho demo public signup student; OAuth Microsoft/Azure là giai đoạn sau, không là gate demo. |
| **Điểm danh & Xuất danh sách (`FR-11`)** | Ban tổ chức quản lý danh sách người tham gia và ghi nhận việc tham dự workshop. | V1 chỉ roster và CSV. Cột checked_in_* dự phòng, API check-in online chuyển sang giai đoạn sau; không gọi endpoint check-in v1. |
| **Điều kiện tham gia (`FR-03`, `BR-02`)** | Workshop có thông tin đối tượng/điều kiện tham gia; hệ thống từ chối nếu sinh viên không đáp ứng điều kiện. | `eligibility_notes` lưu quy tắc điều kiện. Giá trị `NULL`, chuỗi rỗng hoặc `ALL` biểu thị không giới hạn. Các quy tắc cụ thể có dạng `FACULTY=<tên khoa>` hoặc `STUDENT_PREFIX=<tiền tố mã sinh viên>`, phân tách bằng dấu `;` và kết hợp bằng AND; không kết hợp `ALL` với quy tắc khác. Backend kiểm tra định dạng và đối chiếu `faculty_name`, `student_code` khi đăng ký hoặc xét chuyển suất. Nếu thiếu thông tin cần thiết hoặc không thỏa quy tắc, sinh viên chưa đủ điều kiện. Yêu cầu đăng ký mới bị từ chối; lượt đang chờ được bỏ qua trong lần xét và giữ nguyên trạng thái, thứ tự. API Contract quy định trường này khi tạo, sửa và xem chi tiết workshop, cùng lỗi `403 ELIGIBILITY_NOT_MET` khi đăng ký không đủ điều kiện. |
| **Danh mục & Diễn giả (`FR-03`, `UC-09`)** | Tạo workshop yêu cầu tên, mô tả, thời gian, địa điểm, đối tượng, sức chứa, hạn đăng ký; không bắt buộc nhập diễn giả hoặc danh mục phức tạp. | Cột `speaker` cho phép giá trị `NULL`. API Contract quy định `POST /workshops` cho phép bỏ qua trường `speaker` hoặc gửi `null`. Với `PATCH /workshops/{id}`, bỏ qua trường này giữ nguyên diễn giả và gửi `null` xóa giá trị. Phản hồi có trường `speaker` trả `null` khi workshop chưa có diễn giả. `category` vẫn bắt buộc và có độ dài 1–100 ký tự sau khi bỏ khoảng trắng. Người tạo workshop phải chọn hoặc nhập chuyên mục cụ thể. Hệ thống không tự gán mặc định `'General'`. |
| **Vòng đời & Trạng thái mở đăng ký** | Workshop có trạng thái mở/đóng đăng ký và trạng thái hủy sự kiện (`UC-11`, `UC-12`). | Khi `POST /workshops` thành công, Backend ghi rõ `status = 'published'`, `registration_enabled = true` và lấy giờ máy chủ tại thời điểm tạo làm `registration_opens_at`. Hạn đăng ký trong request phải sau mốc này và không muộn hơn giờ bắt đầu. `registration_deadline` trong API ánh xạ sang `registration_closes_at` trong CSDL. Phản hồi ánh xạ `published` thành `event_status = 'active'`, giữ `cancelled` cho workshop đã hủy và ánh xạ `registration_enabled` thành `registration_status` mở hoặc đóng thủ công. Bản ghi `draft` chưa công bố không xuất hiện trong API tra cứu công khai. `is_registration_available` chỉ đúng khi workshop đã công bố, cổng đăng ký bật, đã đến thời điểm mở, chưa tới hạn đăng ký và chưa tới giờ bắt đầu. |
| **Chuẩn hóa mã yêu cầu (`BR-05`)** | BR-05 trong Proposal được chuẩn hóa về FR-06; danh mục chỉ có FR-01–FR-12. | Chuẩn hóa tham chiếu quy định chuyển suất tự động (`BR-05`) về đúng yêu cầu chức năng `FR-06` trong toàn bộ tài liệu thiết kế. |

<a id="thiết-kế-dữ-liệu"></a>

<a id="4-thiết-kế-dữ-liệu"></a>

## 4. Thiết kế dữ liệu

<a id="sơ-đồ-dữ-liệu"></a>

<a id="41-sơ-đồ-dữ-liệu"></a>

### 4.1. Sơ đồ dữ liệu

> **Người thực hiện: Chế Nguyễn Thùy Trang — 24120469.**

<a id="411-cơ-sở-và-định-hướng-thiết-kế-dữ-liệu"></a>

#### 4.1.1. Cơ sở và định hướng thiết kế dữ liệu

Hệ thống Workshop Management System sử dụng mô hình cơ sở dữ liệu quan hệ trên hệ quản trị PostgreSQL thông qua nền tảng Supabase.

Sơ đồ dữ liệu được xây dựng dựa trên mô hình nghiệp vụ, các yêu cầu chức năng và quy tắc nghiệp vụ đã xác định trong giai đoạn phân tích yêu cầu. Thiết kế hướng đến việc tổ chức dữ liệu hợp lý, hạn chế dư thừa, bảo đảm tính toàn vẹn và hỗ trợ truy xuất thông tin phục vụ các chức năng của hệ thống.

Các mục tiêu chính của thiết kế dữ liệu bao gồm:

- Lưu trữ thông tin người dùng và phân biệt vai trò sinh viên, ban tổ chức.
- Quản lý thông tin workshop, sức chứa, thời gian và trạng thái tiếp nhận đăng ký.
- Biểu diễn mối quan hệ giữa sinh viên và workshop thông qua các lượt đăng ký.
- Lưu trữ trạng thái và lịch sử đăng ký của sinh viên.
- Hỗ trợ quản lý danh sách chờ theo nguyên tắc FIFO (First-In, First-Out).
- Bảo đảm tính toàn vẹn dữ liệu, hạn chế đăng ký trùng và vượt sức chứa.
- Hỗ trợ kiểm soát phạm vi quản lý workshop của ban tổ chức.

Từ các nội dung trên, cơ sở dữ liệu được tổ chức thành bốn bảng nghiệp vụ chính.

| Bảng dữ liệu | Vai trò trong hệ thống |
|---|---|
| `users` | Lưu thông tin hồ sơ và vai trò của người dùng. |
| `workshops` | Lưu thông tin workshop, người phụ trách, thời gian, sức chứa và trạng thái tiếp nhận đăng ký. |
| `registrations` | Lưu các lượt đăng ký tham gia workshop, trạng thái và lịch sử đăng ký của sinh viên. |
| `waiting_list` | Lưu thông tin các mục chờ đang có hiệu lực và thứ tự tiếp nhận vào danh sách chờ. |

Ngoài bốn bảng nghiệp vụ trên, hệ thống sử dụng bảng `auth.users` do Supabase Auth quản lý để phục vụ việc xác thực và định danh tài khoản người dùng.

<a id="412-sơ-đồ-thực-thể--liên-kết-erd"></a>

#### 4.1.2. Sơ đồ thực thể – liên kết (ERD)

```mermaid
erDiagram
    USERS ||--o{ WORKSHOPS : manages
    USERS ||--o{ REGISTRATIONS : registers
    USERS |o--o{ REGISTRATIONS : checks_in
    WORKSHOPS ||--o{ REGISTRATIONS : receives
    REGISTRATIONS ||--o| WAITING_LIST : has_queue_entry

    USERS {
        uuid id PK, FK "auth.users.id"
        text full_name
        text role
        text student_code UK
        text faculty_name
        timestamptz created_at
        timestamptz updated_at
    }

    WORKSHOPS {
        bigint id PK
        uuid organizer_id FK
        text organizing_unit
        text title
        text description
        text location
        text eligibility_notes
        integer capacity
        integer confirmed_count
        text status
        boolean registration_enabled
        timestamptz registration_opens_at
        timestamptz registration_closes_at
        timestamptz starts_at
        timestamptz ends_at
        timestamptz created_at
        timestamptz updated_at
        text speaker
        text category
        text banner_path
    }

    REGISTRATIONS {
        bigint id PK
        uuid user_id FK
        bigint workshop_id FK
        text status
        timestamptz checked_in_at
        uuid checked_in_by FK
        timestamptz created_at
        timestamptz updated_at
        uuid idempotency_key
        boolean request_accept_waitlist
        timestamptz confirmed_at
        timestamptz cancelled_at
        text cancellation_reason
    }

    WAITING_LIST {
        bigint id PK
        bigint registration_id FK, UK
        bigint workshop_id FK
        timestamptz joined_at
    }
```

*Hình 4.1. Sơ đồ thực thể – liên kết (ERD) của hệ thống Workshop Management System.*

Các ký hiệu được sử dụng trong sơ đồ:

- **PK (Primary Key):** Khóa chính, dùng để định danh duy nhất một bản ghi trong bảng.
- **FK (Foreign Key):** Khóa ngoại, dùng để liên kết dữ liệu giữa các bảng.
- **UK (Unique Key):** Khóa duy nhất, bảo đảm giá trị hoặc tổ hợp giá trị không bị trùng lặp trong phạm vi ràng buộc.

Lực lượng kết hợp giữa các bảng được biểu diễn theo ký pháp Crow's Foot, thể hiện số lượng bản ghi tối thiểu và tối đa có thể tham gia vào mỗi mối quan hệ.

<a id="413-phân-tích-các-mối-quan-hệ-giữa-các-bảng"></a>

#### 4.1.3. Phân tích các mối quan hệ giữa các bảng

| Mối quan hệ | Lực lượng kết hợp | Khóa ngoại | Ý nghĩa |
|---|---|---|---|
| `users` – `workshops` | 1 – 0..N | `organizer_id` | Một người tổ chức có thể quản lý nhiều workshop. |
| `users` – `registrations` | 1 – 0..N | `user_id` | Một sinh viên có thể thực hiện nhiều lượt đăng ký. |
| `workshops` – `registrations` | 1 – 0..N | `workshop_id` | Một workshop có thể tiếp nhận nhiều lượt đăng ký. |
| `registrations` – `waiting_list` | 1 – 0..1 | `(registration_id, workshop_id)` | Một lượt đăng ký có thể có tối đa một mục chờ tương ứng. |
| `users` – `registrations` (điểm danh) | 0..1 – 0..N | `checked_in_by` | Một người dùng có quyền điểm danh có thể ghi nhận việc tham dự cho nhiều lượt đăng ký. |

**a. Quan hệ giữa người dùng và workshop**

Bảng `workshops` sử dụng khóa ngoại `organizer_id` tham chiếu đến khóa chính `id` của bảng `users`.

Một người tổ chức có thể chưa quản lý workshop nào hoặc có thể quản lý nhiều workshop. Mỗi workshop được liên kết với một tài khoản tổ chức phụ trách.

Mối quan hệ này cung cấp thông tin cần thiết để xác định phạm vi quản lý workshop và hỗ trợ kiểm tra quyền truy cập theo BR-08.

**b. Quan hệ giữa người dùng và đăng ký**

Bảng `registrations` sử dụng khóa ngoại `user_id` tham chiếu đến bảng `users`.

Một sinh viên có thể đăng ký nhiều workshop khác nhau. Mỗi lượt đăng ký phải thuộc về một người dùng xác định, giúp hệ thống xác định chủ sở hữu của đăng ký và truy xuất lịch sử tham gia workshop của sinh viên.

**c. Quan hệ giữa workshop và đăng ký**

Bảng `registrations` sử dụng khóa ngoại `workshop_id` tham chiếu đến bảng `workshops`.

Một workshop có thể chưa có người đăng ký hoặc có nhiều lượt đăng ký. Mỗi lượt đăng ký chỉ thuộc về một workshop cụ thể.

Kết hợp với quan hệ giữa `users` và `registrations`, bảng `registrations` đóng vai trò bảng trung gian để biểu diễn mối quan hệ nhiều – nhiều giữa sinh viên và workshop.

**d. Quan hệ giữa đăng ký và danh sách chờ**

Bảng `waiting_list` liên kết với bảng `registrations` thông qua khóa ngoại ghép `(registration_id, workshop_id)`.

Mỗi mục trong danh sách chờ phải thuộc về một lượt đăng ký xác định. Thuộc tính `registration_id` có ràng buộc duy nhất, bảo đảm mỗi lượt đăng ký có tối đa một mục chờ.

Việc sử dụng khóa ngoại ghép giúp ngăn trường hợp một mục chờ tham chiếu đúng lượt đăng ký nhưng lại thuộc sai workshop.

**e. Quan hệ giữa người dùng và thông tin điểm danh**

Thuộc tính `checked_in_by` trong bảng `registrations` tham chiếu đến bảng `users`, giúp xác định tài khoản đã thực hiện việc điểm danh.

Mối quan hệ này có tính tùy chọn vì một lượt đăng ký có thể chưa được điểm danh. Khi được ghi nhận điểm danh, bản ghi lưu cả thời điểm và người thực hiện.

<a id="414-phân-tích-các-quyết-định-thiết-kế-dữ-liệu"></a>

#### 4.1.4. Phân tích các quyết định thiết kế dữ liệu

**a. Sử dụng bảng người dùng chung cho sinh viên và ban tổ chức**

Hai vai trò sinh viên và ban tổ chức được lưu trong cùng bảng `users` và phân biệt thông qua thuộc tính `role`.

Cách tổ chức này cho phép dùng chung các thông tin hồ sơ, định danh và thời gian cập nhật dữ liệu. Khóa chính `users.id` đồng thời tham chiếu đến `auth.users.id`, giúp duy trì sự thống nhất giữa tài khoản xác thực và hồ sơ nghiệp vụ.

Thông tin xác thực được quản lý bởi Supabase Auth. Bảng `users` tập trung lưu thông tin hồ sơ và vai trò cần thiết cho ứng dụng.

**b. Sử dụng bảng đăng ký làm trung gian**

Mối quan hệ giữa sinh viên và workshop cần lưu nhiều thông tin bổ sung như trạng thái, thời điểm xác nhận, thời điểm hủy và lý do hủy.

Vì vậy, bảng `registrations` được xây dựng với khóa chính riêng `id`, cho phép định danh và lưu trữ từng lượt đăng ký.

Thiết kế này cũng hỗ trợ trường hợp sinh viên hủy đăng ký rồi đăng ký lại. Đăng ký mới có thể mang một ID riêng, trong khi bản ghi đã hủy được giữ lại để theo dõi lịch sử.

**c. Tách dữ liệu danh sách chờ thành bảng riêng**

Danh sách chờ là thành phần quan trọng trong hệ thống quản lý workshop. Bảng `waiting_list` được sử dụng để tổ chức các mục chờ đang có hiệu lực và xác định thứ tự tiếp nhận theo FIFO.

Thông tin người đăng ký, trạng thái và lịch sử đăng ký được lưu tại `registrations`. Bảng `waiting_list` tham chiếu đến lượt đăng ký và lưu thêm thời điểm `joined_at`.

Việc tách hai bảng giúp duy trì danh sách chờ hiện tại đồng thời bảo toàn thông tin lịch sử trong bảng đăng ký. Các mục chờ được đồng bộ với trạng thái đăng ký thông qua trigger tại cơ sở dữ liệu.

**d. Lưu sức chứa và số lượng người đã xác nhận**

Bảng `workshops` lưu hai thuộc tính có liên quan đến số lượng người tham gia:

- `capacity`: Sức chứa tối đa của workshop.
- `confirmed_count`: Số lượng người đã được xác nhận tham gia.

Việc lưu `confirmed_count` giúp truy xuất nhanh số lượng người đã đăng ký chính thức và số suất còn lại của workshop. Giá trị này được duy trì nhất quán với dữ liệu đăng ký thông qua trigger.

Cơ sở dữ liệu áp dụng ràng buộc:

`0 ≤ confirmed_count ≤ capacity`

Cấu trúc dữ liệu hỗ trợ cả trường hợp suất trống phát sinh do sinh viên hủy đăng ký hợp lệ và trường hợp ban tổ chức tăng sức chứa workshop.

**e. Tách thông tin vòng đời workshop và trạng thái tiếp nhận đăng ký**

Bảng `workshops` sử dụng thuộc tính `status` để lưu trạng thái của workshop và `registration_enabled` để xác định trạng thái bật hoặc tắt đăng ký.

Các thuộc tính thời gian mở đăng ký, hạn đăng ký, thời gian bắt đầu và thời gian kết thúc được lưu riêng biệt.

Cách biểu diễn này hỗ trợ lưu trữ trạng thái vòng đời workshop và thông tin tiếp nhận đăng ký một cách rõ ràng. Backend sử dụng các dữ liệu trên để xác định workshop có đang cho phép đăng ký hay không.

**f. Hỗ trợ thông tin workshop linh hoạt**

Thông tin workshop được thiết kế để phục vụ các chức năng xem chi tiết, tìm kiếm và lọc.

Thuộc tính `category` là thông tin bắt buộc để hỗ trợ phân loại workshop. Giá trị sau khi bỏ khoảng trắng phải có độ dài 1–100 ký tự và hệ thống không tự gán giá trị mặc định. Các thuộc tính `speaker`, `organizing_unit` và `banner_path` có thể để trống.

Việc cho phép `speaker` để trống phù hợp với những workshop không có diễn giả riêng hoặc chưa công bố thông tin diễn giả. Những workshop này vẫn có thể được lưu trữ khi đáp ứng các điều kiện bắt buộc khác.

Thuộc tính `eligibility_notes` lưu thông tin điều kiện tham gia workshop. Các thuộc tính `faculty_name` và `student_code` của bảng `users` hỗ trợ đối chiếu điều kiện tại Backend khi có dữ liệu tương ứng. Định dạng quy tắc và việc kiểm tra điều kiện được quy định tại tầng nghiệp vụ.

<a id="415-các-ràng-buộc-toàn-vẹn-dữ-liệu"></a>

#### 4.1.5. Các ràng buộc toàn vẹn dữ liệu

Để dữ liệu giữa các bảng luôn duy trì tính hợp lệ và nhất quán, mô hình sử dụng các nhóm ràng buộc sau.

| Nhóm ràng buộc | Cách thể hiện trong mô hình dữ liệu |
|---|---|
| Toàn vẹn thực thể | Mỗi bảng có khóa chính để định danh duy nhất từng bản ghi. |
| Toàn vẹn tham chiếu | Sử dụng khóa ngoại để liên kết người dùng, workshop, đăng ký và danh sách chờ. |
| Chống đăng ký trùng | Ràng buộc duy nhất có điều kiện trên `(user_id, workshop_id)` đối với đăng ký ở trạng thái `waiting` hoặc `confirmed`. |
| Kiểm soát sức chứa | `capacity > 0` và `0 ≤ confirmed_count ≤ capacity`. |
| Tính hợp lệ của thời gian | Thời điểm mở đăng ký phải trước hạn đăng ký. Hạn đăng ký không muộn hơn thời điểm bắt đầu workshop. Thời điểm bắt đầu phải trước thời điểm kết thúc. |
| Tính duy nhất của mục chờ | `registration_id` trong `waiting_list` có ràng buộc duy nhất. |
| Toàn vẹn danh sách chờ | Khóa ngoại ghép `(registration_id, workshop_id)` bảo đảm mục chờ liên kết đúng đăng ký và workshop. |
| Thứ tự FIFO | Sử dụng tổ hợp `workshop_id`, `joined_at` và `id` để hỗ trợ truy xuất danh sách chờ theo thứ tự xác định. |
| Tính duy nhất của yêu cầu đăng ký | Ràng buộc duy nhất trên `(user_id, workshop_id, idempotency_key)` khi khóa có giá trị. |
| Tính nhất quán của dữ liệu điểm danh | Đăng ký được điểm danh phải ở trạng thái `confirmed` và có đầy đủ thời điểm, người thực hiện điểm danh. |

**Bảo đảm thứ tự danh sách chờ**

Để duy trì thứ tự FIFO, mỗi mục chờ lưu thời điểm `joined_at` được tạo tại cơ sở dữ liệu. Danh sách chờ của từng workshop được sắp xếp theo thời điểm này và sử dụng `id` để phân biệt khi nhiều mục chờ có cùng timestamp.

Vị trí hiện tại của người chờ được xác định từ thứ tự các mục đang có hiệu lực. Nhờ đó, mô hình hạn chế việc lưu trữ thêm thông tin vị trí có thể trở nên sai lệch khi danh sách chờ thay đổi.

Thiết kế dữ liệu hỗ trợ đưa sinh viên đã consent vào danh sách chờ khi workshop đã đầy và hỗ trợ chuyển người chờ sang danh sách chính thức khi phát sinh suất trống. Việc lựa chọn người được chuyển suất và kiểm tra điều kiện nghiệp vụ được thực hiện tại Backend.

<a id="416-đối-chiếu-mô-hình-dữ-liệu-với-yêu-cầu-hệ-thống"></a>

#### 4.1.6. Đối chiếu mô hình dữ liệu với yêu cầu hệ thống

Mô hình dữ liệu được đối chiếu với các yêu cầu chức năng, yêu cầu phi chức năng và quy tắc nghiệp vụ trong tài liệu phân tích yêu cầu.

| Yêu cầu | Thành phần dữ liệu liên quan | Mức độ hỗ trợ của thiết kế |
|---|---|---|
| FR-01, FR-02, FR-03 | `workshops` | Lưu thông tin workshop, danh mục, thời gian, địa điểm, sức chứa và thông tin điều kiện tham gia. |
| FR-04, FR-05 | `registrations`, `waiting_list` | Lưu thông tin đăng ký chính thức và đăng ký chờ của sinh viên. |
| FR-06, BR-04, BR-05 | `waiting_list`, `registrations` | Hỗ trợ xác định thứ tự FIFO và cập nhật trạng thái khi người chờ được xác nhận. |
| FR-07, FR-08 | `registrations` | Lưu trạng thái, thời điểm xác nhận, thời điểm hủy và lịch sử đăng ký cá nhân. |
| FR-09 | `users`, `auth.users` | Hỗ trợ xác thực định danh và phân biệt vai trò người dùng. |
| FR-10, FR-11, BR-08 | `users`, `workshops`, `registrations` | Hỗ trợ xác định người quản lý workshop và truy xuất danh sách người tham gia. |
| BR-01, NFR-04 | `registrations` | Hỗ trợ ngăn đăng ký trùng còn hiệu lực và nhận diện yêu cầu gửi lại. |
| BR-07, FR-12, NFR-06 | `workshops`, `registrations`, `waiting_list` | Hỗ trợ duy trì tính nhất quán giữa sức chứa, trạng thái đăng ký và danh sách chờ. |
| NFR-05 | Các bảng nghiệp vụ | Hỗ trợ kiểm soát truy cập dữ liệu thông qua định danh người dùng, quyền cơ sở dữ liệu và RLS. |

Nhìn chung, mô hình dữ liệu được xây dựng phù hợp với cấu trúc của hệ thống đăng ký workshop và quản lý danh sách chờ. Các bảng có mối liên kết rõ ràng, hỗ trợ lưu trữ thông tin nghiệp vụ, bảo toàn lịch sử đăng ký và duy trì tính toàn vẹn thông qua khóa và các ràng buộc dữ liệu.

<!-- Hướng dẫn phân công: Chuyển mô hình quan niệm mục 2 thành ERD của CSDL quan hệ; xác định bảng, khóa chính, khóa ngoại, quan hệ và lực lượng kết hợp. Đảm bảo lưu được trạng thái đăng ký, thứ tự FIFO ổn định, sức chứa và phạm vi quản lý. Phối hợp với Anh về cơ chế giao dịch và với Lợi về tên bảng, cột, khóa và ràng buộc. Dùng database/erd.md và database/schema.sql tại PR #17 làm nguồn, gồm users, workshops, registrations, waiting_list; auth.users là bảng xác thực bên ngoài bốn bảng ứng dụng. Giữ quan hệ FK ghép và quan hệ registration 0..1 queue entry. Đối chiếu các khác biệt tại mục 3.6. -->

<a id="đặc-tả-dữ-liệu"></a>

<a id="42-đặc-tả-dữ-liệu"></a>

### 4.2. Đặc tả dữ liệu

> **Người thực hiện: Trần Thị Lợi — 24120370.**

Thiết kế lưu trữ sử dụng PostgreSQL, gồm bốn bảng ứng dụng `users`, `workshops`, `registrations` và `waiting_list`. `auth.users` thuộc Supabase Auth, không phải bảng ứng dụng; `users.id` đồng thời là khóa chính và khóa ngoại tới `auth.users.id`. Các kiểu, giá trị mặc định và ràng buộc dưới đây theo `database/schema.sql` cùng migration cập nhật tại PR #17; đây là thiết kế dự kiến, không khẳng định migration đã được triển khai hoặc kiểm thử runtime.

Trong các bảng dưới đây, “—” ở cột mặc định nghĩa là không khai báo giá trị mặc định trong CSDL. Với cột nullable, giá trị mặc định không khai báo là `NULL`.

<a id="bảng-users--hồ-sơ-và-vai-trò-người-dùng"></a>
<a id="421-bảng-users--hồ-sơ-và-vai-trò-người-dùng"></a>

#### 4.2.1. Bảng `users` — hồ sơ và vai trò người dùng

| Cột | Kiểu dữ liệu | NULL / mặc định | Khóa, ràng buộc | Diễn giải |
|---|---|---|---|---|
| `id` | `uuid` | NOT NULL / — | PK; FK → `auth.users(id)` (`ON DELETE RESTRICT`) | Định danh hồ sơ ứng dụng, dùng cùng định danh tài khoản xác thực. |
| `full_name` | `text` | NOT NULL / — | CHECK: sau khi bỏ khoảng trắng không được rỗng | Họ tên hiển thị. |
| `role` | `text` | NOT NULL / `'student'` | CHECK: `student` hoặc `organizer` | Vai trò trong ứng dụng. |
| `student_code` | `text` | NULL / — | UNIQUE; nếu có giá trị thì không rỗng và không có khoảng trắng đầu/cuối | Mã sinh viên; có thể để trống đối với mọi hồ sơ khi chưa có thông tin. |
| `faculty_name` | `text` | NULL / — | Nếu có giá trị thì không được rỗng sau khi bỏ khoảng trắng | Khoa của người dùng, phục vụ thông tin hồ sơ/điều kiện tham gia nếu được nghiệp vụ sử dụng. |
| `created_at` | `timestamptz` | NOT NULL / `now()` | — | Thời điểm tạo hồ sơ. |
| `updated_at` | `timestamptz` | NOT NULL / `now()` | Trigger cập nhật khi sửa bản ghi | Thời điểm cập nhật hồ sơ gần nhất. |

`UNIQUE` trên `student_code` không cấm nhiều hồ sơ có giá trị `NULL` trong PostgreSQL; giá trị chuỗi rỗng bị CHECK từ chối.

<a id="bảng-workshops--thông-tin-workshop"></a>
<a id="422-bảng-workshops--thông-tin-workshop"></a>

#### 4.2.2. Bảng `workshops` — thông tin workshop

| Cột | Kiểu dữ liệu | NULL / mặc định | Khóa, ràng buộc | Diễn giải |
|---|---|---|---|---|
| `id` | `bigint` identity | NOT NULL / tự sinh | PK | Định danh workshop. |
| `organizer_id` | `uuid` | NOT NULL / — | FK → `users(id)` (`ON DELETE RESTRICT`); có index | Người phụ trách chính của workshop. |
| `organizing_unit` | `text` | NULL / — | Nếu có giá trị thì không được rỗng sau khi bỏ khoảng trắng | Tên khoa, câu lạc bộ hoặc đơn vị tổ chức; hiện lưu dạng thuộc tính, không phải thực thể riêng. |
| `title` | `text` | NOT NULL / — | CHECK: sau khi bỏ khoảng trắng không được rỗng | Tiêu đề workshop. |
| `description` | `text` | NOT NULL / — | — | Nội dung mô tả. |
| `location` | `text` | NOT NULL / — | CHECK: sau khi bỏ khoảng trắng không được rỗng | Địa điểm tổ chức. |
| `eligibility_notes` | `text` | NULL / — | `NULL`, chuỗi rỗng hoặc `ALL` nghĩa là không giới hạn; các quy tắc cụ thể có dạng `FACULTY=<tên khoa>` hoặc `STUDENT_PREFIX=<tiền tố mã sinh viên>`, phân tách bằng `;`, kết hợp bằng AND và không trộn `ALL` với quy tắc khác. Định dạng do Backend kiểm tra. | Điều kiện tham gia workshop. Backend đối chiếu `faculty_name` và `student_code` khi đăng ký hoặc xét chuyển suất. Nếu thiếu dữ liệu cần thiết, sinh viên chưa đủ điều kiện. |
| `capacity` | `integer` | NOT NULL / — | CHECK: lớn hơn 0 | Sức chứa tối đa. |
| `confirmed_count` | `integer` | NOT NULL / `0` | CHECK: từ 0 đến `capacity`; trigger đồng bộ với đăng ký đã xác nhận | Số chỗ đang được xác nhận. |
| `status` | `text` | NOT NULL / `'draft'` | CHECK: `draft`, `published` hoặc `cancelled` | Trạng thái vòng đời workshop. |
| `registration_enabled` | `boolean` | NOT NULL / `false` | — | Cờ mở/đóng tiếp nhận đăng ký; các điều kiện mở đăng ký khác do backend kiểm tra. |
| `registration_opens_at` | `timestamptz` | NOT NULL / — | CHECK thứ tự thời gian | Thời điểm bắt đầu nhận đăng ký. |
| `registration_closes_at` | `timestamptz` | NOT NULL / — | CHECK thứ tự thời gian | Thời điểm kết thúc nhận đăng ký. |
| `starts_at` | `timestamptz` | NOT NULL / — | CHECK thứ tự thời gian | Thời điểm bắt đầu workshop. |
| `ends_at` | `timestamptz` | NOT NULL / — | CHECK thứ tự thời gian | Thời điểm kết thúc workshop. |
| `created_at` | `timestamptz` | NOT NULL / `now()` | — | Thời điểm tạo bản ghi. |
| `updated_at` | `timestamptz` | NOT NULL / `now()` | Trigger cập nhật khi sửa bản ghi | Thời điểm cập nhật gần nhất. |
| `speaker` | `text` | NULL / — | Nếu có giá trị, độ dài sau khi bỏ khoảng trắng từ 1 đến 200 ký tự | Diễn giả. |
| `category` | `text` | NOT NULL / — | Độ dài sau khi bỏ khoảng trắng từ 1 đến 100 ký tự; không được rỗng | Chuyên mục workshop do người tạo nhập hoặc chọn bắt buộc. |
| `banner_path` | `text` | NULL / — | — | Đường dẫn/tên đối tượng banner trong storage; khác với URL banner trả về qua API. |

Ràng buộc thời gian yêu cầu `registration_opens_at < registration_closes_at <= starts_at < ends_at`. Ràng buộc sức chứa đảm bảo `0 <= confirmed_count <= capacity`; trigger cập nhật bộ đếm trong cùng giao dịch với thay đổi đăng ký xác nhận.

<a id="bảng-registrations--lượt-đăng-ký-của-người-dùng"></a>
<a id="423-bảng-registrations--lượt-đăng-ký-của-người-dùng"></a>

#### 4.2.3. Bảng `registrations` — lượt đăng ký của người dùng

| Cột | Kiểu dữ liệu | NULL / mặc định | Khóa, ràng buộc | Diễn giải |
|---|---|---|---|---|
| `id` | `bigint` identity | NOT NULL / tự sinh | PK; UNIQUE cùng `workshop_id` để làm đích FK ghép | Định danh một lượt đăng ký; hủy rồi đăng ký lại tạo lượt mới, không ghi đè lịch sử cũ. |
| `user_id` | `uuid` | NOT NULL / — | FK → `users(id)` (`ON DELETE RESTRICT`); có index | Người đăng ký. |
| `workshop_id` | `bigint` | NOT NULL / — | FK → `workshops(id)` (`ON DELETE RESTRICT`); có index kết hợp với `status` | Workshop được đăng ký. |
| `status` | `text` | NOT NULL / — | CHECK: `waiting`, `confirmed` hoặc `cancelled`; partial UNIQUE bên dưới | Trạng thái lượt đăng ký. |
| `checked_in_at` | `timestamptz` | NULL / — | CHECK nhất quán với `checked_in_by` và `status` | Thời điểm điểm danh. |
| `checked_in_by` | `uuid` | NULL / — | FK → `users(id)` (`ON DELETE RESTRICT`); có index | Người thực hiện điểm danh; backend kiểm tra người này có quyền trên workshop. |
| `created_at` | `timestamptz` | NOT NULL / `now()` | — | Thời điểm tạo lượt đăng ký. |
| `updated_at` | `timestamptz` | NOT NULL / `now()` | Trigger cập nhật khi sửa bản ghi | Thời điểm cập nhật gần nhất. |
| `idempotency_key` | `uuid` | NULL / — | UNIQUE cùng `user_id`, `workshop_id` | Khóa chống xử lý lặp. Endpoint API đăng ký bắt buộc nhận khóa và chỉ lưu `NULL` cho bản ghi lịch sử nhập ngoài luồng API hoặc dữ liệu migration. |
| `request_accept_waitlist` | `boolean` | NULL / — | NULL cho seed/legacy không có bằng chứng; có payload phải có key | Payload consent chuẩn hóa; API mới phải ghi cùng key, legacy unknown replay 409. |
| `confirmed_at` | `timestamptz` | NULL / — | Tính nhất quán theo trạng thái do service/RPC duy trì | Thời điểm được xác nhận; có thể được thiết lập khi đăng ký thẳng hoặc khi được thăng hạng. |
| `cancelled_at` | `timestamptz` | NULL / — | Tính nhất quán theo trạng thái do service/RPC duy trì | Thời điểm hủy. |
| `cancellation_reason` | `text` | NULL / — | CHECK: `student_cancelled` hoặc `workshop_cancelled` | Lý do hủy. |

Các quy tắc và chỉ mục quan trọng:

- Partial unique index trên `(user_id, workshop_id)` với điều kiện `status IN ('waiting', 'confirmed')` đảm bảo mỗi người dùng chỉ có tối đa một lượt đang hiệu lực cho một workshop. Lượt `cancelled` được giữ lại làm lịch sử, nên người dùng có thể đăng ký lại bằng một bản ghi mới.
- UNIQUE `(user_id, workshop_id, idempotency_key)` chống xử lý lặp cùng khóa idempotency; khóa này không thay thế partial unique index chống nhiều lượt đang hiệu lực.
- UNIQUE `(id, workshop_id)` cho phép `waiting_list` tham chiếu đồng thời đúng lượt đăng ký và đúng workshop.
- CHECK điểm danh yêu cầu hoặc cả `checked_in_at` và `checked_in_by` đều NULL, hoặc cả hai có giá trị và `status = 'confirmed'`.
- CSDL giới hạn tập giá trị của `status` và `cancellation_reason`, nhưng không bắt buộc `confirmed_at`, `cancelled_at` hoặc `cancellation_reason` phải khớp với từng trạng thái. Service/RPC phải ghi các trường lịch sử nhất quán. Lượt chờ chưa đủ điều kiện được bỏ qua trong lần xét chuyển suất, giữ nguyên trạng thái `waiting` và mục chờ tương ứng.

<a id="bảng-waiting_list--mục-hàng-chờ-fifo"></a>
<a id="424-bảng-waiting_list--mục-hàng-chờ-fifo"></a>

#### 4.2.4. Bảng `waiting_list` — mục hàng chờ FIFO

| Cột | Kiểu dữ liệu | NULL / mặc định | Khóa, ràng buộc | Diễn giải |
|---|---|---|---|---|
| `id` | `bigint` identity | NOT NULL / tự sinh | PK | Định danh mục hàng chờ, đồng thời là khóa phụ để phá hòa FIFO. |
| `registration_id` | `bigint` | NOT NULL / — | UNIQUE; thành phần FK ghép với `workshop_id` | Lượt đăng ký đang ở trạng thái chờ; mỗi lượt có tối đa một mục hàng chờ. |
| `workshop_id` | `bigint` | NOT NULL / — | Thành phần FK ghép; có index FIFO | Workshop của mục hàng chờ. |
| `joined_at` | `timestamptz` | NOT NULL / — | Trigger ghi thời điểm khi thêm mục | Thời điểm vào hàng chờ; thứ tự FIFO là `(joined_at, id)`. |

FK ghép `(registration_id, workshop_id)` tham chiếu `registrations(id, workshop_id)` với `ON DELETE CASCADE`, đảm bảo mục chờ thuộc đúng workshop và bị xóa nếu lượt đăng ký bị xóa. Khi lượt chuyển khỏi `waiting`, trigger xóa mục hàng chờ; bản ghi đăng ký vẫn được giữ lại. Vị trí hàng chờ được tính theo thứ tự `(joined_at, id)`, không lưu thành cột `queue_position`.

<a id="chỉ-mục-trigger-và-quyền-truy-cập"></a>
<a id="425-chỉ-mục-trigger-và-quyền-truy-cập"></a>

#### 4.2.5. Chỉ mục, trigger và quyền truy cập

| Thành phần | Tác dụng |
|---|---|
| `workshops_organizer_idx (organizer_id)` | Tra cứu workshop theo người phụ trách. |
| `registrations_user_idx (user_id)` | Tra cứu đăng ký theo người dùng. |
| `registrations_checked_in_by_idx (checked_in_by)` | Tra cứu theo người thực hiện điểm danh. |
| `registrations_workshop_status_idx (workshop_id, status)` | Lọc đăng ký theo workshop và trạng thái. |
| `waiting_list_fifo_idx (workshop_id, joined_at, id)` | Lấy hàng chờ theo đúng thứ tự FIFO ổn định trong từng workshop. |
| `users_set_updated_at`, `workshops_set_updated_at`, `registrations_set_updated_at` | Cập nhật `updated_at` khi sửa bản ghi tương ứng. |
| `waiting_list_stamp_entry` | Ghi `joined_at` bằng thời điểm CSDL khi tạo mục hàng chờ. |
| `registrations_sync_waiting_list` | Thêm mục hàng chờ khi đăng ký chuyển sang `waiting`; xóa mục khi trạng thái thay đổi khỏi `waiting`. |
| `registrations_update_confirmed_count` | Cập nhật `workshops.confirmed_count` khi lượt vào/ra trạng thái `confirmed` hoặc đổi workshop; thay đổi nguyên tử và chịu CHECK sức chứa. |

RLS được bật trên cả bốn bảng; schema hiện hữu thu hồi quyền browser và giữ grants chuyển tiếp `service_role`. Xem [§6 Database Foundation](#database-foundation) cho quyền runtime đích, role owners, ACL/RLS và điều kiện thu hồi grants; không coi grants hiện hữu là mô hình runtime đã nghiệm thu.

<a id="quy-tắc-phối-hợp-xử-lý-giữa-csdl-và-tầng-backendrpc"></a>
<a id="426-quy-tắc-phối-hợp-xử-lý-giữa-csdl-và-tầng-backendrpc"></a>

#### 4.2.6. Quy tắc phối hợp xử lý giữa CSDL và tầng Backend/RPC

- **Tính nhất quán dữ liệu lịch sử:** CSDL kiểm soát tập giá trị hợp lệ của `status` và `cancellation_reason`, nhưng tầng Backend/RPC chịu trách nhiệm ghi nhận đồng bộ các mốc thời gian (`confirmed_at`, `cancelled_at`) và lý do hủy tương ứng theo từng trạng thái.
- **Hủy workshop hàng loạt:** Event-cancel RPC cập nhật lifecycle workshop, đóng `registration_enabled` và chuyển toàn bộ lượt đăng ký đang hiệu lực sang `cancelled`, ghi lý do `workshop_cancelled` và các timestamps tương ứng trong cùng một giao dịch. Các trigger hiện hữu xóa mục hàng chờ và đưa `confirmed_count` về 0 khi trạng thái registration thay đổi. RPC kiểm tra postconditions: không còn active registrations, queue rỗng và counter bằng 0; không ghi trực tiếp counter/queue, không promotion và không xóa cứng lịch sử (R-D08, A4-D08).
- **Điều phối thăng hạng FIFO:** Các trigger hiện tại chỉ đồng bộ trạng thái hàng chờ và bộ đếm chỗ, **không tự thực thi thuật toán chọn người thăng hạng**. Backend/RPC phải thực hiện logic promotion theo thứ tự `(joined_at, id)` trong cùng giao dịch khi có lượt hủy xác nhận hoặc tăng `capacity`. Hệ thống chuyển lần lượt các lượt đủ điều kiện cho đến khi hết suất trống hoặc hết người chờ đủ điều kiện; các lượt chưa đủ điều kiện được bỏ qua trong lần xét hiện tại và vẫn giữ trạng thái `waiting`. Không thực hiện promotion nếu workshop đã bị hủy hoặc đã bắt đầu.

---

<a id="trạng-thái-schema-và-runtime"></a>
<a id="43-trạng-thái-schema-và-runtime"></a>

### 4.3. Trạng thái schema và runtime

Schema/migrations hiện hữu vẫn có grants chuyển tiếp cho `service_role`; đây là trạng thái implementation cũ, không phải quyền runtime đích. Kiến trúc RPC-only tại §5–§7 yêu cầu migration Foundation và kiểm chứng replacement trước khi retire grants. Không fallback service_role để chạy nghiệp vụ. Timestamp/history CHECK chưa bổ sung; cần inventory và review clock regression policy.

<a id="architecture-decisions"></a>
<a id="5-kiến-trúc-được-duyệt-và-ranh-giới-tin-cậy"></a>

## 5. Kiến trúc được duyệt và ranh giới tin cậy

Approved = quyết định được người phụ trách dự án duyệt; không đồng nghĩa cả nhóm đã duyệt. Proposed = tên/chữ ký/phân công cần cross-review. Implemented = có mã/migration trong commit xác định. Verified = có bằng chứng chạy đúng môi trường/role. Không suy ra Verified từ Approved hoặc merged. HTTP/business semantics và AS IDs chỉ được định nghĩa tại [API Contract](API_CONTRACT.md); migrations là implementation tái hiện được, schema.sql là snapshot cần kiểm tra drift. Khi có xung đột phải ghi section/Decision ID và giải quyết qua review, không tự đổi quyết định.

<a id="2-system-architecture"></a>
<a id="51-system-architecture"></a>

### 5.1. System architecture

```mermaid
flowchart TD
  U[Guest / Student / Organizer] --> FE[React + TypeScript frontend]
  FE -->|Auth SDK| AUTH[Supabase Auth]
  FE -->|REST + Bearer JWT| BE[Express modular monolith]
  BE -->|Verify token| AUTH
  BE -->|Banner file operations| STORAGE[Supabase Storage]
  BE --> POOL[Shared pg.Pool - wms_app_runtime]
  POOL -->|EXECUTE| READ[wms Read RPC - wms_read_owner]
  POOL -->|EXECUTE| WRITE[wms Mutation RPC - wms_mutation_owner]
  READ --> INTERNAL[Internal projections / helpers / RLS]
  WRITE --> INTERNAL
  INTERNAL --> DB[public tables / constraints / triggers]
```

- Một Express backend, một PostgreSQL DB; frontend chỉ dùng Supabase Auth SDK cho Auth, business data qua Express. Storage thao tác phía backend theo contract.
- Backend là trust boundary xác minh identity và HTTP authorization; DB routine kiểm tra lại role/ownership, invariant và giới hạn projection. PostgreSQL không tự xác minh JWT khi sử dụng explicit actor parameter.
- Runtime credential bị lộ hoặc arbitrary SQL execution ở backend vẫn có thể bị dùng để gọi routine với UUID khác. Thiết kế này không nhằm cô lập actor khi backend đã bị chiếm quyền. Giảm rủi ro bằng parameterization, secret isolation, least privilege, audit và hạn chế surface RPC.
- Không bổ sung OAuth, QR/check-in, notification, direct client business Data API, WebSocket, microservices hay job promotion độc lập trong v1.

| ID | Quyết định |
|---|---|
| A1-D01 | Supabase Auth là Identity Provider duy nhất. |
| A1-D02 | Backend xác minh access token cho các request cần authentication. |
| A1-D03 | Application role lấy từ public.users, không lấy từ metadata do client tự sửa. |
| A1-D04 | Frontend role guard chỉ phục vụ UI/UX, không phải security boundary. |
| A1-D05 | Backend chịu trách nhiệm authentication, role guard và ownership guard theo HTTP precedence. |
| A1-D06 | Database kiểm tra lại quyền trong business mutation RPC. |
| A3-D01 | Sử dụng wms_app_runtime làm database login của Express. |
| A3-D02 | Backend xây dựng VerifiedIdentity và ActorContext theo request. |
| A3-D03 | Truyền verified actor ID rõ ràng bằng parameterized SQL/RPC. |
| A3-D04 | Database routine tra lại application role và ownership từ nguồn tin cậy. |
| A3-D05 | Không lưu identity người dùng trong session context dùng chung của PostgreSQL pool. |
| A3-D06 | Không fallback sang owner/admin/service-role để vượt quyền database nghiệp vụ. |
| A5-D01 | Sử dụng Modular Monolith kết hợp Layered Architecture, một Express backend và một PostgreSQL database. |
| A5-D02 | Tổ chức module theo nghiệp vụ; phân biệt trách nhiệm Router, Middleware, Controller, Service, Repository và Database RPC. |
| A5-D03 | Dùng chung ActorContext, VerifiedIdentity, API response types, ID validators và pagination validators. |
| A5-D04 | Dùng chung database error mapping registry; không để từng module tự định nghĩa error contract. |
| A5-D05 | Dependency injection bằng factory functions; một database pool dùng chung mỗi tiến trình, quản lý vòng đời tại composition root. |
| A5-D06 | Kế thừa prepareApiRequest và API router của #6; kiểm thử đầy đủ middleware coverage và HTTP error precedence. |
| A5-D07 | Repository là tầng gọi business SQL/RPC; controller và frontend không truy cập trực tiếp database nghiệp vụ. |
| A5-D08 | Phân chia source ownership theo module và thống nhất shared interfaces trước khi triển khai song song. |
| A5-D09 | Tích hợp sớm Database Foundation migration, chuẩn hóa schema, roles, grants và interface của shared SQL helpers. |

| ID | Quyết định |
|---|---|
| R-D01 | Cập nhật trạng thái PR #20/#6/#21 và bổ sung PAYLOAD_TOO_LARGE vào frontend API types. |
| R-D07 | Giữ db.query() hiện tại; single-call RPC mặc định; read STABLE/snapshot-safe, mutation VOLATILE; chưa thêm withClient. |

Các interfaces module, actor types, route composition, RPC inventory và error registry được sở hữu tại [backend README](../backend/README.md#wms-interfaces). Checklist freeze/phân công ở [Proposal](PROPOSAL.md#wms-delivery).

<a id="database-foundation"></a>
<a id="6-database-foundation-và-quyền-truy-cập"></a>

## 6. Database Foundation và quyền truy cập

| ID | Quyết định |
|---|---|
| A2-D01 | Backend đọc dữ liệu nghiệp vụ thông qua Read RPC; không cấp direct SELECT trên bảng nghiệp vụ cho wms_app_runtime. |
| A2-D02 | Public Read RPC không cần actor ID; protected Read RPC nhận verified actor ID và kiểm tra lại quyền. |
| A2-D03 | Sử dụng schema wms cho business routines; giữ các bảng hiện tại trong public. |
| A2-D04 | Views và SQL helpers được dùng nội bộ để chia sẻ projection, counts và các query logic. |
| A2-D05 | Read routines chỉ trả dữ liệu đúng phạm vi actor và field projection; GET không có business side effect. |
| A2-D06 | Các thành phần trong cùng một read response phải phản ánh cùng một snapshot. |
| A2-D07 | Email trong roster/export lấy từ nguồn Supabase Auth tin cậy; kiểm chứng cơ chế đọc giới hạn trước khi triển khai. |
| A4-D01 | Mọi core business mutation sử dụng atomic PostgreSQL RPC; runtime không có direct DML. |
| A4-D02 | Tách wms_read_owner và wms_mutation_owner thành NOLOGIN roles có quyền tối thiểu, không BYPASSRLS và không sở hữu bảng nghiệp vụ. |
| A4-D03 | Sử dụng SECURITY DEFINER có kiểm soát; an toàn search_path, explicit grants, revoke PUBLIC EXECUTE và ngăn SET ROLE trái phép. |
| A4-D04 | RLS giới hạn quyền của database roles; business routines chịu trách nhiệm actor-level authorization theo explicit actor parameter. |
| A4-D05 | Các mutation trên workshop hiện hữu dùng chung lock protocol và decision_at theo API Contract. |
| A4-D06 | FIFO promotion và eligibility logic sử dụng internal helpers chung; không expose helper mutation cho runtime. |
| A4-D07 | Business failure cần rollback sử dụng database exception; backend dùng error mapping registry chung. |
| A4-D08 | Tái sử dụng triggers hiện có, không cập nhật queue/counter trùng lặp. |
| A4-D09 | Chỉ thu hồi grants chuyển tiếp khi cơ chế thay thế đã được kiểm thử positive/negative trên Supabase test. |
| A4-D10 | Storage upload và DB mutation tuân thủ quy trình compensation của API Contract. |

| ID | Quyết định |
|---|---|
| R-D04 | Triển khai trusted Auth profile provisioning trigger, rollback AS-33 và trusted backfill. |
| R-D05 | Ưu tiên Auth provisioning owner riêng, NOLOGIN và quyền tối thiểu, nếu PoC khả thi. |
| R-D08 | Giới hạn column-level INSERT/UPDATE grants, không cấp quyền sửa confirmed_count cho mutation owner. |

<a id="51-target-roles-and-access-matrix"></a>
<a id="61-target-roles-and-access-matrix"></a>

### 6.1. Target roles and access matrix

| Capability | wms_app_runtime | wms_read_owner | wms_mutation_owner | Migration administrator |
|---|---|---|---|---|
| LOGIN | Yes | No | No | Admin channel only |
| SELECT base WMS tables | No | Required subset | Required subset | Maintenance |
| INSERT/UPDATE/DELETE | No | No | Column-level INSERT/UPDATE allowlist; DELETE only if required | Maintenance |
| Direct INSERT/UPDATE workshops.confirmed_count | No | No | No | Controlled maintenance only; counter trigger updates in normal operations |
| TRUNCATE | No | No | No | Maintenance only |
| BYPASSRLS / superuser | No | No | No | Not used by app |
| Ownership of base tables | No | No | No | Controlled schema owner |
| EXECUTE exposed read RPC | Explicit grants | As required | As required | Deploy |
| EXECUTE exposed mutation RPC | Explicit grants | No (unless separately justified; default deny) | As required | Deploy |
| EXECUTE internal mutating helpers | No | No | As required | Deploy |
| ALTER/CREATE business objects | No | No runtime access | No runtime access | Deploy |
| SET ROLE to privileged roles | No | No | No | Authorized deployment only |

Function owners own their respective routines (and may have intrinsic owner capabilities on those routines); no login and no runtime membership/SET ROLE path to them. `wms` schema owned by deployment role, `USAGE` granted to required roles only. Avoid exposing `wms` schema in public Data API. Runtime role no CREATE in `wms` or other schemas that could affect resolution; evaluate inherited/default grants, including PUBLIC, role membership, sequences and database TEMP capabilities. Admin must have required privileges to deploy and transfer ownership; verify actual Supabase restrictions rather than assume self-hosted superuser capabilities. Passwords out of migrations; provision runtime login secret via secure admin channel; migrations idempotent or fail explicitly when role exists with wrong attributes. Do not silently skip permission failures.

<a id="52-rls-and-security-definer"></a>
<a id="62-rls-and-security-definer"></a>

### 6.2. RLS and SECURITY DEFINER

- RLS remains enabled on users/workshops/registrations/waiting_list. Role-specific policies for actual routine owners and necessary commands; mutation policies include suitable USING/WITH CHECK; avoid blanket policies for runtime or browser roles. Read-owner policy can be `USING (true)` for a necessary table only if owner is non-login, limited by grants, and all exposed routines enforce actor scope and field projection. This is role-level gating, not per-actor RLS.
- SECURITY DEFINER requires safe `search_path` (prefer empty and fully qualified objects), no unsafe dynamic SQL, owner privileges minimized, revoke PUBLIC EXECUTE in same migration transaction, explicit grant by signature. Audit default ACL for future functions; audit dependencies and effective privileges of trigger owners as well as direct function owners. PostgreSQL function owner need not own base tables or bypass RLS.
- R-D08: cấp column-level INSERT/UPDATE trên `public.workshops` cho mutation owner theo nhu cầu từng operation; không cấp table-wide INSERT/UPDATE, không bao gồm `confirmed_count` (INSERT dùng DEFAULT 0). Kiểm tra effective grants/inheritance/PUBLIC không vô hiệu hóa giới hạn. Audit owner/quyền/RLS của trigger `wms_update_confirmed_count` và `wms_sync_waiting_list`; trigger cần quyền cập nhật đúng cột/bảng, không cấp EXECUTE trực tiếp cho runtime. Test dưới mutation owner: direct counter INSERT/UPDATE bị từ chối, business RPC hợp lệ vẫn cập nhật queue/counter qua trigger. Các grant rộng hoặc đường gọi helper tùy ý không được dùng để né giới hạn.
- Read helper shared by both owners must not allow read owner to reach mutation path; avoid accidental escalation via nested SECURITY DEFINER functions. Do not grant runtime access to unrestricted helper/view or public execute on mutating routine. Guard routines must accept verified actor and only return minimal information authorized by contract.
- Verify real DB connection transport (direct/Supabase pooler mode, credentials, TLS, role identity and PostgreSQL version) in test. Existing `onConnect` runtime login check in #20 is useful but not enough to prove all effective permissions.

<a id="53-auth-email-projection-blocking-poc-for-9"></a>
<a id="63-auth-email-projection-blocking-poc-for-9"></a>

### 6.3. Auth email projection (blocking PoC for #9)

Roster `StudentSummary.email` and CSV q filtering require trusted Auth email and same-snapshot filtering, total, pagination. Proposed approach: minimal UUID/email projection from `auth.users` through audited grants/view/routine available only to trusted read owner. Never grant runtime access to `auth.users`, password hash or full Auth records. Check Supabase managed schema restrictions and RLS under actual owner. Verify email non-null assumptions and lifecycle. If projection is not feasible, stop and propose an alternative (e.g. trusted synchronized minimal email projection with consistency proof); do not silently implement N+1 Auth Admin calls and claim same snapshot/filter semantics. Service-role client permitted for verified Auth and Storage operations, not bypassing WMS database access boundary.

<a id="54-migration-stages"></a>
<a id="64-migration-stages"></a>

### 6.4. Migration stages

1. Inventory existing applied migrations, role/grant attributes, triggers, ACLs and schema snapshot; identify drift. Capture sanitized evidence, never secrets.
2. Add a reviewed foundation migration: schema wms, owner roles, minimal table/sequence privileges and RLS policies for owners as needed, default ACL, shared error catalog and helper contracts. Keep runtime credentials out of SQL repo. Runtime no direct business table SELECT/DML throughout.
3. Prove one public read, one protected read/profile lookup and an authorized test mutation or first real business RPC in test using actual runtime login; test negative privileges, owner RLS, role switching and projection. Test-only fixtures/routines must not become public production APIs.
4. Integrate business routines incrementally by owning issue. Assign a unique ordered migration timestamp to each; avoid changing previously applied migration files or duplicating shared definitions. Update `database/schema.sql` snapshot consistently with migration changes; validate clean install and upgrade from baseline. Shared helper signature changes require coordinated review.
5. Retire transitional service_role grants only once corresponding replacements are tested and no trusted flow still requires them. Keep Auth/Storage functionality; verify no runtime fallback. Re-run permissions, schema and E2E regression. Rollout/rollback plan must not reintroduce direct business access or discard registration history.

Foundation is a proposed distinct work package, not an existing Issue or merged implementation. Prefer one small cross-cutting Issue/PR with explicit owner and reviewer instead of duplicating role setup in #3/#11; if no new Issue is desired, define a shared foundation subtask with one owner and independent pre-merge gate. Do not make Sprint 1 depend on all of #11 (which is itself blocked by #7).

<a id="55-auth-profile-provisioning-r-d04r-d05"></a>
<a id="65-auth-profile-provisioning-r-d04r-d05"></a>

### 6.5. Auth profile provisioning (R-D04/R-D05)

- Inventory trigger/routine trên DB test trước khi tạo; `database/schema.sql` tại lượt review chưa có trigger signup. Không tạo trigger trùng hoặc sửa migration đã áp dụng.
- Foundation cung cấp migration `AFTER INSERT ON auth.users` (`on_auth_user_created`, tên đề xuất) và function `SECURITY DEFINER SET search_path = ''`; fully qualified objects, revoke PUBLIC EXECUTE, không expose cho runtime/browser. `public.users.id = NEW.id`; `full_name` từ `raw_user_meta_data->>'display_name'` đã trim/validate 1–100 code points, fallback tên an toàn nếu thiếu/sai; role hard-code `student`, không tin metadata về role/MSSV/khoa. Không ghi đè role/profile tin cậy. Provisioning idempotent; xử lý conflict theo đúng UUID, không nuốt lỗi khác.
- Ưu tiên owner `wms_auth_provision_owner` NOLOGIN, NOBYPASSRLS, không sở hữu bảng, chỉ quyền tạo profile cần thiết (grant theo cột/policy; không cấp quyền đổi role của profile đã tồn tại hoặc quản lý workshop/registration). Đây là owner chuyên biệt bổ sung có điều kiện PoC, không thay đổi ba role business đã duyệt. Nếu managed Supabase không hỗ trợ, dừng và review thiết kế quyền tối thiểu thay thế; không tự dùng admin cho runtime. Kiểm chứng trigger thực thi trong Auth flow thực tế, owner và RLS phù hợp.
- AS-33: lỗi provisioning phải rollback signup đồng giao dịch, không tạo identity/profile một phần; không catch rồi trả success. #3 kiểm thử signup thành công, metadata giả role, thiếu/invalid display_name, email confirmation theo cấu hình, profile thiếu 403 và lỗi trigger. Trusted backfill qua migration/admin channel được review, không nhận quyền từ client; giữ profile/role đã có, không tự nâng organizer. #7 nghiệm thu FE–BE–DB.

<a id="consistency-protocol"></a>
<a id="7-consistency-snapshot-và-transaction-protocol"></a>

## 7. Consistency, snapshot và transaction protocol

| ID | Quyết định |
|---|---|
| A6-D01 | Duy trì database invariants bằng constraints, triggers, atomic RPC và giao thức khóa chung. |
| A6-D02 | Phân biệt admission gate và promotion gate; FIFO dựa trên joined_at ASC, id ASC và eligibility. |
| A6-D03 | Dùng decision_at từ DB sau workshop lock; rollback nếu clock regression làm vi phạm timestamp invariants. |
| A6-D04 | Read response sử dụng cùng snapshot và mốc thời gian đọc; ưu tiên một SQL statement thống nhất. |
| A6-D05 | Queue rank tính trên toàn active queue trước filter và pagination; chia sẻ projection và logic tính toán. |
| A6-D06 | Kiểm tra lại eligibility trong transaction, thống nhất giao thức khóa khi đọc và cập nhật profile đồng thời. |
| A6-D07 | Idempotency key gắn với một registration intent; retry giữ nguyên key/payload và không tạo thêm mutation trái contract. |
| A6-D08 | Polling 5 giây khi tab hiển thị, mục tiêu cập nhật 10 giây; refetch sau mutation, chống stale response và cache leakage; không thêm realtime transport v1. |
| A6-D09 | Pessimistic Update cho registration/FIFO; UI dựa vào kết quả server và nghiệm thu qua unit, HTTP, DB, E2E và concurrency tests. |

| ID | Quyết định |
|---|---|
| R-D09 | Ưu tiên FOR NO KEY UPDATE làm workshop lock mode sau khi kiểm chứng trigger/lock compatibility. |
| R-D10 | Ưu tiên JSONB cho business RPC, typed rows cho CSV; bigint ID phải là text trước JSON serialization. |

<a id="61-mutation-transaction-protocol"></a>
<a id="71-mutation-transaction-protocol"></a>

### 7.1. Mutation transaction protocol

R-D07: keep existing `db.query()`/`close()`; use one parameterized call to a VOLATILE atomic mutation function. PostgreSQL implicit transaction suffices for that statement. HTTP auth/lookup guards may require separate read RPC calls; final business RPC rechecks rights. No `withClient` added by default. Only if a reviewed use case requires an outer transaction, all operations must use the same checked-out client, commit before returning success, rollback/release on failure. No multi-call `pool.query` transaction. No network calls to Auth/Storage while holding workshop lock.

1. Identify verified actor and resource, validate HTTP precedence; DB independently rechecks actor/role/owner and resource existence. For existing workshop, obtain the agreed row lock before registration/queue locks. For cancel by registration ID, resolve workshop without locking registration first; re-read/validate under workshop lock. All competing mutations use same lock protocol; prefer FOR NO KEY UPDATE (R-D09) after validating actual trigger/FK/grants and profile lock compatibility; do not claim deadlock freedom from lock mode alone. The existing counter trigger explicitly uses FOR NO KEY UPDATE for two-workshop lock ordering; its other UPDATE paths also need compatibility testing. Lock multiple resources in deterministic order if ever required.
2. Capture `decision_at = clock_timestamp()` once after workshop lock; create uses DB time without preexisting row lock. Use for lifecycle and registration timestamps. Do not use `now()`/client clock for cutoff after waiting on a lock. Recheck mutable data under the lock, including role, ownership, profile eligibility, capacity.
3. Registration replay precedes lifecycle/gate checks after valid actor/role/resource/media/body/header and lock. Known matching successful key returns current Registration (200); unknown legacy payload or different payload -> 409. New key: cancelled -> started -> already active -> before opens -> deadline -> manual closed -> eligibility -> serve old eligible queue -> allocate or waitlist consent/FULL. See [API Contract](API_CONTRACT.md) for endpoint-specific precedence.
4. Shared promotion helper uses same transaction/decision_at, checks promotion gate and eligibility, skips ineligible while preserving queue/rank. Manual closed and passed deadline block new admission, not eligible promotion before start. Cancelled/started never promote. Capacity increase promotes to available capacity, decrease below confirmed count fails. No standalone promotion API/job.
5. Mutate registration status; existing triggers sync waiting_list and confirmed_count. Do not duplicate counter/queue writes in RPC. Maintain existing constraints/partial unique indexes and FK relationships. Event cancel cancels all active registrations without promotion. Repeat event/student cancellation returns previous state without repeat mutation, including after start per contract.
6. Return reviewed response projection (prefer JSONB + text IDs per R-D10); ensure timestamp ordering and bigint string transport. If clock regression violates history constraints, raise and rollback; do not fabricate timestamp. `joined_at` remains trigger-generated FIFO timestamp with id tie-breaker; no guarantee of HTTP arrival order. For business failure after tentative promotion, raise exception and rollback entire statement (AS-26). Unexpected error maps generic 500; no partial commit.

<a id="63-read-snapshot-protocol"></a>
<a id="72-read-snapshot-protocol"></a>

### 7.2. Read snapshot protocol

- R-D07: default single-call Read RPC with read-only STABLE semantics and a consistent SQL projection for permission checks, filter, pagination, count and rank. A single outer SELECT does not by itself ensure one snapshot: VOLATILE functions can take fresh snapshots for internal SQL queries at READ COMMITTED. Audit nested helpers/volatility; use one shared DB `read_at` (e.g. statement_timestamp()) for effective availability. No withClient by default; if truly required, separately review a read-only REPEATABLE READ outer transaction with one checked-out client. Mutation functions remain VOLATILE and observe current transaction state. For separate authorization lookup, final read routine still checks scope in same snapshot as projection. Test under concurrent promotion and status changes.
- Compute full active queue rank (joined_at,id) before search, status filtering or page slicing. Total after filter, before page; out-of-range page still returns actual total and data=[]; avoid window count only on paginated rows losing total for empty page. All sorts deterministic. Public response excludes private fields; roster only allowed student summary; export all matching confirmed rows without page/limit.
- Do not assume independent HTTP requests see identical DB snapshot. UI may observe commits at different times; correctness target is consistency per response and bounded refresh under normal conditions.

Idempotency intent, consent normalization, replay precedence và rollback AS-26 theo [API Contract §6–§9](API_CONTRACT.md); không có promotion job/API riêng. [INV-01–10 và regression evidence](TAI_LIEU_KIEM_THU.md#wms-invariants) ở tài liệu kiểm thử.

<a id="frontend-storage"></a>
<a id="8-frontend-lifecycle-và-storage-adapter"></a>

## 8. Frontend lifecycle và Storage adapter

| ID | Quyết định |
|---|---|
| R-D03 | Giữ plain React hooks + useVisibilityPolling + AbortController/generation guard; không thêm thư viện server state trong v1. |
| R-D06 | DB lưu banner_path; backend dùng shared getPublicUrl resolver; public-read banner bucket sau khi xác nhận cấu hình. |
| R-D11 | Bổ sung CORS exposedHeaders: Content-Disposition và regression test trong #9/shared foundation. |

<a id="65-storage-compensation"></a>
<a id="81-storage-compensation"></a>

### 8.1. Storage compensation

Validate file (actual content + MIME, 5 MiB; JPEG/PNG/WebP) and authorization; upload server-generated unique path outside transaction; call `set_workshop_banner` under same workshop lock and lifecycle checks; return only after commit. On confirmed rollback, cleanup newly uploaded unreferenced object; if commit uncertain, re-read trusted reference before delete; never delete current referenced object. Track cleanup failure for controlled retry; no unapproved background feature. Keep old banner on failure; cleanup previous file after confirmed replacement only if reference safety is proven. R-D06: DB stores relative object key `banner_path` (NULL if absent), not full URL; `set_workshop_banner` accepts trusted server-generated path. Backend shared `resolveBannerUrl(path)` must short-circuit null/empty input before touching the SDK (e.g. `if (!path) return null;`) and otherwise return SDK `supabase.banners.getPublicUrl(path).data.publicUrl`; apply to all HTTP Workshop/WorkshopSummary projections, including nested workshop. Prefer public-read bucket dedicated to banners only after POC-06 confirms configuration; anyone with URL can read, no PII; writes/deletes restricted to trusted server. `getPublicUrl` does not prove existence or public access. Use unique key, never overwrite current object; no unverified URL concatenation or client path. Verify path encoding, public access, storage compensation and old/new reference safety. If bucket configuration fails, review alternative before shipping.

<a id="7-frontend-integration-contract"></a>
<a id="82-frontend-integration-contract"></a>

### 8.2. Frontend integration contract

- Existing frontend auth/session and API transport centralized; bearer access token, optional token on public reads, idempotency header. Strict API models (`snake_case`, bigint string, timestamp UTC), no business Data API. UI states do not grant permission. Handle 401/403 according to provider/contract, do not expose secrets.
- R-D03: plain React hooks + existing `frontend/src/hooks/useVisibilityPolling.ts` + `AbortController`/`abortRef` and request generation guard. No TanStack Query/Redux/new server-state library in v1. Query identity includes resource, filters/page, auth scope/user ID where protected. Abort obsolete requests on route/filter/account change/unmount; also ignore responses/errors/finally from stale generations even if abort is ineffective. On logout/account switch (#3), reset private state immediately, invalidate generation, abort requests; old response must never populate new account state. Avoid cancelling a valid in-flight request on every polling tick: coalesce/skip duplicate polls, schedule next refresh or bounded retry; mutation refetch supersedes obsolete reads. Reviewer follow-up explicitly confirms FE will add `PAYLOAD_TOO_LARGE` and polling coalescing in the corresponding FE turn under R-D01/R-D03. Test slow requests, out-of-order responses and cross-account change. Protected roster/export private, no-store; ensure freshness for poll/refetch. Avoid overlapping duplicate requests and excessive polling; no WebSocket/SSE/Realtime in v1.
- Poll 5s while visible for workshop list/detail, My Workshops, organizer roster; pause hidden, refetch on visible/return and successful mutation. Measure commit-to-visible <=10s in normal network; not a hard guarantee during outage/background tab. Error states and retry backoff must not falsely show success. Organizer list polling optional proposal, not baseline requirement.
- Pessimistic updates for registration/FIFO; show pending, prevent duplicate submit, use server-confirmed ticket/rank/capacity; don't fabricate rank or slot count.

| Mutation | Invalidate / refetch in current session (where present) |
|---|---|
| create/edit/banner | list, detail, organizer list |
| close/open | list, detail, organizer list |
| event cancel | list, detail, organizer list, related registration/roster |
| register/cancel registration | list, detail, My Workshops, related roster |

R-D01: add `PAYLOAD_TOO_LARGE` to FE `ApiErrorCode`, preserve unknown error fallback. R-D11: add `exposedHeaders: ["Content-Disposition"]` to backend CORS in #9 or shared foundation, preserve allowed origin/headers; HTTP regression checks `Access-Control-Expose-Headers`, browser cross-origin download verifies readable filename and fallback `attendance.csv`. Do not reopen #6.

Other sessions update via polling; do not expose private roster to student just because invalidation list includes roster. Follow API Contract CSV escaping/CRLF/UTF-8/no BOM, formula injection protection, full confirmed export and safe filename; no XLSX expansion without approval.

FE tuân theo [API Contract §6 — registration intent/retry](API_CONTRACT.md#6-registration-my-workshops-và-roster): timeout retry giữ cùng key/payload; sau FULL, consent vào hàng chờ tạo intent mới với key mới. Với create/banner không idempotent, không blind retry khi commit chưa rõ; reconcile trạng thái trước khi thử lại.


### Issue #3 Foundation candidate — 21/12/2026

`LOCAL_CANDIDATE_PENDING_REVIEW`: accepted draft SQL remains available for comparison; managed local candidate derives a NEW-only030 with `newOnlyProvisioning`. The provisioning owner reads only `NEW.id/NEW.raw_user_meta_data`, uses the shared display-name normalization and always inserts student without overwriting an existing profile. It receives no Auth schema USAGE/SELECT. The privileged `wms.backfill_profiles(boolean)` bridge is retired with RESTRICT; dependency drift stops retirement. Separate operator count and insert-select files reuse the same normalization. Historical operator access and its temporary helper EXECUTE must be approved and cleaned separately.

H04-A still binds deployed policy. H04-B is an explicit local alternative: four exact creator ADMIN memberships to maintenance postgres, SET/INHERIT false; no runtime/browser/reverse edges. Retained ADMIN permits later self-delegation and secret management. The dedicated restricted PG17 fixture proves only local mechanics; provider authority is not inferred. Temporary owner memberships/schema CREATE must be revoked and verified after installation, with a surviving external recovery custodian.

H01 uses four exact function fingerprints plus bound role/schema/default/dependency/effective-path context; raw inventory DRIFT stays visible. Unknown dynamic/cached paths are not a proof of absence. H02 changes only PUBLIC EXECUTE on `public.rls_auto_enable()` after separate approval; no provider body rewrite. Rehearsal always rolls back, and actual E4 commit is unsupported in this candidate until concrete later-gate authority/recovery is resolved. Private Realtime body evidence is mandatory in the new manifest before E2. These candidates do not alter the four business RPCs, verified actor, FOR UPDATE/profile SHARE locks, counter protection, Storage compensation, or uncertain-outcome protocol.
