# Operator PoC and trusted reconciliation handoff

No live mutation authorized in this implementation. DEC-01 confirms Trang Foundation owner and Thế Anh reviewer/#3 SQL owner; actual database principals/authority still unspecified. Runbooks are preparation; no fictitious evidence/verification flags. Use protected configuration, explicit target/project/transport/combined revision, maintenance authority and pre-approved fixtures/cleanup. Runtime business calls use only wms_app_runtime + frozen RPC. Maintenance inventory is a separately authorized operator activity, not a backend admin fallback.

## PoC execution inventory

`node backend/tools/poc-readonly.mjs --plan` lists POC01–04, separate POC06 Storage/DB and B08/B09/B11. Without an approval file the runner exits BLOCKED before connections. Approved read-only mode requires version1/environment isolated-test/operator/approvedReadOnly/project/transport/commit/foundationEvidenceRef and actors.student/actors.organizer matching protected TEST IDs plus exact protected TEST target, verified existing student/organizer IDs/tokens/anon key. It performs no signup, writes, provider/role changes or migrations; output is PARTIAL READONLY, never G2/G3. Verify-full TLS config is mandatory; success does not certify pooler backend/session behavior. Never use synthetic unit evidence as operator approval.

| Subcheck | Local executable preparation | Actual TEST prerequisite / action |
|---|---|---|
| POC01 | Disposable actual runtime login/bigint/denials/reuse | Exact approved project/direct or session pooler, TLS/certificate/proxy review, actual runtime login; transaction6543 requires explicit compatibility evidence |
| POC02 | Actual disposable deployment login, transfer function to NOLOGIN owner, revoke membership/CREATE and call afterward | Foundation owner approves deployment procedure; operator inventories original rights, applies only reviewed temporary rights in isolated TEST, proves final owner attributes/no runtime membership, records cleanup |
| POC03 | Actual local runtime/owner/browser ACL/RLS/column-counter negatives | Execute positive entry points and explicit deny matrix on approved fixtures; maintenance separately inventories policies/default privileges/trigger owner; no admin masquerading as runtime |
| POC04 | Synthetic Auth-table trigger rollback, forged metadata ignored, backfill dry-run/idempotency/no role overwrite | Provider signup authority, real Auth SDK test account+mailbox/cleanup, trigger-failure AS33 controlled fixture, trusted backfill approval; prove Auth row and profile rollback together; no production signup tests |
| POC06 Storage | Existing real local SDK transport deadline/abort/cleanup tests + fake-object integration | Dedicated TEST bucket and uniquely identified never-DB-referenced fixture namespace; approved server write/anon write-denial/public read/size/corrupt/timeout; retain unknown upload, never delete potentially referenced object; record target SDK/bucket/evidence |
| POC06 DB | Disposable real lock waits, profile role/start races, FK/counter checks under both modes | Owner-approved actual trigger/counter/column ACL and profile concurrency with runtime role; preserve conditional R-D09, no full FIFO acceptance claim |
| B08/B09 | Actual local server100ms/client2000ms timeout ordering and network CancelRequest, healthy connection reuse | Measure effective server setting on each real runtime/replacement/pooler connection, prove remote termination with authorized own-session observer and rollback/commit visibility. Current app client10s and proposed server10s need reviewed margin; do not silently alter defaults or inject unsupported SET/startup options |
| B11 | Read-only/operator checklist only | Operator records actual public signup state and approved disable/isolation/re-enable procedure; Codex does not change provider settings |
| B12 | Real local HTTP→RPC with explicit fake Auth/Storage fixtures | Relevant Foundation/SQL/PoC/operator approval, actual Auth/RBAC/create/banner/compensation/lifecycle-race acceptance. Existing backend/test/runtime-issue3.mjs remains opt-in/target-isolated. #3 slice is not full G3; #7 actual catalog integration remains required |

Local invocation: `node backend/tools/local-foundation.mjs --issue3`. Container is pinned, Unix-local only, loopback/tmpfs/synthetic data, automatically removed. Local server role timeout is test-only. `Client.cancel` exercises the locked pg8 API and emits its activeQuery deprecation warning; no driver upgrade performed. Remote CancelRequest/TLS/pooler behavior remains unverified.

