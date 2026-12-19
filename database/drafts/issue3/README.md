# Issue #3 SQL/runtime draft (WP3/WP4/WP6 preparation)

Stacked on Foundation review drafts; do not merge/apply independently. Entry signatures/output/error registry are frozen for #3. Shared helper/lock/grant proposals and official migration IDs still need the proposed Foundation owner and consumers to review. No applied migration or canonical schema snapshot is changed here.

Order: reviewed existing schema→Foundation010/020/030→this040. The four entry points are get_my_profile(uuid), assert_workshop_owner(uuid,bigint) RETURNS void, create_workshop(uuid,jsonb), set_workshop_banner(uuid,bigint,text). Runtime receives exact EXECUTE; helpers stay private. SECURITY DEFINER owners are NOLOGIN, not table owners/BYPASSRLS; empty search_path and qualified SQL. Profiles never provision on read; email is not returned from SQL. Every bigint is text inside JSONB, banner_path internal only.

Create validates unknown/read-only fields, Unicode lengths, optional values/eligibility, integer bounds, UTC/time order with DB clock after trusted-profile SHARE lock; atomic published/open/active insert with default counter0. Banner preflight is read-only; mutation rechecks role/resource/owner/lifecycle after conservative workshop FOR UPDATE→profile SHARE locks and decision clock. Only trusted server-generated object paths accepted. No counter writes, registration/FIFO engine, admin/service-role business fallback, new idempotency/reconciliation contract or retry.

Node24 + Unix-local Docker:

```sh
npm ci --prefix backend
npm run build --prefix backend
node backend/tools/local-foundation.mjs --issue3
```

Clean/upgrade test groups use actual wms_app_runtime login, strict/role/owner/null cases, bigint>2^53/max64 text, real lock waits with role/start changes, baseline FK/counter compatibility under both lock modes (not mode freeze), and actual HTTP→RPC calls with **explicit fake Auth/Storage**. Known rollback deletes only newly uploaded unreferenced fixture object; invalid post-commit projection leaves referenced object and reconciliation notice. Statement timeout/CancelRequest are actual disposable local PostgreSQL proof, not Supabase/pooler evidence. Trigger failure uses a synthetic Auth table, not actual Auth/AS-33 certification. Keep G2/G3/remote acceptance BLOCKED.

Actual runtime still requires owner-approved combined migrations, reviewed IC06/07/08/11, isolated TEST/operator approval, real Auth/provisioning/AS33 and backfill evidence, separate Storage/DB POC06, pooler/TLS/server-timeout/cancellation and provider controls. #7 owns actual catalog/list integration; #8 owner screens and #9 email PoC/full FIFO remain separate scope. No flags changed.

## Unified review U28-01/02

Create uses Foundation's proposed `trim_input` (exact ECMAScript whitespace set) for all user text. SQL/TS parity cases cover tabs/newlines/NBSP/BOM, astral code-point boundaries, invalid blank text and eligibility. Six-digit timestamp round-trip is tested; PostgreSQL rounds finer fractions while TS comparison preserves them. No new timestamp restriction or public contract is imposed; submicrosecond semantics and locale/Unicode case boundaries remain cross-review items documented in the Foundation README. Routine file040 is atomic with explicit PUBLIC/browser/runtime REVOKE, exact entry grants and ACL assertion.

Read-only PoC approval now binds `commit` to the actual git checkout, exact project/host/port/transport and `tlsPolicy: "verify-full"` (one TLS option only). `npm run build:verified` performs a clean build and records source revision/digest and actual dist digest after tsc; recording requires clean Git source. The runner rejects dirty source, stale/missing build receipt or changed build bytes before creating any connection. Build from a clean committed checkout immediately before operator use; do not copy/edit a receipt to bypass provenance. The checkout/build receipt is local provenance, not a signed deployment attestation or trust against a malicious local operator. Archives without git metadata cannot run the operator tool.

`deployedDatabaseRevision` and `deployedDatabaseReviewedBy` are separate required operator-attested fields; they do not substitute for executing source SHA and are explicitly not independently verified by read-only probes. A local SHA does not prove deployed migrations. Actual remote execution remains BLOCKED without protected operator configuration and approval; no environment variable supplies an override for executing revision.


U28-03: ordinary `npm run build` is Git-independent and cleans all dist output, including any old receipt, before tsc. Use `npm run build:verified --prefix backend` explicitly for approved operator tools from a clean committed Git checkout. It runs the same clean ordinary build, then records provenance; a recording failure leaves no receipt. Ordinary tests/deployment/archive builds do not authorize read-only PoCs. Rebuild with the verified command after any ordinary build or checkout/source change. Missing/stale/tampered/dirty provenance continues to reject before DB/Auth transport; no override or remote test authorization is introduced.

## Trang review follow-up (2026-12-19)

T28-01 application validation is proposed separately in PR #29 from merged main74e4070, then copied into this draft stack for actual local HTTP→SQL regression. NUL/unpaired UTF-16 surrogates in all six create text fields reject400 before create RPC; emoji/null/trim remain valid. This is a general HTTP fix, not an unpublished SQL-only workaround or blanket22P05 remapping. Auth metadata validation/provider behavior is a separate review item, not certified here.

T28-02 multipart cases are split/labeled and consume responses, with Windows HTTP CI on Node24.16.0 and supported Node24. Both Windows versions independently reproduced the6MiB overflow reset; bounded discard under original clocks/admission now returns413 for finite overflow, with explicit hard cleanup-cap/stall aborts. No retry/swallow or file/buffer limit increase; see backend README. T28-03 direct mutation as another organizer must leave banner_path/updated_at unchanged. T28-04 observes writer PID blocked by the exact transaction via pg_blocking_pids for both candidate lock modes; no80ms scheduling assumption. Managed CREATEROLE/owner transfer/Auth-trigger privilege PoCs remain local Foundation evidence.

T28-05 proposal only: canonical new timestamp input UTC Z, explicit seconds, optional1–6 fractional digits. No validation/SQL/API tightening is applied before owner/consumer approval. Current-behavior matrix records Z/zero-offset/minute/fraction0/1/3/6/7, submicrosecond order collapse, deadline=start and invalid calendar so differences remain visible. Shared profile lock grant, projection helper candidate and ownership are still awaiting team approval. Full FIFO and remote Supabase verification remain out of scope/blocked.
