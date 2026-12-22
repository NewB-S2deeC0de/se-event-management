# Issue #3 final execution evidence

Issue #3 remains OPEN. Application and unified local Foundation are accepted at their existing scope. Actual TEST installation and POC acceptance remain incomplete.

Receipt integration now uses protected records through preparation and H02 operator consumers. Embedded legacy authority objects are explicitly rejected. The fixed catalog query bytes must match the approved phase artifact; historical records are evaluated at observation time. Current action authorization remains a separate live operation gate. Transition source hashes include operation-gate and preparation code; this produces a new E2 plan digest and does not retroactively approve old plans.

The actual historical E1 packet reaches `ELIGIBLE_FOR_OWNER_REVIEW`, with no future phase receipts and `releaseAuthorized:false`. Its raw bodies and packet stay in the protected operator directory. The review draft has no bootstrap forecast because supported Hosted bootstrap and compensation have not been qualified. It cannot materialize an installation yet.

Read-only TEST discovery observed postgres CREATE ROLE, public CREATE, auth.users TRIGGER, pg_signal_backend membership and terminate-function EXECUTE. Auth users is owned by supabase_auth_admin, with no effective owner membership for postgres. Schema auth/realtime CREATE is false. These catalog facts do not prove postcommit DROP TRIGGER authority, provider-supported credential recovery, pooler old-secret rejection or cleanup of newly created roles. No live role, grant, trigger, password or fixture was changed.

## Executable paths

- `node backend/tools/test-authority-discovery.mjs` prints the fixed read-only query digest without connecting. `--capture` connects only to the pinned isolated TEST target and always rolls back.
- `node backend/tools/actual-e2-review.mjs` assembles a protected review-only manifest and packet from the retained actual captures. It never approves or deploys.
- `prepare-foundation-candidate.mjs --prepare ...` remains filesystem-only. For observed phases, set `WMS_PHASE_CONTEXT_INDEX` to a protected external index. Entries pin approval/completion/manifest/artifact/query files and digests. E5 requires a protected E4 predecessor; later predecessor hashes derive from verified completion records.
- `h02-operator.mjs --rehearse ...` remains rollback-only. Separate committed E4 and full E6 Hosted executor qualification are still missing; do not treat local managed-deployment harnesses as live executors.
- E7 uses existing runtime-preflight/runtime-issue3 tools only after actual Foundation and runtime login are verified. Missing runtime configuration cannot be replaced with maintenance credentials.

## Promotion and integration

Observed GitHub PR #26: OPEN, base main, head draft/database-foundation-review at 10c09560a72827ec452f32137173dfb84dcc1dd5. PR #28: OPEN, base PR26 branch, head draft/issue3-sql-runtime at 73e4877369db0295012d39854cb92f23e8227fce. Both were mergeable at inspection. No merge or closure was performed.

Foundation/common SQL belongs to #26; Issue #3 routines/application/runtime integration belongs to #28. Receipt, safety tools and associated tests require shared review before splitting/cherry-picking, because their hashes are part of E2. Official migrations remain unpromoted: first qualify Hosted bootstrap, Auth compensation and credential recovery; then freeze reviewed 010/020/030/040 bytes, migration IDs, ledger and repair receipts. Do not copy drafts into automatic migrations before those gates.

## Remaining acceptance

Local API/Auth/UI regressions, restricted-actor installation and local credential old/new behavior are local evidence only. POC01 runtime pooler secret rotation/session recovery, POC02/03 Hosted ownership/RPC deny, POC04 real Auth/signup/postcommit compensation, POC06 real Storage/DB lifecycle, G2 and Issue #3 G3 are NOT_RUN on Hosted. E4-E7 cannot be marked complete. Windows and remote exact-HEAD checks require actual CI results.
