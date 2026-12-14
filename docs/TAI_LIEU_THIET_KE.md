# NHẬP MÔN CÔNG NGHỆ PHẦN MỀM

**TÀI LIỆU THIẾT KẾ — Workshop Management System**

## MỤC LỤC

- [1. Bảng đánh giá thành viên](#bảng-đánh-giá-thành-viên)
- [2. Mô hình quan niệm](#mô-hình-quan-niệm)
- [3. Thiết kế kiến trúc](#thiết-kế-kiến-trúc)
- [4. Thiết kế dữ liệu](#thiết-kế-dữ-liệu)
  - [4.1. Sơ đồ dữ liệu](#sơ-đồ-dữ-liệu)
    - [4.1.1. Cơ sở và định hướng thiết kế dữ liệu](#411-cơ-sở-và-định-hướng-thiết-kế-dữ-liệu)
    - [4.1.2. Sơ đồ thực thể – liên kết (ERD)](#412-sơ-đồ-thực-thể--liên-kết-erd)
    - [4.1.3. Phân tích các mối quan hệ giữa các bảng](#413-phân-tích-các-mối-quan-hệ-giữa-các-bảng)
    - [4.1.4. Phân tích các quyết định thiết kế dữ liệu](#414-phân-tích-các-quyết-định-thiết-kế-dữ-liệu)
    - [4.1.5. Các ràng buộc toàn vẹn dữ liệu](#415-các-ràng-buộc-toàn-vẹn-dữ-liệu)
    - [4.1.6. Đối chiếu mô hình dữ liệu với yêu cầu hệ thống](#416-đối-chiếu-mô-hình-dữ-liệu-với-yêu-cầu-hệ-thống)
  - [4.2. Đặc tả dữ liệu](#đặc-tả-dữ-liệu)

<a id="bảng-đánh-giá-thành-viên"></a>

## 1. Bảng đánh giá thành viên

| MSSV | Họ Tên | % đóng góp (tối đa 100%) | Chữ ký |
| :--- | :--- | :--- | :--- |
| 24120164 | Nguyễn Thế Anh | 25% | |
| 24120172 | Bùi Quốc Đạt | 25% | |
| 24120469 | Chế Nguyễn Thùy Trang | 25% | |
| 24120370 | Trần Thị Lợi | 25% | |

<a id="mô-hình-quan-niệm"></a>

## 2. Mô hình quan niệm

> **Người thực hiện: Bùi Quốc Đạt — 24120172.**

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

### 2.2. Quan hệ và lực lượng kết hợp

| Quan hệ | Diễn giải |
| :--- | :--- |
| Sinh viên tạo Đăng ký | Một sinh viên có thể có từ không đến nhiều lượt đăng ký. Mỗi lượt đăng ký thuộc đúng một sinh viên. |
| Workshop tiếp nhận Đăng ký | Một workshop có thể có từ không đến nhiều lượt đăng ký. Mỗi lượt đăng ký thuộc đúng một workshop. |
| Người phụ trách quản lý Workshop | Một người phụ trách có thể quản lý từ không đến nhiều workshop. Mỗi workshop thuộc phạm vi quản lý của đúng một người phụ trách. |

### 2.3. Ràng buộc nghiệp vụ

1. **Lịch sử đăng ký.** Một sinh viên có thể có nhiều lượt đăng ký trong lịch sử cho cùng một workshop, nhưng có tối đa một lượt còn hiệu lực tại một thời điểm. Lượt còn hiệu lực có trạng thái **Chính thức** hoặc **Đang chờ**. Nếu sinh viên tự hủy rồi đăng ký lại hợp lệ, hệ thống tạo lượt mới và giữ lượt đã hủy trong lịch sử.
2. **Sức chứa và hàng chờ.** Số lượt **Chính thức** của workshop không vượt quá sức chứa. Khi workshop còn tiếp nhận và sinh viên đáp ứng điều kiện tham gia, hệ thống ưu tiên xử lý các lượt **đang chờ** theo thứ tự FIFO. Nếu vẫn còn suất, hệ thống ghi nhận lượt đăng ký mới ở trạng thái Chính thức. Nếu hết suất, chỉ ghi vào cuối hàng chờ khi accept_waitlist=true đã được sinh viên xác nhận; false trả WORKSHOP_FULL và rollback. Đã ở queue thì chuyển suất không yêu cầu xác nhận lại.
3. **Chuyển suất theo FIFO.** Sinh viên chỉ được hủy lượt đăng ký **Chính thức** hoặc rút khỏi hàng chờ trước giờ workshop bắt đầu. Khi có lượt đăng ký chính thức được hủy hợp lệ hoặc khi Ban tổ chức tăng sức chứa, hệ thống tự động chuyển các lượt đủ điều kiện sang **Chính thức** theo thứ tự FIFO cho đến khi hết suất trống hoặc hết người chờ đủ điều kiện, với điều kiện workshop chưa bị hủy và chưa bắt đầu. Các lượt chưa đủ điều kiện được bỏ qua trong lần xét hiện tại và giữ nguyên trạng thái **Đang chờ**. Sinh viên được chuyển suất giữ nguyên lượt đăng ký ban đầu. Việc rút khỏi hàng chờ chỉ loại lượt đó khỏi hàng và không giải phóng suất chính thức.
4. **Hủy workshop.** Ban tổ chức chỉ được hủy workshop mình phụ trách trước giờ workshop bắt đầu. Khi workshop bị hủy, hệ thống ngừng nhận lượt đăng ký mới và dừng chuyển suất cho workshop đó. Các lượt **Chính thức** và **Đang chờ** của workshop được chuyển sang **Đã hủy** với lý do *Workshop bị hủy*. Hệ thống giữ lịch sử đăng ký.

**Ví dụ đối chiếu.** Workshop có một suất. An đã có suất chính thức và Bình đang chờ. Nếu An hủy hợp lệ và workshop còn cho phép bổ sung, lượt của An chuyển sang **Đã hủy** và lượt hiện tại của Bình chuyển sang **Chính thức**. Nếu Ban tổ chức hủy workshop, các lượt còn hiệu lực của workshop đó chuyển sang **Đã hủy** và không có lượt nào được chuyển suất.

<a id="thiết-kế-kiến-trúc"></a>

## 3. Thiết kế kiến trúc

> **Người thực hiện: Nguyễn Thế Anh — 24120164.**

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
| Lưu trữ tệp tin | Supabase Storage (Public Bucket cho ảnh banner workshop) | Đáp ứng `FR-03`, `FR-10` |

Ba tầng trên thể hiện sự phân tách trách nhiệm logic của hệ thống. Backend được tổ chức theo mô hình đơn khối phân module (modular monolith) nhằm bảo đảm toàn bộ luồng xử lý tranh chấp suất và chuyển đổi danh sách chờ FIFO diễn ra trong cùng một phạm vi giao dịch nhất quán.

---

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
    BE --> B7["2.7. Data Access (Supabase Client/Pool, Transaction/RPC, Storage Adapter)"]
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
| **Backend – Data Access** | Đóng gói truy vấn thông qua Supabase Client/Pool, thực thi giao dịch nguyên tử (transaction / RPC) và điều phối lưu trữ tệp ảnh qua Storage Adapter. | `FR-12`, `NFR-04`, `NFR-06` |
| **PostgreSQL** | Lưu trữ 4 bảng nghiệp vụ, duy trì tính toàn vẹn qua khóa ngoại, chỉ mục, ràng buộc CHECK, trigger đồng bộ bộ đếm/hàng chờ và Row Level Security (RLS). | `NFR-04`–`NFR-06` |

---

### 3.4. Các điểm đặc biệt trong kiến trúc

#### 3.4.1. Kiến trúc phân tầng và tổ chức module nội bộ

Frontend chịu trách nhiệm hiển thị giao diện và phản hồi tương tác người dùng; tuyệt đối không tự tính toán vị trí hàng chờ, không tự cấp suất hay quyết định quyền quản lý ở phía trình duyệt. Toàn bộ logic nghiệp vụ và kiểm soát truy cập được tập trung tại Backend.

Trong nội bộ Backend, mã nguồn được tổ chức theo mô hình phân lớp **Controller – Service – Repository**:

```mermaid
flowchart LR
    FE["Frontend"] --> C["Controller / Middleware"]
    C --> S["Service: Auth, Workshop, Registration, FIFO, Attendance"]
    S --> R["Repository / Data Access"]
    R --> DB[("PostgreSQL: Constraint, Trigger, RLS")]
    S --> ST["Storage Adapter"]
```

*Hình 3.3. Tổ chức phân lớp nội bộ trong dịch vụ Backend.*

* **Controller / Middleware:** Tiếp nhận HTTP request, xác thực JWT, kiểm tra định dạng dữ liệu đầu vào (schema validation) và chuyển đổi ngoại lệ thành HTTP response chuẩn.
* **Service:** Thực thi các quy tắc nghiệp vụ (`BR-01`–`BR-08`), kiểm tra quyền sở hữu đối tượng và kiểm soát phạm vi giao dịch (transaction boundary). Các thao tác làm thay đổi trạng thái suất đăng ký hoặc hàng chờ bắt buộc chạy trong một giao dịch nguyên tử duy nhất, không tách thành các lệnh gọi CRUD rời rạc.
* **Repository:** Đóng gói các câu lệnh truy vấn SQL và lời gọi hàm RPC tới PostgreSQL, ánh xạ dữ liệu giữa mô hình CSDL và mô hình API.

#### 3.4.2. Luồng đăng ký, xác nhận vào danh sách chờ và chống trùng (`UC-05`, `UC-06`)

```mermaid
flowchart TD
    A["Sinh viên xem chi tiết Workshop"] --> C["Bấm nút Đăng ký tham gia"]
    C --> E["FE tạo key và POST registration với accept_waitlist theo consent"]
    E --> F["BE xác thực JWT, vai trò, header & mở Transaction khóa dòng Workshop"]
    F --> G{"Idempotency-Key đã xử lý thành công?"}
    G -->|Có| H["Known payload khớp: 200 hiện tại; khác hoặc legacy thiếu: 409"]
    G -->|Không| I{"Kiểm tra vòng đời, trùng đăng ký, điều kiện tham gia & hạn đăng ký"}
    I -->|Không hợp lệ| J["409 Conflict / 403 ELIGIBILITY_NOT_MET theo điều kiện"]
    I -->|Hợp lệ| K{"Còn suất trống sau khi xét hàng chờ?"}
    K -->|Còn suất| L["Tạo confirmed; ghi key, payload và confirmed_at"]
    K -->|Hết suất| Q{"accept_waitlist = true?"}
    Q -->|Có| M["Tạo waiting; lưu key và payload; trigger thêm queue"]
    Q -->|Không| R["409 WORKSHOP_FULL; rollback cả promotion thử; FE hỏi consent"]
    L --> N["Commit; 201 Created (confirmed + thông tin vé)"]
    M --> O["Commit; 201 Created (waitlisted + vị trí hàng chờ)"]
    H --> P["FE cập nhật giao diện & tải lại dữ liệu mới nhất"]
    N --> P
    O --> P
```

*Hình 3.4. Luồng xử lý đăng ký, consent vào danh sách chờ và chống trùng giao dịch.*

* **Tương tác người dùng (`UC-06`):** Xác nhận trước khi vào danh sách chờ. POST accept_waitlist=false mặc định; còn suất sau queue thì confirmed, full false trả 409 WORKSHOP_FULL và rollback. Full true tạo waitlisted. Sau FULL người dùng đồng ý vào chờ là thao tác mới với key mới/true. Đã ở queue thì tự đôn theo FIFO khi có suất hợp lệ, không xác nhận lại.
* **Idempotency:** Lưu idempotency_key và request_accept_waitlist chuẩn hóa khi tạo thành công. Replay known payload khớp trả 200 cùng ID/trạng thái hiện tại kể cả cancelled; payload khác hoặc legacy key thiếu payload trả 409 IDEMPOTENCY_KEY_REUSED. Seed/legacy giữ NULL, không bịa consent. API mới bắt buộc đủ key/payload. Retry timeout cùng key/body, rollback không lưu key; đăng ký lại chủ động dùng key mới.
* **Mốc thời gian quyết định (`decision_at`):** Sau khi giành được khóa mức dòng trên bản ghi `workshops`, Backend lấy mốc thời gian hiện tại của máy chủ CSDL (`clock_timestamp()`) để đối chiếu hạn đăng ký và giờ bắt đầu, loại bỏ hoàn toàn sai lệch đồng hồ từ phía trình duyệt.

#### 3.4.3. Hủy đăng ký và tự động chuyển suất theo FIFO (`UC-08`, `FR-06`)

```mermaid
flowchart TD
    A["POST /registrations/{id}/cancel"] --> B["BE xác thực JWT & quyền sở hữu đăng ký"]
    B --> C["Transaction: Khóa dòng Workshop & lấy decision_at"]
    C --> D{"Đăng ký đã ở trạng thái 'cancelled'?"}
    D -->|Có| E["200 OK: Trả về bản ghi đã hủy (Idempotent)"]
    D -->|Không| F{"decision_at < starts_at?"}
    F -->|Không| X["409 CANCELLATION_NOT_ALLOWED"]
    F -->|Có| G{"Trạng thái hiện tại của đăng ký"}
    G -->|waiting| H["Cập nhật status = 'cancelled'; Trigger xóa khỏi waiting_list"]
    G -->|confirmed| I["Cập nhật status = 'cancelled'; Trigger giảm confirmed_count"]
    I --> J{"Workshop chưa bị hủy & còn người chờ đủ điều kiện trong hàng FIFO?"}
    J -->|Có| K["Bỏ qua lượt chưa đủ điều kiện và giữ trạng thái waiting; chuyển lượt đủ điều kiện đầu tiên sang confirmed; giữ nguyên ID và ghi confirmed_at"]
    J -->|Không| L["Giữ nguyên suất trống"]
    K --> M["Trigger xóa khỏi waiting_list & tăng confirmed_count"]
    H --> N["Commit giao dịch"]
    M --> N
    L --> N
    N --> O["200 OK: Trả về thông tin hủy của sinh viên; FE tải lại dữ liệu"]
```

*Hình 3.5. Luồng hủy đăng ký và tự động chuyển suất theo nguyên tắc FIFO.*

* **Quy tắc chuyển suất (`BR-04`, `BR-05`):** Khi một lượt đăng ký `confirmed` bị hủy hợp lệ hoặc khi Ban tổ chức tăng `capacity`, hệ thống xét các lượt đang chờ theo thứ tự `(joined_at ASC, id ASC)`. Các lượt đủ điều kiện lần lượt được chuyển sang `confirmed` cho đến khi hết suất trống hoặc hết người chờ đủ điều kiện. Việc chuyển suất chỉ xảy ra khi workshop chưa bị hủy và chưa bắt đầu. Các lượt chưa đủ điều kiện được bỏ qua trong lần xét hiện tại, giữ nguyên trạng thái `waiting` và thứ tự vào hàng chờ. Sinh viên được chuyển suất giữ nguyên ID đăng ký và được cập nhật `confirmed_at`. Toàn bộ thao tác được thực hiện trong cùng giao dịch.
* **Tách biệt cổng nhận đăng ký mới và cơ chế chuyển suất:** Việc Ban tổ chức đóng đăng ký thủ công hoặc đã qua hạn chót đăng ký (`registration_closes_at`) chỉ chặn các lượt đăng ký mới. Hệ thống vẫn tự động chuyển người chờ đủ điều kiện khi có lượt hủy hợp lệ hoặc khi sức chứa tăng, với điều kiện workshop chưa bị hủy và chưa bắt đầu.
* **Hủy sự kiện (`UC-11`, `BR-07`):** Ban tổ chức chỉ được hủy workshop mình phụ trách trước giờ workshop bắt đầu. Khi hủy hợp lệ, hệ thống chuyển trạng thái workshop sang `cancelled` (trạng thái kết thúc), đóng cổng đăng ký, cập nhật toàn bộ lượt đăng ký `confirmed` và `waiting` sang `cancelled` với lý do `workshop_cancelled`, đồng thời không thực hiện chuyển suất FIFO.

#### 3.4.4. Tính nguyên tử và cơ chế bảo vệ toàn vẹn dữ liệu

Hệ thống áp dụng cơ chế phòng thủ đa tầng giữa Backend và PostgreSQL để ngăn chặn tình trạng cấp quá sức chứa (overbooking) hoặc sai lệch thứ tự hàng chờ:

| Cơ chế bảo vệ | Tầng thực thi | Vai trò kỹ thuật |
| :--- | :--- | :--- |
| Khóa bi quan mức dòng (`FOR NO KEY UPDATE`) | Backend / RPC | Tuần tự hóa mọi thao tác làm thay đổi suất hoặc trạng thái của cùng một workshop, tránh xung đột đọc–ghi đồng thời. |
| `registrations_one_active_per_workshop` | PostgreSQL (Partial Unique Index) | Bảo đảm mỗi sinh viên chỉ có tối đa một lượt đăng ký đang hiệu lực (`waiting` hoặc `confirmed`) trên mỗi workshop, đồng thời cho phép lưu nhiều bản ghi `cancelled` trong lịch sử. |
| `registrations_idempotency_key` | PostgreSQL (Unique Constraint) | Bảo đảm tính duy nhất của bộ `(user_id, workshop_id, idempotency_key)` để chống xử lý lặp giao dịch. |
| `workshops_confirmed_within_capacity` | PostgreSQL (CHECK Constraint) | Ràng buộc cứng `0 <= confirmed_count <= capacity`; mọi giao dịch làm vượt sức chứa đều bị CSDL từ chối và rollback. |
| `wms_update_confirmed_count` | PostgreSQL (Trigger) | Tự động cộng/trừ `confirmed_count` trong cùng giao dịch khi trạng thái đăng ký chuyển vào hoặc rời khỏi `confirmed`. |
| `wms_sync_waiting_list` & `wms_stamp_waiting_list_entry` | PostgreSQL (Trigger) | Tự động thêm mục chờ kèm mốc thời gian máy chủ CSDL khi đăng ký vào trạng thái `waiting` và xóa mục chờ khi chuyển trạng thái. |
| Row Level Security (RLS) & Grants | PostgreSQL (Security Policy) | Thu hồi toàn bộ quyền truy cập trực tiếp từ `anon` và `authenticated`, chỉ cho phép Backend thao tác qua vai trò dịch vụ được phân quyền giới hạn. |

> **Lưu ý về phân định trách nhiệm xử lý:** Các trigger trong PostgreSQL chỉ tự động duy trì bộ đếm `confirmed_count` và đồng bộ bảng `waiting_list`; các trigger này không tự kiểm tra điều kiện vòng đời workshop (`status = 'published'`, hạn đăng ký) và không tự chọn người để thăng hạng FIFO. Toàn bộ logic kiểm tra điều kiện và thuật toán chọn người đầu hàng chờ được thực thi tập trung trong giao dịch của tầng Backend/RPC.

#### 3.4.5. Xác thực, phân quyền và bảo mật

* **Xác thực đa phương thức (`FR-09`):** Hệ thống sử dụng Supabase Auth làm dịch vụ quản lý phiên. Demo v1 dùng Email/Password, public signup chỉ tạo student; Microsoft OAuth/Azure ở giai đoạn sau khi có cấu hình và kiểm thử, không là gate demo.
* **Kiểm soát truy cập (`BR-08`, `NFR-05`):** Backend xác minh chữ ký, nhà phát hành (issuer) và thời hạn của JWT ở mọi yêu cầu cần bảo vệ, sau đó ánh xạ `id` sang bảng `public.users` để lấy vai trò tin cậy (`student` hoặc `organizer`). Hệ thống không tin cậy vai trò hoặc `user_id` do client tự truyền lên.
  * Khách vãng lai (chưa đăng nhập) chỉ được xem danh sách và thông tin công khai của workshop, không được truy cập danh sách người tham gia hay thông tin cá nhân sinh viên.
  * Sinh viên chỉ được xem và hủy các lượt đăng ký thuộc về chính mình.
  * Ban tổ chức chỉ được chỉnh sửa, đóng/mở cổng đăng ký, hủy sự kiện, xem roster và xuất báo cáo CSV cho các workshop có `organizer_id` trùng với định danh của mình.

#### 3.4.6. Đồng bộ giao diện, lưu trữ banner, roster và xuất CSV

* **Cơ chế đồng bộ dữ liệu giao diện:** Ngay sau khi thực hiện thành công các thao tác đăng ký, hủy hoặc cập nhật workshop, Frontend tự động tải lại dữ liệu mới nhất từ API. Đối với các màn hình có biến động dữ liệu cao (Danh sách workshop, Chi tiết workshop, Workshop của tôi và Danh sách người tham gia), Frontend áp dụng cơ chế làm mới định kỳ (polling) mỗi **5 giây** khi tab trình duyệt đang mở và tạm dừng khi tab bị ẩn, bảo đảm người dùng nhìn thấy thay đổi từ các phiên khác trong vòng tối đa 10 giây sau khi giao dịch hoàn tất.
* **Quản lý ảnh banner (`POST /workshops/{id}/banner`):** Hệ thống tiếp nhận tệp ảnh định dạng JPEG, PNG hoặc WebP với dung lượng tối đa **5 MiB**. Backend kiểm tra định dạng thực tế của tệp, tải ảnh lên **Public Bucket** của Supabase Storage theo đường dẫn `workshops/{workshop_id}/{filename}`, sau đó khóa bản ghi workshop để cập nhật `banner_path` và trả về URL công khai tĩnh (`banner_url`). Nếu workshop đã bị hủy hoặc đã bắt đầu tại thời điểm ghi DB, Backend từ chối cập nhật (`409 Conflict`) và thực hiện thao tác bù (compensation) để xóa tệp ảnh vừa tải lên Storage.
* **Điểm danh và xuất danh sách tham dự (`FR-11`):**
  * **Điểm danh trực tiếp (giai đoạn sau):** Không có API check-in v1; giữ cột dự phòng NULL. V1 dùng roster và CSV, chưa nghiệm thu check-in online.
  * **Xuất báo cáo CSV:** Ban tổ chức có thể xuất toàn bộ danh sách sinh viên đã xác nhận tham gia ra tệp CSV chuẩn UTF-8 (`GET /workshops/{id}/registrations/export`). Dữ liệu xuất được lọc theo từ khóa hiện hành, không bị giới hạn phân trang và được xử lý chống tấn công chèn công thức (CSV Formula Injection) bằng cách thêm dấu nháy đơn (`'`) trước các ký tự điều khiển (`=`, `+`, `-`, `@`).

---

### 3.5. Đáp ứng yêu cầu phi chức năng

| Mã yêu cầu | Giải pháp thiết kế và tiêu chí kiểm chứng |
| :--- | :--- |
| **NFR-01, NFR-02** | Giao diện web thiết kế responsive tương thích máy tính và thiết bị di động; bố cục nhất quán và hiển thị đúng chức năng theo vai trò người dùng. |
| **NFR-03** | Áp dụng phân trang chuẩn (`limit` mặc định 20, tối đa 100), tối ưu truy vấn bằng các chỉ mục trên khóa ngoại và trạng thái, bảo đảm thời gian phản hồi các thao tác thông thường $\le 3$ giây. |
| **NFR-04** | Sử dụng khóa mức dòng (`FOR NO KEY UPDATE`), giao dịch nguyên tử, ràng buộc duy nhất có điều kiện và khóa `Idempotency-Key` để xử lý chính xác kịch bản 20–50 sinh viên đăng ký đồng thời vào 1 suất cuối cùng mà không xảy ra vượt sức chứa. |
| **NFR-05** | Bảo mật kết nối qua HTTPS, xác thực JWT kết hợp RBAC ở Backend, bật RLS và thu hồi quyền truy cập bảng trực tiếp ở PostgreSQL, che giấu thông tin nhạy cảm và mã khóa dịch vụ khỏi phía client. |
| **NFR-06** | Bảo toàn tính nhất quán dữ liệu thông qua khóa ngoại ghép, ràng buộc `CHECK`, trigger đồng bộ bộ đếm/hàng chờ và cơ chế rollback toàn bộ giao dịch khi phát sinh lỗi hệ thống. |

---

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

## 4. Thiết kế dữ liệu

<a id="sơ-đồ-dữ-liệu"></a>

### 4.1. Sơ đồ dữ liệu

> **Người thực hiện: Chế Nguyễn Thùy Trang — 24120469.**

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

### 4.2. Đặc tả dữ liệu

> **Người thực hiện: Trần Thị Lợi — 24120370.**

Thiết kế lưu trữ sử dụng PostgreSQL, gồm bốn bảng ứng dụng `users`, `workshops`, `registrations` và `waiting_list`. `auth.users` thuộc Supabase Auth, không phải bảng ứng dụng; `users.id` đồng thời là khóa chính và khóa ngoại tới `auth.users.id`. Các kiểu, giá trị mặc định và ràng buộc dưới đây theo `database/schema.sql` cùng migration cập nhật tại PR #17; đây là thiết kế dự kiến, không khẳng định migration đã được triển khai hoặc kiểm thử runtime.

Trong các bảng dưới đây, “—” ở cột mặc định nghĩa là không khai báo giá trị mặc định trong CSDL. Với cột nullable, giá trị mặc định không khai báo là `NULL`.

#### Bảng `users` — hồ sơ và vai trò người dùng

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

#### Bảng `workshops` — thông tin workshop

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

#### Bảng `registrations` — lượt đăng ký của người dùng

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

#### Bảng `waiting_list` — mục hàng chờ FIFO

| Cột | Kiểu dữ liệu | NULL / mặc định | Khóa, ràng buộc | Diễn giải |
|---|---|---|---|---|
| `id` | `bigint` identity | NOT NULL / tự sinh | PK | Định danh mục hàng chờ, đồng thời là khóa phụ để phá hòa FIFO. |
| `registration_id` | `bigint` | NOT NULL / — | UNIQUE; thành phần FK ghép với `workshop_id` | Lượt đăng ký đang ở trạng thái chờ; mỗi lượt có tối đa một mục hàng chờ. |
| `workshop_id` | `bigint` | NOT NULL / — | Thành phần FK ghép; có index FIFO | Workshop của mục hàng chờ. |
| `joined_at` | `timestamptz` | NOT NULL / — | Trigger ghi thời điểm khi thêm mục | Thời điểm vào hàng chờ; thứ tự FIFO là `(joined_at, id)`. |

FK ghép `(registration_id, workshop_id)` tham chiếu `registrations(id, workshop_id)` với `ON DELETE CASCADE`, đảm bảo mục chờ thuộc đúng workshop và bị xóa nếu lượt đăng ký bị xóa. Khi lượt chuyển khỏi `waiting`, trigger xóa mục hàng chờ; bản ghi đăng ký vẫn được giữ lại. Vị trí hàng chờ được tính theo thứ tự `(joined_at, id)`, không lưu thành cột `queue_position`.

#### Chỉ mục, trigger và quyền truy cập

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

RLS được bật trên cả bốn bảng. Thiết kế không cấp quyền trực tiếp cho `public`, `anon` hoặc `authenticated`; quyền bảng và sequence được thu hồi trước, sau đó cấp quyền có giới hạn cho `service_role`. Backend là đường truy cập dữ liệu của ứng dụng: được đọc/ghi `users` và `registrations`; được đọc/xóa workshop và chỉ được thêm/sửa các cột workshop được cấp; chỉ được đọc `waiting_list`, vốn được trigger duy trì. Các hàm trigger không được cấp quyền gọi trực tiếp cho vai trò ứng dụng.

#### Quy tắc phối hợp xử lý giữa CSDL và tầng Backend/RPC

- **Tính nhất quán dữ liệu lịch sử:** CSDL kiểm soát tập giá trị hợp lệ của `status` và `cancellation_reason`, nhưng tầng Backend/RPC chịu trách nhiệm ghi nhận đồng bộ các mốc thời gian (`confirmed_at`, `cancelled_at`) và lý do hủy tương ứng theo từng trạng thái.
- **Hủy workshop hàng loạt:** CSDL cung cấp trigger tự động xóa mục hàng chờ và cập nhật `confirmed_count`, nhưng thao tác chuyển toàn bộ lượt đăng ký đang hiệu lực sang `cancelled` (với lý do `workshop_cancelled`), đóng `registration_enabled` và đặt lại bộ đếm phải do Backend/RPC thực hiện trọn vẹn trong một giao dịch; tuyệt đối không xóa cứng (hard-delete) dữ liệu lịch sử.
- **Điều phối thăng hạng FIFO:** Các trigger hiện tại chỉ đồng bộ trạng thái hàng chờ và bộ đếm chỗ, **không tự thực thi thuật toán chọn người thăng hạng**. Backend/RPC phải thực hiện logic promotion theo thứ tự `(joined_at, id)` trong cùng giao dịch khi có lượt hủy xác nhận hoặc tăng `capacity`. Hệ thống chuyển lần lượt các lượt đủ điều kiện cho đến khi hết suất trống hoặc hết người chờ đủ điều kiện; các lượt chưa đủ điều kiện được bỏ qua trong lần xét hiện tại và vẫn giữ trạng thái `waiting`. Không thực hiện promotion nếu workshop đã bị hủy hoặc đã bắt đầu.

---

## Baseline quyền và trạng thái kiểm chứng ngày 14/12/2026

Người dùng đã chốt phương án, chờ nhóm review. phần quyết định triển khai trong API Contract là nơi ghi bằng chứng/chi tiết chưa xác minh; [API Contract](API_CONTRACT.md) là nguồn HTTP. Backend mutation cốt lõi kể cả create workshop chỉ qua RPC-only với caller runtime riêng; Controller xác thực/map lỗi, routine kiểm tra lại actor/owner, khóa workshop hiện hữu trước decision_at và giữ transaction nguyên tử. Không RETURN lỗi sau DML rồi commit; AS-26 cần rollback thật. Trigger chỉ đồng bộ counter/queue. Transport custom role và RLS/read/EXECUTE chưa chứng minh, không fallback direct DML/service_role, giữ grants chuyển tiếp đến khi replacement routine đã test.

Auth demo Email/Password cho public signup student, OAuth sau demo; email từ Auth server và trạng thái verified dựa cấu hình confirmation thực tế. V1 roster/CSV, không API check-in. Eligibility dùng parser chung và fixture quản trị; snapshot khi promotion đọc hồ sơ/cập nhật đồng thời cần xác định ở issue triển khai, không thêm job. New API registration lưu key/payload, legacy thiếu payload giữ NULL/replay 409. Bigint phải giữ chính xác trước parse JSON number ở biên transport.

Timestamp/history CHECK chưa bổ sung khi chưa inventory/review clock regression policy. Schema mới bổ sung payload, không reset DB hoặc đổi grants. Các mô tả module/RPC là nghĩa vụ triển khai tương lai, chưa có bằng chứng runtime.