Before actual mutation runs, operator approves named project, exact DB migration/commit revision, role/transport, fixture actor IDs, bucket/objects, negative-test injection/rollback plan and cleanup. Positive/negative assertions and each PoC subcheck receive separate PASS/FAIL/NOT RUN/BLOCKED evidence. Never set WMS_TEST_FOUNDATION_VERIFIED just to bypass an incomplete gate. POC05 is #9-only; full FIFO and production load are not prerequisites of application PR#25.

## Trusted uncertain-outcome reconciliation (#3 / #7 / #8)

1. Keep the durable actor marker. Copy only actor/intent/time/known workshop ID; share via the team-authorized channel. Do not copy tokens, email, credentials or form body. No wait/reload/logout/reset proves failure.
2. Authorized operator identifies the request using trusted server evidence and approved maintenance access, resolves any still-running statement/transaction and verifies actual DB state. Unknown create has no server intent receipt: owner/time-window candidates or catalog absence alone cannot prove correlation or rollback. If correlation is insufficient, leave uncertain; no force reset.
3. With known workshop ID, verify owner, lifecycle and current banner_path; compare the unique server-generated key from trusted reconciliation notice. A public URL or stale list is not commit proof. No new business API is assumed; #7/#8 owner management links are integrated only when actual authorized screens/projections exist.
4. Cleanup requires proof the old operation is settled, object is unreferenced across all records and cannot become referenced by its in-flight unique operation. Protect against check/delete races using the reviewed maintenance/locking procedure. Unknown outcome retains object; never delete a possibly referenced path. Cleanup failure stays recorded.
5. Operator records a sanitized verification reference/outcome/known ID. User may then submit the existing explicit reconciliation form under Web Lock/expected marker revision. Known-ID state cannot become a fresh create; banner retry needs definite rejection; completed intent allows deliberate new intent. This manual attestation is not a server-verifiable receipt.
6. Actual cross-device exactly-once, automatic reconciliation and authenticated owner management recovery require separate contract/consumer approvals. Preview/demo never substitutes for operator evidence. Issue#3 stays open until real acceptance and reviewer authorization.

### Review U28-01/02 provenance and target requirements

Use a clean committed source checkout, run `npm run build:verified --prefix backend`, and approve its actual full git SHA in `commit`. The explicit verified clean build records git SHA/source hash/actual output hash under dist; the read-only runner checks all three plus clean source before connection. Rebuild after any source or checkout change. Approval and artifacts must specify exact project/host/port/transport and `tlsPolicy: "verify-full"`; duplicate/conflicting TLS options are rejected. Use distinct `deployedDatabaseRevision` (40-char revision) and `deployedDatabaseReviewedBy` to attest deployed DB evidence; local provenance does not independently prove it. Do not fabricate approval/fixture flags or build receipts. Foundation normalization/collation/submicrosecond policy still needs owner/consumer cross-review; local parity does not settle global G0.


### U28-03 build and stacked integration preparation

Ordinary builds clean dist/old receipts and compile without Git; they never produce operator provenance. Explicit verified builds require a clean committed checkout. Do not run ordinary build after verification and expect an earlier receipt to remain valid. Recording errors invalidate the old receipt. Source revision and operator-attested deployed DB revision remain distinct; source archives are supported for ordinary deployment build, not read-only operator verification.

Integration instructions (preparation only; no merge/retarget authorized):

1. DatBui1826 reviews #25 at accepted4a141c3 and #27 independently. Keep #26/#28 Draft pending proposed owner/team shared interface, ACL/transfer/normalization/lock and official migration decisions.
2. After explicit authorization to integrate #25, inspect merge strategy and actual main HEAD. If normal merge preserves ancestry, synchronize children using regular merges and inspect diffs. A squash does not preserve feature ancestry: inspect patch equivalence/combined diff and agree a normal integration procedure with the team before changing branches or PR bases. Do not force-push/rebase or assume base retargeting alone removes duplicate history.
3. #27 can integrate after #25 approval; #26 requires owner approval as well. Retarget #26/#27 to main only when explicitly authorized and their intended diffs verified. #28 remains based on #26 until #26 is accepted/integrated; retarget only with authorization and reviewed ancestry/diff.
4. Shared `backend/test/support/targets.mjs` in reviewed #27/#28 is byte-identical: preserve the strict reviewed-target helper once. Test documentation has independent appended sections; retain readiness negatives, Foundation ACL/normalization tests and SQL/provenance/build portability cases. Do not discard one side of a documentation conflict. Also preserve #27 browser/readiness/shutdown/load workflow and #28 draft SQL/PoC workflow.
5. On the eventual approved combined tree, run backend ordinary build/full tests, explicit verified build/provenance validation from clean Git, frontend typecheck/tests/build, four Chromium suites, Windows worker/native import, full/production audits and disposable SQL clean/upgrade checks. Recheck target helper identity, frozen interfaces, default-off flags, workflow scope, effective ACLs and resulting PR diff/CI at exact final SHA. Do not use a local combined merge preview as approval or runtime evidence.
6. Only after ownership/global IC/official migration and isolated TEST authorization can operator prepare actual Auth/AS33/backfill, provider, Storage+DB POC06, TLS/pooler/cancellation and #3 runtime evidence. No remote mutation, activation or global G0/G2/G3 completion follows from this handoff.

