# Foundation review drafts (WP1/WP2/WP4)

These files are **not applied migrations**. DEC-01(user/team20/12/2026) confirms chaengnchang/Trang Foundation owner and NewB-S2deeC0de/Thế Anh reviewer/Issue3 SQL owner. This technical decision does not change repository assignees/permissions or imply formal GitHub approval. DEC-02 Exact-deny is preferred only after actual inventory and verified operator authority; DEC-03 keeps runtime/deployment principals separate with controlled temporary rights and cleanup. DEC-04 approves canonical UTC Z+seconds+0–6 fractional digits (Gregorian0001–9999), implemented atomically on #28. DEC-05 retains conservative FOR UPDATE draft/profile FOR SHARE+exact UPDATE(full_name); full shared lock freeze remains open. DEC-06 actual remote read-only inventory is BLOCKED_TARGET until exact isolated target/principal/authorization arrive. No migration, remote mutation, activation or G0/G2/G3 completion is authorized. Earlier Proposed statements below are historical and superseded only for these approved decisions.

Order for review: historical three migrations (unchanged) or canonical schema snapshot →010 roles/ACL/RLS →020 shared helpers →030 provisioning →separate Issue #3 SQL draft PR040. Official migration IDs, deployment transfer procedure and schema snapshot update need owner approval before anything enters `supabase/migrations`.

Pending IC decisions: helper names/return shapes; dedicated provisioning owner and fallback `Sinh viên`; narrow UPDATE(full_name) privilege needed for profile SHARE locks; shared lock mode/profile-update protocol; actual counter trigger owner inventory and production default privileges. Conservative FOR UPDATE is used in the draft, not an official FOR NO KEY UPDATE freeze. Existing counter trigger ownership and transitional service_role grants are unchanged. Runtime has no owner memberships, business table/sequence/DDL access or private-helper execution. Schema-qualified SECURITY DEFINER functions have empty search_path and exact entry-point grants.

Run only on a Unix-local Docker daemon, Node24:

```sh
npm ci --prefix backend
npm run build --prefix backend
node backend/tools/local-foundation.mjs
```

Harness pins official PostgreSQL17 image digest, creates a random labeled tmpfs container with only127.0.0.1 published, synthetic Auth table/users and trust authentication for disposable fixtures only. It accepts no remote target argument, uses no Supabase/production credentials, and removes only its own container in finally. Do not use trust auth for a real deployment. Tests apply clean snapshot and unchanged historical-upgrade paths separately; compare columns, roles/ACL/RLS, forged metadata denial, provisioning rollback/backfill, eligibility, private full-queue rank/projection, role drift denial and server timeout/CancelRequest. PASS LOCAL is not actual Supabase Auth/AS-33, pooler/Storage or G2 evidence.

Backfill is operator-only: inspect dry-run count first, authorize execution separately; never overwrite profiles/roles. No automatic execution occurs in the draft. Local role statement_timeout100ms is a test-only mutation, not deployment configuration or a change to the application’s10s client default. Operator must decide measured server/client timeout ordering on isolated TEST.

Remote POC-01–04 and POC-06 Storage/DB subchecks remain separate BLOCKED work until operator approves project, actors, bucket, roles/migration revision and protected credentials. POC-05 remains #9-only. Full FIFO is not implemented.

Draft helper review inventory (not an IC freeze): `assert_actor_role(uuid,text)→void`; `lock_actor(uuid,text)→void` with profile SHARE; `lock_workshop(bigint)→void` with conservative FOR UPDATE; `parse_eligibility(text)→jsonb`; `evaluate_eligibility(text,text,text)→boolean`; `project_workshop(bigint,timestamptz)→internal JSONB`; `active_queue_rank(bigint)→TABLE(registration_id bigint,queue_position bigint)`. Rank is computed over the complete active queue before any consumer filter/pagination; native helper IDs stay bigint until the consumer’s JSONB projection casts to text. Helpers are not granted to runtime/browser roles.

