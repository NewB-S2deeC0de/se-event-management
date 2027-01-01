# Issue #3 portable migration reconciliation runbook

Status: `PREPARED_NOT_EXECUTED`

This is a sanitized, inactive, read-only preparation artifact. It does not
authorize Hosted access, migration repair, E4/E6 replay, reset, release,
FINAL_ACCEPTANCE, or merge.

## Fixed provenance

- Current source: `f9703b251b4a8db8ac46be99207cd1043061f56b`
- PR #34 source: `2668462c4cbda8df17e0c8ff408bfb0c6c87f6d8`
- Project: `mvvrejbrsiqihxkgwmtd`
- Historical transition SHA-256: `45a516202c5e65097f06f136d157664f815b48ee34c2c9f460f6c4d4515b5c84`
- Protected E4–E7 verification SHA-256: `d939eb93ae20494c824ce604abf0a46c49ddac38d5849715f0792ac201f821c5`

The three official migrations remain byte-identical. Candidate files remain in
`database/promotions/issue3-foundation/`, outside `supabase/migrations/`, and
are `INACTIVE_CANDIDATE` with `releaseAuthorized:false`.

## Offline commands

Run from a clean checkout with Node `v24.24.0`. Never render into the tracked
candidate directory during a review. Candidate IDs and the manifest timestamp
are fixed so the output is reproducible; the output directory must be new.

```sh
RUN_ROOT=/protected-external/issue3-portable-qualification-<run-id>
git rev-parse HEAD
test "$(git rev-parse HEAD)" = f9703b251b4a8db8ac46be99207cd1043061f56b
test -z "$(git status --porcelain --untracked-files=all)"
node backend/tools/portable-foundation-release.mjs --render "$RUN_ROOT/candidate"
node backend/tools/local-portable-foundation.mjs "$RUN_ROOT/qualification"
node --test backend/test/portable-foundation-release.test.mjs backend/test/readiness-v2.test.mjs
```

The qualification must report `PASS_LOCAL_ONLY`, A and B `PASS LOCAL`,
`stateC.executorDenied:true`, `stateD.executorDenied:true`,
`hostedMutation:false`, and identical official migration hashes in both
fixtures. Its durable writer uses exclusive file creation; reusing an evidence
directory is a failure, not an overwrite.

The local result is never promoted to Hosted evidence. It exercises a pinned
PostgreSQL 17 disposable cluster, a managed `supabase_admin` grantor, a
distinct non-superuser `postgres` executor, the six exact H04-B edges, actual
Auth helper and Realtime inventory, A/B history/data preservation, fresh-session
final observation, and the canonical `backfill-insert.sql` directly.

## Guarded lifecycle and effect equivalence

The lifecycle executor is mandatory. The production entry point rejects an
anonymous callback adapter and requires an externally loaded guard package with
regular-file checks, byte SHA-256 checks, exact source/target binding, and
per-phase guard execution. Guard bytes stay outside Git and contain no provider
function bodies or raw catalog snapshots.

Bootstrap is the only role-creation step. It creates the owner, deployer and
four WMS roles, then records the owner-to-deployer edge with `ADMIN FALSE,
SET TRUE, INHERIT FALSE`. A separate committed `bootstrap-h04b` step establishes
and verifies the six retained provider edges. Phase 010 is assertion-only for
WMS roles; it never creates or repairs roles. The 010 payload uses the exact
policy-B H04-B predicate, excludes the four reviewed Auth helper signatures
from the public/auth deny scan, replaces the ineffective blanket function
REVOKE with an effective-privilege fail-closed assertion, and appends explicit
policy/ACL postconditions. Phases 020–040 retain their WMS SQL and run external
H01/H02, Realtime reachability/deny, policy, and postcleanup guards before the
executor-owned commit.

Each phase has a durable intent, a predecessor hash, a committed/observed
record, and a failure ledger. A commit transport error is `unknown` and never
gets an automatic rollback or retry. A known later-phase failure invokes only
grantor-specific bounded revocation of temporary WMS owner authority, CREATE,
the deployer edge, and CREATEROLE, followed by a fresh-session residual check.
Evidence files are created with exclusive semantics; a ledger-write failure
cannot erase the in-memory committed phase from the failure record.

The offline equivalence record must list, for each phase, the original
protected E6 raw hash, candidate payload hash, retained statement groups,
removed transaction/bridge groups, guard groups, transaction ownership, and
effect relation. Raw protected SQL is not copied into Git. A different payload
hash is not presented as byte equality: release remains blocked until a reviewer
accepts the explicit effect/invariant relation against the original receipt and
target catalog evidence.

## State classification and history

- A: clean install; the mandatory executor may qualify the inactive package.
- B: historical-upgrade fixture; existing data, identities, counters and
  migration history must survive and the same guards must pass.
- C: already-installed target; classified as reconciliation-only and rejected
  before mutation.
- D: partial, drifted, or uncertain target; classified fail-closed and rejected
  before mutation.

The C state cannot be turned into a new receipt by relabeling an installed
target. The D state cannot be repaired by a generic runner. Any reconciliation
must preserve the original E6 SQL, receipt, ledger, postcleanup evidence and
historical catalog bytes unchanged.

## Migration-history prerequisites

The local CLI version used for syntax inspection is Supabase CLI `3.8.0`.
The supported history-repair syntax is:

```sh
supabase migration repair [<version> ...] --status applied|reverted [--remote[=<ref|branch|url>]]
```

The command is documented here only to make the transport and privilege
boundary explicit. It must not be executed for this candidate. A future review
would require: the exact linked project/branch, TLS-verified target, migration
history baseline, explicit write authorization, a fresh backup, a recovery
owner, and a decision that the candidate's effect/invariant equivalence is
accepted. `--remote` requires database-write access; `--password` is not a
substitute for target identity. No `db push`, manual history DML, or repair is
permitted by this runbook.

## Release gate

Release remains blocked until all of the following are independently verified:

1. exact protected-E6-to-candidate statement/effect equivalence, including
   010/H04-B, effective deny, helper exceptions, RLS/access and Realtime;
2. protected guard byte/identity verification and all pre-commit checkpoints;
3. clean-install A and historical-upgrade B qualification plus negative C/D,
   ordinary-runner, source, target, authorization, cleanup and unknown-commit
   tests;
4. strict readiness v2 with fixed criteria, typed provenance/scope, artifact
   hashes, reviewer relations, package/current-source hashes, and all v1
   inventory/permission/bucket/provider controls;
5. exact-head CI running the portable qualification job; and
6. independent promotion review. Local qualification never satisfies a Hosted
   criterion.

Until those gates are independently accepted, the truthful status is
`ACTIVE_PROMOTION_BLOCKED`.