### Integration state after Trang review (2026-12-19)

Main74e4070 includes merged #25. #27 was merged only into feature50a5a14; #30 is an unchanged11-file Draft carry-forward to main (tree identical to50a5a14), awaiting review, not a merge or retarget. #29 is the separate main-based invalid-text/multipart application follow-up; its two patches are mirrored in this SQL stack for real local HTTP→RPC regression. Keep source/build provenance after any eventual integration tied to the resulting executing SHA.

#26 remains Draft and has a test-documentation conflict with its current old feature base; no authorization to resolve by retarget/merge is assumed. Branch-push secret-free CI verifies standalone draft heads, not the unresolved combined feature/main tree. #28 is synchronized by regular parent merges and keeps its #26 base. Eventual authorized integration must preserve #27 strict targets/readiness/browser CI and both Windows HTTP jobs from #29, plus all appended Foundation/SQL regression documentation; do not discard one side. Owner confirmation/helper freeze/profile lock/timestamp policy/official migrations and actual TEST authorization still precede runtime claims. Comments/local PoCs are not formal ownership or G0/G2/G3 approval.


Post-#29 authorized integration: #26 now integrates main9172a76 and is authorized to target main; #28 remains based on #26 and synchronized by regular merges. Mirrored application patches are identical to main, strict target helper appears once, browser fixtures/Windows HTTP and all SQL/provenance tests are retained. No PR merge or future #28 retarget is authorized here. Managed Foundation candidates (owner ACL cooperation and exact-deny) are isolated unapproved test policies; accepted010 remains unchanged. Both are exercised alongside ordinary clean/upgrade040 tests, but installing040 via managed candidate is NOT RUN pending separate approval. Preserve source/build provenance on the final combined SHA, scoped reviewer agreements only, and the timestamp team-approval gate.


### DEC-01–06 approved; next operational gate

DEC-04 timestamps are now canonical input (API/shared TS/040): UTCZ, explicit seconds,0–6 fraction, valid Gregorian0001–9999. No repeat approval needed; consumers outside #3 must adopt shared schema/compareUtc in their own scope. Technical ownership, profile SHARE/exact UPDATE(full_name), draft FOR UPDATE and conditional Exact-deny preference are approved. Old Proposed statements above are historical. No actual target/principal inputs exist: remote inventory BLOCKED_TARGET; do not infer project/principal or try credentials.

Prepare a protected secret-free approval JSON: version1, environment isolated-test, scope preinstall-catalog, approvedReadOnly=true, operator, principal (connected role), maintenancePrincipal, deploymentPrincipal, project/databaseHost/databasePort/transport/tlsPolicy verify-full and actual clean source commit. Connection secret is only WMS_TEST_MAINTENANCE_DB_URL in protected environment; set WMS_TEST_PROJECT_REF/WMS_TEST_SUPABASE_URL explicitly. `npm run build:verified --prefix backend` then run acl-inventory with that explicit approval path; no default env-file discovery. Inventory only metadata in BEGIN READ ONLY, bounded queries and ROLLBACK, no PII/data/routines/mutation. Migration evidence is operator-attested presence; ledger contents and successful privileged operations are NOT VERIFIED. Do not promote from inventory status alone: exact actual ACL and operator authority must qualify and concrete rollout be confirmed. Drift/insufficient authority stops with exact metadata, no automatic remediation or Owner-ACL fallback.

