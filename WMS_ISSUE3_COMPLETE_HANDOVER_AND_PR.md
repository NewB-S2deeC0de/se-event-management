# WMS Issue #3 — Đóng gói toàn bộ công việc và bàn giao bằng Draft PR

**Chỉ thị thực thi cho Codex — bản tổng hợp bàn giao ngày 23/12/2026**

Repository: `NewB-S2deeC0de/se-event-management`  
Official candidate worktree gần nhất: `/home/anhnguyen/Code/se/issue3-candidate`  
Branch gần nhất: `candidate/issue3-reconstructed`  
Người bàn giao: Nguyễn Thế Anh (Issue #3 SQL owner/private reviewer, TEST operator)  
Foundation owner: Trang; Issue #3 reviewer: Đạt (xác minh lại vai trò và người tiếp nhận thực tế trong GitHub/team).

> **Đây là nhiệm vụ BÀN GIAO, không phải một vòng lập kế hoạch hoặc yêu cầu hoàn thành Issue #3 trước khi bàn giao.** Hãy đóng gói, commit, push và mở/cập nhật Draft PR ngay cả khi pipeline Hosted còn blocker. Không báo Issue #3 đã hoàn thành. Không thực hiện E4–E7 chỉ để làm đẹp báo cáo. Mục tiêu: thành viên tiếp nhận có đủ source, tài liệu, test, provenance, evidence inventory và quyền truy cập hợp lệ để tiếp tục chính xác checkpoint đang có, không phải làm lại công việc đã đạt.

## 0. Yêu cầu thực thi và chuẩn hoàn thành bàn giao

Thực hiện một lượt:

1. Xác minh workspace, toàn bộ Git state, branch, commit, worktree, source delta, WIP chưa commit, remote/PR/dependency hiện hành và các file thực tế đang có trên máy. Dùng trạng thái thực tế mới nhất thay cho các checkpoint tham chiếu trong tài liệu này; không tự suy luận rằng prompt trước đã được thực thi.
2. Bảo toàn toàn bộ thay đổi liên quan Issue #3, bao gồm source, SQL, migration drafts, tools, fixtures không nhạy cảm, test, lockfiles, docs, CI, runbook và các phần WIP. Commit có ý nghĩa; không làm mất thay đổi của người khác. Chỉ staging file đã kiểm tra, không dùng `git add -A` mù quáng.
3. Tạo tài liệu bàn giao trong repo theo §3; bổ sung tất cả quyết định, lịch sử, checkpoint, blocker và evidence links thật theo §§4–12. Không chỉ chép prompt này vào repo rồi coi là đã bàn giao. Điền các trường dựa trên Git, source, report và protected inventory thật.
4. Tạo hai lớp artifacts: gói source/shareable đã sanitize và danh mục chuyển giao protected evidence qua kênh riêng có quyền truy cập (§13). Không commit secret hoặc raw private data. Không đưa nguyên `.config/wms-test` lên GitHub.
5. Tạo Git checkpoint bền vững, standalone bundle, kiểm tra restore. Commit/push đúng branch, mở/cập nhật Draft PR thật, đăng PR body và comment có mục lục theo §14. Không tạo PR trùng hoặc force push. Không merge, không close Issue #3.
6. Kiểm chứng người tiếp nhận có thể xác định exact source, phục hồi code từ GitHub/bundle, hiểu các gates, tìm đúng evidence và biết bước tiếp theo. Nếu thiếu quyền chuyển giao private evidence hoặc push, báo đúng thao tác, owner và đường dẫn nội bộ cần người có quyền thực hiện. Vẫn hoàn tất mọi việc độc lập và xuất package bàn giao; không coi blocker Hosted là blocker tạo PR.

**Definition of Done (handover, khác Definition of Done của Issue #3):**

- [ ] PR có URL thật, source head SHA, base SHA, trạng thái Draft, dependency/ownership rõ ràng.
- [ ] Mọi source/WIP được bảo toàn, có commit hoặc snapshot hợp lệ và provenance, không còn công việc quan trọng chỉ ở `/tmp` hoặc session agent.
- [ ] Handover index, status/next steps, technical decisions, source/verification map, artifacts/evidence register và execution runbook đủ nội dung; link nội bộ không bị hỏng.
- [ ] Có standalone bundle restore được exact source anchor; SHA256SUMS đã xác minh; source từ remote hoặc bundle khớp anchor.
- [ ] Evidence cũ không bị biến thành evidence mới; trạng thái test và actual Hosted phân biệt rõ; danh mục missing/stale/expired/restricted đầy đủ.
- [ ] Có secure transfer inventory và người chịu trách nhiệm cho từng protected record; receiver biết yêu cầu access ở đâu (không cần biết secret từ PR).
- [ ] PR body và comments giúp receiver bắt đầu ngay tại current blocker, có checklist phần còn lại và hướng dẫn rollback/stop.
- [ ] Không có credentials, tokens, PII, private provider definitions hoặc hồ sơ authorization nhạy cảm trong Git history, PR, comments, public artifacts.
- [ ] Không giả mạo review, receipt, pass hoặc merge eligibility. Mọi thiếu sót chưa thể xử lý phải xuất hiện trong Handover Gaps, không được im lặng bỏ qua.

## 1. Kiểm tra trạng thái thật và bảo toàn source

### 1.1. Xác định nguồn chính xác

- Kiểm tra `git rev-parse --show-toplevel`, `git rev-parse HEAD`, `git status --short --branch`, `git worktree list --porcelain`, `git branch -avv`, `git log --graph --oneline --decorate --all`, `git diff`, `git diff --cached`, `git ls-files --others --exclude-standard`. Kiểm tra ignored artifacts có giá trị nhưng không staging chúng; dùng đường dẫn log được sanitize, không in env/remote URL chứa token.
- Official candidate là worktree liên kết repository gốc `~/Code/se/se-event-management`. `~/Code/se/issue3-recovery` chỉ là bản sao lưu; các `issue3-r2`, `issue3-r3` và `/tmp/issue3-r7` là historical, không tự quay về các HEAD này. Xác định tất cả worktree chứa WIP liên quan, nếu có thì import/commit bằng cách giữ provenance và không ghi đè công việc khác.
- HEAD xác nhận gần nhất từ báo cáo Codex: `1a1cb99474c24533fd4824b3598298d24533bce7`. Nếu provenance fix của prompt sau đã được thực hiện, ghi HEAD mới, diff và test mới. Nếu chưa, ghi `NOT IMPLEMENTED`/`WIP` đúng thực tế. Không tự nhận HEAD `1a1cb994` là HEAD hiện tại nếu không kiểm tra.
- Dùng `git log`, `git diff --stat`, `git diff --name-status`, file-level trace để lập danh sách toàn bộ delta từ base `1452ae323fbac327b1f7e98a98b1c6061bacce9a` và từ base PR thật. Base này là recovery baseline, không nhất thiết là PR base. Kiểm tra ancestry/diff trước khi chọn target.
- Không destructive reset, `git clean -fdx`, xóa branch, xóa worktree, force push, sửa remote hoặc xóa Supabase TEST. Không checkout đè uncommitted changes của người khác. Nếu gặp conflict, giữ nguyên source và mở branch bàn giao riêng.
- Preserve dirty source WIP: phân loại từng file; commit code/test hợp lệ riêng, ghi rõ trạng thái WIP/untested. Đối với file nhạy cảm lưu riêng theo §13. Nếu user changes khác issue, không đưa chúng vào PR; ghi gap/snapshot riêng có phép. Không bỏ qua untracked test/SQL/runbook có giá trị chỉ vì chưa nằm trong Git.

### 1.2. Hai checkpoint phải phân biệt

- **Execution source anchor**: exact committed source mà collector/manifest/authorization sẽ bind. Đây là SHA receiver cần checkout để thực thi. Ghi commit/tree SHA, clean status, source hashes, bundle checksum, lịch sử và trạng thái authorization.
- **Handover PR head**: source + documentation được bàn giao trên remote. Nếu có commit chỉ thêm docs sau khi đã đóng băng execution source, HEAD PR sẽ khác execution anchor. Không coi hai SHA tương đương cho release authorization.

Ưu tiên hoàn thiện tài liệu bàn giao trước khi chốt candidate mới nếu hiện không có scope/release còn hiệu lực; sau đó tạo checkpoint sạch và tính lại bindings. Không nhét generated evidence/receipt làm source thay đổi vô hạn. Nếu một execution anchor đang có scope hợp lệ cần giữ nguyên, bảo toàn nó bằng ref/bundle; có thể đặt docs ở branch bàn giao riêng (stacked trên anchor, hoặc PR head có commit docs riêng). Chỉ rõ receiver phải dùng anchor hay HEAD mới với scope mới. Không sửa guard để cho phép docs-only HEAD mismatch. Mọi source-bound approval phải khớp đúng revision thực thi, kể cả thay đổi chỉ là tài liệu.

## 2. Trạng thái tham chiếu để khởi tạo handover — không phải kết quả verification mới

Các thông tin sau tổng hợp từ báo cáo ngày 22–23/12 và các gói/plan trước. Codex phải đối chiếu bằng source, log, artifact thật và điền trạng thái cuối; ghi timestamp UTC, source SHA, origin, kết quả, confidence. Dùng trạng thái: `VERIFIED_LOCAL`, `REPORTED_LOCAL_PASS`, `OBSERVED_HOSTED_READ_ONLY`, `QUALIFIED_HOSTED_FIXTURE`, `PASS_HOSTED`, `PROJECTED`, `BLOCKED_SCOPE`, `BLOCKED_AUTHORITY`, `FAIL`, `NOT_RUN`, `EXPIRED`, `SUPERSEDED`, `MISSING`, `OUT_OF_SCOPE`. Không dùng chữ PASS chung chung.

| Mảng | Trạng thái tham chiếu gần nhất | Việc receiver cần biết |
|---|---|---|
| Application Issue #3 và A1–A5 | Local implementation có sẵn từ `1452ae3`; đã nhiều vòng review | Không thiết kế/lập trình lại application nếu không có regression thực tế |
| Recovery & reconstruction | Đã phục hồi base và tái dựng D1–D6 trên branch chính thức | Kiểm tra exact source hiện có, không tìm lại commit mất |
| F02–F04 | Codex báo đã sửa; D3 exact residual acceptance, grantor tách, phase-aware, exact set | Review actual code/test và ghi trạng thái theo HEAD |
| F01 | OPEN: chưa sinh được generated candidate từ manifest mới hợp lệ | Không copy receipt/SQL cũ như output mới |
| F05 | OPEN: final source, fresh evidence, exact-HEAD full regression/CI/artifacts chưa bind hoàn chỉnh | Test count từ HEAD trước chỉ là historical baseline |
| Network/Auth login | Đã báo PASS sau đổi mạng và `updateUser` cho hai TEST fixtures | Fresh preflight, không tạo lại fixtures vô cớ |
| E1.2–E1.4 | Historical capture baseline `73e4877369db0295012d39854cb92f23e8227fce` | Preserve original provenance/hash/target; không sửa theo HEAD mới |
| E1.5–E1.7.4/authority | Historical metadata, bounded review và actual read-only capture đã báo đạt | Scope cũ hết hạn; current fresh capture chưa thành công |
| H04-B Hosted qualification | Báo PASS rollback-only, actual grantor/SET/ownership | Không phải proof actual E6 installation/postcleanup |
| Auth compensation | Báo PASS trên đúng `auth.users`: exact closure, committed compensation, restore, cleanup | Verify protected evidence, không coi local custom schema là đủ |
| E2 | Draft/review-only; fresh scope capture bị chặn | Chưa release-eligible cho candidate hiện tại |
| E3 / source verification | Historical 168/168, 169/169; frontend 52/52; targeted 22/22, source-pinning 7/7; Docker/H02/H04-B PASS reported | Liệt kê chính xác HEAD của từng log; full required checks cho final HEAD còn phải xác minh |
| E4–E7 | Theo báo cáo chưa thực thi deployment mutations/actual POCs | Không đánh dấu PASS, không tự rollback việc chưa làm; xác minh target thực tế read-only |
| G2/G3 | Local portions có test, Hosted acceptance chưa đạt | Map AC/POC và chạy actual sau gates |
| Release authorization | Old source/digest approvals tồn tại nhưng không dùng cho HEAD mới | Owner/private reviewer xác nhận exact final artifact sau materialization |
| Auth settings | Confirm email từng được tạm tắt trên TEST; restoration chưa được xác nhận | Ghi trạng thái ban đầu/thực tế, người được phép khôi phục |
| PR integration/merge | Chưa nghiệm thu hoàn tất; #31/#28/#26 là lịch sử tham chiếu | Kiểm tra remote thực tế, giữ Draft, không merge/close |

## 3. Cấu trúc tài liệu và package trong repository

Tạo thư mục `docs/handover/issue3/` (hoặc vị trí phù hợp convention thực tế; chỉ một index chuẩn, không tạo bản sao các canonical docs). Đề xuất:

```text
docs/handover/issue3/
  README.md                    # Điểm vào duy nhất, 5 phút nắm trạng thái và tiếp tục
  STATUS_AND_NEXT_STEPS.md      # Exact HEAD(s), current blocker, resume procedure, AC matrix
  DECISIONS_AND_SCOPE.md        # A1–A5, R, H01–H05, business/API/SQL invariants
  IMPLEMENTATION_MAP.md         # File/module/PR ownership, delta, test mapping
  EXECUTION_RUNBOOK.md         # Operator bootstrap, provenance, E1–E7, rollback, POCs
  EVIDENCE_REGISTER.md         # Shareable/sanitized index; quyền truy cập private theo owner
  VERIFICATION_AND_HISTORY.md  # Test evidence, finding ledger, chronology, restore
  HANDOVER_GAPS.md              # Tất cả missing/expired/restricted/WIP và owner/hành động
```

Nếu đã có `docs/issue3-final-execution.md`, `docs/issue3-reconstructed-release-review.md` và các runbook cũ, link đúng file đang tồn tại; chỉ cập nhật hoặc tạo tài liệu bổ sung phần khác biệt. Canonical `docs/API_CONTRACT.md`, `docs/TAI_LIEU_THIET_KE.md`, `docs/TAI_LIEU_KIEM_THU.md`, `docs/PROPOSAL.md`, `docs/PHAN_TICH_YEU_CAU.md`, `backend/README.md` và Issue #3 acceptance criteria vẫn là nguồn chính cho contract. Tài liệu bàn giao giải thích trạng thái thực thi, không thay đổi contract hoặc đánh dấu issue đã hoàn thành. Dùng `git ls-files` để xác minh tên/path; không dẫn link không tồn tại.

**README bắt buộc có:** mục đích hệ thống (quản lý workshop, sinh viên/ban tổ chức), phạm vi Issue #3, exact source anchor + PR head, status một câu, current blocker chính xác, link đến tài liệu theo thứ tự đọc, ai đang giữ access/evidence, bước đầu tiên và các bước sau, phân biệt local vs Hosted, cảnh báo không chạy draft SQL/production. Người mới đọc README không phải mở hàng chục prompt cũ.

**Mỗi tài liệu ghi:** as-of UTC, source anchor/HEAD liên quan, status/provenance, owner hoặc `TBD`, links đến source/test/issue/PR thật. Mọi thông tin nhạy cảm chuyển qua protected register riêng, không in vào bản repo. Các SHA/digests được phép công bố mới đưa vào bản shareable; target endpoint/project ref nếu policy không cho phép thì dùng alias TEST và link yêu cầu access riêng.

## 4. Quyết định nghiệp vụ và kiến trúc phải bảo toàn

### 4.1. Scope nghiệp vụ và contracts

- Issue #3 là Auth và organizer create workshop/banner, Foundation/runtime/security prerequisites liên quan. Đọc exact AC trên GitHub/canonical docs để lập matrix; không tự mở rộng sang tất cả issues.
- Actor: Student, Organizer; Auth/Backend/DB/Storage boundaries. Supabase Auth là sole IdP. Backend xác minh access token và role từ `public.users`, không tin user metadata. Student signup cố định student; organizer qua trusted operator procedure. Missing profile -> 403; UI role guard chỉ UX.
- Bốn frozen RPC: `get_my_profile(uuid)`, `assert_workshop_owner(uuid,bigint)`, `create_workshop(uuid,jsonb)`, `set_workshop_banner(uuid,bigint,text)`. Preserve types, bigint text, ownership/role recheck, HTTP precedence, errors, validation, timestamp/status/counts, `PAYLOAD_TOO_LARGE`, error mapping. Copy exact contract from repo, không tự viết lại nếu khác.
- Banners: DB lưu `banner_path`, server resolve public URL qua shared helper; public-read bucket sau khi xác nhận, server-only writes; confirmed rollback mới cleanup object không referenced, unknown outcome phải giữ và reconcile. Không xóa referenced object. Kiểm tra file 5 MiB và các lỗi invalid/mismatch, quyền, cancellation/timeout và concurrency theo canonical AC.
- Feature flags `WMS_ISSUE3_ENABLED`, `VITE_WMS_ISSUE3_ENABLED` mặc định off; chỉ enable bounded TEST fixture hợp lệ, không production.
- Out of scope: #5/#7 catalog/detail hoàn chỉnh, #8 edit/cancel, #9 roster/export và POC05, #10–13 registration/FIFO, #14 responsive, #15 production readiness/G8. Ghi integration contracts/dependencies nhưng không claim triển khai các issue này.

### 4.2. A1–A5 và implementation refinements (đã thống nhất trước)

| Nhóm | Invariant cần giữ |
|---|---|
| A1 — Auth | Sole Supabase IdP; backend token verification; application role từ trusted public.users; UI guard không là security boundary; backend auth/role/ownership precedence; DB rechecks mutation |
| A2 — Read | Read RPC, runtime không direct SELECT; public RPC không actor ID, protected RPC nhận verified actor ID; schema `wms`, tables `public`; shared internal query helpers; GET không side effect, snapshot consistency; email từ trusted Auth nếu roster/export scope |
| A3 — DB identity | `wms_app_runtime` Express DB login; VerifiedIdentity/ActorContext theo request; parameterized actor ID; role/ownership recheck; không dùng session actor trong pool; không fallback owner/service_role |
| A4 — Mutation | Core mutation atomic RPC, runtime không direct DML; separate NOLOGIN read/mutation owners, minimal grants, no BYPASSRLS; provision owner riêng nếu qualified |
| A5 — Architecture | Modular monolith/layered Express; Router/Middleware/Controller/Service/Repository/DB RPC; shared types/validators/error registry; DI factory + one pool/composition root; inherit prepareApiRequest/API router; domain module ownership; early Foundation roles/schema/grants |

R-D01–R-D09 tham chiếu: cập nhật #20/#6/#21 và PAYLOAD_TOO_LARGE; #15/G8 production safe verification only; React hooks + visibility polling + AbortController/generation guard không server state lib v1; trusted provisioning + AS-33/backfill; separate NOLOGIN provisioning owner; banner_path + backend public URL; `db.query()` single-call, STABLE snapshot-safe reads/VOLATILE mutations, không `withClient` mặc định; column-level grants, không UPDATE `confirmed_count` cho mutation owner; lock `FOR NO KEY UPDATE` chỉ nếu đã verified trigger/concurrency, giữ conservative protocol khi chưa chứng minh. Đối chiếu actual canonical docs và ghi mọi refinement sau đó, không tự mở lại quyết định.

### 4.3. Hosted H01–H05, các ngoại lệ bảo mật và lifecycle

**H01 — Auth/Realtime:** preserve exact four Auth helper exceptions `auth.email()`, `auth.jwt()`, `auth.role()`, `auth.uid()` theo identity/signature/owner/grantor/ACL/config/body/schema/dependency bindings. Không whitelist toàn schema, không cấp thêm Auth/Realtime access cho WMS. Auth helpers không xác thực chữ ký JWT thay backend. Với `realtime.apply_rls(wal jsonb, max_record_bytes integer)`, đúng bốn residual của `wms_read_owner`, `wms_mutation_owner`, `wms_provision_owner`, `wms_app_runtime`: raw EXECUTE giữ nguyên do provider PUBLIC ACL; conditional acceptance chỉ nếu exact identity/owner/definition/ACL/dependencies khớp, effective namespace USAGE/CREATE false, no grant option, no unauthorized membership, no reachable stored/wrapper path theo bounded review. Không claim chứng minh mọi dynamic/cached path. Không broad revoke provider ACL hoặc bỏ residual rows. Missing/extra/substitution/drift phải fail closed. Document exact residual decision và evidence pointer, không public raw function body.

**H02 — ensure_rls:** `public.rls_auto_enable()` do postgres sở hữu, event trigger `ensure_rls` trên `ddl_command_end` (CREATE TABLE/CREATE TABLE AS/SELECT INTO); exact remove một PUBLIC EXECUTE tuple (`grantor=postgres`, grantable false) nếu before-state khớp approved policy. Bảo toàn explicit ACL postgres/anon/authenticated/service_role, function/event/owner/dependencies, provider invariants; explicit ENABLE RLS và verify trước commit, không dựa vào fail-open trigger. H02 rehearsal rollback-only không phải committed E4. Cần actual exact before/after + compensation + commit receipt. Không broad REVOKE.

**H03 — Auth provisioning:** new-only trusted student trigger, `wms_provision_owner` NOLOGIN minimal grants, empty search_path, no overwrite, no direct Auth schema access cho WMS. Historical backfill count-only dry run rồi scoped trusted insert-select; check coverage/concurrency/no overwrite/idempotency, retire persistent bridge `wms.backfill_profiles(boolean)` nếu có theo reviewed dependency/RESTRICT. AS-33 signup transaction rollback khác committed uninstall. Actual `auth.users` owner `supabase_auth_admin`; `postgres` TRIGGER reported true nhưng không owner membership. Primary exact DROP TRIGGER RESTRICT chỉ nếu có supported owner channel; fallback đã thống nhất chỉ với custom function/trigger exact allowlisted dependency closure, confirmed function ownership, approved scoped compensation (DROP custom function CASCADE chỉ đúng closure được review), restore và cleanup. Không drop provider objects, đổi provider ownership, broad CASCADE hoặc reserved-role credentials. Hosted compensation trên đúng `auth.users` đã báo PASS; trỏ protected evidence và giới hạn của qualification, kiểm tra fresh inventory không leftover trước E6.

**H04-B — Maintenance boundary:** chosen B, A/zero-retained membership không mặc định áp dụng Hosted. `wms_app_runtime` LOGIN; `wms_read_owner`, `wms_mutation_owner`, `wms_provision_owner` NOLOGIN; verify exact attributes/no BYPASSRLS/minimal grants. Persistent maintenance roles `wms_test_owner` NOLOGIN và `wms_test_deployer` LOGIN,NOCREATEROLE. Hosted exact six creator ADMIN-only memberships cho member `postgres`, grantor `supabase_admin`, ADMIN=true, SET=false, INHERIT=false; role set gồm bốn WMS roles + hai maintenance roles. ADMIN là quyền quản trị/khả năng khôi phục thật, không phải zero authority. Local four-edge fixture mode riêng; Hosted mode explicit `maintenanceBoundary:true`, không được fallback local bằng việc thiếu flag. Temporary SET delegation do `postgres` cấp; exact role/member/grantor/options theo actual qualification, không đoán tuple thiếu. E6 bootstrap chỉ allow đúng temporary edge set; postcleanup yêu cầu toàn bộ temporary SET/INHERIT/CREATE rights removed theo reviewed plan; runtime không membership vào maintenance roles. Bảo toàn provider membership. Phân biệt PROJECTED và OBSERVED; qualification không phải actual E6. R0 authority; R1 create roles/capture creator edges; R2 initial credential; R3 exact retained B edges; R4 temporary delegation/ownership transfer; R5 cleanup; R6 surviving maintenance authority/credential/session recovery. Password rotation khác existing-session revocation; verify old secret denied trên connection mới, existing sessions drain/terminate được phép, reconnect; không postgres/service-role runtime fallback.

**H05 — Grants:** preserve shared defaults, transitional service_role và provider-owned objects; exact-deny thay broad unsupported REVOKE; atomic per-creator create/revoke/grant/assert, column-level grants, no `confirmed_count` update; không global ACL reset/DROP OWNED. Keep schema wms business routines, public tables. Mọi H01–H05 thay đổi phải bind exact immutable manifest, local test và actual state khi phase tương ứng chạy.

## 5. Lịch sử công việc — ghi lại đủ để không lặp lại

Đưa timeline sau vào `VERIFICATION_AND_HISTORY.md`, bổ sung actual file/commit/evidence links và phân loại đã kiểm chứng hay báo cáo. Không chép toàn bộ raw private logs vào docs.

| Mốc | Kết quả/ý nghĩa |
|---|---|
| Issue #1/#2 và architecture/contracts, PR #20/#6/#21, refinements | Đã thống nhất interfaces và boundary phục vụ parallel implementation; canonical docs là nguồn sự thật |
| Foundation PR #26, Issue #3 SQL PR #28, stacked draft #31 | Kiểm tra tình trạng thật; historical stack #31 → #28 → #26 → main, không giả định remote chưa thay đổi |
| Track B1–B6 | TEST config/SSL/Node/nvm, inventory/drift; B5 reported DRIFT do WMS roles/schema absent, không phải Foundation đã cài |
| E1.1–E1.7.4 | Actual read-only metadata/authority/capture, bounded Auth/Realtime/RLS review; E1.7.4 được owner xác nhận theo phạm vi trước đó; preserve capture chain/historical source |
| R1–R9, unified Foundation, G01/G02/G03 | Local fixes và receipt/phase provenance work; old `9ad62ac` R5, `8198872` R9, `1452ae3` local accepted anchor; không làm lại R1–R9 |
| Hosted network | DNS timeout ở mạng cũ, sau đổi mạng 5/5 DNS/TCP/HTTPS response; HTTPS401 without key chỉ chứng minh reachability, không chứng minh Auth login |
| Auth fixtures | Confirm email tạm tắt TEST, signup session verified user, updateUser password, independent signInWithPassword HTTP200 cho cả student/organizer; giữ fixtures cần cho POCs, IDs/tokens private |
| Draft 010 P0001 | Đã chạy nhầm `database/drafts/foundation/010_roles_acl.sql` tại `1452ae3`, SQLSTATE P0001 `Foundation role drift requires owner review`, transaction rollback, WMS roles absent reported. Không sửa bỏ guard, không chạy lại draft |
| Hosted bootstrap/E2 | Qualification grantor/SET/ownership, compensation đúng auth.users báo PASS; generated SQL cũ và six-edge projection hình thành; four conditional Realtime residuals accepted policy |
| Lost source chain | `1452ae3 → e8d4a66 → 7ca71a3 → 75db2a2`; source trong /tmp mất sau reboot, object không tìm thấy, approval bind old source không tái sử dụng; historical manifest/artifacts vẫn còn |
| Recovery/reconstruction | Verified recovery base 1452ae3/204 files; new commits `7df7c76`, `48d7061`, `6183b9e`, `3590d4e`, `67006d1`; chuyển về linked worktree repo gốc, không reset; 9 failing groups do sandbox loopback/subprocess reported; local full suite đạt khi có permissions |
| Review F01–F05 | `1ce58b8` docs-only vs `67006d1`; old receipt mismatch; D3 chưa đủ, grantor/phase conflict, exact set bug; fixes reported `c0838eb`, `17f6a06`; review follow-up chưa được independently verified đầy đủ |
| Scope blockers | Historical scope hết hạn; support-source hashes mismatch sau thay đổi; fresh scope cần exact owner confirmation; source pinned hardcoded old `73e4877` dẫn `SOURCE_MISMATCH_OR_DIRTY` |
| Dynamic pinning | `1a1cb99474c24533fd4824b3598298d24533bce7`: scope schema `authorizedSourceRevision`, clean exact HEAD, collector/support hashes, target/restrictions/validity; targeted 7/7 PASS reported |
| Checkpoint gần nhất | Fresh owner-approved scope created, exact HEAD/working tree/hash/TLS/target passed, capture blocked `PRIOR_EVIDENCE_TARGET_MISMATCH`; current collector incorrectly compares historical baseline revision against authorized current revision. Xem §6 |
| Sau checkpoint | Điền kết quả thực tế sau prompt provenance fix nếu có; không tự ghi PASS hoặc source SHA chưa xác minh |

### Findings ledger cần chốt

| ID | Finding | Trạng thái tham chiếu | Cách đóng |
|---|---|---|---|
| G01 | Immutable E2 digest vs phase receipts | Local accepted earlier | Preserve immutable plan; new observations separate receipts |
| G02a/b | Chronology, record/query/actor/source/target/predecessor bindings | Local accepted earlier, Hosted not proved | Actual consumer/operation gate integration and real receipts at each phase |
| G03 | Provider ownership preservation | Local accepted earlier | Exact before/after actual verification |
| F01 P0 | New manifest vs old generated receipt | OPEN | Actual eligible E2 + regenerate artifacts/receipt bound exact candidate |
| F02 P0 | D3 exact residual acceptance missing | REPORTED FIXED | Review current source & positive/negative tests, actual E6/postcleanup check |
| F03 P0 | Temporary SET grantor and phase contradiction | REPORTED FIXED | Correct grantor, exact phase allowlist, cleanup negative tests |
| F04 P1 | Count-only creator set 4/6 accepted wrong role | REPORTED FIXED | Exact expected set per validated lifecycle; Hosted cannot downgrade to local |
| F05 P1 | HEAD/test/CI/artifact consistency | OPEN | Source freeze, exact final required tests/CI, generated binding + verified backup |
| P-next | Current vs historical evidence provenance confusion | OPEN unless verified new fix | §6 integrated pipeline rehearsal and new owner hash-bound scope |

Reference prior reviewer findings and all earlier plans: when superseded, identify superseding source/commit/decision; keep historical reports as historical only. If later independent findings exist add them, not overwrite old ledger silently.

## 6. Current blocker and EXACT resume instruction

**Last reported error:** `PRIOR_EVIDENCE_TARGET_MISMATCH` during fresh E1.7.4 collector. HEAD `1a1cb99474c24533fd4824b3598298d24533bce7` clean; owner-approved scope/hash/target/TLS passed. Collector currently uses one `revision` for both current authorized revision and historical captures (`baselineSourceRevision === revision`). Three historical E1.2–E1.4 captures are pinned to `73e4877369db0295012d39854cb92f23e8227fce`; not the current candidate SHA. Do not mutate historical evidence to match current HEAD or hardcode current HEAD into source.

**Receiver's next implementation task, if not yet completed:**

1. Separate `authorizedSourceRevision` (exact final clean source after commit, trusted protected scope) from `baselineEvidenceRevision` (historical provenance, independently bound to exact captures, original target/hashes/authorization). Determine actual schema names; preserve semantic intent, do not invent second unchecked field. Historical provenance must be trusted, not inferred from unverified input or current HEAD.
2. Inspect `backend/tools/realtime-review-candidate.mjs`, `realtime-scope.mjs`, `manifest-evidence.mjs`, `actual-e2-review.mjs` and consumers. Keep `SOURCE_MISMATCH_OR_DIRTY`, `PRIOR_EVIDENCE_TARGET_MISMATCH`, strict JSON, hash/target/validity/restriction checks fail closed. Historical captures cannot be backdated or attached to new scope as if captured under it. If old evidence fails freshness or provenance checks, recapture only required pieces under new legitimate scope.
3. Search full pipeline for similar conflation of current/historical revision, stale hardcoded pins, outdated scope schemas, projection/observation misuse, wrong predecessor, old receipt reuse. Fix minimal concrete incompatibilities; do not redesign validation framework. Use local integrated rehearsal through scope → capture validation → E2 → materialize → phase gates before requesting new approvals; synthetic fixture evidence never usable as Hosted approval/observations.
4. Tests: current authorized revision differs from legitimate baseline and passes; wrong historical revision/hash/target/authority rejected; wrong current HEAD/dirty/source hash/target/restriction/expired scope rejected; exact manifest/artifact binding; positive and negative lifecycle/operation receipts; no future-phase records required for earlier phase. Run targeted tests and full required final regression after implementation. Freeze source and create verified persistent bundle.
5. Only after source freeze compute exact new `authorizedSourceRevision`, collector and all seven support-source SHA-256, baseline capture bindings, scope target/restrictions/validity. Request owner confirmation of the exact final values (not a future hash). If old scope expires or hash changes, obtain fresh authorization; never forge owner reference or use previous approval for new bytes. Scope is read-only, not release.
6. Create protected new scope, run fresh E1.7.4 immediately, actual E2 eligible, actual materializer. Then request exact release authorization and execute E4–E7 per §10. If handing off before any of these actions, mark status as pending and provide exact commands/entrypoint and secure inputs required.

**Do not delay the PR to complete this fix.** Preserve current source/WIP and mark blocker truthfully. If latest Codex already fixed it, replace the resume instruction with actual first unfinished operation, show evidence and do not reimplement.

### 6.1. Last known current/historical bindings (historical reference only)

Use local protected registry for full records and exact hashes. Last reported collector pinning commit: `1a1cb99474c24533fd4824b3598298d24533bce7`. Last reported owner-approved collector/support hashes for that exact revision (do not use after any byte/HEAD change):

| Source | SHA-256 |
|---|---|
| `realtime-review-candidate.mjs` | `4516ecc4819609ba3432fc2a1a48d05e2161781068e892e01f9485be3c27ccb5` |
| `realtime-scope.mjs` | `fc6dcfcef5e3c9ddd0c2b328e9af8fe2ed1073769984d8ef8f1f200958d52638` |
| `strict-json.mjs` | `84ff75832564d5da1311e302274ec227be72164e4f3d1ad8ac9b2db09294496c` |
| `catalog-policy.mjs` | `17cd2908a3bbcfcf23fa63f7883ba11d54c33104b97064b7df3697d996a9d11d` |
| `h02-rehearsal.mjs` | `288a33c8b86f2a0d6805d6f510b1c72d0d02151f62d4c6271a3ddcb68d51f901` |
| `strict-manifest.mjs` | `e2648624499f4f8b4aff52418206df4e924da83e43118e0da97450b3204fe7f9` |
| `foundation-policy-candidate.mjs` | `841dc460f09ffc7a581919719464dce7be5424adb0f455882bb5235e2380fff9` |
| `sql-quote.mjs` | `53ce87f08aa02beb93968850d8090a5f2e45886efcb3934ce6d0e6691d5ec6b3` |

Older scope `44580e3df7c3535f156e74c4deff3811d2ec0e74460bc66d4f35244a257b2c76` was for pre-dynamic-pin hashes and is historical only. Original E1.7.4 validity `2026-12-22T07:53:07.084Z`–`2026-12-22T09:53:07.084Z` expired. Latest scope digest/validity after `1a1cb994` must be read from actual protected files, not assumed to be old digest. Earlier release approved `cef8b89261f2c5f36a271a15c53394ccfe3dfc4efd83076b55e2143502f1961d` bound lost `75db2a2f910a978f52fdf20bac7a76fb4ec0b92e`; superseded manifest `1ae4c061…`, `e2551cef…`, `46ef39c5…` etc.; preserve historical order and record identities, never approve or run them as current. Draft `f201b3f1…` was not eligible; reconstruct actual latest record list. The hashes above are not themselves an approval or proof of validity.

## 7. Implementation map — file-level trace, not a file dump

In `IMPLEMENTATION_MAP.md` list each actual changed file/module (path, commit, purpose, invariant, owning PR/owner, related tests and last status). Use `git diff --name-status` and `git ls-files`; do not omit files just because not in this seed list. Group logically, note unchanged modules reused.

| Area | Known paths / topics to inspect and link |
|---|---|
| Backend Auth/ActorContext, role/ownership, routes/services/repos | `backend/src/` actual module names, common errors/validators, prepareApiRequest, pool lifecycle, trusted profile and workshop/banner RPC callers, verified build, shutdown/timeout/cancel |
| Frontend | `frontend/src/auth/`, `frontend/src/lib/api.ts`, `createWorkshop.ts`, `mutationJournal.ts`, `frontend/src/pages/AuthPage.tsx`, `CreateWorkshopPage.tsx`, `useVisibilityPolling.ts`, API types/flags, browser fixtures |
| SQL draft Foundation/Issue3 | `database/drafts/foundation/010_roles_acl.sql` and 020–040 actual names; four frozen RPC, internal helpers, RLS/grants, trigger/backfill, role lifecycle; migration promotion order, not live production migrations |
| E1/catalog/source provenance | `backend/tools/realtime-review-candidate.mjs`, `realtime-scope.mjs`, `acl-inventory.mjs`, `test-authority-discovery.mjs`, `strict-json.mjs`, `sql-quote.mjs` |
| E2/lifecycle policy | `actual-e2-review.mjs`, `catalog-policy.mjs`, `evidence-phases.mjs`, `strict-manifest.mjs`, `manifest-evidence.mjs`, `semantic-coverage.mjs`, `foundation-policy-candidate.mjs`, `hosted-policy-candidate.mjs`, `realtime-deny.mjs` |
| Candidate generator/gates | `materialize-foundation-candidate.mjs`, `prepare-foundation-candidate.mjs`, `managed-deployment-candidate.mjs`, `test-operation-gates.mjs`, `h02-operator.mjs`, `h02-rehearsal.mjs` |
| Local qualification/verification | `local-unified-candidate.mjs`, `local-h02-rehearsal.mjs`, `local-h04-b.mjs`, `local-foundation.mjs`, `local-issue3-cases.mjs`, `local-helper-binding.mjs`, `hosted-event-local.mjs`, `local-lock-wait.mjs`, `local-capacity.mjs`, `poc-readonly.mjs`, `readiness.mjs`, `build-provenance.mjs` |
| Actual test entrypoints | `backend/test/runtime-preflight.mjs`, `runtime-issue3.mjs`; protected config and operation gates; do not run mutation tests by accident |
| Tests | `backend/test/*`, frontend test and four browser suites, SQL/Docker/CI scripts; exact test names and expected exit codes from package.json/workflows |
| Docs/CI | Canonical design/requirements/API/test docs, `backend/README.md`, `.github/workflows/` and existing Issue3 handoffs, lockfiles |

Paths listed are present in historical source/package or reported later; verify current repository before linking. For each phase identify existing executable entrypoint and what it actually does (read-only, rollback-only, synthetic, committed mutation). A script name is not evidence that the committed executor exists. If E4 commit or E6 execution adapter remains missing, list precise gap and minimal versioned operator procedure/harness needed; do not imply automation complete.

## 8. Test and CI register — preserve proof, not only counts

1. Gather **machine-produced** sanitized logs + exit codes + commands + Node version + dependency lock checksum + exact HEAD + environment kind + timestamps. If missing, mark `REPORTED_*` and owner/path to request; don't fabricate log. Test logs can contain private data, sanitize before public commit/upload.
2. Historical reference: `1452ae3` backend165/165, frontend52/52, four browser fixture suites and eight GitHub CI jobs were reported in old final review; R9 backend162/162; lost `75db2a2` backend168/168, frontend52/52, local SQL/H02/H04-B/Docker unified. Reconstructed `67006d1` backend168/168, frontend52/52, targeted17/17, unified Docker PASS; `c0838eb` backend169/169; `17f6a06` targeted22/22, full backend169/169 from earlier source; `1a1cb994` source-pinning targeted7/7. Do not combine counts from different HEADs into one final-HEAD attestation.
3. Earlier 9 failing groups: `build-provenance`, `core`, `deadlines`, `issue3`, `local-capacity`, `poc-approval`, `pool-lifecycle`, `process-shutdown`, `target-isolation`; reportedly sandbox loopback/subprocess permission after locked deps/build fixed. Document how to run local tests with legitimate permissions, no global sandbox disable; source failures must be diagnosed. Earlier Node20 vs 24, tsc missing, npmrc prefix mismatch are historical environment notes, not reasons to skip tests.
4. Required final regression: use repo scripts on exact execution source. Historical commands: Node24.24.0 via nvm, `npm ci --include=dev` as needed; backend `npm test`, `npm run build:verified`; frontend `npm run typecheck`, `npm test`, `npm run build`; actual four browser suites/native sharp/audit/Windows worker/HTTP jobs from `.github/workflows/ci.yml`; local H02/H04-B/unified/SQL/concurrency cases. Verify current script names. Avoid unnecessary re-runs for handover: if exact final required run unavailable, document missing log/check and how receiver runs it; do not label release ready.
5. CI evidence: run URL, workflow/job names, event, head SHA/merge-ref SHA relation, conclusion, date. Old successful PR runs do not attest new HEAD. If pushed Draft PR triggers CI, record actual status/URLs when available, else `PENDING`; do not wait indefinitely to hand off. Include new integration HEAD verification if dependencies merge/rebase.
6. D1–D6/F01–F05 matrix: specific positive/negative test names, code pointer, evidence for exact lifecycle, role set, residual policy, source binding, provenance and artifact generation. Include missing full-pipeline rehearsal and actual acceptance items. No test skip or weakened assertion to obtain green.

## 9. Operator setup and permissions transfer

Share instructions without values of credentials or personal fixture data. Historical environment Linux Mint, Node24.24.0 npm11.21.3 nvm0.42.0; check current lockfiles/version. Earlier `.npmrc` prefix conflict solved with `nvm use --delete-prefix v24.24.0` when appropriate, not indiscriminate config changes. Receiver uses their own persistent workspace and authorized operator access, not old `/tmp` paths.

- Clone official repo/branch or verified bundle. Checkout exact execution source in a new worktree. Verify SHA, integrity, clean tree, dependency locks, runtime versions. Example read-only commands `git rev-parse HEAD`, `git status --porcelain`, `git fsck --full` (dangling objects not necessarily corruption). Follow verified restore directions supplied with bundle. Do not reset their main.
- Existing environment examples/reference: `.env.supabase-test.local` mode600 and `~/.config/wms-test/` mode700, protected CA `~/.config/wms-test/supabase-ca.crt`. Exact expected environment keys inspect current harness: `WMS_TEST_PROJECT_REF`, `WMS_TEST_DB_URL`, `WMS_TEST_MAINTENANCE_DB_URL`, `WMS_TEST_ENV_FILE`, `WMS_TEST_SUPABASE_URL`, `WMS_TEST_SUPABASE_ANON_KEY` (compatible public key), later `WMS_TEST_RUNTIME_DB_URL`, student/organizer fixture IDs and tokens as required. Approval flags only from genuine verified gates, not manual `true`. Do not copy `.env` to GitHub. Secure CA fingerprint/host/target/protected record mapping to receiver; credentials issued/rotated by owner via permitted channel.
- Actual TEST preflight per previous reports: PG17.12 (`170012`), database postgres, current/session postgres, TLS verify-full/authorized, session pooler port5432, HTTPS443. Verify exact target via protected config, do not use hardcoded IP or disable TLS. DNS/TCP/HTTPS diagnostics without secrets; HTTP401 without public key is reachable only. Fresh read-only catalog/authority check before any new action, ensure no unexpected E4–E7 mutation, no concurrent team activity or real users/data in disposable scope.
- Network failure: check DNS timeout, TCP5432, HTTPS443, TLS/CA, agent permissions; narrow network/loopback escalation with user permission. Prior network switch worked; don't reopen network configuration if fresh preflight passes. Auth invalid_credentials resolved with own signup session `getUser` and `updateUser`, independent password login; preserve fixtures if still permitted, regenerate/re-auth as appropriate. No unowned mailbox recovery, no direct SQL edits to auth.users, no service-role runtime fallback. Cleanup through authorized Admin API or Dashboard exact fixture IDs (private).
- Roles/actors: actual Foundation owner and private reviewer separate; receiver cannot impersonate Trang/Thế Anh. Confirm who is authorized to access TEST/dashboard, maintenance DB, protected evidence, scope records, release reviews and runtime fixtures. If operator changes, issue legitimate actor-bound operation/approval records; historical record remains historical. Old protected local paths must not be assumed present on receiver machine. Provide a secure transfer index with owner/custodian and requested actions. Never require shared personal login or raw secrets through PR.

## 10. Resume runbook E1 → E7 (copy actual commands from source, preserve gates)

This is a continuation map, not authorization. Record exact command/CLI args and working dir after reading current `--help`, package scripts and existing runbooks; omit secrets, use protected path aliases and documented env keys. For each operation list prerequisites, actor/authority, target, artifact/query digest, expected before/after, rollback/compensation, verification, failure stop, output record and next phase. If no executable adapter exists, provide exact missing implementation and safe operator procedure, not an invented command. Do not execute destructive or mutation commands in this handover task.

### E1.7.4 — fresh bounded read-only evidence

- Historical E1.2–E1.4, source baseline, exact target, query/capture hashes and actual authorization at capture time; separate current source revision. Preserve E1.1–E1.7 records. Use original authorized historical evidence if provenance valid; recapture only if required.
- Scope restricted `readOnlyTransaction=true`, `functionInvocation=false`, `additionalBodies=false`, `userData=false`, `mutations=false`; exact current clean Git HEAD, collector hash + seven support hashes, baseline bindings, target, actor/owner reference, validFrom/expiresAt trusted UTC. After fixing §6 and local verification, request exact owner scope confirmation once, run collector promptly, retain actual capture and protected binding. Scope is not mutation authority.
- On mismatch/expiry/dirty/provenance fail, stop and diagnose exact predicate. Never backdate, rewrite historical records, hardcode newer SHA in collector, reuse old owner ref for changed bytes, or use synthetic evidence for Hosted.

### E2/E3 — immutable review plan, generated candidate and release readiness

- `actual-e2-review.mjs` reads validated evidence/capture set, authority/provenance, H01–H05 exact policy, bootstrap plan, projected bootstrap/postcleanup and conditional residual decision. E2 immutable canonical digest (distinct from raw-file SHA), source pin, scope/capture/lifecycle/authority bindings. `PROJECTED` never `OBSERVED` until actual phase. Capture outputs cannot be invented.
- `prepare-foundation-candidate.mjs` and materializer generate actual SQL 010–040 + `postcleanup.sql`, generated receipt bind exact manifest, protected packet, artifact hashes and source. F01 requires **actual fresh generation**; old generated-e2-six-edges is historical compare only, not release artifact. `releaseAuthorized:false` does not mean change a flag; external owner/private review and gate check required.
- E3 exact source checkpoint, build provenance, tests/CI (see §8). Validate final scope, source, generated hash, before-state, actor privileges, restore/compensation, exclusive mutation window and protected operation records. No future E7 credentials/phase records as prerequisites of E4/E6 if lifecycle does not require them. One consolidated owner/private-review request binds exact final source + canonical/raw manifest/artifacts and policy. User technical agreement alone isn't release or provider authority.
- Immutable E2 plan vs future phase receipts (G01). G02: real query bytes/hash, actual actor/target/scope/source, artifact/manifest, approval/completion windows, trusted time, predecessor actual verified receipt, phase order. No synthetic labels as actual query bytes, no self-asserted predecessor, no future completion records, no self-generated approval. Historic validity at capture time vs live scope for next action. G03 preserve provider ownership/ACLs as approved. Document actual consumer path from evidence loader into materializer/operation gates, not only helper tests.

### E4 — H02 exact committed remediation

- Fresh read-only before-state, exact PUBLIC tuple and provider metadata unchanged, actual owner/grantor and privilege, legitimate operation record/window, compensation ready. Previous `h02-operator.mjs` rollback-only; verify if committed executor exists now. If not, mark gap and minimal approved versioned commit procedure with tests. Do not switch rollback flag or execute draft as shortcut. Commit only exact H02 delta, verify same-transaction conditions and committed state, record actual receipt. Unknown outcome reconcile via read-only catalog before retry. Restore exact prior tuple only approved and scoped; no blanket revoke/grant.

### E5 — read-only post-E4 actual re-inventory

- Actual expected-after state and unchanged unrelated provider objects; WMS roles still absent at this point if plan requires. Separate read-only capture/query/receipt linked to immutable E2 and actual E4 completion; do not modify E2 to mark E5 PASS. Drift blocks affected path.

### E6 — H04-B bootstrap, Foundation install, postcleanup

- R0–R6 lifecycle (§4). Establish surviving maintenance recovery and valid compensation path before creating roles. Actual credentials only after role exists; protected local files. Compare actual bootstrap catalog to exact six-edge projection and temporary grants, not counts alone. Verify authority/ownership, no runtime access escalation, exact target and before-state.
- Execute generated 010→020→030→040 under approved phase transactions/artifact checks. **Never run `database/drafts/foundation/010_roles_acl.sql` directly** (P0001 already demonstrated). Preserve public tables/provider owners, explicit RLS, trusted trigger/backfill, no confirmed_count UPDATE, no direct runtime SELECT/DML.
- Verify exact postcommit trigger compensation path before persistent installation. Then postcleanup removes exact temporary grants and verifies runtime boundaries, persistent owner/deployer, six ADMIN-only memberships, provider ACL and conditional residuals. Actual observations required for E6 PASS. If failure, rollback current transaction, account for earlier commits in phase ledger, use authorized compensation only. No project reset, DROP OWNED, arbitrary CASCADE, deletion of profiles or provider ownership changes. Unknown commit requires reconciliation. Keep feature flags off.

### E7 — actual runtime/Auth/Storage and business POCs

- Scoped TEST fixture setup after E6; existing two Auth fixtures were created before provisioning, so separate signup after trigger installation mandatory. Historical backfill/AS-33, fixed student despite forged metadata, organizer trusted setup; backend verified role/ownership and HTTP precedence. Login/logout actual, missing profile403, failure atomicity, cleanup.
- `backend/test/runtime-preflight.mjs`, `runtime-issue3.mjs`, package scripts e.g. `npm run test:runtime:preflight`, `npm run test:runtime` only if actual current source/config/operation gate allows. Do not run ordinary local regression on real DB or pass real DB creds to local fixtures. POC01–04 + relevant POC06, G2/G3, see §11. Real Auth/Storage operation scopes required; runtime DB actor only `wms_app_runtime`, TLS verified. No maintenance/service_role fallback in application.
- Rotation, old secret new-session rejection, existing session drain/termination/reconnect/recovery scoped. Fixture cleanup by exact IDs/keys, never delete real users, no direct SQL auth.users. Restore Confirm email to prior setting once tests/transfer responsibility allows; record actual Dashboard/config state and authorized actor. If handover interrupts, mark current setting and immediate restoration/continuation decision, do not silently leave disabled in shared project.

### Integration and closure

- After actual E4–E7 and mandatory POCs pass, reconcile migration promotion/order/checksums, clean and historical upgrade receipts, forward repair/rollback. Distinguish review drafts vs official migrations; no auto-deploy production. Map Foundation/common changes to #26 and Issue #3 SQL/integration to #28/appropriate PR, then stacked candidate #31 according to current owner decisions. Preserve dependent changes, avoid duplicate migrations; verify base changes and exact integration HEAD CI. Sync canonical docs after acceptance. Required reviewers and merge sequence recorded, not automatic merge/issue close. G8 production readiness belongs #15.

## 11. Acceptance matrix and actual POCs (receiver checklist)

Create a row per actual Issue #3 AC/test ID using current issue and docs, not just the summary below. Each row: AC/POC ID, description, code path, local test/evidence, Hosted required?, actual status/receipt, blocker, next command/action, owner. Mark `OUT_OF_SCOPE` with reason; no fake PASS. Include all negative/security and rollback cases.

| ID | Required verification summary | Latest Hosted status reference |
|---|---|---|
| E1.7.4 | Historical provenance and fresh bounded read-only capture, exact scope/source/target | BLOCKED (last report) |
| E2/E3 | Immutable eligible manifest, generated artifacts/receipt, exact source/full regression/CI/owner-release | NOT READY |
| E4 | H02 committed exact ACL delta/provider preservation/compensation | NOT RUN |
| E5 | Actual post-H02 re-inventory, exact receipt chain | NOT RUN |
| E6/G2 | Role/schema/RPC install, ACL/RLS, exact six ADMIN + temporary cleanup, actual postcleanup/provider preservation | NOT RUN |
| POC01 | TLS/runtime identity, bigint text, real reuse/reconnect, credential rotation/new secret works/old secret denied, existing sessions and recovery | NOT RUN |
| POC02 | Role/ownership, correct maintenance boundary, actual app role vs client metadata, safe guards/HTTP errors | NOT RUN |
| POC03 | ACL/RLS/runtime direct SELECT/DML/sequence/CREATE/unauthorized RPC denial; minimal owner rights and provider/H01–H05 invariants | NOT RUN |
| POC04/AS-33 | Actual post-trigger signup, verified login/logout, forged metadata fixed student, trusted organizer, missing profile403, atomic failed signup, historical backfill count/insert/idempotency/no overwrite/concurrency, restore | NOT RUN (preinstall fixture login/compensation qualification separate) |
| POC06 DB | Actual create workshop, four RPCs, FK/locks/status/ownership/counter protection, concurrency and adverse cases | NOT RUN |
| POC06 Storage/UI | Real server-only writes, public read, URL/null, file limit/invalid/multiple/other owner/status/errors, timeout/cancel and unknown-outcome reconciliation, cleanup only unreferenced, real API/UI flags/login/create/banner/persistence | NOT RUN |
| G3 | All mandatory Issue #3 actual integration ACs, correct API/HTTP/actor semantics, no unrelated issue claims | NOT RUN |
| Final | Clean/historical migration path, exact integration CI, actual fixture/session/credential cleanup, Confirm email restore, reviewers/merge approval | NOT RUN/PENDING |

POC05 and remaining issue scopes out of Issue #3. E6 installation and E7 acceptance must not be conflated with successful Hosted qualification fixture or local Docker. If actual target observation now differs from last report, document exact new evidence, stop unsafe operations and assign ownership.

## 12. Source and artifact historical references to inventory

Search actual `~/Downloads`, candidate/recovery worktrees, main repo, authorized local session artifacts/reports and protected evidence directory; avoid scanning unrelated home/private content. Use hash/name/size/source status, not timestamps alone; identical names can be stale or overwritten. Do not publish full chat transcript or session logs; extract only relevant decisions/code patches with secret review. No repeated lost object search unless new recovery source exists.

Known historical artifacts to check (may be absent/replaced; **do not promise all exist**):

- `WMS_ISSUE3_RECOVERY_BASE_1452ae3.bundle`, `WMS_ISSUE3_RECOVERED_CANDIDATE.bundle`, `WMS_ISSUE3_FINAL_CANDIDATE.bundle`, `WMS_ISSUE3_RECONSTRUCTED_FINAL.bundle`; old checksums reported `3129e859…` (base-only backup), `caaef6ad…` (6183b9e), `cb11e3b3…` (67006d1), `475819c9…` (c0838eb), `b4532ad1…` (17f6a06). Verify actual bytes and restore HEAD; don't infer latest content from filename. Make a new uniquely named standalone bundle at final handover snapshot.
- `WMS_ISSUE3_FINAL_COMPLETION_REVIEW.zip`, `WMS_ISSUE3_FINAL_COMPLETION_REVIEW_HOSTED_R3.zip`, `WMS_ISSUE3_RECONSTRUCTED_RELEASE_REVIEW.zip`, `WMS_ISSUE3_RECONSTRUCTED_RELEASE_REQUIRED_FIXES.md`, `WMS_ISSUE3_SINGLE_PASS_COMPLETION.md`, `WMS_ISSUE3_HOSTED_UNBLOCK_FINAL.md`, `WMS_ISSUE3_FINAL_EXECUTION_PLAN.md`, earlier R3–R9 review/implementation reports and ledgers, Foundation policy/readiness plans, E1.7 owner review/metadata docs. Historical ZIP reviewed in chat can be older than same-named latest local ZIP. Include sanitized index/summaries, link source copies only when authorized and reviewed for sensitive content.
- Old actual E2 dirs reported `actual-e2-ksZMrv`, `actual-e2-7leBoi`, `actual-e2-Y6ANve`, `generated-e2-20261222`, `generated-e2-six-edges`, `maintenance-boundary-review.json`, `approval-status.json` under protected root. Verify all actual capture/qualification/scope/manifest/approval/receipt dirs/files and latest pointers, do not overwrite. Old approved digest/SQL remain historical comparison, not current output. Note any new actual-e2 dirs and exact current eligibility output.
- E1.1–E1.7 captures: Auth helper metadata, RLS/event trigger/definitions, dependencies/shared dependencies, authority role/schema/ACL, static caller/realtime review, scope and capture SHA chain, inventory drift, historical source revision. Include all query/collector/support provenance and capture windows in private index. H04-B role bootstrap/cleanup/authority, Auth compensation exact closure/restore/cleanup, network/TLS and fixture login reports, actual configuration/state confirmations. If evidence references are missing, identify exactly which file and custodian; do not synthesize.
- Preserve test logs, failure diagnoses, patches, PR/CI reviews/comments, actual authorization evidence from Trang/Đạt/Thế Anh as appropriate, decisions, status of approvals and scope windows, operation ledger (including NOT_RUN), generated SQL receipts and before/after captures if any, POC evidence if any, fixture/account cleanup and Confirm email setting/restoration notes. Historical acceptance is evidence only for that source/phase.

## 13. Evidence management, secure transfer, portable backup

### 13.1. Two layers (complete inventory, different access)

**Shareable layer:** source + tests/docs, sanitized evidence summaries/logs, public-allowed artifact hashes, manifests/SQL only if verified safe for repo policy, PR/CI links, file/register IDs and instructions. If generated SQL contains sensitive provider definitions, do not publish it; include safe metadata and exact regeneration instructions, link protected copy via authorized channel. Do not commit binary ZIP/bundle repeatedly into source history; share source via Git and sanitized bundle via team-approved storage if needed. Avoid raw GitHub Actions artifacts that may include secrets. Review repository visibility and PR comment access before publishing.

**Protected layer:** raw E1 captures/catalog/body/ACL/dependency records, raw private reviews, owner/private-review source/scope release authorization records and refs, query bytes if sensitive, actual execution receipts, provider definitions, credentials/keys/passwords/tokens/connection strings, private CA files as applicable, fixture IDs/emails/tokens, session records, protected private paths, private provider data. Retain locally under existing protected permissions (owner-only 0700 directories/0600 files where policy requires), transfer only to authorized recipient via team-approved secure channel, not in Git/PR/chat or public ZIP. Separate evidence records from secret configuration. Do not distribute old credentials automatically; owner issues new recipient credentials/rotates when required. Do not copy arbitrary raw historical user data. Preserve original bytes and validity metadata. If transfer not authorized or recipient unknown, prepare protected register and exact request to custodian; do not fabricate a link/access or withhold source handoff.

**Register schema** (public/sanitized and private version separately, stable artifact IDs):

| ID | Category/name | SHA-256 / source / target alias | CreatedAt/phase | Status + validity | Sensitivity | Custodian/recipient access | How to restore/use | Dependency / next action |
|---|---|---|---|---|---|---|---|---|
| EV-001 | historical E1.2 capture | actual digest + baseline SHA | actual date/E1.2 | OBSERVED / historical | PROTECTED | operator/owner; access request | protected locator in private register | E1.7.4 historical provenance |
| ... | fill one row per real file/group with child manifest | actual values | actual values | never assume | PUBLIC/SANITIZED/PROTECTED/SECRET | actual owner | actual locator | exact dependency |

For group rows include a per-file private inventory, bytes/hash and status; no silently missing artifacts. Record `MISSING`, `RESTRICTED`, `EXPIRED`, `SUPERSEDED`, `UNVERIFIED` and why. Record actual authorization actor/role/scope/source/manifest/query/hash/validity and safe reference, not fake signatures. Public register may omit hashes/locators if sensitivity policy demands; private register carries authorized details. Hash secret-containing files only in protected register if allowed, not public. Do not generate a secret-bearing archive in `~/Downloads` by default. No encryption keys or passwords printed in logs; any transfer requires approved secure method and known recipient. Reconcile register against actual file tree and workflow; list all exclusions with reason.

### 13.2. Backup and restore verification

Use persistent repo/directory, never sole copy in `/tmp`. Create a unique branch/ref for exact execution source and PR handoff (if distinct). Standalone bundle containing source history/required dependencies; no thin bundle unless prerequisites explicitly included and restore from empty repo verified. Before sharing, scan included Git objects/history for credentials/private data; if sensitive data found, do not push or distribute that history. Stop publication of affected ref, preserve privately, notify owner; sanitize via approved safe branch/repository procedure with honest new SHA and reauthorization, never force rewrite others.

Example after verifying paths, permissions and source (adapt to actual branch/ref; do not execute placeholders):

```bash
# In the actual persistent repo. Do not overwrite old backup or refs.
git rev-parse HEAD
git status --porcelain
git fsck --full
# Create a new uniquely named local ref pointing to the exact checkpoint.
git branch handoff/issue3-<unique> <exact-source-sha>
git bundle create <new-absolute-bundle-path> refs/heads/handoff/issue3-<unique>
git bundle verify <new-absolute-bundle-path>
# In a NEW persistent restore-check directory (no existing worktree overwritten):
git init <new-restore-dir>
git -C <new-restore-dir> fetch <new-absolute-bundle-path> refs/heads/handoff/issue3-<unique>:refs/heads/restore-check
git -C <new-restore-dir> switch restore-check
git -C <new-restore-dir> rev-parse HEAD
git -C <new-restore-dir> fsck --full
sha256sum <new-absolute-bundle-path>
```

If PR head includes docs-only commit after execution anchor, retain both refs/bundle entries and verify each; use a complete safe bundle. Verify exact source tree SHA, tracked files, required Git object integrity, no uncommitted source omitted, source archive from correct commit. `git archive` alone does not preserve commit identity; use bundle. Include restore commands and actual results in handoff docs. No changing candidate HEAD solely for adding checksum or execution evidence after binding. Store new source-safe bundle and handover package with unique date/shortsha filenames; never replace the sole verified copy. Use relative SHA256SUMS excludes itself, check ZIP CRC/checksum, no node_modules, full `.git`, envs, private data. Track size and hash, check extraction in a separate dir. If source-safe bundle not allowed to share, store in approved secure location and provide restore access procedure.

Proposed local deliverables (names not claims of existence):

- `~/Downloads/WMS_ISSUE3_HANDOVER_<shortsha>.zip` — sanitized source delta/index/docs/logs/CI pointers, status, checksums, handover gaps, bundle reference or safe bundle as permitted; **not** final acceptance ZIP.
- `~/Downloads/WMS_ISSUE3_HANDOVER_<shortsha>.bundle` — verified standalone source bundle if safe.
- `~/.config/wms-test/handover-<unique>/` — protected register and scoped transfer prep (actual private evidence stays protected; permissions and transfer per policy).

When Issue #3 truly completed later, receiver produces `WMS_ISSUE3_HOSTED_FINAL_ACCEPTANCE.zip` per prior plan with actual E4–E7/POC/G2/G3/rollback/cleanup/CI results and checksums. Do not name incomplete handover as final acceptance.

## 14. Publish on GitHub — one discoverable Draft PR, comments as sections

### 14.1. Branch/PR strategy (execute, not just draft text)

- Inspect actual `origin`, default branch, open PR #26/#28/#31, head/base/SHAs, dependencies, reviewer assignments, changed files and existing candidate branch. Use existing GitHub/gh access; do not assume old PR state. Verify repo visibility and who can see artifacts.
- Prefer update existing draft PR #31 **only** if it is the same logical candidate/stack, correct base, authorized push and fast-forward (or otherwise safe current branch integration). Never force push/rewrite previous shared PR. If #31 head diverged, closed, merged, points at wrong source or is another person's work, create a new persistent handover branch and new Draft PR. Link old PR and explain supersession, do not close old PR automatically. If base PR #28/#26 moved or merged, verify current ancestry and correct base; show stacked dependency map. Do not prematurely merge Foundation/common changes into main or duplicate unrelated diff. Record actual PR base/head SHA and how integration will work.
- Candidate/head intended for review may include documentation-only commit (see §1.2); if active exact scope must stay valid, keep execution ref untouched and put docs in companion handover branch or link files/structured comments while main code PR remains anchored. Avoid opening needless PRs; if companion necessary, link both with roles and correct bases. All WIP marked clearly.
- After checking staged diff and secret scan of tree and published history, commit source/WIP and sanitized docs using explicit paths and meaningful messages. Example: `docs(issue3): record hosted handover and resume checkpoint`, but do not force a docs commit onto already authorized execution HEAD. Push branch explicitly to correct repo, not main. Create Draft PR using authorized GitHub action or `gh pr create --draft --base <verified-base> --head <pushed-branch> --title "[WIP][Handover] Issue #3 — Hosted Foundation/Auth/Storage continuation" --body-file <sanitized-body-file>`. Update existing PR by actual safe mechanism if suitable. Check response URL/state/head/base from GitHub; CI status as actual. If no GitHub auth/push permission, return exact local branch+SHA and prepared body/comment files, plus the one action owner must take; don't claim PR created.
- Link Issue #3 using `Refs #3` (NOT `Closes #3` / `Fixes #3` while incomplete). Add existing dependency PR links #26/#28/#31 as verified. Ask actual relevant teammate(s) to review/receive; don't guess GitHub usernames, assign people or request a fake review. No auto-merge/close, no reviewer impersonation.
- Post PR comments in sections, not a giant wall. Use stable marker e.g. `<!-- wms-issue3-handoff:status -->` to find and update existing comment rather than spam duplicates. If tool supports comment edit use it; otherwise post new version once and link previous. Each comment links canonical handover docs anchored to pushed ref/commit and previous/next sections; actual URLs from GitHub. Avoid raw credentials/evidence in comments. Comments supplementary; essential details live in committed docs and secure register so no context lost. Verify each comment posted (link/ID), add comment links to PR body. Do not create additional docs-only commit after freeze just to add URLs; update PR body externally.

### 14.2. PR body template (fill actual values; concise)

```markdown
## Purpose / handover
Refs #3. Draft handover — NOT ready to merge. This preserves work to date and transfers continuation, not final acceptance.

## Checkpoint
- Execution source anchor: `<exact SHA>` (restore instructions: `<link>`)
- PR head / base: `<actual SHA>` / `<actual ref + SHA>`; docs-only divergence: `<none or explanation>`
- Current blocker: `<exact predicate/error, operation, why, next action>`
- Hosted E4–E7: `<truthful status>`; no production deployment.
- Local verification: `<exact source-bound results>`; CI: `<actual links/status>`.

## Read in order
1. [Start here](<README link>)
2. [Status and next steps](<link>)
3. [Decisions and scope](<link>)
4. [Implementation map](<link>)
5. [Execution runbook](<link>)
6. [Evidence register](<sanitized link>)
7. [Verification and history](<link>) / [Handover gaps](<link>)

## Dependencies / receiving owner
- Foundation/common PR: `<actual #26 status/link>`; SQL PR: `<actual #28 status/link>`; previous candidate: `<#31 link/status>`.
- Foundation owner: `<verified person>`; next operator/receiver: `<verified person or TBD>`; reviewer: `<verified roles>`.
- Protected evidence/TEST access: request through `<custodian, approved channel>`; no secrets attached.

## Remaining gates
- [ ] `<first actionable blocker>`
- [ ] Fresh authorized capture, E2 eligibility, new materialization and exact release approval
- [ ] E4–E7, actual POCs/G2/G3 and compensation/cleanup
- [ ] Exact final integration CI, migration and required reviews
- [ ] Auth setting/fixture cleanup verified; merge only after final acceptance

## Handover comments
`<links to status, decisions, verification, evidence/operations, next steps>`
```

### 14.3. Recommended comments (5 sections; split a section only if genuinely too long)

**Comment 1 — START HERE / Checkpoint and blocker** (`<!-- wms-issue3-handoff:status -->`)

- Exact source anchor/PR head and current status; how to checkout; source integrity/backup evidence; what has not run. Current error `PRIOR_EVIDENCE_TARGET_MISMATCH` if still true, explain current vs historical revision, first implementation action and needed integrated local tests. State if later fix is already applied and new blocker instead. Link README and next steps. No new approval implied.

**Comment 2 — Technical decisions / Why this implementation** (`<!-- wms-issue3-handoff:decisions -->`)

- Brief scope/API/RPC/architecture A1–A5, H01–H05, six-edge H04-B + persistent roles/temporary delegation, exact residual acceptance, H02/compensation rationale; application feature flags and out-of-scope. Link canonical docs/decision ledger. Warn against direct draft 010 and provider ACL/ownership changes. No full raw SQL/provider definition dump.

**Comment 3 — Verification and history / What not to redo** (`<!-- wms-issue3-handoff:verification -->`)

- Recovery history with 1452ae3 base, lost 75db2a2, reconstruction, exact current commit; F01–F05 and G01–G03, source-provenance blockers; exact test/CI status per HEAD and environment diagnosis; link delta/test logs/checksum/restore proof. Explicitly note local vs actual qualification vs Hosted PASS. Do not present historic counts as final tests.

**Comment 4 — Evidence and operation access** (`<!-- wms-issue3-handoff:evidence -->`)

- Where shareable inventory is, how to request protected records/TEST access and what remains missing/expired. Roles/actor handover, historical capture reuse, scope vs release vs per-operation receipts. Link sanitized register and runbook. Mention Auth fixture cleanup/Confirm email status/action. No secret, personal fixture details, raw protected locator or private record contents.

**Comment 5 — Execution checklist / Acceptance and integration** (`<!-- wms-issue3-handoff:resume -->`)

- First action → source freeze/bundle → exact fresh scope → E1.7.4 → E2/E3 → materialize + F01/F05 → release authorization → E4/E5/E6/postcleanup/E7 → POC01–04 + relevant06/G2/G3 → migration/PR integration and final acceptance. Link AC matrix and compensation steps. State which steps are pending, who owns each, and when to stop. `Refs #3`, not close. Explicit receiver acknowledgement request: confirm access, exact SHA, and starting checkpoint before mutation.

If a large technical detail cannot fit a comment, put it in committed docs and link the heading, not repeated huge copied prompts. Use `HANDOVER_GAPS.md` as list of genuine missing items; keep comments concise enough for new member to read in order.

## 15. Receiver's first-session checklist (must be in README or STATUS)

- [ ] Read PR body and comments in order; read decisions and latest status, not every historical review.
- [ ] Confirm actual ownership, dependencies, exact execution SHA vs PR head and checkout/restore with clean Git state. Verify bundle/checksums if used. Do not repeat recovery.
- [ ] Obtain authorized private evidence and TEST credentials through custodian. Confirm evidence source/target/provenance and validity, no old approval for new actor/source. Confirm TEST is isolated, network/TLS and actual before-state. No mutation during discovery.
- [ ] Read latest blocker code/error, inspect current WIP. Fix provenance separation if not yet fixed; integrated local rehearsal, required tests; no random redesign or re-run R1–R9.
- [ ] Freeze final source and obtain exact owner scope authorization for final HEAD, collector/seven support hashes, baseline bindings and restrictions. Record approval/window. Fresh E1.7.4, actual eligible E2 and materialize. If blocked, record exact predicate and evidence.
- [ ] Obtain separate exact release authorization, then phase-specific protected operation gates/actual receipts in order. Execute E4→E5→E6→postcleanup→E7 only when authorized, not direct draft baseline.
- [ ] Complete AC/POC matrix, G2/G3, credential/session recovery, Auth/Storage fixture cleanup and Confirm email restore; exact integration CI/migration and required PR reviews. Final acceptance then authorized merge/close only.
- [ ] Maintain durable checkpoint/verified bundle and append actual receipts externally; update handover progress without invalidating existing source-bound approvals. If new source, explicit rebind and honest new SHA. Never store sole checkpoint in `/tmp`.

## 16. Return to requester — actual handover deliverable

Do not reply with another plan. After executing the handover work, report:

- Actual repo/PR URL, Draft status, base/head refs and SHAs, execution source anchor (if distinct), source commits pushed, associated issue/PR dependencies, actual posted comment URLs/IDs and docs index link. If push/PR blocked, give exact error and local branch/commit plus prepared files, no false claim.
- Current checkpoint and blocker, which parts are done/local/qualified/actual/NOT_RUN. Latest tests/CI on exact source with links and log status. What remains and next concrete action, who must act.
- Verified source bundle and shareable handover ZIP path/size/SHA-256/restore result, protected register location privately and authorized custodian/access action (no sensitive values in response). Report counts of included/excluded/missing/restricted artifacts and any WIP outside source. No secret-bearing archive links.
- Explicit confirmation `Issue #3 is not complete unless mandatory actual acceptance is proven; this is a handover PR, not merge-ready`. List any gaps preventing full transfer; do not hide them. Receiver can continue even if release gates are not yet fulfilled.

## 17. Token Efficiency

Reuse current branch, existing source/docs, lockfiles, tests, prior evidence/receipts and review decisions. Delta reads (`git diff`, `git log`, `rg`, targeted source) instead of reading every historical prompt. One canonical handover index plus linked detailed sections, five concise PR comments, no duplicate giant MD in every comment. Do not reimplement, redo recovery, rerun all historical captures or full tests merely to prepare handoff; mark exact missing verification. Do not skip any real required test/gate for later release. Batch documentation and commit before final source freeze when possible; preserve actual source anchor if already approved. Search only relevant project artifacts, avoid private unrelated content. Keep all sensitive data protected. **Priority now is complete, durable, truthful transfer of work and creation/update of the Draft PR, not another attempt to finish Hosted deployment before sharing.**

## 18. Governance transition — single accountable owner (current draft)

The current implementation adds an inactive, versioned `wms-governance-transition/v1` record and explicit `wms-single-owner-authorization/v1` records for the remaining isolated-test Issue #3 work. The target owner is Nguyễn Thế Anh (`NewB-S2deeC0de`); the scope is exactly project `mvvrejbrsiqihxkgwmtd`. The transition is not active until actual, independently verifiable delegation records from `DatBui1826` (Private Reviewer) and `chaengnchang` (Foundation Owner) validate against the exact final source and transition-plan digest. This repository does not generate those approvals.

The new path removes repeated dual-approval dependencies only after activation. It does not alter legacy historical authorization validation, historical E4 `COMMITTED_VERIFIED` status, the unrecoverable original receipt, or any technical gate. `backend/tools/e4-recovery.mjs` supports E4 verify-after only and explicitly cannot replay E4. See [single-owner governance](docs/issue3-single-owner-governance.md) and [E4–E7 runbook](docs/issue3-e4-recovery-runbook.md). No Hosted operation was performed for this transition.