Existing elevated/login owner, dangerous runtime role, memberships or ownership of business tables cause the draft to fail closed rather than silently adopt drift. Each file is intended for a transactional migration runner with an approved version ledger; rerunning complete CREATE statements after partial deployment is not a repair strategy. Before conversion to official migrations, owner must review temporary transfer rights, forward-repair/rollback, clean+upgrade evidence and resulting schema/privilege snapshot. No remote application is authorized by this README.

## Unified review remediation (U26-01/02, U28-01)

Shared creator global defaults are **not changed**. PostgreSQL schema-local default REVOKE cannot subtract global PUBLIC EXECUTE. Each routine file now contains its own transaction: CREATE/owner transfer, explicit REVOKE PUBLIC/browser/runtime, exact GRANT, effective ACL assertion, COMMIT. The deployer must execute the whole file with stop-on-error, never split/autocommit statements or nest it in an unrelated transaction. Future routines must follow the same protocol; owner-approved creation-role/global policy remains a rollout prerequisite. Ownership transfer does not apply the new owner's defaults retroactively. Local probes cover the actual maintenance creator, temporary deployment LOGIN and all three SET ROLE owners; the original schema-only behavior is deliberately shown to leak before rollback. No shared Supabase global defaults are modified.

Initial installation is intentionally strict: WMS named roles must have expected attributes and no incoming/outgoing membership (therefore no transitive SET/INHERIT path), role/database settings, ownership or explicit ACL dependencies in the target database/shared objects. Effective table/column/sequence and function privileges include PUBLIC/inheritance. Unexpected preexisting grants fail closed before schema creation; no broad silent repair is attempted. Maintenance membership is allowed only in the separately reviewed transfer procedure **after** inventory, then revoked. Other databases require their own operator inventory; this is not cluster-wide certification. Existing transitional service_role rights/counter trigger ownership stay unchanged. Adversarial fixtures include incoming/transitive memberships, attributes/settings, column/table/PUBLIC rights and object/function ownership/ACL. This first-install draft is not a rerun/repair procedure.

`trim_input(text)` is a private proposed helper implementing the exact ECMAScript String.trim WhiteSpace/LineTerminator code points, including NBSP/BOM, excluding U+0085/U+200B. SQL create/provision/backfill/eligibility consumers use the same helper; keys are never separately trimmed and are compared exactly with C collation. Length uses Unicode code points, not UTF-16 units. No new normalization of stored titles/names is introduced; FACULTY retains NFC/lowercase and prefixes remain exact/case-sensitive. Parity covers tabs/newlines/NBSP/BOM, astral lengths, blank/ALL/null and duplicate keys. Shared helper acceptance remains an owner/consumer decision.

Collation boundary: FACULTY lowercasing still follows the PostgreSQL database locale/Unicode version; local evidence covers Vietnamese/ASCII NFC/case only, not all language-specific JS/SQL case mappings. Non-deterministic collations and Unicode-version differences require isolated TEST review before freeze. Timestamp boundary: PostgreSQL stores microseconds; TypeScript comparison retains arbitrary fractional precision. Six-digit timestamps are lossless; finer fractions may round on storage. No public precision restriction or contract change is introduced by this draft; submicrosecond policy remains a cross-review decision, not a claimed parity result.

## Trang review candidates and regressions (2026-12-19)

T26-01 candidate only: project_workshop filters draft and returns SQL NULL for draft/absent rows; published and cancelled projection is retained. Proposed owner/consumer approval is still needed before helper freeze. Consumers must retain role/resource/owner precedence and translate absent/draft into contract 404, never 200/null. This draft change is not a public draft API.

T26-02/03 official local regression now rejects explicit INSERT confirmed_count (including0), rejects UPDATE, proves default0 when omitted, asserts exact registration identities with inverse registration/queue order and tied joined_at, reranks after cancellation, excludes an adversarial stale inactive row and checks workshop isolation. This is queue rank verification, not a FIFO promotion engine.

