# API Contract — Workshop & FIFO

## 1. Phạm vi, trạng thái và nguồn

**Baseline đã được người dùng xác nhận thông qua, 14/12/2026.**
Nhánh thực hiện: `feat/api-contract-alignment`, base main `42d1a44`.
PR #16 đã merge; bản này cập nhật theo các quyết định đã được thông qua, [yêu cầu](PHAN_TICH_YEU_CAU.md), [Proposal](PROPOSAL.md) và database của PR #17 tại `79a4ab4` cùng migration payload bổ sung. Schema đã áp trên Supabase test; runtime ứng dụng chưa được nghiệm thu.
Model HTTP ánh xạ tên cột SQL theo §4/§7; implementation, quyền runtime và cấu hình môi trường theo phần quyết định triển khai trong API Contract.

| Yêu cầu đã xác định | Phạm vi contract / nguồn |
|---|---|
| Auth, RBAC; FR-10 tạo workshop | [#3](https://github.com/NewB-S2deeC0de/se-event-management/issues/3) |
| FR-01 danh sách, FR-03 chi tiết | [#4](https://github.com/NewB-S2deeC0de/se-event-management/issues/4), [#5](https://github.com/NewB-S2deeC0de/se-event-management/issues/5) |
| Backend, health | [#6](https://github.com/NewB-S2deeC0de/se-event-management/issues/6) |
| FR-10 sửa, đóng/mở, hủy sự kiện | [#8](https://github.com/NewB-S2deeC0de/se-event-management/issues/8) |
| FR-02 tìm/lọc, FR-11 roster/export | [#9](https://github.com/NewB-S2deeC0de/se-event-management/issues/9) |
| FR-04/05/07/08/12 đăng ký, chờ, hủy, My Workshops, chống trùng | [#10](https://github.com/NewB-S2deeC0de/se-event-management/issues/10) |
| FR-06/07/12 FIFO transaction | [#11](https://github.com/NewB-S2deeC0de/se-event-management/issues/11) |
| E2E, NFR-04 concurrency, edge cases | [#12](https://github.com/NewB-S2deeC0de/se-event-management/issues/12), [#13](https://github.com/NewB-S2deeC0de/se-event-management/issues/13), [#14](https://github.com/NewB-S2deeC0de/se-event-management/issues/14) |
| Schema và deliverable cần review chéo | [#1](https://github.com/NewB-S2deeC0de/se-event-management/issues/1), [#2](https://github.com/NewB-S2deeC0de/se-event-management/issues/2) |

Đã đối chiếu 12 FR / 6 NFR trong tài liệu yêu cầu của repo; FR-09 là Auth/RBAC.
Các scenario bên dưới là expected, không chứng nhận runtime coverage. #1 và #2 cần thống nhất trước khi #3–#6 triển khai.

## 2. Quy ước chung

- App REST: `/api/v1`, JSON UTF-8, `Content-Type: application/json`;
  `/health` ngoài prefix. CSV và multipart là ngoại lệ.
- Request body JSON tối đa **256 KiB (262.144 byte)**. Body vượt giới hạn trả
  `413 PAYLOAD_TOO_LARGE`.
- Field `snake_case`; workshop/registration ID là chuỗi số nguyên thập phân dương
  1–9223372036854775807; user/organizer ID là UUID hợp lệ. Path ID workshop/registration
  sai dạng/ngoài bigint/không tồn tại trả 404 theo precedence; không để lỗi cast thành 500.
  Không parse bigint qua JavaScript number rồi String(): giữ text/BigInt hoặc parser lossless
  ngay biên transport, cast text tại RPC/projection nếu PostgREST serialize bigint thành number.
  Timestamp input theo DEC-04: `YYYY-MM-DDTHH:mm:ss[.ffffff]Z`, ASCII, UTC `Z` viết hoa, bắt buộc giây, fraction bỏ hẳn hoặc 1–6 chữ số; Gregorian hợp lệ, năm0001–9999. Không offsets (kể cả±00:00), minute-only, whitespace, lowercasez, >6 fraction, leap-second/24:00 hoặc ngày/giờ không hợp lệ; không tự trim/normalize/round input sai. Áp dụng cả các timestamp filter from/to khi consumer triển khai. So sánh chính xác microsecond, giữ deadline<=start và start<end. Ví dụ `2026-12-10T02:00:00Z`/`2026-12-10T02:00:00.123456Z`. FE hiển thị local và submit UTC canonical; không đổi server-generated timestamp/response projection. HTTP400 VALIDATION_ERROR; SQL input lỗi W1015.
  Server quyết định thời gian, gate và FIFO.
- Thành công: `{"data": ...}`. List thêm `pagination` với `page`, `limit`, `total`
  là integer; total sau filter, trước phân trang. Empty/out-of-range page: 200, `[]`.
- Query `page` mặc định 1, integer >=1; `limit` mặc định 20, integer 1–100.
  Unknown query/body field, read-only field, enum/date/number sai: 400.
  Không ép kiểu chuỗi thành number trong JSON; query số phải là số nguyên thập phân.
- Lỗi: `error.code`, `error.message` là string; `error.details` optional array
  `{field: string, message: string}`. Không lộ SQL, stack, token hoặc PII.
- 200 read/update/cancel hoặc gửi lại đăng ký cùng khóa; 201 create/register/upload; 400 validation; 401 token;
  403 quyền; 404 thiếu resource; 409 conflict; 413 quá lớn; 415 sai media;
  500 unexpected. Không dùng 200 cho lỗi, không dùng 409 khi vào chờ thành công.
  Không có app logout/204 trong phương án này; nếu có 204 tương lai thì không body.
- GET không side effect. Không có DELETE, promote, force-confirm, set-position
  hay join-waitlist riêng. Không có notification, QR, websocket hoặc check-in API.
- Tất cả list có thứ tự xác định kèm ID hoặc khóa phụ để phân xử khi trùng thứ tự.
  Mỗi response phản ánh dữ liệu tại thời điểm đọc.
- Frontend tải lại dữ liệu liên quan ngay sau khi thao tác thành công và khi người
  dùng quay lại màn hình. Khi tab đang hiển thị, trang danh sách workshop, chi
  tiết workshop, Workshop của tôi và danh sách người tham gia của BTC tải lại dữ
  liệu mỗi 5 giây. Tạm dừng khi tab bị ẩn và tải lại ngay khi tab hiện lại.
- Mục tiêu nghiệm thu trong điều kiện mạng bình thường là thay đổi từ phiên khác
  hiển thị trong vòng 10 giây kể từ khi giao dịch commit. Các lần tải lại phải
  đọc dữ liệu mới từ API.

Ví dụ empty list:

```json
{"data":[],"pagination":{"page":1,"limit":20,"total":0}}
```

## 3. Auth và phân quyền

Demo v1 cho sinh viên tự đăng ký Email/Password, role cố định student. Microsoft OAuth
(Azure) thuộc giai đoạn sau khi có cấu hình trường, không là gate nghiệm thu demo #3.
Chọn **Supabase Auth SDK trực tiếp**, không thêm `/auth/login`, `/auth/register`,
`/auth/refresh`, `/auth/logout` vào app API. Đây là flow provider, không áp dụng
JSON envelope/status/error matrix của app cho response SDK.

| SDK operation | Input / kết quả / lỗi |
|---|---|
| `signUp` | `{email, password, options: {data: {display_name}}}`; trả `{data: {user, session}, error}`. Đề xuất bật email confirmation: session có thể null; UI yêu cầu xác nhận trước login. Không suy ra email tồn tại từ kết quả signup. |
| `signInWithPassword` | `{email, password}`; `{data: {user, session}, error}`; session thành công chứa access/refresh token. Sai credentials hiển thị thông báo chung; email chưa xác nhận yêu cầu xác nhận. |
| `refreshSession` | Dùng session hiện tại hoặc `{refresh_token}`; `{data: {user, session}, error}`; dùng session mới do SDK trả về; invalid refresh buộc login lại. |
| `signOut` | Đề xuất `{scope: "local"}` cho thiết bị hiện tại; `{error}`. Xử lý lỗi mạng, không tự báo đã revoke server thành công. Access JWT đã cấp vẫn có thể hợp lệ đến expiry. |

SDK error giữ `message`, `status`, `code` nếu có: UI phân loại credentials/email
confirmation/validation/rate limit/network bằng mã provider tại phiên bản SDK đã
chọn; không đổi chúng thành mã app giả. Không log password/token. Không ghi giá trị
credentials trong ví dụ. Tham khảo chính thức:
[signUp](https://supabase.com/docs/reference/javascript/auth-signup),
[signInWithPassword](https://supabase.com/docs/reference/javascript/auth-signinwithpassword),
[refreshSession](https://supabase.com/docs/reference/javascript/auth-refreshsession),
[signOut](https://supabase.com/docs/reference/javascript/auth-signout).

App nhận `Authorization: Bearer <access_token>`, kiểm tra signature, issuer,
audience, expiry theo cấu hình Supabase và map identity sang profile/role tin cậy.
Không tin token chỉ decode ở FE, metadata role, `user_id`, `organizer_id` do client
cung cấp. Signup công khai chỉ tạo student; profile được tạo idempotent phía server
qua quy trình tin cậy của #1/#3 trước khi gọi app. Profile chưa sẵn sàng: 403
`FORBIDDEN`, không tự nâng quyền. Organizer được provision qua quy trình nhóm chốt.
Service-role key chỉ ở server; không xuất hiện trong FE hoặc response.

Public browse không cần token; nếu gửi token thì token sai trả 401. Route protected:
thiếu/sai/hết hạn token 401; sai role hoặc owner 403. Không trả email, roster hay
thông tin vé trong public workshop. Student chỉ đọc/hủy registration của mình;
organizer chỉ quản lý/roster/export workshop có `organizer_id` của mình.

Nguồn email là Supabase Auth phía server theo UUID đã xác minh, không lấy từ body hoặc
metadata tự sửa. Cấu hình email confirmation thực tế chưa được kiểm chứng: khi bật,
signup có thể trả session=null, UI yêu cầu xác nhận email rồi login; user object không
thay access token và không tự cho truy cập API protected. Chỉ đánh dấu email verified
khi có trạng thái xác nhận Auth tin cậy. Nếu tắt confirmation ở demo phải ghi cấu hình,
không coi email tự nhập là đã xác minh hay chứng cứ tư cách sinh viên.

Profile provision idempotent qua trigger/quy trình tin cậy: role student cố định,
map display_name sang full_name, fallback tên an toàn 1–100 khi cần; không lấy
role/khoa/MSSV từ metadata tự sửa. Fixture khoa/MSSV do nhóm quản trị cấp cho demo.
Trigger provisioning lỗi trong cùng giao dịch thì signup rollback; profile cũ thiếu
có backfill quản trị, GET /auth/me vẫn read-only và trả 403 khi chưa sẵn sàng.
OAuth sau demo dùng signInWithOAuth provider azure; tenant/redirect/email scope và
profile/email thiếu cần cấu hình và kiểm thử riêng trước nghiệm thu OAuth.

### GET /auth/me

Path đầy đủ: `/api/v1/auth/me`.

Student/Organizer; không query/body; không side effect. 200:

```json
{"data":{"id":"11111111-1111-4111-8111-111111111111","email":"an@example.org","display_name":"An","role":"student"}}
```

Lỗi: 401 `UNAUTHENTICATED`; 403 `FORBIDDEN` nếu thiếu profile; 500 chung.

### GET /health

Public; không query/body; liveness tối thiểu, không kiểm DB/readiness, không lộ config.
200, không side effect; 500 khi lỗi bất ngờ (không định nghĩa 503 readiness).

```json
{"data":{"status":"ok"}}
```

## 4. Logical resource models

Trong bảng: R = luôn có trong response; C = bắt buộc khi create; U = được PATCH
(optional nhưng không null). Field chỉ R là read-only; null chỉ được phép khi ghi rõ.
Không có field tùy ý khác. Chuỗi văn bản nghiệp vụ trim trước validation; timestamp không trim và tuân theo §2. Giới hạn chuỗi theo
số Unicode code point, cần đối chiếu SRS. Mọi object con dùng schema dưới đây.

### UserProfile

| Field | Type / hiện diện / null | Ràng buộc |
|---|---|---|
| id | string R, non-null | Identity profile tin cậy |
| email | string R, non-null | Email provider; chỉ bản thân hoặc owner roster |
| display_name | string R, non-null | Signup bắt buộc, 1–100 ký tự |
| role | enum R, non-null | `student`, `organizer`; server quản lý |

MSSV/khoa nullable trong schema, không bắt buộc để đăng nhập; workshop có giới hạn
thiếu dữ liệu cần thiết thì chưa đủ điều kiện. Student không tự sửa các trường này. `StudentSummary` chỉ gồm
`id`, `display_name`, `email` cùng kiểu trên, không có role.

### Workshop (detail, create/update/status/cancel response)

| Field | Type / hiện diện / null | Validation / ý nghĩa |
|---|---|---|
| id, organizer_id | string R, non-null | Owner lấy từ auth |
| title | string R/C/U, non-null | 1–200 ký tự |
| description | string R/C/U, non-null | 1–10000, plain text |
| location | string R/C/U, non-null | 1–200 |
| speaker | string R/U, nullable; optional create | Bỏ qua/null khi POST lưu NULL; PATCH bỏ qua giữ nguyên, null xóa; chuỗi trim dài 1–200, rỗng trả 400 |
| eligibility_notes | string R/U, nullable; optional create | Tối đa 1000 code point sau trim; POST bỏ qua/null/rỗng lưu NULL, PATCH bỏ qua giữ nguyên, null/rỗng xóa |
| category | string R/C/U, non-null | 1–100; free-text, filter exact không phân biệt hoa thường |
| banner_url | string R, nullable | URL do server cấp; ban đầu null, chỉ upload thay đổi |
| start_at, end_at, registration_deadline | timestamp R/C/U, non-null | `end_at > start_at`, `registration_deadline <= start_at` |
| capacity | integer R/C/U, non-null | 1–2147483647; không dưới confirmed_count |
| confirmed_count, remaining_slots, waitlist_count | integer R, non-null | >=0; remaining_slots = capacity − confirmed_count |
| registration_status | enum R, non-null | Manual `open`, `closed`; create mặc định open |
| event_status | enum R, non-null | `active`, `cancelled`; create active |
| is_registration_available | boolean R, non-null | published AND manual open AND opens_at <= now < deadline AND now < start |
| created_at, updated_at | timestamp R, non-null | Server-generated |

Create yêu cầu deadline và start còn tương lai. Backend/RPC (kể cả create workshop)
ghi status=published, registration_enabled=true, registration_opens_at bằng giờ DB;
DB default draft/false không phải kết quả API. registration_deadline map sang
registration_closes_at, start_at/end_at map starts_at/ends_at. Kiểm tra
registration_opens_at < registration_closes_at <= starts_at < ends_at.
Draft không xuất hiện ở list public/organizer; path draft trả 404. Không có API draft v1.
organizing_unit giữ nội bộ nullable, không tự map từ tên organizer. PATCH validate toàn bộ merged
resource; deadline/start mới phải còn tương lai. Chỉ sửa event active chưa bắt đầu.
Full vẫn có thể available để nhận waitlist. Filter `registration_status=open|closed`
là **effective**: open khi is_registration_available=true, closed khi false; field
response registration_status luôn là manual. Không đồng nhất full với closed.

`WorkshopSummary` dùng mọi field Workshop trừ `description`, `speaker`,
`organizer_id`, `created_at`, `updated_at`, `eligibility_notes`; giữ `location`, counts và hai status.

### Eligibility và PATCH điều kiện

NULL/rỗng/ALL là không giới hạn; ALL chỉ đứng một mình. Quy tắc FACULTY=<tên khoa>
và STUDENT_PREFIX=<tiền tố MSSV> phân tách bằng `;`, kết hợp AND, mỗi khóa tối đa
một lần; tên khóa chính xác, value trim không rỗng. Khóa lạ/lặp/cú pháp sai trả
400 VALIDATION_ERROR khi tạo/sửa. FACULTY trim/NFC/case-insensitive; prefix MSSV
so sánh chuỗi sau trim, không tự case-fold. Một parser/evaluator dùng chung cho
validation, admission và promotion. So sánh eligibility theo ngữ nghĩa, thứ tự
khóa không ảnh hưởng; NULL/rỗng/ALL tương đương. Khi còn waiting/confirmed, đổi
ngữ nghĩa trả 409 ELIGIBILITY_CHANGE_NOT_ALLOWED; đổi biểu diễn tương đương được phép.
Hồ sơ tin cậy thiếu dữ liệu hoặc không thỏa điều kiện: đăng ký mới trả
403 ELIGIBILITY_NOT_MET, không tạo lượt; promotion bỏ qua và giữ nguyên queue/rank.
Rank tính trên toàn queue, không bảo đảm người thứ nhất đủ điều kiện cấp suất.
Snapshot đọc hồ sơ và cập nhật đồng thời theo quy tắc triển khai trong contract, còn cần kiểm chứng ở issue FIFO.

### Registration

| Field | Type / hiện diện / null | Ý nghĩa |
|---|---|---|
| id, workshop_id | string R, non-null | ID giữ nguyên khi waitlisted -> confirmed |
| status | enum R, non-null | `confirmed`, `waitlisted`, `cancelled` |
| registered_at | timestamp R, non-null | Thời điểm server tạo lần đăng ký này |
| confirmed_at | timestamp R, nullable | Có khi đã từng confirmed; giữ sau hủy |
| cancelled_at | timestamp R, nullable | Chỉ non-null khi cancelled |
| cancellation_reason | enum R, nullable | null nếu active; `student_cancelled`, `workshop_cancelled` khi hủy |
| queue_position | integer R, nullable | >=1 chỉ khi waitlisted; dynamic rank |
| ticket | object R, nullable | Chỉ confirmed: `{registration_id: string}` bằng id; không QR |

`GET /me/registrations` bổ sung `workshop: WorkshopSummary` bắt buộc non-null.
Roster bổ sung `student: StudentSummary` bắt buộc non-null, không thêm workshop.
Mutation chỉ trả Registration, không identity người được promote.
Một registration cancelled giữ lịch sử; đăng ký lại sau student cancel tạo ID mới,
timestamp mới, xếp cuối. Sau event cancel không được đăng ký lại.
Registration ID luôn là registrations.id; waiting_list chỉ là mục queue tham chiếu
registration qua FK ghép. API waitlisted map DB waiting; registered_at map created_at.
queue_position là rank (joined_at ASC,id ASC) 1-based, không lưu thành cột. Trigger
đồng bộ queue/counter; Backend/RPC quyết định eligibility/promotion trong giao dịch.

## 5. Workshop endpoints

Tất cả path phần này có prefix `/api/v1`. Không body cho GET. Mọi endpoint có
thể trả 500 `INTERNAL_ERROR`; protected có 401/403; path ID thiếu resource có 404.
Lỗi 400 áp dụng query/body sai; ngoài các lỗi chung đó, lỗi nghiệp vụ ghi từng route.
Các ví dụ cùng `1` là snapshot độc lập, không phải dữ liệu cố định qua mọi request.

### GET /workshops

Public; `q` optional 1–200 ký tự, tìm substring không phân biệt hoa thường trong
title/description/speaker; `category` optional như model; `registration_status`
optional effective open/closed; `from`, `to` optional UTC timestamps lọc start_at
trong `[from,to)` (một biên được bỏ); nếu cả hai thì from < to. Kết hợp filter AND.
Pagination chung; sort `start_at ASC, id ASC`. Mặc định mọi trạng thái, kể cả
cancelled; FE có thể chọn effective open. Không side effect. 200:

```json
{"data":[{"id":"1","title":"Workshop API","location":"Phòng A","category":"Software","banner_url":null,"start_at":"2026-12-10T02:00:00Z","end_at":"2026-12-10T04:00:00Z","registration_deadline":"2026-12-09T17:00:00Z","capacity":1,"confirmed_count":1,"remaining_slots":0,"waitlist_count":1,"registration_status":"open","event_status":"active","is_registration_available":true}],"pagination":{"page":1,"limit":20,"total":1}}
```

Ví dụ query: `?q=API&category=Software&registration_status=open&from=2026-12-01T00%3A00%3A00Z&to=2027-01-01T00%3A00%3A00Z&page=1&limit=20`.
400 nếu filter/time/page sai; optional token sai 401.

### GET /workshops/{id}

Public; không query; 200 Workshop, không side effect. 404 nếu không tồn tại;
optional token sai 401. Không có dữ liệu cá nhân khi gửi token.

```json
{"data":{"id":"1","organizer_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","title":"Workshop API","description":"Thiết kế API và FIFO.","speaker":null,"location":"Phòng A","category":"Software","banner_url":null,"start_at":"2026-12-10T02:00:00Z","end_at":"2026-12-10T04:00:00Z","registration_deadline":"2026-12-09T17:00:00Z","capacity":1,"confirmed_count":1,"remaining_slots":0,"waitlist_count":1,"registration_status":"open","event_status":"active","is_registration_available":true,"created_at":"2026-11-27T03:00:00Z","updated_at":"2026-12-01T03:01:00Z","eligibility_notes":null}}
```

### GET /organizer/workshops

Organizer; luôn giới hạn owner từ token. Chỉ query page/limit; bao gồm closed và
cancelled, sort start_at ASC, id ASC; không side effect. 200 list WorkshopSummary,
ví dụ empty hợp lệ:

```json
{"data":[],"pagination":{"page":1,"limit":20,"total":0}}
```

### POST /workshops

Organizer; không query; body chỉ các field C trong model và speaker/eligibility_notes optional. Tạo owner từ token,
counts=0, remaining_slots=capacity, banner=null, active/open. 201 Workshop;
400 nếu validation, không nhận owner/status/counts. Request:

```json
{"title":"Workshop API","description":"Thiết kế API và FIFO.","speaker":null,"location":"Phòng A","category":"Software","start_at":"2026-12-10T02:00:00Z","end_at":"2026-12-10T04:00:00Z","registration_deadline":"2026-12-09T17:00:00Z","capacity":1}
```

Response:

```json
{"data":{"id":"1","organizer_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","title":"Workshop API","description":"Thiết kế API và FIFO.","speaker":null,"location":"Phòng A","category":"Software","banner_url":null,"start_at":"2026-12-10T02:00:00Z","end_at":"2026-12-10T04:00:00Z","registration_deadline":"2026-12-09T17:00:00Z","capacity":1,"confirmed_count":0,"remaining_slots":1,"waitlist_count":0,"registration_status":"open","event_status":"active","is_registration_available":true,"created_at":"2026-11-27T03:00:00Z","updated_at":"2026-11-27T03:00:00Z","eligibility_notes":null}}
```

### PATCH /workshops/{id}

Owner Organizer; không query; body nonempty chỉ field U, không nhận status/owner/
banner/counts. Ví dụ tăng capacity `{"capacity":2}`. Promote FIFO trong cùng
transaction nếu đủ điều kiện; 409 `CAPACITY_BELOW_CONFIRMED`, `WORKSHOP_CANCELLED`,
`WORKSHOP_STARTED`; 400 merged model sai. 200 Workshop:

```json
{"data":{"id":"1","organizer_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","title":"Workshop API","description":"Thiết kế API và FIFO.","speaker":null,"location":"Phòng A","category":"Software","banner_url":null,"start_at":"2026-12-10T02:00:00Z","end_at":"2026-12-10T04:00:00Z","registration_deadline":"2026-12-09T17:00:00Z","capacity":2,"confirmed_count":2,"remaining_slots":0,"waitlist_count":0,"registration_status":"open","event_status":"active","is_registration_available":true,"created_at":"2026-11-27T03:00:00Z","updated_at":"2026-12-02T03:00:00Z","eligibility_notes":null}}
```

### PATCH /workshops/{id}/registration-status

Owner Organizer; không query; body `{"registration_status":"closed"}` hoặc
`{"registration_status":"open"}`. Không đổi event_status, không hủy vé/queue.
Repeat cùng trạng thái trả 200, không side effect thêm; vẫn kiểm lifecycle trước.
Không mở khi now >= deadline; cả close/reopen bị chặn nếu cancelled/started.
409 `WORKSHOP_CANCELLED`, `WORKSHOP_STARTED`, `REGISTRATION_DEADLINE_PASSED`
(khi open). 200 Workshop (ví dụ closed; reopen giữ manual open và tính lại gate):

```json
{"data":{"id":"1","organizer_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","title":"Workshop API","description":"Thiết kế API và FIFO.","speaker":null,"location":"Phòng A","category":"Software","banner_url":null,"start_at":"2026-12-10T02:00:00Z","end_at":"2026-12-10T04:00:00Z","registration_deadline":"2026-12-09T17:00:00Z","capacity":1,"confirmed_count":1,"remaining_slots":0,"waitlist_count":1,"registration_status":"closed","event_status":"active","is_registration_available":false,"created_at":"2026-11-27T03:00:00Z","updated_at":"2026-12-02T03:00:00Z","eligibility_notes":null}}
```

### POST /workshops/{id}/cancel

Owner Organizer; không query/body. Active chưa bắt đầu -> cancelled terminal,
manual closed, mọi active registration thành cancelled với reason workshop_cancelled;
clear ticket/position, counts về 0, không promotion, không hard delete.
Repeat cancel 200 không side effect (kể cả đã qua start); active đã started: 409
`WORKSHOP_STARTED`. Các mutation khác trên event cancelled: 409 `WORKSHOP_CANCELLED`.
200 Workshop:

```json
{"data":{"id":"1","organizer_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","title":"Workshop API","description":"Thiết kế API và FIFO.","speaker":null,"location":"Phòng A","category":"Software","banner_url":null,"start_at":"2026-12-10T02:00:00Z","end_at":"2026-12-10T04:00:00Z","registration_deadline":"2026-12-09T17:00:00Z","capacity":1,"confirmed_count":0,"remaining_slots":1,"waitlist_count":0,"registration_status":"closed","event_status":"cancelled","is_registration_available":false,"created_at":"2026-11-27T03:00:00Z","updated_at":"2026-12-02T03:00:00Z","eligibility_notes":null}}
```

### POST /workshops/{id}/banner

Owner Organizer; workshop đã tạo, active chưa bắt đầu. Không query; multipart duy
nhất field `file`, JPEG/PNG/WebP, tối đa **5 MiB (5,242,880 bytes)** proposed.
Server kiểm nội dung thực và MIME; không nhận URL/storage path từ client.
Sau khi xác thực quyền và kiểm tra file, server tải ảnh mới lên storage. Ngay
trước khi ghi `banner_url`, server lấy cùng khóa workshop dùng cho các thao tác
sửa và hủy. Dưới khóa, server kiểm tra lại workshop còn active và chưa bắt đầu
theo mốc thời gian tại §7.

- Nếu hợp lệ, cập nhật `banner_url` và `updated_at`, commit rồi trả `201`. Chỉ trả
  URL mới sau khi commit thành công.
- Nếu workshop đã hủy hoặc bắt đầu, trả `409 WORKSHOP_CANCELLED` hoặc
  `409 WORKSHOP_STARTED`. Giữ nguyên banner hiện tại và dọn ảnh mới chưa được
  gắn với workshop.
- Nếu tải ảnh hoặc lưu DB thất bại, giữ nguyên banner hiện tại. Nếu ảnh mới đã
  tải lên và giao dịch ghi URL đã rollback, dọn ảnh mới. Nếu storage chưa xóa
  được ngay, ghi nhận để dọn lại.

Storage cụ thể cần nhóm chốt. Trả `400 VALIDATION_ERROR` khi thiếu file,
`413 FILE_TOO_LARGE` khi vượt giới hạn và `415 UNSUPPORTED_MEDIA_TYPE` khi sai
định dạng. Multipart minh họa:

```http
POST /api/v1/workshops/1/banner
Authorization: Bearer <access_token>
Content-Type: multipart/form-data; boundary=example

--example
Content-Disposition: form-data; name="file"; filename="banner.png"
Content-Type: image/png

(binary PNG bytes)
--example--
```

201 (projection riêng của upload, banner_url và workshop_id string non-null):

```json
{"data":{"workshop_id":"1","banner_url":"https://example.org/banners/1.png"}}
```

## 6. Registration, My Workshops và roster

Prefix `/api/v1`; lỗi chung như phần 5. Mutation không có query; chỉ POST đăng ký nhận body accept_waitlist mô tả dưới đây.
Cancel không có body. Không nhận
student/status/position/timestamp; server quyết định kết quả.

### POST /workshops/{id}/registrations

Student. Bắt buộc gửi header `Idempotency-Key` là UUID v4. Thiếu header hoặc sai
định dạng trả `400 VALIDATION_ERROR`. Frontend tạo một khóa cho mỗi lần người
dùng chủ động đăng ký và dùng lại đúng khóa đó khi gửi lại request vì timeout
hoặc mất kết nối. Nếu frontend và backend khác origin, cấu hình CORS phải cho
phép header `Idempotency-Key`.

Request không có HTTP body (0 byte, không bắt buộc Content-Type) chuẩn hóa false.
Có body phải là application/json UTF-8; media sai trả 415. `{}` hoặc
`{"accept_waitlist":false}` chuẩn hóa false, `{"accept_waitlist":true}` là đồng ý
vào chờ nếu hết chỗ. JSON null/array/scalar, field lạ, null hoặc sai kiểu boolean
trả 400 VALIDATION_ERROR. Whitespace-only/malformed JSON trả 400; transport có thể
parse lỗi trước auth, không lộ resource. Validate media/body/header trước lookup key.

- Khóa đã thành công với payload chuẩn hóa đã biết và khớp: 200 Registration hiện tại,
  kể cả cancelled cùng ID/ticket:null, trước khi xét lại gate/eligibility.
- Payload khác, hoặc legacy key thiếu payload không xác minh được: 409
  IDEMPOTENCY_KEY_REUSED, không mutate/tạo lượt mới. Không suy diễn false/true cho legacy.
- Khóa mới: sau lifecycle/duplicate/gate/eligibility, phục vụ queue cũ đủ điều kiện;
  còn suất tạo confirmed 201. Hết suất và accept_waitlist=true tạo cuối queue 201;
  false trả 409 WORKSHOP_FULL và rollback cả promotion thử trong request.
- Timeout retry cùng key và cùng payload. Lỗi/rollback không lưu key nên có thể retry.
  Sau FULL sinh viên xác nhận vào chờ là thao tác mới, dùng key mới/true; nếu lúc đó
  còn suất sau queue có thể nhận confirmed theo lời xác nhận. Sau hủy chủ động đăng
  ký lại dùng key mới, không vượt unique active (409 ALREADY_REGISTERED).
- Chỉ xác nhận khi vào chờ; đã ở queue thì tự động đôn khi hủy confirmed hợp lệ hoặc
  tăng capacity, không xác nhận lại. Không có lời mời/promotion endpoint.

Lỗi lifecycle/gate gồm WORKSHOP_CANCELLED, WORKSHOP_STARTED, REGISTRATION_NOT_OPEN,
REGISTRATION_DEADLINE_PASSED, REGISTRATION_CLOSED (409); eligibility 403 như §8.

Ví dụ request đồng ý nhận suất hoặc vào chờ:

```json
{"accept_waitlist":true}
```

Ví dụ response `201` cho hai trường hợp:

```json
{"data":{"id":"101","workshop_id":"1","status":"confirmed","registered_at":"2026-12-01T03:00:00Z","confirmed_at":"2026-12-01T03:00:00Z","cancelled_at":null,"cancellation_reason":null,"queue_position":null,"ticket":{"registration_id":"101"}}}
```

```json
{"data":{"id":"102","workshop_id":"1","status":"waitlisted","registered_at":"2026-12-01T03:01:00Z","confirmed_at":null,"cancelled_at":null,"cancellation_reason":null,"queue_position":1,"ticket":null}}
```

### GET /me/registrations

Student; optional `status=confirmed|waitlisted|cancelled`, page/limit; chỉ của mình,
bao gồm lịch sử đăng ký lại. Sort registered_at DESC, id DESC. Không side effect.
200 Registration + workshop summary, ví dụ đủ ba trạng thái (snapshot 1 có 1
confirmed của người khác, 1 waitlisted và 1 cancelled):

```json
{"data":[{"id":"103","workshop_id":"1","status":"waitlisted","registered_at":"2026-12-01T03:02:00Z","confirmed_at":null,"cancelled_at":null,"cancellation_reason":null,"queue_position":1,"ticket":null,"workshop":{"id":"1","title":"Workshop API","location":"Phòng A","category":"Software","banner_url":null,"start_at":"2026-12-10T02:00:00Z","end_at":"2026-12-10T04:00:00Z","registration_deadline":"2026-12-09T17:00:00Z","capacity":1,"confirmed_count":1,"remaining_slots":0,"waitlist_count":1,"registration_status":"open","event_status":"active","is_registration_available":true}},{"id":"102","workshop_id":"2","status":"confirmed","registered_at":"2026-12-01T03:01:00Z","confirmed_at":"2026-12-01T03:01:00Z","cancelled_at":null,"cancellation_reason":null,"queue_position":null,"ticket":{"registration_id":"102"},"workshop":{"id":"2","title":"Workshop DB","location":"Phòng B","category":"Software","banner_url":null,"start_at":"2026-12-11T02:00:00Z","end_at":"2026-12-11T04:00:00Z","registration_deadline":"2026-12-10T17:00:00Z","capacity":1,"confirmed_count":1,"remaining_slots":0,"waitlist_count":0,"registration_status":"open","event_status":"active","is_registration_available":true}},{"id":"101","workshop_id":"1","status":"cancelled","registered_at":"2026-12-01T03:00:00Z","confirmed_at":"2026-12-01T03:00:00Z","cancelled_at":"2026-12-01T03:01:30Z","cancellation_reason":"student_cancelled","queue_position":null,"ticket":null,"workshop":{"id":"1","title":"Workshop API","location":"Phòng A","category":"Software","banner_url":null,"start_at":"2026-12-10T02:00:00Z","end_at":"2026-12-10T04:00:00Z","registration_deadline":"2026-12-09T17:00:00Z","capacity":1,"confirmed_count":1,"remaining_slots":0,"waitlist_count":1,"registration_status":"open","event_status":"active","is_registration_available":true}}],"pagination":{"page":1,"limit":20,"total":3}}
```

### POST /registrations/{id}/cancel

Student owner; đã cancelled trả 200 nguyên trạng không chạy promotion lần hai.
Active chỉ hủy/rút chờ khi now < start_at (kể cả gate closed/qua deadline);
sau start: 409 `CANCELLATION_NOT_ALLOWED`. Confirmed hủy giải phóng chỗ và promote
FIFO trong cùng transaction; rút waitlisted chỉ cập nhật rank, không tạo chỗ mới.
200 chỉ Registration của người gọi, không lộ identity người được promote:

```json
{"data":{"id":"101","workshop_id":"1","status":"cancelled","registered_at":"2026-12-01T03:00:00Z","confirmed_at":"2026-12-01T03:00:00Z","cancelled_at":"2026-12-02T03:00:00Z","cancellation_reason":"student_cancelled","queue_position":null,"ticket":null}}
```

Withdrawal có cùng shape, confirmed_at=null nếu chưa từng confirmed; repeat trả
cùng cancelled_at/reason. Event cancel đã hủy registration thì retry cũng 200.

### GET /workshops/{id}/registrations

Owner Organizer; optional `status=confirmed|waitlisted` (bỏ qua = cả hai active),
`q` 1–200 ký tự substring không phân biệt hoa thường trên display_name/email;
page/limit. Confirmed trước (confirmed_at ASC, id ASC), sau đó waitlisted theo FIFO.
Filter trước phân trang; queue_position vẫn là rank toàn bộ queue, không rank sau
filter. Không trả cancelled; không side effect. 200:

```json
{"data":[{"id":"101","workshop_id":"1","status":"confirmed","registered_at":"2026-12-01T03:00:00Z","confirmed_at":"2026-12-01T03:00:00Z","cancelled_at":null,"cancellation_reason":null,"queue_position":null,"ticket":{"registration_id":"101"},"student":{"id":"11111111-1111-4111-8111-111111111111","display_name":"An","email":"an@example.org"}},{"id":"102","workshop_id":"1","status":"waitlisted","registered_at":"2026-12-01T03:01:00Z","confirmed_at":null,"cancelled_at":null,"cancellation_reason":null,"queue_position":1,"ticket":null,"student":{"id":"22222222-2222-4222-8222-222222222222","display_name":"Bình","email":"binh@example.org"}}],"pagination":{"page":1,"limit":20,"total":2}}
```

### GET /workshops/{id}/registrations/export

Owner Organizer; optional q cùng roster; không nhận page/limit/status. Xuất **toàn
bộ confirmed** matching filter, sort confirmed_at ASC, id ASC; snapshot nhất quán,
không side effect. 200 CSV; empty vẫn có header. CSV đã đủ đề xuất tối thiểu #9,
XLSX cần quyết định riêng. Lỗi trước download trả JSON envelope chung.

```http
Content-Type: text/csv; charset=utf-8
Content-Disposition: attachment; filename="attendance.csv"
Cache-Control: private, no-store

registration_id,display_name,email,registered_at
101,"An, Nguyễn",an@example.org,2026-12-01T03:00:00Z
```

CRLF rows; quote field có dấu phẩy, quote hoặc newline; escape quote bằng `""`.
Trước CSV escaping, prefix apostrophe cho mọi cell dữ liệu người dùng mà sau bỏ
leading whitespace/control có ký tự đầu `=`, `+`, `-`, `@`, hoặc bắt đầu bằng
TAB/CR/LF. Áp dụng cả name/email, không chỉ field hiển thị; ví dụ `=1+1` -> `'=1+1`.
Giữ Unicode tiếng Việt; UTF-8 không BOM mặc định, nhu cầu BOM/Excel cần review.
Không xuất token, password, dữ liệu waitlisted hoặc thông tin không cần điểm danh.

## 7. FIFO, lifecycle và tính nguyên tử

Các quy tắc sau là nghĩa vụ implementation tương lai, chưa được triển khai.
Mọi mutation cốt lõi, kể cả create workshop, chỉ qua atomic RPC với caller runtime
riêng quyền tối thiểu. Backend xác minh JWT, routine kiểm tra lại actor/role/owner;
không tin actor từ body. Với workshop hiện hữu, lấy lock workshop trước registration/
queue và decision_at; create chưa có hàng để lock dùng giờ DB trong routine tạo.
Role transport/read/RLS/EXECUTE phải chứng minh theo quy tắc triển khai trong contract, không fallback DML trực tiếp.
Giữ grants chuyển tiếp cho đến khi routine thay thế đã test, không tự đổi trong #2. Việc tải ảnh lên storage diễn ra trước khi lấy khóa để ghi URL.
Check quyền/lifecycle/gate, deduplicate, allocate, promote, counts và cập nhật trạng
thái commit/rollback nguyên tử; không read-then-write rời rạc dựa vào counts ở FE.

Sau khi lấy được khóa workshop, server lấy một mốc thời gian hiện tại
(`decision_at`). Dùng cùng mốc này để kiểm tra hạn đăng ký, giờ bắt đầu và điều
kiện chuyển người từ hàng chờ lên chính thức trong giao dịch.

Tại `decision_at >= registration_deadline`, đăng ký mới trả
`409 REGISTRATION_DEADLINE_PASSED` nếu không có lỗi ưu tiên cao hơn theo §8.
Request đến trước hạn nhưng chỉ lấy được khóa đúng hạn hoặc sau hạn cũng
áp dụng quy tắc này. Với PostgreSQL, lấy `clock_timestamp()` sau khi có khóa.
`now()` phản ánh thời điểm bắt đầu giao dịch.

- Invariant: confirmed_count <= capacity; remaining_slots không âm; nhiều nhất
  một active registration mỗi (student, workshop), không đồng thời confirmed và
  waitlisted kể cả khi dùng hai bảng. Partial unique index DB bảo vệ unique active; routine #11 phải giữ giao thức khóa.
- FIFO theo waiting_list.joined_at ASC, id ASC do DB cấp. Không dùng client timestamp hoặc
  timestamp không tie-breaker. API ID không mặc nhiên là thứ tự FIFO.
- Rank dynamic 1-based trong active queue; không phải identity. Khi promote giữ
  registration id/registered_at, set confirmed_at, ticket và clear queue_position.
  Khi hủy clear ticket/position, giữ lịch sử confirmed_at nếu có.
- Phục vụ các lượt queue cũ đủ điều kiện trước người mới. Capacity increase promote theo FIFO đến khi
  hết chỗ hoặc hết người chờ đủ điều kiện; decrease dưới confirmed_count trả 409 và không đổi dữ liệu.
- Gate admission tách promotion: manual closed hoặc qua deadline chỉ chặn người
  mới; vẫn promote queue khi có hủy hợp lệ/capacity increase trước start. Cancelled
  hoặc now >= start không promote. Full không đóng gate.
- Cutoff hủy/rút chờ là start_at; event cancellation và edit cũng chỉ trước start.
  Retry student cancel hoặc event cancel đã thành công luôn trả kết quả cũ.
- Khóa `Idempotency-Key` được lưu cùng ID của lần đăng ký trong giao dịch tạo
  đăng ký thành công. Bảo đảm duy nhất theo bộ
  `(student_id, workshop_id, idempotency_key)` và giữ khóa cùng lịch sử đăng ký,
  kể cả sau khi hủy. Hai request đồng thời dùng cùng khóa chỉ tạo một bản ghi.
  Nếu giao dịch rollback, khóa vẫn có thể dùng lại.
- Event cancel terminal: hủy mọi active registrations và không chạy promotion;
  roster active rỗng, My Workshops hiển thị cancelled/workshop_cancelled.
- Số lượng, danh sách và vị trí hàng chờ trong cùng một response phải phản ánh
  cùng một snapshot. Sau khi giao dịch commit, frontend tải lại dữ liệu theo §2
  và dùng kết quả mới từ API để cập nhật giao diện.

Routine lỗi nghiệp vụ sau tentative promotion phải rollback thật (raise/exception
và map HTTP ngoài transaction), không RETURN error rồi commit DML. AS-26: capacity=2,
A confirmed, B waiting vừa đủ điều kiện, C accept_waitlist=false; thử promote B rồi
C gặp FULL thì rollback cả B/counter/queue, B vẫn waiting và còn một suất. Đây là
giới hạn v1 đã chốt, không thêm job hoặc transaction promotion độc lập.

New API registration lưu idempotency_key và request_accept_waitlist chuẩn hóa
cùng giao dịch; key legacy thiếu payload giữ NULL và replay 409. Schema cho phép
legacy nên routine phải bắt buộc đủ hai field cho API mới. Không backfill consent.
Timestamp chi tiết/clock regression và CHECK lịch sử theo quy tắc triển khai trong contract: một decision_at
sau khóa cho mốc registration mới/promotion/cancel; policy chi tiết chờ review trước
constraint. joined_at vẫn do trigger, không đổi FIFO hoặc cam kết lock order khi giờ lùi.

Ví dụ trước: capacity=1; A confirmed, B queue #1, C queue #2. A hủy -> A cancelled,
B confirmed (cùng ID, ticket xuất hiện), C #1, confirmed_count=1. Nếu B/C có cùng
queue timestamp thì sequence nhỏ hơn lên trước. Nếu queue rỗng: A hủy -> count=0,
remaining_slots=1. C rút queue không làm tăng remaining_slots. Đây là expected
behavior, không phải kết quả test đã chạy.

## 8. Error matrix và precedence

Mọi app endpoint có lỗi 500 chung. Ma trận sau chốt code và nơi sử dụng;
không áp dụng trực tiếp cho Supabase SDK.

| HTTP / code | Điều kiện / endpoint |
|---|---|
| 400 VALIDATION_ERROR | Query/body/date/number/enum sai, field lạ/read-only, file thiếu, `Idempotency-Key` của request đăng ký thiếu hoặc sai định dạng |
| 401 UNAUTHENTICATED | Protected thiếu token; mọi request gửi token sai/hết hạn |
| 403 FORBIDDEN | Protected sai role/owner hoặc profile chưa sẵn sàng |
| 404 NOT_FOUND | Path ID sai dạng/ngoài bigint, resource thiếu hoặc draft |
| 403 ELIGIBILITY_NOT_MET | Đăng ký mới không đủ điều kiện hoặc thiếu hồ sơ cần thiết |
| 409 WORKSHOP_FULL | Hết suất sau queue và accept_waitlist=false |
| 409 IDEMPOTENCY_KEY_REUSED | Key đã thành công nhưng payload khác hoặc legacy không xác minh được |
| 409 REGISTRATION_NOT_OPEN | Đăng ký trước registration_opens_at |
| 409 ELIGIBILITY_CHANGE_NOT_ALLOWED | Đổi ngữ nghĩa eligibility khi còn active registration |
| 409 ALREADY_REGISTERED | POST registrations dùng khóa mới khi đã có đăng ký hoạt động của student |
| 409 WORKSHOP_CANCELLED | Register, workshop PATCH/status/banner trên event cancelled |
| 409 WORKSHOP_STARTED | Register, workshop PATCH/status/banner, cancel active event khi now >= start |
| 409 REGISTRATION_DEADLINE_PASSED | Register hoặc mở lại khi now >= deadline |
| 409 REGISTRATION_CLOSED | Register khi manual closed |
| 409 CAPACITY_BELOW_CONFIRMED | Workshop PATCH capacity dưới confirmed_count |
| 409 CANCELLATION_NOT_ALLOWED | Student cancel active registration khi now >= start |
| 413 PAYLOAD_TOO_LARGE | Request body JSON vượt 256 KiB (262.144 byte) |
| 413 FILE_TOO_LARGE | Banner vượt 5 MiB |
| 415 UNSUPPORTED_MEDIA_TYPE | JSON route có body sai Content-Type, hoặc banner sai MIME/multipart |
| 500 INTERNAL_ERROR | Lỗi bất ngờ, rollback; message generic |

Precedence: authenticate -> role -> lookup (404) -> ownership (403) -> media/size ->
input validation -> business rules trong transaction. Không tiết lộ PII qua lỗi.
Đăng ký: sau xác thực, kiểm tra role, workshop và định dạng header, server lấy
khóa workshop, lấy decision_at rồi tra Idempotency-Key sau validate media/body/header.
Key thành công trả 200 chỉ khi known payload khớp; khác/unknown legacy trả 409 theo §6.
Với khóa mới: đã hủy → đã bắt đầu → đã có đăng ký hoạt động → chưa đến giờ mở
→ quá hạn → đóng thủ công → eligibility → phục vụ queue/cấp suất hoặc xét consent/FULL.

Mở đăng ký: kiểm tra workshop đã hủy → đã bắt đầu → quá hạn. Sửa workshop: kiểm
tra đã hủy → đã bắt đầu → sức chứa thấp hơn số người chính thức. Khi hủy đăng ký
hoặc hủy workshop, bản ghi đã hủy trả `200` trước khi kiểm tra giờ bắt đầu.
Nếu nội dung HTTP không parse được, lớp transport có thể từ chối 400 trước auth;
không đưa thông tin resource vào lỗi parse. Không có 403 vì hết chỗ.

Ví dụ duplicate (409):

```json
{"error":{"code":"ALREADY_REGISTERED","message":"Bạn đã có đăng ký đang hoạt động."}}
```

Ví dụ validation (400; cùng shape cho date/query/enum, details dùng tên field):

```json
{"error":{"code":"VALIDATION_ERROR","message":"Dữ liệu không hợp lệ.","details":[{"field":"capacity","message":"Phải là số nguyên dương."}]}}
```

## 9. Acceptance scenarios — expected, chưa chạy runtime

| Scenario | Expected outcome |
|---|---|
| Empty list; page ngoài range; filter kết hợp | 200 []; total đúng filter; from inclusive/to exclusive; query enum/date/page sai 400 |
| Guest, student, organizer khác owner | Guest browse 200; protected thiếu token 401; student create 403; organizer khác owner roster/edit/export 403; ID thiếu 404 |
| Còn chỗ / full nhưng gate open | 201 confirmed + ticket; full true: 201 waitlisted + rank; full false: 409 WORKSHOP_FULL |
| Một sinh viên gửi đồng thời hai request với hai khóa khác nhau | Khi các điều kiện đăng ký đều hợp lệ, chỉ tạo một đăng ký hoạt động. Request còn lại trả 409 ALREADY_REGISTERED |
| Gửi lại cùng khóa sau timeout hoặc gửi đồng thời, kể cả khi đã hủy | Chỉ tạo một bản ghi. Nếu lần đầu thành công và known payload khớp, request lặp trả 200 cùng ID; mismatch/unknown legacy trả 409. Sau khi hủy, trả status=cancelled và ticket=null. Chỉ thao tác chủ động với khóa mới mới có thể tạo đăng ký mới |
| 20–50 user khác nhau tranh 1 chỗ, queue ban đầu rỗng (#13) | Đúng 1 confirmed; còn lại 201 waitlisted khi tất cả accept_waitlist=true và hợp lệ; false còn lại 409 FULL, không gate change/cancel; không overbooking |
| Full + consent -> queue -> confirmed cancel -> promote -> roster (#12) | Người chờ đầu lên confirmed cùng ID, ticket xuất hiện; roster/counts/My Workshops mới khớp |
| Queue empty; withdrawal; repeat cancel | Hủy confirmed tăng slot; rút chờ chỉ đổi rank; retry 200, không promotion lần hai |
| Timestamp tie và new arrival tranh với cancellation | Sequence quyết định FIFO; người mới không vượt queue |
| Manual closed / deadline / event cancel / đúng start | Admission bị chặn với mã ưu tiên đã định; close/deadline vẫn promote trước start; event cancel/started không promote |
| Capacity tăng/giảm; edit time/status | Tăng phục vụ queue; dưới confirmed_count 409; merged dates sai 400; event cancelled/started chặn edit |
| Re-register sau student cancel / event cancel | Student cancel + gate open/đủ điều kiện tạo ID mới, confirmed nếu còn suất hoặc cuối queue nếu full và consent; event cancel 409 |
| My Workshops ba trạng thái | Có workshop summary; confirmed ticket, waitlisted rank, cancelled reason; refetch thấy thay đổi sau commit |
| Banner boundary / media / quyền | Đúng 5 MiB hợp lệ; lớn hơn 413; MIME sai 415; khác owner 403; không thay banner khi fail |
| Export filtered/full dataset, Unicode/quotes/newlines/formula | Owner-only; chỉ confirmed; không giới hạn trang; CSV escape và chống formula injection; empty có header |
| Unexpected error giữa cancel/promote | 500 generic; rollback toàn bộ, không mất queue/overbooking |
| BTC đóng đăng ký trong khi sinh viên đang xem workshop, hoặc một sinh viên được chuyển lên chính thức trong khi BTC đang xem danh sách | Màn hình tương ứng tự hiển thị nút hoặc danh sách đã cập nhật trong tối đa 10 giây sau commit, trong điều kiện mạng bình thường |
| Request đến trước hạn nhưng lấy được khóa trùng mốc hạn đăng ký hoặc sau đó | Với workshop chưa bắt đầu, đang mở và sinh viên chưa có đăng ký hoạt động, trả 409 REGISTRATION_DEADLINE_PASSED và không tạo bản ghi |
| BTC hủy workshop sau khi ảnh đã tải lên nhưng trước khi lưu URL | Upload trả 409 WORKSHOP_CANCELLED. Banner hiện tại được giữ nguyên và ảnh mới được dọn |

Các scenario là tiêu chí cho #12–#14; tài liệu docs-only không chứng minh runtime,
concurrency hoặc bảo mật đã hoạt động.

### 9.1. Scenario từ baseline freeze

Các dòng dưới đây là tiêu chí cho triển khai, tất cả expected/chưa chạy. AS-26–AS-33 giữ nguyên ID do file hướng dẫn review trước cung cấp, không ngụ ý có bộ lịch sử AS-01–AS-25. Các scenario cũ không có ID giữ nguyên tên để đối chiếu diff; không đánh lại số hoặc xóa scenario. Dùng tiền tố FR-F01/FR-F02/FR-F03/FR-F05 cho scenario mới của final review, duy nhất trong tài liệu. Nhãn Demo #3 và OAuth giai đoạn sau tách mốc nghiệm thu. Kết quả chạy thực tế phải được ghi riêng khi thực hiện các Issue tương ứng.

| Tình huống | Kết quả mong đợi |
| :--- | :--- |
| Speaker bị bỏ qua/null khi POST, bỏ qua/null/rỗng khi PATCH | Kết quả đúng mục 3.1, giữ hoặc xóa diễn giả đúng ý định. |
| Tạo workshop qua API | Lưu đủ thời điểm mở, `published/true`, phản hồi `active/open`, không lỗi NOT NULL hoặc CHECK. |
| Request xử lý trùng mốc hết hạn | Từ chối theo `decision_at`, không ghi dữ liệu một phần. |
| Workshop chưa đến giờ mở hoặc đang draft | Chưa mở trả lỗi theo mục 3.2. Draft không xuất hiện ở API v1. |
| Category bị bỏ qua/null/rỗng khi POST/PATCH | Theo mục 3.3 đã được người dùng chốt: POST thiếu/null/rỗng trả 400; PATCH bỏ qua giữ nguyên, null/rỗng trả 400. Chờ nhóm review và implementation. |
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
| AS-26 | Promotion thử rồi admission FULL: capacity=2, A confirmed, B waiting vừa đủ điều kiện, C accept_waitlist=false | Rollback cả promotion và admission theo giới hạn v1 đã chốt tại mục 6.2; B vẫn waiting, còn một suất, không lưu key của C. |
| AS-27 | Replay key legacy thiếu payload | Theo phương án bảo toàn đã chốt tại mục 6.3; không suy diễn payload. Nếu không xác minh được, 409 IDEMPOTENCY_KEY_REUSED là ngoại lệ replay 200. |
| AS-28 | PATCH eligibility tương đương khi còn active registration | Không bị chặn chỉ vì khác biểu diễn; parser so sánh ngữ nghĩa theo mục 4.3/6.4. Thay đổi thực sự mới trả 409 theo mục 6.4 đã được người dùng chọn, chờ review nhóm và triển khai. |
| AS-29 | PATCH deadline vi phạm opens_at | 400 VALIDATION_ERROR trên merged resource, không đổi dữ liệu. |
| AS-30 | Reopen đúng hoặc sau deadline | 409 REGISTRATION_DEADLINE_PASSED nếu không có lỗi ưu tiên cao hơn (cancelled/started). |
| AS-31 | Client giả mạo actor/role | Không vượt quyền; field lạ/read-only bị xử lý theo contract; quyền dựa trên identity đã xác minh và kiểm tra role/owner. |
| AS-32 | Hai request cùng key khác payload đồng thời | Nếu một request thành công, request còn lại 409 IDEMPOTENCY_KEY_REUSED; tối đa một registration cho key. Nếu chưa có request nào thành công, không giả định đã lưu key. |
| AS-33 | Auth provisioning lỗi | Với trigger đồng giao dịch, signup rollback, không tạo identity/profile một phần; hồ sơ cũ thiếu có quy trình backfill tin cậy, không tự cấp organizer. |

Các tình huống bổ sung khác (expected, chưa chạy):

| Tình huống | Kết quả mong đợi |
| :--- | :--- |
| Cùng key, payload khác sau thành công | 409 IDEMPOTENCY_KEY_REUSED; không tạo lượt mới |
| Body bỏ qua và false dùng cùng key | 200 cùng ID sau lần thành công có payload xác minh được; legacy thiếu payload theo mục 6.3/AS-27 |
| Hủy confirmed đồng thời register/capacity edit | Không vượt capacity; queue đủ điều kiện được ưu tiên |
| Promotion lỗi giữa giao dịch | Rollback cả hủy, counter và queue |
| Thay eligibility khi có active registration | Thay đổi ngữ nghĩa mới trả 409 theo mục 6.4 đã chốt; biểu diễn tương đương theo AS-28 không bị chặn |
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

Mốc refresh 5 giây/hiển thị thay đổi trong 10 giây, giới hạn banner, snapshot và rollback tiếp tục là nội dung cần nhóm duyệt trong contract. Các kiểm thử concurrency và end-to-end chạy ở #12–#14. Bằng chứng database test sẵn sàng cho #1 cần có trước khi đóng Issue #1.


## 10. Review và bằng chứng môi trường còn thiếu

Các quyết định trong contract đã được người dùng xác nhận thông qua; không mở lại phạm vi.
Review và merge thực hiện theo quy trình repository ở commit cuối. Các issue triển khai theo dõi các chi tiết
triển khai chưa có bằng chứng: framework, transport runtime role/EXECUTE/read/RLS,
email confirmation thực tế, inventory DB/migration và timestamp/clock regression.
RPC-only, category bắt buộc, legacy preservation, FIFO/rollback, CSV v1 và
Email/Password public signup student là baseline. OAuth/check-in không thuộc v1.
Không có bằng chứng DB Supabase readiness hoặc runtime ở lượt tài liệu này.

Reviewer chính issue #2: **@chaengnchang**; assignees **@NewB-S2deeC0de,
@DatBui1826, @Lowen-here**. Cần review chéo #1/#2 và đồng thuận nhóm trước merge;
chưa thể tự chứng nhận Definition of Done “được cả nhóm thông qua”.

## 11. Tài liệu triển khai liên quan

HTTP/business semantics và AS IDs tiếp tục được sở hữu duy nhất tại tài liệu này. Kiến trúc/quyền/consistency: [Thiết kế](TAI_LIEU_THIET_KE.md#architecture-decisions); proposed TS/SQL/error interfaces: [backend README](../backend/README.md#wms-interfaces); IC/dependencies: [Proposal](PROPOSAL.md#wms-delivery); PoC/release evidence: [Kiểm thử](TAI_LIEU_KIEM_THU.md#wms-verification). Approved architecture không chứng nhận runtime; không đổi HTTP contract dựa trên chữ ký Proposed.
