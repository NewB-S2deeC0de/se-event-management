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
