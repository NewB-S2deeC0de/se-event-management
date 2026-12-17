# WMS documentation consolidation — review report

Ngày đối chiếu: 17/12/2026. Đây là artifact review tạm thời, không phải specification authoritative.

## Phạm vi và nguồn

Đã đọc baseline v1.1, phản hồi reviewer và task local; đối chiếu main `4c5c4e6a9cbe64167487e2e292db57bb01fefe4a`, API Contract, schema.sql, ba migrations hiện hữu, backend core và frontend hooks/types. GitHub Issues #1–#15 và PR #21 được đọc qua connector. #1/#2/#4/#6 closed; #3/#5/#7–#15 open. PR #21 open, head theo snapshot review `475f9502c9fec353acbf2fa6af29b0c739a538e5`; frontend review không chứng minh public RPC đã xong. Không thay đổi Issue/assignee/comment.

Yêu cầu trực tiếp trong chat cho phép feature branch, commit docs, tạo PR vào main và merge, thay thế giới hạn GitHub write trong task input. Ba file input local được giữ nguyên, không commit baseline/review/task để tránh duy trì specification trùng lặp. Không tạo `docs/ARCHITECTURE_BASELINE.md`; không commit file env.

## Changed files và canonical ownership

| File | Sections / nội dung |
|---|---|
| [README](README.md) | Điều hướng nguồn chuẩn và trạng thái Approved/Proposed/Verified |
| [Thiết kế](docs/TAI_LIEU_THIET_KE.md) | §3.4 thay định nghĩa lặp bằng references; §4 phân biệt grants cũ/đích; §5 architecture/auth/actor/modules; §6 DB Foundation/ACL/provisioning; §7 transaction/read snapshot; §8 FE lifecycle/Storage/CORS |
| [Backend README](backend/README.md#wms-interfaces) | Proposed module tree/types/route manifest, RPC inventory, helper contracts, SQLSTATE registry; sửa mô tả runtime read thành EXECUTE-only |
| [API Contract](docs/API_CONTRACT.md) | Chỉ thêm navigation §11; §1–§10 và toàn bộ HTTP/business/AS scenarios giữ nguyên |
| [Proposal](docs/PROPOSAL.md#wms-delivery) | Dependency DAG, work packages, IC-01–IC-11; phân công mới vẫn Proposed |
| [Kiểm thử](docs/TAI_LIEU_KIEM_THU.md#wms-verification) | R-D02/12, PoCs, INV-01–10, G0–G8, evidence/status; sửa mô tả SQL Editor/public bucket và snapshot #1 |
| Report này | Traceability và kết quả review; có thể xóa sau review |

## Traceability — 59 Decision IDs

Mỗi ID có đúng một hàng quyết định authoritative; các implementation details có thể được cross-reference từ đó. Approved không đồng nghĩa Implemented hoặc Verified.

| ID | Quyết định được giữ | Canonical owner |
|---|---|---|
| A1-D01 | Supabase Auth là Identity Provider duy nhất. | [docs/TAI_LIEU_THIET_KE.md#architecture-decisions](docs/TAI_LIEU_THIET_KE.md#architecture-decisions) |
| A1-D02 | Backend xác minh access token cho các request cần authentication. | [docs/TAI_LIEU_THIET_KE.md#architecture-decisions](docs/TAI_LIEU_THIET_KE.md#architecture-decisions) |
| A1-D03 | Application role lấy từ public.users, không lấy từ metadata do client tự sửa. | [docs/TAI_LIEU_THIET_KE.md#architecture-decisions](docs/TAI_LIEU_THIET_KE.md#architecture-decisions) |
| A1-D04 | Frontend role guard chỉ phục vụ UI/UX, không phải security boundary. | [docs/TAI_LIEU_THIET_KE.md#architecture-decisions](docs/TAI_LIEU_THIET_KE.md#architecture-decisions) |
| A1-D05 | Backend chịu trách nhiệm authentication, role guard và ownership guard theo HTTP precedence. | [docs/TAI_LIEU_THIET_KE.md#architecture-decisions](docs/TAI_LIEU_THIET_KE.md#architecture-decisions) |
| A1-D06 | Database kiểm tra lại quyền trong business mutation RPC. | [docs/TAI_LIEU_THIET_KE.md#architecture-decisions](docs/TAI_LIEU_THIET_KE.md#architecture-decisions) |
| A2-D01 | Backend đọc dữ liệu nghiệp vụ thông qua Read RPC; không cấp direct SELECT trên bảng nghiệp vụ cho wms_app_runtime. | [docs/TAI_LIEU_THIET_KE.md#database-foundation](docs/TAI_LIEU_THIET_KE.md#database-foundation) |
| A2-D02 | Public Read RPC không cần actor ID; protected Read RPC nhận verified actor ID và kiểm tra lại quyền. | [docs/TAI_LIEU_THIET_KE.md#database-foundation](docs/TAI_LIEU_THIET_KE.md#database-foundation) |
| A2-D03 | Sử dụng schema wms cho business routines; giữ các bảng hiện tại trong public. | [docs/TAI_LIEU_THIET_KE.md#database-foundation](docs/TAI_LIEU_THIET_KE.md#database-foundation) |
| A2-D04 | Views và SQL helpers được dùng nội bộ để chia sẻ projection, counts và các query logic. | [docs/TAI_LIEU_THIET_KE.md#database-foundation](docs/TAI_LIEU_THIET_KE.md#database-foundation) |
| A2-D05 | Read routines chỉ trả dữ liệu đúng phạm vi actor và field projection; GET không có business side effect. | [docs/TAI_LIEU_THIET_KE.md#database-foundation](docs/TAI_LIEU_THIET_KE.md#database-foundation) |
| A2-D06 | Các thành phần trong cùng một read response phải phản ánh cùng một snapshot. | [docs/TAI_LIEU_THIET_KE.md#database-foundation](docs/TAI_LIEU_THIET_KE.md#database-foundation) |
| A2-D07 | Email trong roster/export lấy từ nguồn Supabase Auth tin cậy; kiểm chứng cơ chế đọc giới hạn trước khi triển khai. | [docs/TAI_LIEU_THIET_KE.md#database-foundation](docs/TAI_LIEU_THIET_KE.md#database-foundation) |
| A3-D01 | Sử dụng wms_app_runtime làm database login của Express. | [docs/TAI_LIEU_THIET_KE.md#architecture-decisions](docs/TAI_LIEU_THIET_KE.md#architecture-decisions) |
| A3-D02 | Backend xây dựng VerifiedIdentity và ActorContext theo request. | [docs/TAI_LIEU_THIET_KE.md#architecture-decisions](docs/TAI_LIEU_THIET_KE.md#architecture-decisions) |
| A3-D03 | Truyền verified actor ID rõ ràng bằng parameterized SQL/RPC. | [docs/TAI_LIEU_THIET_KE.md#architecture-decisions](docs/TAI_LIEU_THIET_KE.md#architecture-decisions) |
| A3-D04 | Database routine tra lại application role và ownership từ nguồn tin cậy. | [docs/TAI_LIEU_THIET_KE.md#architecture-decisions](docs/TAI_LIEU_THIET_KE.md#architecture-decisions) |
| A3-D05 | Không lưu identity người dùng trong session context dùng chung của PostgreSQL pool. | [docs/TAI_LIEU_THIET_KE.md#architecture-decisions](docs/TAI_LIEU_THIET_KE.md#architecture-decisions) |
| A3-D06 | Không fallback sang owner/admin/service-role để vượt quyền database nghiệp vụ. | [docs/TAI_LIEU_THIET_KE.md#architecture-decisions](docs/TAI_LIEU_THIET_KE.md#architecture-decisions) |
| A4-D01 | Mọi core business mutation sử dụng atomic PostgreSQL RPC; runtime không có direct DML. | [docs/TAI_LIEU_THIET_KE.md#database-foundation](docs/TAI_LIEU_THIET_KE.md#database-foundation) |
| A4-D02 | Tách wms_read_owner và wms_mutation_owner thành NOLOGIN roles có quyền tối thiểu, không BYPASSRLS và không sở hữu bảng nghiệp vụ. | [docs/TAI_LIEU_THIET_KE.md#database-foundation](docs/TAI_LIEU_THIET_KE.md#database-foundation) |
| A4-D03 | Sử dụng SECURITY DEFINER có kiểm soát; an toàn search_path, explicit grants, revoke PUBLIC EXECUTE và ngăn SET ROLE trái phép. | [docs/TAI_LIEU_THIET_KE.md#database-foundation](docs/TAI_LIEU_THIET_KE.md#database-foundation) |
| A4-D04 | RLS giới hạn quyền của database roles; business routines chịu trách nhiệm actor-level authorization theo explicit actor parameter. | [docs/TAI_LIEU_THIET_KE.md#database-foundation](docs/TAI_LIEU_THIET_KE.md#database-foundation) |
| A4-D05 | Các mutation trên workshop hiện hữu dùng chung lock protocol và decision_at theo API Contract. | [docs/TAI_LIEU_THIET_KE.md#database-foundation](docs/TAI_LIEU_THIET_KE.md#database-foundation) |
| A4-D06 | FIFO promotion và eligibility logic sử dụng internal helpers chung; không expose helper mutation cho runtime. | [docs/TAI_LIEU_THIET_KE.md#database-foundation](docs/TAI_LIEU_THIET_KE.md#database-foundation) |
| A4-D07 | Business failure cần rollback sử dụng database exception; backend dùng error mapping registry chung. | [docs/TAI_LIEU_THIET_KE.md#database-foundation](docs/TAI_LIEU_THIET_KE.md#database-foundation) |
| A4-D08 | Tái sử dụng triggers hiện có, không cập nhật queue/counter trùng lặp. | [docs/TAI_LIEU_THIET_KE.md#database-foundation](docs/TAI_LIEU_THIET_KE.md#database-foundation) |
| A4-D09 | Chỉ thu hồi grants chuyển tiếp khi cơ chế thay thế đã được kiểm thử positive/negative trên Supabase test. | [docs/TAI_LIEU_THIET_KE.md#database-foundation](docs/TAI_LIEU_THIET_KE.md#database-foundation) |
| A4-D10 | Storage upload và DB mutation tuân thủ quy trình compensation của API Contract. | [docs/TAI_LIEU_THIET_KE.md#database-foundation](docs/TAI_LIEU_THIET_KE.md#database-foundation) |
| A5-D01 | Sử dụng Modular Monolith kết hợp Layered Architecture, một Express backend và một PostgreSQL database. | [docs/TAI_LIEU_THIET_KE.md#architecture-decisions](docs/TAI_LIEU_THIET_KE.md#architecture-decisions) |
| A5-D02 | Tổ chức module theo nghiệp vụ; phân biệt trách nhiệm Router, Middleware, Controller, Service, Repository và Database RPC. | [docs/TAI_LIEU_THIET_KE.md#architecture-decisions](docs/TAI_LIEU_THIET_KE.md#architecture-decisions) |
| A5-D03 | Dùng chung ActorContext, VerifiedIdentity, API response types, ID validators và pagination validators. | [docs/TAI_LIEU_THIET_KE.md#architecture-decisions](docs/TAI_LIEU_THIET_KE.md#architecture-decisions) |
| A5-D04 | Dùng chung database error mapping registry; không để từng module tự định nghĩa error contract. | [docs/TAI_LIEU_THIET_KE.md#architecture-decisions](docs/TAI_LIEU_THIET_KE.md#architecture-decisions) |
| A5-D05 | Dependency injection bằng factory functions; một database pool dùng chung mỗi tiến trình, quản lý vòng đời tại composition root. | [docs/TAI_LIEU_THIET_KE.md#architecture-decisions](docs/TAI_LIEU_THIET_KE.md#architecture-decisions) |
| A5-D06 | Kế thừa prepareApiRequest và API router của #6; kiểm thử đầy đủ middleware coverage và HTTP error precedence. | [docs/TAI_LIEU_THIET_KE.md#architecture-decisions](docs/TAI_LIEU_THIET_KE.md#architecture-decisions) |
| A5-D07 | Repository là tầng gọi business SQL/RPC; controller và frontend không truy cập trực tiếp database nghiệp vụ. | [docs/TAI_LIEU_THIET_KE.md#architecture-decisions](docs/TAI_LIEU_THIET_KE.md#architecture-decisions) |
| A5-D08 | Phân chia source ownership theo module và thống nhất shared interfaces trước khi triển khai song song. | [docs/TAI_LIEU_THIET_KE.md#architecture-decisions](docs/TAI_LIEU_THIET_KE.md#architecture-decisions) |
| A5-D09 | Tích hợp sớm Database Foundation migration, chuẩn hóa schema, roles, grants và interface của shared SQL helpers. | [docs/TAI_LIEU_THIET_KE.md#architecture-decisions](docs/TAI_LIEU_THIET_KE.md#architecture-decisions) |
| A6-D01 | Duy trì database invariants bằng constraints, triggers, atomic RPC và giao thức khóa chung. | [docs/TAI_LIEU_THIET_KE.md#consistency-protocol](docs/TAI_LIEU_THIET_KE.md#consistency-protocol) |
| A6-D02 | Phân biệt admission gate và promotion gate; FIFO dựa trên joined_at ASC, id ASC và eligibility. | [docs/TAI_LIEU_THIET_KE.md#consistency-protocol](docs/TAI_LIEU_THIET_KE.md#consistency-protocol) |
| A6-D03 | Dùng decision_at từ DB sau workshop lock; rollback nếu clock regression làm vi phạm timestamp invariants. | [docs/TAI_LIEU_THIET_KE.md#consistency-protocol](docs/TAI_LIEU_THIET_KE.md#consistency-protocol) |
| A6-D04 | Read response sử dụng cùng snapshot và mốc thời gian đọc; ưu tiên một SQL statement thống nhất. | [docs/TAI_LIEU_THIET_KE.md#consistency-protocol](docs/TAI_LIEU_THIET_KE.md#consistency-protocol) |
| A6-D05 | Queue rank tính trên toàn active queue trước filter và pagination; chia sẻ projection và logic tính toán. | [docs/TAI_LIEU_THIET_KE.md#consistency-protocol](docs/TAI_LIEU_THIET_KE.md#consistency-protocol) |
| A6-D06 | Kiểm tra lại eligibility trong transaction, thống nhất giao thức khóa khi đọc và cập nhật profile đồng thời. | [docs/TAI_LIEU_THIET_KE.md#consistency-protocol](docs/TAI_LIEU_THIET_KE.md#consistency-protocol) |
| A6-D07 | Idempotency key gắn với một registration intent; retry giữ nguyên key/payload và không tạo thêm mutation trái contract. | [docs/TAI_LIEU_THIET_KE.md#consistency-protocol](docs/TAI_LIEU_THIET_KE.md#consistency-protocol) |
| A6-D08 | Polling 5 giây khi tab hiển thị, mục tiêu cập nhật 10 giây; refetch sau mutation, chống stale response và cache leakage; không thêm realtime transport v1. | [docs/TAI_LIEU_THIET_KE.md#consistency-protocol](docs/TAI_LIEU_THIET_KE.md#consistency-protocol) |
| A6-D09 | Pessimistic Update cho registration/FIFO; UI dựa vào kết quả server và nghiệm thu qua unit, HTTP, DB, E2E và concurrency tests. | [docs/TAI_LIEU_THIET_KE.md#consistency-protocol](docs/TAI_LIEU_THIET_KE.md#consistency-protocol) |
| R-D01 | Cập nhật trạng thái PR #20/#6/#21 và bổ sung PAYLOAD_TOO_LARGE vào frontend API types. | [docs/TAI_LIEU_THIET_KE.md#architecture-decisions](docs/TAI_LIEU_THIET_KE.md#architecture-decisions) |
| R-D02 | Thêm Issue #15 và G8 Production Readiness; production chỉ chạy verification an toàn. | [docs/TAI_LIEU_KIEM_THU.md#wms-verification](docs/TAI_LIEU_KIEM_THU.md#wms-verification) |
| R-D03 | Giữ plain React hooks + useVisibilityPolling + AbortController/generation guard; không thêm thư viện server state trong v1. | [docs/TAI_LIEU_THIET_KE.md#frontend-storage](docs/TAI_LIEU_THIET_KE.md#frontend-storage) |
| R-D04 | Triển khai trusted Auth profile provisioning trigger, rollback AS-33 và trusted backfill. | [docs/TAI_LIEU_THIET_KE.md#database-foundation](docs/TAI_LIEU_THIET_KE.md#database-foundation) |
| R-D05 | Ưu tiên Auth provisioning owner riêng, NOLOGIN và quyền tối thiểu, nếu PoC khả thi. | [docs/TAI_LIEU_THIET_KE.md#database-foundation](docs/TAI_LIEU_THIET_KE.md#database-foundation) |
| R-D06 | DB lưu banner_path; backend dùng shared getPublicUrl resolver; public-read banner bucket sau khi xác nhận cấu hình. | [docs/TAI_LIEU_THIET_KE.md#frontend-storage](docs/TAI_LIEU_THIET_KE.md#frontend-storage) |
| R-D07 | Giữ db.query() hiện tại; single-call RPC mặc định; read STABLE/snapshot-safe, mutation VOLATILE; chưa thêm withClient. | [docs/TAI_LIEU_THIET_KE.md#architecture-decisions](docs/TAI_LIEU_THIET_KE.md#architecture-decisions) |
| R-D08 | Giới hạn column-level INSERT/UPDATE grants, không cấp quyền sửa confirmed_count cho mutation owner. | [docs/TAI_LIEU_THIET_KE.md#database-foundation](docs/TAI_LIEU_THIET_KE.md#database-foundation) |
| R-D09 | Ưu tiên FOR NO KEY UPDATE làm workshop lock mode sau khi kiểm chứng trigger/lock compatibility. | [docs/TAI_LIEU_THIET_KE.md#consistency-protocol](docs/TAI_LIEU_THIET_KE.md#consistency-protocol) |
| R-D10 | Ưu tiên JSONB cho business RPC, typed rows cho CSV; bigint ID phải là text trước JSON serialization. | [docs/TAI_LIEU_THIET_KE.md#consistency-protocol](docs/TAI_LIEU_THIET_KE.md#consistency-protocol) |
| R-D11 | Bổ sung CORS exposedHeaders: Content-Disposition và regression test trong #9/shared foundation. | [docs/TAI_LIEU_THIET_KE.md#frontend-storage](docs/TAI_LIEU_THIET_KE.md#frontend-storage) |
| R-D12 | Chạy sáu nhóm Supabase PoC sớm, lưu migration tái hiện được và cho phép phát triển song song theo dependency gates. | [docs/TAI_LIEU_KIEM_THU.md#wms-verification](docs/TAI_LIEU_KIEM_THU.md#wms-verification) |

## Proposed interfaces và điều kiện còn mở

- IC-01–IC-05: ActorContext email non-null/provider policy, RouteSpec/manifest coverage, exact RPC args/nullable JSONB/typed CSV schemas, outcome 200/201, SQLSTATE W1001–W1015 vẫn Proposed. Giữ `createApp(apiRouter, prepareApiRequest)` và `{query, close}`; không thêm withClient mặc định.
- IC-06: managed Supabase LOGIN transport/NOLOGIN ownership transfer, effective ACL/inheritance/default privileges/trigger RLS chưa Verified. Grants `service_role` trong schema là chuyển tiếp; không dùng làm fallback.
- IC-07/08: shared eligibility grammar và projection phải dùng một implementation; `FOR NO KEY UPDATE` là preference có điều kiện POC-06. Exact profile locks/order cần freeze và concurrency proof.
- IC-09: Auth UUID/email projection cho search/total/CSV phải chứng minh same snapshot; nếu bất khả thi phải review trusted synchronized alternative, không ngầm N+1 Admin calls.
- IC-10: public-read banner bucket và SDK URL availability cần POC-06; resolver phải `if (!path) return null` trước getter. Unknown commit phải reconcile trước cleanup. FE hooks/coalescing/logout/generation và CORS exposed header còn cần code/tests.
- IC-11: migration timestamps/order/file ownership cần team freeze; không sửa migrations đã áp, secrets provision riêng. `wms_auth_provision_owner` là preference có điều kiện POC-04, không được coi là đã tồn tại.

## Coverage IC, POC và gates

[Proposal checklist](docs/PROPOSAL.md#wms-delivery) giữ đủ IC-01–IC-11, producers/consumers và acceptance gate. IC-01/02/03: shared TS/route/validation; IC-04/05: RPC/error catalog; IC-06: permission/transport; IC-07/08: projection/eligibility/FIFO locks; IC-09: Auth email; IC-10: Storage/FE; IC-11: migrations/fixtures. Tất cả exact freezes còn cần cross-review, chưa đánh dấu complete.

| ID | Canonical evidence criteria | Status / dependency |
|---|---|---|
| POC-01 | Runtime role, transport/TLS, onConnect và exact bigint | NOT RUN; G2 |
| POC-02 | NOLOGIN owners/ownership transfer, no runtime SET ROLE | NOT RUN; G2 |
| POC-03 | RLS/ACL positive + negative, no direct tables/DDL/helper access | NOT RUN; G2 |
| POC-04 | Provisioning owner, signup/AS-33 rollback, trusted backfill | NOT RUN; G3/#3 |
| POC-05 | Minimal Auth email, scoped q/total same snapshot | NOT RUN; G4/#9 |
| POC-06 | Independent Storage and counter/trigger/lock/profile subchecks | NOT RUN; G2/G3/G4/G6 theo phần |
| G0 | 59 decisions, IC freeze hoặc explicit blockers, cross-review | Docs coverage checked; IC/team review pending |
| G1 | PR #20 merged/#6 closed; core tests/build evidence | Merge confirmed; reported 17 tests not independently rerun |
| G2 | Foundation migration, actual runtime role/owners and denied privileges | NOT RUN / pending Foundation |
| G3 | Auth/profile/create/list/detail/banner runtime, POC-04/06 | NOT RUN / G2 + relevant PoCs |
| G4 | Per-module permissions/snapshot/errors/rollback/CSV/CORS | NOT RUN / G3 + shared helper + relevant PoCs |
| G5 | Full FIFO E2E, two sessions and measured <=10s refresh | NOT RUN / #8–#11 |
| G6 | 20–50 competitors, consent/key races, lock cutoff/invariants | NOT RUN / #12 |
| G7 | Regression, parser/256KiB, Storage/CSV, stale/logout, clock if feasible | NOT RUN / #12 |
| G8 | Safe production inventory/smoke, deployment/secrets/rollback | NOT RUN / #13 + #14; no destructive probes |

Full criteria, INV-01–INV-10 và AS-26 rollback fixture được sở hữu tại [kiểm thử](docs/TAI_LIEU_KIEM_THU.md#wms-verification). AS-26–AS-33 và FR-F* giữ IDs; HTTP expected semantics ở API Contract §9. Không đánh lại số scenarios.

## Conflicts và implementation dependencies

Không phát hiện xung đột quyết định cần đổi HTTP/business semantics. Các khoảng cách implementation được giữ minh bạch:

1. Schema/migrations chưa chứa Foundation roles/RPC/provisioning; `service_role` grants không đáp ứng quyền đích. Chỉ retire sau replacement positive/negative tests. `server.ts` hiện tạo empty app; composition root/pool shutdown là nghĩa vụ triển khai tương lai.
2. `backend/src/app.ts` chưa expose Content-Disposition; `frontend/src/types/api.ts` chưa có PAYLOAD_TOO_LARGE. API Contract đã có 413/256 KiB nên không reopen #6.
3. `useVisibilityPolling` có timer/visibility nhưng không tự chứng minh coalescing/stale/account isolation. Mock list và PR #21 UI không chứng nhận actual RPC/snapshot.
4. Snapshot #7 không phụ thuộc full #11; Foundation/eligibility parser/IC freeze tách sớm. #11 full implementation sau #7; #8/#10 final DB integration đợi tested helper. #9 mở rộng cùng catalog signature, không tạo list route thứ hai. #15 đợi cả #13 và #14.
5. Baseline §10 đề nghị monolithic doc và §11 handoff plan-only đã được task consolidation thay thế. Không chuyển chúng thành quy định triển khai mới. Phản hồi reviewer đã được tích hợp, gồm null short-circuit, snapshot correction và conditional owners/locks/bucket.

Không kiểm tra live Supabase inventory/applied migration history trong task này; source inspection không xác nhận drift/runtime. Các tên migration/helper/owner/phân công mới chưa phải implementation hoặc thay đổi GitHub.

## Validation

- PASS: 59/59 IDs xuất hiện đúng một hàng authoritative, nội dung quyết định giữ nguyên so với input.
- PASS: IC-01–IC-11, POC-01–POC-06, G0–G8, INV-01–INV-10 có owner/evidence criteria; IDs AS/FR-F không mất.
- PASS: API Contract §1–§10 byte-for-byte unchanged; docs-only diff, không source/schema/migration/config/dependency changes.
- PASS: local Markdown file links trong phần mới resolve; không có references đến baseline/review local trong tài liệu chuẩn.
- PASS: `git diff --check`.
- NOT RUN: DB PoCs, application tests, HTTP/E2E/concurrency và production checks; task docs không chứng nhận runtime.

## Suggested PR

Title: `docs: consolidate approved WMS architecture into canonical documentation`

Description: Integrate 47 architecture decisions and 12 approved refinements into existing design, backend interfaces, delivery and verification documents. Replace redundant architecture summaries with references; preserve HTTP contracts and AS IDs. Add the temporary 59-ID traceability report. Exact interface freeze and runtime PoC/release evidence remain pending.

Validation: docs-only diff; 59-ID/IC/POC/gate coverage, unchanged API Contract §1–§10, local links and whitespace checks. No database or runtime tests executed.