Existing managed harness now prepares local Exact-deny040 lifecycle on clean/upgrade, runtime-role HTTP with explicit fake Auth/Storage after cleanup, exact RPC/private/direct/browser permissions, provisioning/backfill/locks/counters and failed040 transaction rollback. Earlier committed phases remain in ledger and require explicit forward-repair/rollback/version procedure; container deletion only discards fixture. Local lifecycle revokes deployer CREATEROLE and all temporary SET/INHERIT/CREATE, records retained NOLOGIN maintenance ownership and LOGIN disposition. These are local candidate choices, not verified real principal authority or official migration approval. Actual Supabase TEST role/ledger/PoC transport/provider operations need separate authorization; keep both PRs Draft/flags false.


### I28-01/02 inventory evidence and CLI gate

Inventory includes relation kinds r/p/v/m/f/S with table/column vs sequence privilege predicates, WMS role ownership/ACL/initial-ACL pg_shdepend dependencies in current/shared database scope (including objects outside business schemas), role presence/absence and PUBLIC effects on future WMS roles. Catalog visibility failure or unsupported/incomplete collection is insufficient, never a clean inventory. Existing-role effective privileges and named-role dependencies are preinstall invariants; explicit anon/authenticated effective business-table/column/sequence and private-routine rights are separately labeled FINAL_BROWSER_DENY. Legitimate Auth/browser service privileges are observed without a blanket deny. Default ACL risks are reported separately as future-object risks; privileged operations/hosted authority remain unverified.

CLI prints structured JSON and exits0 **only** for complete ELIGIBLE_FOR_POLICY_REVIEW evidence. DRIFT, BLOCKED_TARGET, INSUFFICIENT_AUTHORITY, incomplete/unknown status and unexpected failure exit2. Exit0 is advisory evidence capture, not deployment authorization: review target, exact object/role/privilege/grantor/dependency and concrete operator authority separately. No automatic ACL repair or Owner-ACL fallback. Remote remains BLOCKED_TARGET; actual operator inputs are required before any hosted connection.


<a id="issue3-completion-candidate"></a>

## Issue #3 completion candidate — 21/12/2026

This section supersedes historical BLOCKED_TARGET statements above: the bounded isolated TEST target is pinned to `mvvrejbrsiqihxkgwmtd`, PG17.12, postgres/session pooler5432/verify-full. It does not establish authority. The user reports joint local agreement with Trang; final owner review, exact E2 manifest approval and separate E4–E7 operation records remain required. #26/#28 remain Draft. No push, merge, activation or Issue closure is authorized.

1. Reconcile [E1.7 delta](review/E1_7_DELTA.md), review the new collector source/hash and grant private reviewer access. Run only from clean pinned evidence checkout, preserving old captures. Actual Realtime evidence must enter a new immutable v2 manifest; no synthetic function fixture is acceptable as provider evidence.
2. Validate raw JSON with `validateManifest`, bind external canonical digest with `verifyExpectedManifest`, review bounded call paths, H01 exact exceptions, H03 Auth rollback and H04-B threat model. Current draft remains INCOMPLETE until actual capture. A remains binding until B is explicitly approved.
3. Prepare exact source/build attestation and operation-specific protected records. `node backend/tools/test-operation-gates.mjs --plan` is offline. References in a record are externally attested inputs, not authority proven by the checker. No partial H02 remediation before later bootstrap/rollback/recovery gates are resolved.
4. [H02 rehearsal](review/H02_REHEARSAL.md) provides a runnable adapter: default offline, exact protected target/manifest/snapshots, separate rehearsal authorization, BEGIN/REVOKE/restore/ROLLBACK, no COMMIT. The helper is not an E4 deployment mechanism. E5 must independently recompute actual effective/shared dependencies against the expected ACL delta.
5. Review NEW-only candidate and [operator backfill SQL](../foundation/candidate/). `backfill-count.sql` is read-only and rolls back; `backfill-insert.sql` never auto-commits. Temporary normalization-helper EXECUTE belongs only to the specifically approved operator and must be removed. Preserve trusted role and idempotency; do not restore the retired privileged bridge. Actual committed Auth trigger requires a separately proven rollback actor before installation.
6. Rehearse local010→040 and H04-B harnesses. The bootstrap fixture superuser is not evidence that Supabase exposes that actor. Record actual M/B/D/O/Auth rollback/custodian actions and compensation before E6, then separately approve E7 fixtures, bucket/provider restoration, session drain/old-secret rejection/recovery, cancellation and actual #3 runtime checks using existing runtime/readiness tools.

