# WMS Backend — Issue #6

## MỤC LỤC

- [1. Cài đặt và chạy backend](#1-cài-đặt-và-chạy-backend)
- [2. JSON và thứ tự middleware](#2-json-và-thứ-tự-middleware)
- [3. Kết nối PostgreSQL runtime trên Supabase test](#3-kết-nối-postgresql-runtime-trên-supabase-test)
  - [3.1. Dùng chung pool](#31-dùng-chung-pool)
- [4. Smoke test Supabase Auth và Storage](#4-smoke-test-supabase-auth-và-storage)
- [5. WMS implementation interfaces — Proposed signatures](#5-wms-implementation-interfaces--proposed-signatures)
  - [5.1. Source tree và module boundaries](#51-source-tree-và-module-boundaries)
  - [5.2. TypeScript shared types](#52-typescript-shared-types)
  - [5.3. Auth / route composition contract](#53-auth--route-composition-contract)
  - [5.4. HTTP-to-RPC inventory (Proposed signatures)](#54-http-to-rpc-inventory-proposed-signatures)
  - [5.5. Internal SQL helper contracts cần đóng băng](#55-internal-sql-helper-contracts-cần-đóng-băng)
  - [5.6. Error mapping registry (Proposed allocation)](#56-error-mapping-registry-proposed-allocation)
- [6. Issue #3 integration status](#6-issue-3-integration-status)
  - [6.1. Dependency and migration handoff](#61-dependency-and-migration-handoff)
  - [6.2. Verification commands](#62-verification-commands)
  - [6.3. PR #25 remediation: activation, durable state and image safety](#63-pr-25-remediation-activation-durable-state-and-image-safety)


<a id="backend-setup"></a>
<a id="1-cài-đặt-và-chạy-backend"></a>

## 1. Cài đặt và chạy backend

Dùng Node.js 24.x. Các lệnh dưới đây chạy từ thư mục `backend/`.

```powershell
npm ci
Copy-Item .env.example .env
```

Trên Linux hoặc macOS:

```bash
npm ci
cp .env.example .env
```

Chạy server và kiểm thử HTTP:

```bash
npm run dev
```

Ở terminal khác, chạy `curl -i http://localhost:3000/health` (`curl.exe` trên Windows).
Kết quả là HTTP 200 với `{"data":{"status":"ok"}}`. Chạy `npm test` để build và kiểm tra
HTTP trên loopback, gồm JSON, preflight, thứ tự xử lý lỗi và các ngoại lệ multipart/CSV.

<a id="json-và-thứ-tự-middleware"></a>
<a id="2-json-và-thứ-tự-middleware"></a>

## 2. JSON và thứ tự middleware

`createApp(apiRouter, prepareApiRequest)` gắn CORS trước bước chuẩn bị request và gắn
router xử lý API sau bộ đọc JSON. Khi tích hợp endpoint được bảo vệ, truyền middleware
hoặc router chuẩn bị vào `prepareApiRequest`. Đặt các bước xác thực, kiểm tra role,
lookup và ownership theo từng route ở đây. Khi đã qua các bước này, gọi `next()`
để bộ đọc JSON kiểm tra media và giới hạn kích thước trước khi router xử lý kiểm tra
input và nghiệp vụ. Giữ preflight phía trước các bước xác thực.

JSON có body yêu cầu `application/json` UTF-8. JSON lỗi cú pháp trả
`400 VALIDATION_ERROR`, body JSON vượt 256 KiB trả `413 PAYLOAD_TOO_LARGE` và
media sai trả `415 UNSUPPORTED_MEDIA_TYPE`. Các route cho phép bỏ body nhận
`undefined` với request 0 byte. Route upload banner tự xử lý multipart và dùng
giới hạn 5 MiB với `413 FILE_TOO_LARGE` theo API Contract. Route export giữ
`text/csv` cho response thành công.

<a id="kết-nối-postgresql-runtime-trên-supabase-test"></a>
<a id="3-kết-nối-postgresql-runtime-trên-supabase-test"></a>

## 3. Kết nối PostgreSQL runtime trên Supabase test

`DATABASE_URL` dùng tài khoản PostgreSQL riêng `wms_app_runtime`. Quản trị viên
cơ sở dữ liệu tạo role trên dự án test, đặt mật khẩu qua kênh quản trị và cung cấp
chuỗi kết nối qua cấu hình local. Giữ role tách biệt với owner, admin, service role
và các login có `BYPASSRLS`. Kết nối qua driver phải đăng nhập bằng runtime role
đó. Các migration hiện có giữ nguyên grants chuyển tiếp. Khi có read policy và RPC
nghiệp vụ, cấp `EXECUTE` theo chữ ký; runtime không có direct SELECT trên bảng nghiệp vụ. Read owner có grants/policy theo thiết kế Foundation.

Ví dụ tạo login mới trên dự án test từ `psql` bằng tài khoản quản trị:

```sql
CREATE ROLE wms_app_runtime LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
\password wms_app_runtime
```

Sau khi áp dụng schema test và điền `DATABASE_URL` cục bộ:

```bash
npm run build
npm run check:db
```

Lệnh kiểm tra đọc PostgreSQL catalog, chạy một hàm built-in, kiểm tra giá trị
`bigint` qua truy vấn có tham số và xác nhận role thiếu quyền sở hữu/DML trực tiếp
trên bốn bảng WMS. Đây là phạm vi kiểm tra quyền của skeleton. Việc đọc dữ liệu
nghiệp vụ theo RLS và `EXECUTE` RPC nghiệp vụ sẽ được kiểm tra khi các policy và
RPC tương ứng có mặt. Lệnh chỉ in kết quả tổng quát hoặc mã lỗi.

<a id="dùng-chung-pool"></a>
<a id="31-dùng-chung-pool"></a>

### 3.1. Dùng chung pool

Tạo pool **một lần mỗi tiến trình** ở nơi khởi tạo ứng dụng khi có module dùng DB.
Truyền đối tượng `db` cho các module dùng chung. Gọi `db.close()` khi tắt ứng dụng
hoặc kết thúc script. Giá trị đầu vào truyền qua tham số PostgreSQL, và ID gửi qua
API giữ kiểu chuỗi theo contract.

```ts
const db = createDatabase(connectionString);
const result = await db.query<{ id: string }>(
  "SELECT $1::bigint::text AS id",
  ["9007199254740993"],
);
// result.rows[0]?.id === "9007199254740993"
```

Khi triển khai ghi nghiệp vụ, dùng routine được cấp `EXECUTE` và giữ cùng nguyên tắc
truyền tham số.

<a id="smoke-test-supabase-auth-và-storage"></a>
<a id="4-smoke-test-supabase-auth-và-storage"></a>

## 4. Smoke test Supabase Auth và Storage

Điền `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_BANNER_BUCKET` và
`SUPABASE_SMOKE_ACCESS_TOKEN` trong `.env` cục bộ. Token là access token còn hạn
của tài khoản **test** đăng nhập trong cùng dự án Supabase. Dùng bucket test đã có.
Giữ khóa và token trong cấu hình backend cục bộ.

```bash
npm run build
npm run check:supabase
```

Smoke test xác minh token qua Auth và kiểm tra quyền liệt kê bucket. Chương trình
chỉ in bước đạt hoặc bước lỗi và giữ nguyên dữ liệu dự án test.

<a id="wms-interfaces"></a>
<a id="wms-implementation-interfaces--proposed-signatures"></a>
<a id="5-wms-implementation-interfaces--proposed-signatures"></a>

## 5. WMS implementation interfaces — Proposed signatures

Architecture decisions belong to [thiết kế](../docs/TAI_LIEU_THIET_KE.md#architecture-decisions); HTTP/business semantics belong to [API Contract](../docs/API_CONTRACT.md). This catalog owns proposed TS/SQL interfaces only. All names/signatures/outcomes/SQLSTATE allocations below require IC freeze; they are not implemented by this documentation change. Existing core exports `createApp(apiRouter, prepareApiRequest)`, `createDatabase` with `query/close`, and `createSupabaseServices` remain the integration starting points.

<a id="41-source-tree-và-module-boundaries"></a>
<a id="51-source-tree-và-module-boundaries"></a>

### 5.1. Source tree và module boundaries

```text
backend/src/
  app.ts                         # kế thừa PR #20
  server.ts                      # composition root, lifecycle
  config/{db,env,supabase}.ts     # shared factories
  middleware/{authenticate,authorize,readJsonBody,validateInput,errorHandler}.ts
  shared/auth/actor.types.ts
  shared/types/api.ts
  shared/validation/{ids,pagination}.ts
  shared/errors/databaseErrors.ts
  modules/
    auth/
    workshop-catalog/            # list, detail, search/filter
    workshop-management/         # create/edit/status/cancel/banner, organizer list
    registrations/               # register/cancel/my registrations
    organizer-roster/            # roster + CSV
  routes/index.ts                # compose route definitions
backend/test/                    # unit, HTTP, integration
supabase/migrations/              # migration history, ordered dependencies
database/schema.sql               # synchronized schema snapshot (review drift)
```

Module có routes/controller/service/repository/schemas/types khi cần. Không ép mọi endpoint phải có sáu file rỗng. Controller chỉ biết HTTP; service điều phối use case; repository gọi SQL function có tham số; DB routine thực hiện invariant. Service không chạy FIFO bằng nhiều lần `db.query` riêng. `server.ts` khởi tạo một pool mỗi process, inject dependencies, đóng server và pool khi shutdown. `/health` liveness không query DB, không biến thành readiness endpoint; không lộ config.

<a id="42-typescript-shared-types"></a>
<a id="52-typescript-shared-types"></a>

### 5.2. TypeScript shared types

```ts
export type AppRole = 'student' | 'organizer';
export type VerifiedIdentity = Readonly<{ userId: string; email: string }>;
export type ActorContext = Readonly<VerifiedIdentity & { role: AppRole }>;
export type WorkshopId = string;
export type RegistrationId = string;
export type UserId = string;
export type PaginationInput = { page: number; limit: number };
export type Pagination = PaginationInput & { total: number };
export type ApiResponse<T> = { data: T };
export type PaginatedResponse<T> = { data: T[]; pagination: Pagination };
export type ApiErrorResponse = { error: { code: string; message: string;
  details?: Array<{ field: string; message: string }> } };
export type Db = ReturnType<typeof createDatabase>; // import factory from config/db
```

Email non-null theo HTTP UserProfile; xác nhận policy provider cho trường hợp Auth user thiếu email, không tạo email giả. Chỉ tạo VerifiedIdentity từ server-side verified user; ActorContext từ profile lookup. Không copy token vào log hoặc SQL. `actor: null` biểu diễn guest; phân biệt guest với token sai. Profile thiếu -> 403 đối với protected; public browse không cần profile/actor (token gửi lên vẫn phải verify, public không phụ thuộc role). Đối chiếu optional auth behavior với [API Contract](../docs/API_CONTRACT.md).

Shared validators: UUID, UUIDv4 idempotency key, decimal bigint 1–9223372036854775807 (validate bằng string/BigInt, không qua JS Number), query page >=1 mặc định 1; limit 1–100 mặc định 20; UTC timestamp; Zod strict object, unknown/read-only fields 400. Path ID lỗi 404 đúng precedence. DB bigint cast text trước JSON/JSONB serialization; không chỉ dựa vào parser `pg` cho JSONB chứa số lớn. Total/count integer phải không mất precision ở HTTP boundary.

<a id="43-auth--route-composition-contract"></a>
<a id="53-auth--route-composition-contract"></a>

### 5.3. Auth / route composition contract

Interface đề xuất:

```ts
interface RouteSpec {
  method: 'GET' | 'POST' | 'PATCH';
  path: string;
  auth: 'optional' | 'required';
  role?: AppRole;
  resourceGuard?: RequestHandler;
  handler: RequestHandler[];
}
```

`RequestHandler` import từ Express. `RouteSpec` là đề xuất một nguồn khai báo cho cả prepare router và handler router, không thay đổi chữ ký `createApp(apiRouter, prepareApiRequest)` hiện tại. Builder sinh hai router cùng route/method; guard composition không phụ thuộc input body chưa parse. Banner multipart có parser riêng theo #20. Không dùng middleware auth/lookup cho OPTIONS preflight. `GET /health` ngoài `/api/v1` như PR #20. Cần review route matching, 404 unknown route, thiếu guard, public token sai và lỗi parser transport trước auth (ngoại lệ [API Contract](../docs/API_CONTRACT.md)). Protected route không được đăng ký mà thiếu guard; kiểm thử route manifest coverage.

Luồng: CORS/preflight -> auth (required/optional) -> role -> validate path ID/lookup -> ownership -> media/size -> input (query/body/header) -> service/repository -> RPC recheck -> response/error handler. Read guard có thể gọi routine `assert_*` trả void hoặc scope tối thiểu; không dùng lookup trả nguyên profile/roster. Lookup không thay thế recheck trong final RPC; không dựa vào guard result để bỏ qua concurrency.

**Auth profile provisioning (R-D04/R-D05):** Foundation triển khai migration trigger `on_auth_user_created` trên `auth.users`; #3 tích hợp signup/login, kiểm thử AS-33 và trusted backfill. Không tự tạo organizer hoặc nâng role qua metadata. Xem [Database Foundation](../docs/TAI_LIEU_THIET_KE.md#database-foundation). Logout/account switch hủy request protected và reset identity/state theo [Frontend/Storage](../docs/TAI_LIEU_THIET_KE.md#frontend-storage).

<a id="44-http-to-rpc-inventory-proposed-signatures"></a>
<a id="54-http-to-rpc-inventory-proposed-signatures"></a>

### 5.4. HTTP-to-RPC inventory (Proposed signatures)

Tất cả HTTP paths bên dưới có prefix `/api/v1` trừ `/health`. Đây là catalog logical signatures, cần freeze SQL argument/return types, nullability, sorting, error IDs, grants, versioning trước code. Mọi tên nằm trong schema `wms` (trừ helper có thể dùng schema nội bộ riêng nếu team duyệt). `uuid` actor chỉ từ VerifiedIdentity/ActorContext; `bigint` ở SQL, string ở HTTP/JSON. `jsonb` payload phải được kiểm tra schema, unknown keys, nullable PATCH semantics; không dùng làm dynamic SQL. R-D10: ưu tiên JSONB cho business RPC (list: `{data,pagination}` kể cả empty page; detail: object; mutation: data + outcome nội bộ để phân biệt 200/201 khi cần); CSV export trả typed SQL rows, internal helpers giữ native SQL types. Chữ ký/shape cụ thể vẫn cần freeze. Cast mọi bigint ID sang `text` ngay trong SQL trước JSONB serialization, kể cả nested `ticket.registration_id` và `workshop.id`; không trông chờ pg bigint parser cho JSONB. Validate output shape và thử ID > 2^53, max bigint. Repository/mapper chuyển trusted `banner_path` thành `banner_url` theo [Frontend/Storage](../docs/TAI_LIEU_THIET_KE.md#frontend-storage), không expose internal path/outcome vào HTTP response.

| Endpoint | Routine / logical arguments | Output / owner issue |
|---|---|---|
| GET /auth/me | get_my_profile(actor uuid) | id, display_name, role; email từ verified Auth; #3 |
| GET /workshops | list_workshops(q text?, category text?, effective_status text?, from timestamptz?, to timestamptz?, page int, limit int) | WorkshopSummary[] + pagination; #4 → #7 baseline, #9 mở rộng cùng signature |
| GET /workshops/{id} | get_workshop(workshop bigint) | Workshop hoặc NOT_FOUND; #5 |
| GET /organizer/workshops | list_organizer_workshops(actor uuid, page int, limit int) | owner-scoped WorkshopSummary[] + pagination; #8 |
| POST /workshops | create_workshop(actor uuid, input jsonb) | Workshop; #3 |
| PATCH /workshops/{id} | update_workshop(actor uuid, workshop bigint, patch jsonb) | Workshop; #8 |
| PATCH /workshops/{id}/registration-status | set_registration_status(actor uuid, workshop bigint, status text) | Workshop; #8 |
| POST /workshops/{id}/cancel | cancel_workshop(actor uuid, workshop bigint) | Workshop; #8 |
| POST /workshops/{id}/banner | set_workshop_banner(actor uuid, workshop bigint, banner_path text) | committed Workshop/banner response theo [API Contract](../docs/API_CONTRACT.md); #3, #8 |
| POST /workshops/{id}/registrations | register_workshop(actor uuid, workshop bigint, key uuid, accept_waitlist boolean) | Registration + created/replayed outcome; #10 |
| GET /me/registrations | list_my_registrations(actor uuid, status text?, page int, limit int) | Registration + WorkshopSummary, pagination; #10 |
| POST /registrations/{id}/cancel | cancel_registration(actor uuid, registration bigint) | Registration; SQL #11, HTTP #10 |
| GET /workshops/{id}/registrations | list_workshop_registrations(actor uuid, workshop bigint, status text?, q text?, page int, limit int) | Registration + StudentSummary, pagination; #9 |
| GET /workshops/{id}/registrations/export | export_workshop_registrations(actor uuid, workshop bigint, q text?) | matching confirmed rows; CSV serialization backend; #9 |
| GET /health | none | liveness; #6 |

Chữ ký `?` chỉ biểu thị optional/nullable logic, không phải syntax PostgreSQL. Không overload mơ hồ hoặc đổi signature sau khi consumer đã triển khai mà không có migration/coordination. Public list loại draft, gồm cancelled mặc định; filter status là effective, response manual status tách biệt. Filter from inclusive/to exclusive; sort start_at ASC, id ASC. Organizer list gồm closed/cancelled, không draft, chỉ page/limit. Roster chỉ active, confirmed trước (confirmed_at ASC,id ASC), waiting sau theo FIFO; q match display_name/email; export không nhận page/limit/status, chỉ confirmed, CSV header khi rỗng; My Workshops sort registered_at DESC,id DESC. Tất cả phải bám [API Contract](../docs/API_CONTRACT.md). Banner trả shape chính xác theo contract; `banner_path` là trusted server-generated object key, không lấy từ client; shared URL resolver tại [Frontend/Storage](../docs/TAI_LIEU_THIET_KE.md#frontend-storage). DB `registrations.user_id` là actor FK (không có cột student_id vật lý); API waitlisted ↔ DB waiting, registered_at ↔ created_at; giữ logical idempotency scope theo user_id/workshop_id/key.

<a id="45-internal-sql-helper-contracts-cần-đóng-băng"></a>
<a id="55-internal-sql-helper-contracts-cần-đóng-băng"></a>

### 5.5. Internal SQL helper contracts cần đóng băng

| Helper (logical) | Precondition / output / owner |
|---|---|
| assert_actor_role(actor, expected_role) | trusted profile lookup; missing/wrong role -> FORBIDDEN; shared, #3/foundation |
| assert_workshop_owner(actor, workshop) | role, valid resource, owner theo precedence; read guard và mutation recheck không expose PII; #3/#8 |
| assert_registration_owner(actor, registration) | student scope, existence trước owner; #10/#11 |
| parse_eligibility / evaluate_eligibility | chung grammar, canonical representation, profile snapshot; #3/#8/#10/#11 dùng một implementation |
| workshop_summary / workshop_detail | projection, status mappings, availability với cùng read_at, counts; #5/#7/#9/#10 dùng chung |
| active_queue_rank | partition workshop, order waiting_list.joined_at ASC,id ASC, 1-based trên toàn queue, trước filter/page |
| promote_waitlist(workshop bigint, decision_at timestamptz) | caller đã lock workshop, kiểm role/use case; không tự mở transaction; kiểm promotion gate + eligibility; promote đến hết chỗ hoặc hết người đủ điều kiện; giữ registration ID; không cấp EXECUTE cho runtime; #11 SQL owner |
| lock_workshop(workshop bigint) | ưu tiên FOR NO KEY UPDATE sau kiểm chứng trigger/FK/permission; cùng lock mode và acquisition order trên mọi existing-workshop mutation; không expose runtime helper |

Eligibility parser: NULL/rỗng/ALL tương đương; FACULTY trim/NFC/case-insensitive, STUDENT_PREFIX trim không tự case-fold; AND, mỗi key một lần, ALL đứng một mình; thiếu dữ liệu cần thiết không đủ điều kiện. Không đổi ngữ nghĩa khi có active registration; khác biểu diễn tương đương được phép. Parser/evaluator authoritative tại DB; FE validation chỉ UX, BE có thể validate syntax sớm nhưng không tự định nghĩa semantics khác. Profile locking đề xuất: workshop lock trước, sau đó profile row locks theo thứ tự UUID xác định khi cần khóa nhiều hồ sơ, tiếp theo registration/queue locks theo protocol đã review; admin/profile update không giữ profile lock rồi đòi workshop lock ngược thứ tự. Cần kiểm chứng lock mode chính xác với trigger/FK, tránh deadlock và bảo đảm role/eligibility không đổi giữa check và use. Chốt chi tiết trước #11, không thay thế test bằng giả định.

<a id="46-error-mapping-registry-proposed-allocation"></a>
<a id="56-error-mapping-registry-proposed-allocation"></a>

### 5.6. Error mapping registry (Proposed allocation)

Một registry duy nhất ở backend/shared/errors và SQL documentation; các SQLSTATE dưới đây là đề xuất có thể freeze trong alignment, chưa phải implementation. Mã custom 5 ký tự, không kết thúc 000. Chỉ map mã được allowlist; không suy diễn mọi unique violation thành ALREADY_REGISTERED hoặc mọi check violation thành FULL.

| SQLSTATE proposed | HTTP | App code |
|---|---:|---|
| W1001 | 409 | WORKSHOP_FULL |
| W1002 | 409 | WORKSHOP_STARTED |
| W1003 | 409 | WORKSHOP_CANCELLED |
| W1004 | 409 | ALREADY_REGISTERED |
| W1005 | 403 | ELIGIBILITY_NOT_MET |
| W1006 | 409 | IDEMPOTENCY_KEY_REUSED |
| W1007 | 409 | REGISTRATION_NOT_OPEN |
| W1008 | 409 | ELIGIBILITY_CHANGE_NOT_ALLOWED |
| W1009 | 409 | REGISTRATION_DEADLINE_PASSED |
| W1010 | 409 | REGISTRATION_CLOSED |
| W1011 | 409 | CAPACITY_BELOW_CONFIRMED |
| W1012 | 409 | CANCELLATION_NOT_ALLOWED |
| W1013 | 403 | FORBIDDEN |
| W1014 | 404 | NOT_FOUND |
| W1015 | 400 | VALIDATION_ERROR |
| unrecognized | 500 | INTERNAL_ERROR |

HTTP-only: 401 UNAUTHENTICATED, 415 UNSUPPORTED_MEDIA_TYPE, 413 FILE_TOO_LARGE; 413 PAYLOAD_TOO_LARGE (JSON >256 KiB) đã có trong API Contract sau #20. R-D01: bổ sung literal `PAYLOAD_TOO_LARGE` vào `frontend/src/types/api.ts` (ApiErrorCode) trong shared alignment; không cần reopen #6. Preserve safe messages/details; no raw DB errors/SQL/PII to clients. Business failure after tentative writes must raise and escape transaction, not return error object; no caught exception followed by commit of partial changes. Retry handling explicitly follows operation semantics; no blind retry on unknown commit.

## 6. Issue #3 integration status

Baseline `8b468c606d571a587b975bbefa45d5b0e5d6a1de`. The project user approved an implementation freeze **for Issue #3 only** on 17/12/2026: VerifiedIdentity/ActorContext, paired route manifest, the three RPC signatures in §5.4, JSONB/text bigint IDs, and W1001–W1015 in §5.6. This does not certify all G0 interfaces, team cross-review or runtime readiness.

The additional frozen adapter contract is:

- `wms.get_my_profile(actor uuid)` returns a JSONB object `{id, display_name, role}` or SQL NULL when absent. The backend combines it with verified Auth email; NULL becomes 403, unexpected DB errors become generic 500. It never provisions a profile.
- `wms.assert_workshop_owner(actor uuid, workshop bigint) RETURNS void` checks role → existence/non-draft → ownership. Wrong role/owner raises W1013; absent/draft raises W1014. It returns no business data or PII and performs no mutation.
- `wms.create_workshop(actor uuid, input jsonb)` and `wms.set_workshop_banner(actor uuid, workshop bigint, banner_path text)` return the internal full Workshop JSONB, using nullable `banner_path` instead of `banner_url`. Every bigint ID must already be text. `WorkshopRow`/`workshopRowSchema` in `src/modules/workshop-management/repository.ts` define this internal projection; it is not a public API type.
- Public create still returns the full Workshop; public banner returns only `{data: {workshop_id, banner_url}}`. Shared `resolveBannerUrl(path, supabase)` in `src/shared/storage/bannerUrl.ts`, reused by `createBannerStorage().publicUrl`, resolves nonempty paths through the SDK and short-circuits NULL/empty paths. No path/internal outcome is exposed.
- The ownership guard never replaces the mutation's transactional recheck. Foundation must supply the shared lock protocol; no lock mode was frozen by this approval.

`createIssue3App` composes the injected auth, repository and Storage adapters. `server.ts` keeps `/health` independent and creates one shared database pool only when `WMS_ISSUE3_ENABLED=true`, with shutdown handling. Leave the flag **false** until the approved Foundation routines, owners/grants/RLS, provisioning and relevant PoCs are available. Enabling it with absent RPCs fails closed; there is no direct-table/admin/service-role fallback. The server Supabase client is used for Auth verification and Storage only.

### 6.1. Dependency and migration handoff

No migrations or schema changes are delivered by this independent track. Test catalog inventory on 17/12/2026 found PostgreSQL 17.12, RLS enabled on all four business tables, no named Foundation roles, no `wms` routines and no user provisioning trigger on `auth.users`. The supplied inventory connection was not `wms_app_runtime`; this is catalog evidence, not a runtime-login PoC.

Required order, to be coordinated with the Foundation owner:

1. Inventory/review existing migrations and drift, then deliver one Foundation package: schema/NOLOGIN owners, runtime login provisioned outside migrations, minimal column ACL/RLS/default EXECUTE restrictions, trusted provisioning/backfill and shared helpers.
2. Verify POC-01–03 under actual runtime/owner roles and POC-04 Auth provisioning/AS-33. Freeze the shared eligibility/projection/lock implementation and migration ordering with consumers. `FOR NO KEY UPDATE` remains conditional on POC-06 DB compatibility.
3. The owning database implementation supplies the #3 read/guard/create/banner routines with the frozen signatures/output above, new ordered migration IDs and synchronized schema snapshot. Create must perform all validation and the insert atomically using DB time; banner must recheck role/owner/lifecycle after the shared lock, then use `decision_at`. No direct counter/queue writes. Do not edit the three already-applied migration files or retire transitional grants before replacement verification.
4. Verify POC-06 **Storage** separately from its **DB lock/trigger/ACL** subcheck; only then enable integration and execute #3 runtime acceptance. POC-05/#9 and full FIFO/#11 are not prerequisites for the independent code track.

Runtime receives only explicit EXECUTE on reviewed entry points, no direct business SELECT/DML/auth.users access or SET ROLE to owners. Passwords never belong in SQL/source. Provisioning remains Foundation-owned; public signup must create only student and rollback on provisioning failure. These requirements remain BLOCKED, not implemented by the TypeScript adapters.

### 6.2. Verification commands

Use Node 24 (the locked Supabase SDK requires Node >=22). From `backend/`:

```bash
npm ci
npm run build
npm test
# Read-only TEST catalog only; requires local test env and explicit opt-in.
WMS_ALLOW_TEST_INVENTORY=true npm run test:runtime:preflight
# Opt-in isolated TEST mutations; blocked until all variables/prerequisites are supplied.
npm run test:runtime
```

`test:runtime` requires `WMS_TEST_RUNTIME_DB_URL`, `WMS_TEST_PROJECT_REF`, `WMS_TEST_SUPABASE_URL`, `WMS_TEST_SUPABASE_ANON_KEY`, distinct student/organizer fixture IDs and TEST tokens, `WMS_ALLOW_TEST_MUTATIONS=true` and `WMS_TEST_FOUNDATION_VERIFIED=true`. It rejects `WMS_TEST_API_URL`: it launches a dedicated loopback app using the exact validated DB/Auth pair instead of trusting an existing localhost server. Do not paste them into reports or command lines; provide through a protected environment. The scaffold proves only its checked HTTP/runtime subset, leaves a named isolated fixture for authorized maintenance cleanup, and cannot establish AS-33, all ACL negatives or shared concurrency compatibility by itself.

The unit/HTTP suite uses injected fakes. A known allowlisted business SQL exception confirms rollback for compensation; connection errors, lost responses or invalid output after the call do not. Unknown commit retains the uploaded object and emits a server-side reconciliation notice; do not delete it until a trusted owner verifies the database reference. Cleanup failures also emit a notice. This implementation does not add a background cleanup feature or a new read/idempotency API.

Frontend commands: `npm ci`, `npm run typecheck`, `npm test`, `npm run build` from `frontend/`. `npm run test:browser` uses a dedicated local Chromium CDP port 9223 and a local Vite server configured with explicit **fixture** `VITE_WMS_ISSUE3_ENABLED=true`, **fake** `VITE_SUPABASE_URL=https://auth.wms.test`, `VITE_SUPABASE_ANON_KEY=local-browser-fixture`, `VITE_USE_MOCK=true` on port 5174. It intercepts fake Auth/API HTTP and blocks unrelated origins; these tests do not use real Auth/DB. See `frontend/test/browser-auth.mjs`.

Frontend protected consumers should use `useAuth()`'s verified API profile and current scoped signal. The provider immediately clears private state/aborts the old scope on logout or account change; profile generations reject late replies. Route guards are UI only. Create/banner do not use mock success, registration idempotency keys or automatic retries. A definite banner rejection preserves the created string ID for banner-only retry; uncertain create/banner outcomes block resubmission and require trusted/manual reconciliation. Durable per-actor markers and Web Locks now preserve that warning/known ID across reload, navigation and logout; see §6.3 for approved remediation and limitations.


### 6.3. PR #25 remediation: activation, durable state and image safety

The project user approved these bounded operational changes for F01–F06 on 17/12/2026; both earlier scoped IC freezes, HTTP API Contract, SQL ownership and Foundation gates remain unchanged.

**Activation (F01).** Both `VITE_WMS_ISSUE3_ENABLED` and `WMS_ISSUE3_ENABLED` default false. Frontend startup and each SDK signIn/signUp action require a fresh, strict, no-store activation handshake at `GET /config/issue3` (outside `/api/v1`). It returns only `{enabled: boolean}`; unavailable, malformed or >3s handshake fails closed. `/health` semantics do not change. Logout remains available for a cached provider session even while the gate is disabled. Frontend gating is deployment/UX control, not a security boundary or proof of Foundation readiness. Operators must disable/isolate public signup in the real Supabase provider until trusted provisioning is verified; this PR does not change provider configuration.

**Unresolved intent (F02).** The UI persists only version, intent identifier, marker revision, phase, technical start time and known workshop ID under `wms:mutation:v1:<actor>:create-workshop`. No token, email, password, form body or verification-reference text is stored. An actor-specific Web Lock covers the mutation workflow; the marker is re-read after acquisition and written before each network mutation. A click captures the observed intent/phase/ID/revision; under the lock any mismatch refreshes the UI and requires a fresh explicit action. Reconciliation and new-intent reset compare that exact observed marker too; a stale same-intent phase or revision cannot downgrade newer state. Legacy v1 markers without revision remain readable; each subsequent write increments revision. Pending/interrupted markers restore as uncertain. Successful create ID is durable before optional banner upload; confirmed banner failure can retry banner only. Missing/blocked storage or Web Locks sends no mutation. Markers are not expired or deleted by reload/logout. Verified complete state permits an explicit new-intent action; unresolved state requires the visible manual reconciliation procedure and authorized verification reference. A known ID cannot be reset into a fresh create. Manual confirmation is a user attestation to outside trusted verification, not a newly invented business API or cryptographic proof. Client storage/Web Locks do not guarantee server exactly-once across devices, tampering or cleared site data; no Idempotency-Key was added.

**Logout (F03/F06).** A versioned durable logout-suspension marker is written before SDK signOut; private state and scoped requests are invalidated immediately. Failed logout has a retry control even after profile failure/reload. Suspension synchronizes across tabs and prevents SDK refresh events or cached tokens from restoring application access. Token helpers also bind cached SDK identity to the current verified application actor. Only confirmed local-scope SDK signOut/cleanup clears its matching marker; a stale completion cannot clear a newer logout request. Peers acknowledge the initiating tab’s confirmed marker removal without a second SDK signOut. They remain guest until explicit local sign-in, suppressing cached SDK auth events/refresh; reload reads shared SDK storage afresh. This avoids a delayed peer cleanup destroying or re-suspending a replacement login (including the same actor). Async UI completion also checks its local operation generation. No token or identity is added to logout markers and no new shared auth lock/interface is introduced. The UI does not claim outstanding access JWTs are revoked before expiry. Navbar has one HTML alert and no HTML inside SVG. Provider-session success with profile failure is described separately from application access.

**Runtime isolation (F04).** Test DB identity is matched exactly: `db.<ref>.supabase.co` with the allowed login, or a supported Supabase pooler host with exact `<login>.<ref>` username. Auth URL must be exactly the same HTTPS project. Query overrides, lookalike suffixes and arbitrary existing HTTP servers are rejected before connections/mutations. The dedicated app receives the same validated runtime DB instance and Auth client; supplied TEST fixture IDs are checked against server-verified Auth users before mutation. Explicit opt-in and Foundation verification remain required. No runtime mutations were run for review remediation.

**Image validation (F05).** Approved pinned `sharp@0.35.6`/libvips fully decodes pixel data and all available frames with `failOn: "warning"`. Supported upload MIME/formats and the 5 MiB file threshold remain unchanged. The approved additional safety budget is **16,000,000 total pixels across frames**, checked before raw allocation and enforced by `limitInputPixels`. All APNG (`acTL`/`fcTL`/`fdAT`) is rejected because the PNG loader cannot prove complete animation decoding, including one-frame animation distinct from the default image. Decoded raw width, stacked height, pages and byte length must match metadata exactly. PNG CRC/chunk completion is checked in addition to decoding because libpng can otherwise tolerate a damaged IEND. PNG animation is rejected if the decoder cannot account for all declared frames. Original bytes are uploaded unchanged; decoded output is discarded, not resized/re-encoded or used as the upload.

The entire multipart/decode/Storage/RPC request holds one admission permit: at most **2 active requests**, **2 queued**, **2 seconds queue wait**. Queued requests are not buffered in application memory. Active multipart buffers are capped at 5 MiB plus 64 KiB framing per admitted request and released after downstream work settles. A dedicated decoder child process is killed on the **5-second** hard deadline; admission is released only after that process exits, never on an early Promise.race. Native cache is off and each child has a bounded JS heap; native pixel allocation remains bounded by the shared total-pixel budget. This is an operational safety limit, not a Foundation/concurrency certification.

Oversized file -> 413; wrong MIME/unsupported/corrupt/pixel or content decode-time budget -> 415. Queue saturation/wait, dependency load/startup, native crash or unknown infrastructure faults -> generic 500. Raw sharp/libvips diagnostics are not exposed. POC-06 actual bucket/access/compensation and DB locking remain separate and BLOCKED.

For browser re-review use dedicated Chromium CDP 9223, an enabled fixture Vite on 5174 (above) and a second SDK-configured Vite on 5175 with `VITE_WMS_ISSUE3_ENABLED=false`; run `node test/browser-review.mjs` from frontend. It intercepts Auth/activation/API and blocks unrelated origins. The original `npm run test:browser` suite is retained. Neither browser suite proves real Supabase readiness.

Main integration preserves PR #21 public catalog/detail and explicit mock booking/waitlist demo. Real registration feedback, ticket, modal and pending state remount by verified actor/role; requests carry an AbortSignal and late responses are ignored after logout/account switch/route teardown. Guests and organizers cannot submit real registration through this UI; server authority remains required. This is account isolation, not full Issue #10 or FIFO implementation.

Operational hardening (R25-07/08): multipart body has **15s total / 5s inactivity** from admission, independent of 2s queue wait and 5s decode deadline. Incomplete timed-out bodies are destroyed, so an HTTP response is not promised on that closed socket. Oversize input remains 413; malformed input 400; server deadline uses generic 500 when a response is possible. No unbounded drain, decode, upload or RPC after incomplete input. Timers/listeners are removed and admission released only after body handling stops.

Storage uses the locked SDK’s custom fetch (upload/remove have no direct signal option), with **15s upload / 5s cleanup**, including bounded response-body consumption (1 MiB JSON response cap), actual AbortController transport cancellation and awaited reader termination. It retains `upsert:false`, no automatic retry. Client disconnect aborts upload and prevents a later DB stage; cleanup after confirmed RPC rollback runs independently even if the HTTP client disconnected. Upload abort/timeout remains `upload-uncertain`; cleanup failure remains `cleanup-failed`; no deletion after uncertain commit. Shutdown aborts currently active HTTP provider transports, then allows in-flight DB work/required compensation to settle.

Node-postgres has **10s client query deadline**, including runtime-role preflight, plus existing **5s connection acquisition**. Ordinary genuine PostgreSQL ErrorResponse may reuse a connection only after driver drain and idle transaction status within the original query deadline. Timeout, transport/FATAL/PANIC/class08/terminating or ambiguous errors use pool-owned `release(true)` exactly once and await the observed local `end` event; no manual `client.end()` plus second release. Connection disposition is separate from the unchanged W1001–W1015 rollback allowlist. Query-level timeout overrides URL query-timeout settings. No Promise.race cancellation. A timeout/disconnect is generic 500/uncertain, never a confirmed rollback; no retry or automatic Storage delete. **Server-side `statement_timeout` / CancelRequest and remote Supabase pooler cancellation remain BLOCKED** pending owner/isolated TEST verification. No unverified startup options, SET/session mutations, migrations or grants are applied. Local socket retirement cannot guarantee a remote statement stopped or did not commit.

Defaults are configurable via WMS_BODY_TOTAL_MS, WMS_BODY_IDLE_MS, WMS_STORAGE_UPLOAD_MS, WMS_STORAGE_CLEANUP_MS, WMS_DB_QUERY_MS (integer 1..120000; invalid values fail startup). Independent stage bounds compose sequentially, not one overall request SLA. A stage already in progress keeps its admission until local transport settles/connection retires. Real Auth/Storage/PG/pooler/Render capacity validation is still pending; no production-readiness claim.

### 6.4. Reviewer follow-up: connection recovery and development isolation

R25-11 uses locked pg8.23.1 DatabaseError origin/severity/class plus driver recovery, not a five-character-code heuristic (EPIPE is transport). Recognized ordinary W1001–W1015,22xxx,23xxx,42xxx and server57014 errors can reuse only after drain/idle; delayed ReadyForQuery retains pool ownership. A client timeout never proves server cancellation/rollback. Track the public end event during onConnect before role validation/checkout; per-query error/drain/recovery observers attach before submission and are removed afterward. A connection that ended before checkout remains known, so retirement does not wait on a missed event. Wire tests repeat30 rejections with one connection/one role preflight, exercise late ReadyForQuery, fatal/class08/unsafe transaction/disconnect/timeout replacement, listener cleanup and exact release ownership. Remote pooler/statement proof remains BLOCKED.

R25-12 keeps one public Navbar/Footer/main outside organizer authorization, while sidebar and private children stay inside RoleGuard. R25-15 explains unknown create vs known-ID/unknown banner and copies only actor/intent/time/ID on user action. No journal reset, force unlock, extra network receipt or weaker trusted reconciliation was added.

R25-13 preview is separate from verified auth: only DEV + VITE_USE_MOCK=true + real FE gate false/absent + explicit VITE_WMS_DEV_PREVIEW_ROLE=student|organizer. Default role is absent. Example local fixture-only command (no Supabase credentials required):

```sh
VITE_USE_MOCK=true VITE_WMS_ISSUE3_ENABLED=false VITE_WMS_DEV_PREVIEW_ROLE=organizer npm run dev --prefix frontend -- --host 127.0.0.1
```

Navbar labels Dữ liệu mẫu / DEV preview and links only the selected role’s `/dev-preview/organizer/workshops` + roster scaffold(#8/#9), or `/dev-preview/my-workshops`(#10). These are placeholders for consumer-owned fixture adapters, not implementation of their features. Normal `/organizer/workshops/new` remains guarded; preview cannot call real API or create an SDK client, even when credentials are configured. Real auth state is never fabricated. Production builds ignore preview; conflicting/malformed flags fail closed. Keep previews on an isolated localhost origin; do not mix live credentials or use them as a demonstration of runtime readiness. Consumer interface agreement still requires cross-review.

R25-14 child env stays allowlisted: PATH/NODE_ENV/LANG on Linux; on Windows add only SystemRoot/WINDIR/TEMP/TMP, normalize case and emit PATH once. Never pass NODE_OPTIONS/DB/Auth credentials. Targeted windows-latest Node24 CI runs actual image worker decode/corrupt/timeout/budget cases and native import. Linux-only env unit tests do not establish native Windows success; use exact-head CI result.

### 6.5. Verification infrastructure (WP5, independent stacked PR)

`node frontend/test/run-browser.mjs` starts only its own fresh localhost Vite/Chromium fixtures, ignores all .env files via test/vite-fixture.config.ts, supplies fake credentials, rejects occupied fixture ports, waits readiness, runs all three original suites plus browser-wp0 and a production-negative preview build, and terminates process groups/temp profile in finally or signal/deadline cleanup. Linux Node24 with Chromium/Google Chrome on PATH is required; unsupported runners fail rather than skip. Browser CI is separate from Windows native-worker smoke and does not contact Supabase.

`node backend/tools/readiness.mjs <protected-evidence.json> <combined-commit-sha>` is an internal configuration/reference-integrity preflight, not a public route or runtime certification. It validates isolated TEST approval, exact runtime/Auth target and explicit TLS URL, reviewed migration inventory, same revision/project, operator-reviewed PoC references and SHA256 artifact integrity (including path/symlink containment). Missing/drift/unverified evidence fails closed. It never connects or mutates a remote target, prints no credentials/artifact content and always reports actualProbe NOT RUN and runtimeReadiness REQUIRES_OPERATOR_REVIEW even after structural success. Operator review of actual reports is essential; a JSON reference is not behavioral proof. No flags/provider settings are changed. `/health` and `/config/issue3` semantics are unchanged.

Required protected evidence checks: foundation-clean/upgrade, POC01/02/03/04, separate POC06 Storage/DB, server timeout, pooler, provider controls and #3 acceptance. Each entry identifies status PASS/scope SUPABASE_TEST/project/combined commit, reviewer/time and relative artifact/hash; top-level includes version1/environment isolated-test/operator/approvedReadOnly/project/commit/migration IDs, exact four frozen routine signatures/runtime role, reviewed direct-access/owner-membership denial and scoped EXECUTE, matching approved bucket/public-read/server-only-write and provider-signup isolation. These are required operator attestations, not observations invented by this CLI. Fixture data must not be used as operator evidence. Catalog/ownership inventory needing maintenance privileges is separate; runtime receives no expanded permissions.

`node backend/tools/local-capacity.mjs` creates a loopback-only scheduler fixture, accepts no external URL, runs50 synthetic requests, asserts2 active/2 queued and cleanup, and reports latency/overload as PASS LOCAL only. It is not #13 FIFO/load certification. `process-shutdown.test.mjs` spawns the actual default-off server without credentials, verifies health and graceful SIGTERM exit; active-provider/RPC lifecycle is covered by existing transport tests. Full business-process/Render shutdown and staging capacity remain separately NOT VERIFIED.

Budget inventory (milliseconds): auth transport15000; each cold DB preflight/lookup can include acquisition5000+role check10000+query10000; owner lookup likewise; queue2000; body15000/idle5000; decode5000; upload15000; banner cold DB phase up to25000 nominal; cleanup5000. A conservative cold sequential sum can exceed120s before response/proxy margin; this is **not a bound/SLA**, because local/remote termination, proxy and deployment timing need actual evidence. Operators must measure real envelopes, including disconnect/unknown outcome, and review Render/reverse-proxy idle/total limits before activation. No speculative default timeout or production setting change is made here.

Readiness review U27-01: operator evidence and each artifact must match project, source revision, exact database host/port, direct/session/transaction transport and reviewed `tlsPolicy: "verify-full"`. Configuration must contain exactly one `sslmode=verify-full`; missing/duplicate/conflicting options fail closed. Reviewed migration IDs must be nonempty, unique and strictly timestamp-ordered. Same-project artifacts from another transport/port or revision cannot be reused. These checks perform no remote request and remain integrity-only, with no activation or runtime certification.

### 6.6. Create text validation and multipart transport

All six Create Workshop text fields reject U+0000 and unpaired UTF-16 surrogates before RPC with400 VALIDATION_ERROR; valid Unicode pairs/emoji, trimming, code-point lengths, optional/null and trusted-role precedence remain unchanged. Shared validDatabaseText/databaseTextSchema can be reused by future edit validation; database failures are not blanket-mapped to400.

Trang T28-02 transport regression: Windows Node24.16/current24 reproduced ECONNRESET specifically for the6MiB over-framing upload;5MiB+1 returned413. Immediate destruction of incomplete input at body overflow can reset the response while the peer is sending. Overflow now drops buffered body and discards at most one additional body-budget (MAX_BANNER_BYTES+65536), under the ORIGINAL15s total/5s inactivity clocks, retaining admission until completion/actual close. Complete finite oversized input returns413; bytes beyond this hard cleanup cap, stalled or disconnected input abort transport without a promised HTTP response. File/accepted-body/memory/decoder/Storage/RPC limits are not increased, no discarded bytes reach parser/upload/RPC, and no retry or reset suppression is used. Explicit byte-cap/time-cap/admission/cleanup tests and actual Windows HTTP CI cover this behavior.


### 6.7. Issue #3 review candidate (21/12/2026)

Use Node24.24.0 for this review. `node tools/strict-manifest.mjs` is a library, not an approval CLI: `validateManifest(text)` rejects duplicate keys and schema/ACL/H02 drift; `verifyExpectedManifest` compares an externally supplied immutable digest. v1 evidence remains unchanged. See [v2 schema contract](tools/STRICT_MANIFEST_V2.md).

`node tools/test-operation-gates.mjs --plan` lists E4–E7 operation-specific records. This offline checker binds source, manifest, artifact and window; its result means only matching external records, not proven authority or authorization invented by the program. Protected approval inputs live below `$HOME/.config/wms-test` with owner-only directories/files. The H02 operator adapter defaults offline and supports only separately approved rollback rehearsal; see [operator handoff](../database/drafts/issue3/OPERATOR_HANDOFF.md#issue3-completion-candidate). No application runtime maintenance fallback is added.

### 6.9. Issue #3 delegated single-owner governance

`node tools/governance-transition.mjs --propose <SOURCE> <PROTECTED_OUTPUT>` writes only an inactive transition plan. `--activate` accepts two externally supplied, protected delegation records: `DatBui1826` as Private Reviewer and `chaengnchang` as Foundation Owner. It never creates or signs either delegation. Once active, `test-operation-gates.mjs` and `hosted-phase-executor.mjs` accept only the explicit `wms-single-owner-authorization/v1` format for the delegated scope; legacy v1 records and historical evidence continue through the legacy validator.

The transition is source-bound to the exact clean checkout, project `mvvrejbrsiqihxkgwmtd`, and Issue #3. It does not authorize production, another project, E4 replay, database reset, or protected historical evidence changes. `e4-recovery.mjs --verify-after` validates a fresh read-only E4-after record and emits an E5 predecessor marked verify-after-only. Add `--governance-transition <ACTIVE_TRANSITION>` to the E5/E6/E7 executor commands in the [consolidated runbook](../docs/issue3-e4-recovery-runbook.md). All source, manifest, artifact/SQL, target, TLS, window, catalog, predecessor, transaction, recovery and atomic evidence gates remain mandatory.

`node tools/local-foundation.mjs --issue3 --managed-candidate --inventory-candidate` exercises accepted clean/historical drafts and NEW-only managed010→040 candidate, using disposable pinned PG17 and synthetic Auth/Storage only. `node tools/local-h04-b.mjs` exercises restricted creator/credential mechanics separately. These are local proofs; actual Supabase Auth signup/AS33, Storage, pooler cancellation, G2 and #3 G3 remain NOT_RUN until exact external gates pass. Runtime preflight names the canonical `wms_provision_owner` (the old inventory-only alias was corrected).

### 6.8. Completion review R2 delta

Shape-only manifests cannot reach the default materializer or H02 adapter.
`manifest-evidence.mjs` separately verifies immutable raw/canonical receipts,
source/target/scope and coverage, exact catalog context, private-review reference
and extractor/support bytes. It returns eligibility for review, never approval.
Synthetic records are accepted only by explicit local test seams and are rejected
by the default reviewed path. See `tools/STRICT_MANIFEST_V2.md` for the contract.

`local-unified-candidate.mjs` runs the same evidence-bound010→040 artifacts on
clean/historical restricted-actor fixtures. `local-h02-rehearsal.mjs` owns its PG17
container and exercises real snapshotSql plus adapter, metadata drift and rollback.
Both accept no external target. CI includes them; actual new-HEAD Windows/Hosted
checks still require separately authorized execution. Existing app/API/flags stay
unchanged.