T26-04 retains proposed UPDATE(full_name) for profile SHARE: the privilege really permits updating that column, not a special lock-only right. The NOLOGIN owner, no runtime/browser membership, exact grants and absence of exported name mutation remain mandatory. Local transactions now prove the actual blocked profile writer PID/blocker before release; no IC-07 freeze implied.

D26-01 local managed CREATEROLE PoC demonstrates PostgreSQL17 automatic creator ADMIN membership and that the strict draft inventory rejects it. No blanket exemption/repair was introduced: owner must approve the deployment membership/transfer protocol before real managed deployment. D26-02 separately tests missing vs granted TRIGGER/EXECUTE for trigger installation and trusted student provisioning under a synthetic Auth dispatcher without function EXECUTE. Existing transfer/revocation and local rollback tests remain. These local catalog observations are not actual Supabase privileges, Auth/AS-33 or G2 evidence.


## Scoped reviewer acceptance and separate managed policy candidates

Trang accepted T26-01/T26-04 at reviewed91772f9: [review](https://github.com/NewB-S2deeC0de/se-event-management/pull/26#issuecomment-7867295931). The scoped agreement is SQL NULL for draft/absent projection with caller guards/404; and exact UPDATE(full_name) ON public.users for profile SHARE under NOLOGIN/exact grants/no runtime-browser membership/no exported name mutation. This is real write permission, not lock-only. It does not confirm Foundation ownership, all-consumer IC-07/global G0 or managed deployment policy. Trang also endorses UTC Z+seconds+0–6 fractional digits, but [team approval remains pending](https://github.com/NewB-S2deeC0de/se-event-management/pull/28#issuecomment-7867330026); do not tighten API/TS/SQL yet.

| Decision | Candidate / required authority | Status |
|---|---|---|
| Owner/reviewer/deployment principal | Proposed chaengnchang/NewB-S2deeC0de; operator identifies actual maintenance and managed principals | Ownership/principal NOT CONFIRMED |
| Maintenance pre-provisioning | Authorized maintenance creates WMS roles with no owner membership; controlled non-super installer temporarily SETs a dedicated NOLOGIN schema/table-maintenance owner; explicit temporary owner SET/INHERIT/schema CREATE rights permit transfer/trigger setup; revoke and assert final ACL | LOCAL CANDIDATE, no official policy approval |
| Managed creator membership exception | Actual PostgreSQL17 automatic ADMIN grantor/options must be explicitly reviewed; ADMIN can delegate, SET/INHERIT false is not harmless; no blanket exception or promise of revocation without authority | NEEDS OWNER/OPERATOR DECISION; guard unchanged |
| Profile/projection consumers | Preserve Trang scoped conditions and caller guards; coordinate remaining consumers/exact edit grants/counter owner | Scoped agreement recorded, broader freeze pending |
| Timestamp/lock mode | Team approves API+TS+SQL policy together; workshop mode requires POC06-db/owner review | No timestamp tightening or NO KEY UPDATE freeze |

Local-only prototype: `node backend/tools/local-foundation.mjs --managed-candidate` reuses the existing pinned disposable PostgreSQL harness. Candidate installer is non-super CREATEROLE; WMS roles are deliberately pre-provisioned by authorized maintenance, avoiding automatic ADMIN membership rather than weakening010. The prototype makes temporary maintenance/schema/table authority explicit, keeps the accepted010 file/guard unchanged, tests isolated010 ACL alternatives followed by unchanged020/030 owner transfer/trigger installation, then revokes SET/INHERIT/CREATE authority and asserts no residual delegation/runtime/browser access. Synthetic Auth is not Supabase. Any failure is reported BLOCKED CANDIDATE with phase/code; notices and cleanup are recorded. Existing automatic-membership negative PoC remains. This is a committed test-only local policy candidate for review, not an official migration or permission to transfer production object ownership. Actual maintenance ownership, default privileges/grantor, residual ADMIN and cleanup authority must be approved before integration.


Original unmodified010 candidate result (local PostgreSQL17.12, reproduced before each alternative below): BLOCKED CANDIDATE, SQLSTATE42501 at accepted010, `permission denied for function wms_set_updated_at`. Pre-provisioning WMS roles/table-schema authority alone does not authorize revoking grants on an existing function owned by the maintenance creator. The original010 guard/SQL is unchanged. Temporary rights were revoked and the disposable container removed;020/030 in that original blocked path is NOT RUN; the two isolated alternatives below are tested separately. Decide the authorized maintenance/function-owner deployment path or exact reviewed authority first; do not silently transfer counter-trigger ownership, add broad ADMIN membership or promise removal without authority. This candidate reports exit2 when blocked, not an end-to-end PASS.


## D26-01b isolated policy comparison (post-#29)

The original accepted010 file/guard is unchanged and the exact broad REVOKE still reproduces42501 under the managed session. Candidate logs retain current_user/session_user, failing statement, each historical function owner/ACL grantor/effective runtime EXECUTE and before/after catalogs. No existing counter/trigger function owner or global default is changed.

Two **unapproved** local variants are compared in the existing harness. `owner-acl`: after unchanged fail-closed preflight, the actual existing-function owner executes REVOKE on the exact four historical functions; managed deployment uses same-transaction effective-deny assertions in the isolated010 candidate at the original REVOKE position and before commit. `exact-deny`: no owner ACL phase, permitted in the prototype only when preflight already proves no target EXECUTE rights; the same assertions apply. Neither silently skips42501 or repairs unexpected drift. Both substitute only this statement in an in-memory candidate; they are not the accepted010 migration. Owner must approve a deployment policy before promotion.

Both reject explicit/PUBLIC EXECUTE, incoming/outgoing membership and confirmed_count privilege drift; a newly default-PUBLIC function is rejected/rolled back in the same transaction. Temporary grantor/ADMIN/INHERIT/SET values are asserted, non-super installer performs020/030 transfer/trigger installation, trusted synthetic provisioning/backfill and final roles/RLS/ACL/column snapshot are checked after cleanup. The explicit failure probe leaves a function in an uncommitted transaction after020, then proves rollback and revocation of all temporary rights. Earlier committed phase objects are discarded with the local container, not misrepresented as whole-install rollback. Managed040 hook is prepared here and exercised by #28 under approved LOCAL CANDIDATE scope; actual hosted040 remains NOT RUN. Existing ordinary #28 clean/upgrade040 regression stays separate.

These are PASS LOCAL CANDIDATE results only if actual assertions and cleanup succeed; neither establishes operator authority on Supabase or a G0/G2/G3 gate. Required owner/operator decision: actual deployer/function-owner authority, preferred cooperative owner phase versus exact-deny policy, temporary maintenance ownership/SET/CREATE, residual administrative ability and forward-repair/rollback. The managed LOGIN retains only its deliberately configured CREATEROLE capability, has no owner ADMIN/delegation/SET/data/schema authority after cleanup; operator must decide its real lifecycle. No broad grants or membership exception is promoted into accepted policy.


Current execution gate: selected Exact-deny procedure is not promoted by policy preference alone. Actual target/principal/inventory/authority remains missing. Existing isolated candidates stay test-only; #28 extends managed040 locally under Exact-deny without claiming selected policy installed on Supabase. Cooperative Owner-ACL is not automatic fallback. No accepted010 changes, broader grants or historical function ownership changes before the remaining operational gate.


DEC-04 implementation delta is owned by #28 (API/shared TS/SQL/tests atomically); previous finer-fraction/policy discussion is historical, not permission to accept input precision beyond6. The optional managed harness hook supports clean/historical-upgrade040 on #28, failed040 transaction rollback/committed-phase ledger, local CREATEROLE revocation and explicit retained NOLOGIN maintenance schema/table ownership. This prepares the approved local candidate without choosing actual principals or changing accepted010; actual inventory/authority remains BLOCKED_TARGET.

### Local policy candidate (pending owner review)

`backend/tools/foundation-policy-candidate.mjs` keeps membership policy A as
its default and exposes explicit B validation for exactly four retained
`supabase_admin` grantor → `postgres` member edges, ADMIN true, SET/INHERIT
false. Retained ADMIN can later grant SET/INHERIT and manage credentials;
this is a policy change, not equivalent authority to A. Provider authority,
credential survival, issuance/revocation and recovery still require actual proof.
No deployed guard selects B automatically.

The same module renders a NEW-only provisioning candidate from the unchanged
030 baseline, removes provisioning Auth reads and retires the legacy backfill
bridge with RESTRICT. `candidate/backfill-count.sql` is the separate trusted
operator read-only count; `candidate/backfill-insert.sql` is a separately
approved transaction with explicit operator commit. Neither is installed or
run automatically. Trigger compensation requires supported authority over
`auth.users`; local candidate generation does not prove that authority.

Targeted tests: `node --test backend/test/foundation-policy-candidate.test.mjs`.
These verify policy/schema transformation only; SQL integration, role lifecycle,
H01/H02 event behavior and Hosted acceptance remain separate checks.

The disposable integration harness now installs this NEW-only 030 candidate
with 010→040 for both clean and historical fixtures, including legacy bridge
RESTRICT-dependency rejection, bridge absence, trusted operator count/insert,
no provisioning Auth SELECT, and failed-signup rollback analogue. The accepted
030 remains unchanged. Old `dry_run=true/NULL` checks map to operator count;
`false` maps to operator insert/idempotency, with no role overwrite.

`node backend/tools/local-h04-b.mjs` starts its own pinned disposable PG17
container with bootstrap `supabase_admin` and restricted maintenance `postgres`.
It checks exact automatic edges, self-REVOKE warning/no-op, temporary issuance
and revocation, and surviving custodian rotation with SCRAM old-secret rejection.
This proves a local analogue only; provider authority and production session
controls remain unproven. `local-foundation.mjs --managed-candidate --issue3`
also invokes synthetic H01 metadata-binding and H02 event before/revoke/restore
and caught-failure tests. H01 supplemental binding alone does not replace the reachability guard.

The dedicated H04-B harness additionally installs full candidate010 using
`candidateRolesSql` with bound synthetic helpers. Negative fixtures cover an
unintended SQL wrapper, stored-OID view exposure, changed helper body and
namespace CREATE grants. Forged claim GUCs do not grant runtime Auth/profile
lookup or namespace access. This is bounded local path evidence, not exhaustive
dynamic/cached reachability or actual provider-helper review. Existing runtime
sessions survive password rotation; separate fixture provider termination drains
the old session, and new SCRAM connections reject the old secret.


Current target note (21/12): historical BLOCKED_TARGET above is superseded by
bounded TEST target metadata. Actual E1.7.4/private review, exact E2 manifest,
bootstrap/trigger rollback and credential/session authority remain blocked.
Local exact-helper exceptions require reviewed bindings and explicit candidate
materialization; default/deployed010 is not silently switched to B. Candidate
source changes are reviewed separately from evidence pinned to old #28.

### Completion review R2 unified candidate

`materialize-foundation-candidate.mjs` pins all four accepted baseline hashes and
renders a single evidence-bound010→040 artifact. The broad public-function REVOKE
is replaced by preflight/precommit effective-deny assertions, not silent ACL repair.
010 explicitly enables/asserts WMS RLS, policies, direct-access/counter boundaries;
postcleanup checks bind full helper/H02 metadata and bounded caller context plus
minimal runtime RPCs and temporary CREATE removal. The same renderer and SQL are
used by `local-unified-candidate.mjs` with restricted maintenance/deployer actors
and a separate fixture bootstrap/table owner. Fixture provider event ownership is
labeled as an analogue; it is not proof of supported Hosted ownership/authority.