The completion review packet contains the consolidated remaining actor/approval list. No real credentials, provider definitions, fixture approvals or verification flags are bundled. No live E4–E7 operation is implied by local success.

## Single-owner governance transition

The remaining isolated-test Issue #3 work now has an explicit, protected governance-transition path in `backend/tools/governance-transition.mjs`. It remains `PROPOSED_NOT_ACTIVE` until actual delegation records from `DatBui1826` and `chaengnchang` are supplied. Do not create those records in the repository, use `approvedBy` as a substitute, or reuse historical dual-approval evidence for a new source. After activation, the accountable owner `NewB-S2deeC0de` may issue the explicit recovery, continuation, phase, exclusive-window, runtime-acceptance and final-acceptance records described in [the E4–E7 runbook](../../../docs/issue3-e4-recovery-runbook.md). The project remains `mvvrejbrsiqihxkgwmtd`; production and unrelated projects are rejected.

## Completion review R2 delta (F01–F05)

Use `materializeVerifiedFoundation` rather than composing the old helper/B/managed substitutions separately. Input is the four pinned accepted sources, explicit A/B policy, immutable reviewed manifest digest and verified evidence packet. Output has SQL010/020/030/040, postcleanup SQL and deterministic artifact hashes; it never connects or approves deployment. Actual context absent/UNKNOWN blocks reviewed materialization. Keep A binding until external policy approval; `localFixture:true` is only for disposable test code and produces SYNTHETIC_LOCAL_NOT_RELEASE.

Local reproducible commands (Node24.24.0, disposable pinned Docker only):
```sh
node backend/tools/local-unified-candidate.mjs
node backend/tools/local-h02-rehearsal.mjs
```
The first runs full clean/historical B installation under restricted installer actors, bound guard negatives, failed040 compensation, existing RPC/lock/signup/backfill coverage and surviving credential rotation. The second owns its fixture cluster, uses actual PG17 snapshotSql/adapter and verifies savepoint/final rollback; its transport/record seam is explicitly synthetic, not actual TLS or approval evidence.

The protected H02 artifact now includes `evidencePacket`, with base64 source/scope bytes and externally referenced register hash (`encodeEvidencePacket`/`decodeEvidencePacket`). Production adapter verifies semantic evidence before connection, as well as exact raw manifest/artifact digests and full H02 function/event/dependency snapshots. Old structurally valid packets without evidence are blocked. No COMMIT option exists. Postcommit compensation and supported authority remain separate gates.

E1.7.4 additionally requires `WMS_E17_SCOPE_RECORD` and independently reviewed `WMS_E17_SCOPE_RECORD_SHA256`. The protected scope schema is in realtime-scope.mjs: exact source/support hashes, pinned evidence revision, target, scope/restrictions, designated reviewer/access references and expiry. CLI scope flag alone is insufficient. Support bytes are verified before import; supplemental catalog-policy capture is within the same read-only transaction, fixed six functions/schema/caller closure, without user data or arbitrary bodies. Review the new source hashes before authorization; old digests/old preinstall-catalog approval cannot be reused. Never generate a record and treat its own hash as owner authorization.

Filesystem-only reviewed artifact preparation (no DB connection):
```sh
node backend/tools/prepare-foundation-candidate.mjs
node backend/tools/prepare-foundation-candidate.mjs --prepare MANIFEST EXTERNAL_MANIFEST_SHA PACKET EXTERNAL_PACKET_RAW_SHA EXTERNAL_REGISTER_SHA NEW_PROTECTED_OUTPUT_DIR
```
All inputs/output must be owner-only under the protected evidence root. Supply
independently reviewed digests, not values derived as approval from untrusted
inputs. Default preparation rejects synthetic packets, missing/UNKNOWN context
and mismatched source/scope. Output is still pending external owner approval;
no SQL is executed, no existing artifact is overwritten. New collector records
must hash the full supportSourceNames set in realtime-scope.mjs. The bounded
recursive caller query includes authenticator and relevant inherited roles.
