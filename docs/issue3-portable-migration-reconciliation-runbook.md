# Issue #3 portable migration reconciliation runbook

Status: `PREPARED_NOT_EXECUTED`

This is a sanitized, read-only preparation artifact. It does not authorize
Hosted access, migration repair, E4/E6 replay, reset, release, FINAL_ACCEPTANCE
or merge.

## Fixed inputs

- Base source: `f9703b251b4a8db8ac46be99207cd1043061f56b`
- PR #34 source: `2668462c4cbda8df17e0c8ff408bfb0c6c87f6d8`
- Project: `mvvrejbrsiqihxkgwmtd`
- Active historical transition SHA-256: `45a516202c5e65097f06f136d157664f815b48ee34c2c9f460f6c4d4515b5c84`
- Protected E4–E7 verification SHA-256: `d939eb93ae20494c824ce604abf0a46c49ddac38d5849715f0792ac201f821c5`

The three official migrations remain byte-identical and are recorded by their
original SHA-256 values in `transformation-manifest.json`. The candidate
payloads stay outside `supabase/migrations` until the D3 gate is independently
accepted.

## Tool versions and locally verified syntax

The local syntax checks were run with Node `v24.24.0` and Supabase CLI `3.8.0`.
The CLI help was inspected for:

```sh
supabase db push --dry-run
```

The dry-run form prints migration history changes and does not apply them. The
remote form (`supabase db push --remote`) is intentionally prohibited by this
runbook. It must never be used to apply the inactive candidate, because it does
not own the approved bootstrap, guard, per-phase evidence and cleanup protocol.

## Offline package and readiness checks

Run from the exact clean source checkout with the Node 24.24.0 binary selected:

```sh
git rev-parse HEAD
git status --porcelain --untracked-files=all
node backend/tools/portable-foundation-release.mjs --render database/promotions/issue3-foundation
node backend/tools/local-portable-foundation.mjs /protected-external/issue3-portable-qualification-<run-id>
node backend/tools/readiness-v2.mjs <protected-readiness-v2.json> f9703b251b4a8db8ac46be99207cd1043061f56b
```

The qualification command must report `PASS_LOCAL_ONLY`, `hostedMutation:false`,
state A PASS, state B PASS, state C `RECONCILIATION_ONLY_NOT_EXECUTED`, and state
D `FAIL_CLOSED_NOT_EXECUTED`. The readiness validator must report all twelve
evidence groups, explicit provenance, exact target binding and no automatic
inheritance. A local result cannot satisfy a Hosted criterion.

## Required protected reconciliation inputs

Before any future review, the operator must supply through the protected
external evidence channel:

1. A fresh exact-target, TLS `verify-full` catalog/history baseline from a
   read-only session, including the migration history table and WMS object
   identities.
2. The original protected E6 SQL hashes, materialization receipt, phase ledger,
   postcleanup observation and final verification, unchanged.
3. A separately validated guard package containing only hash-bound preflight,
   policy, Realtime-deny and postcleanup checks; raw provider definitions and
   raw catalog snapshots stay outside Git.
4. A target-specific operation authorization with source, project, scope,
   exclusive window, recovery authority and explicit no-implicit-inheritance
   relation.
5. A fresh backup and a recovery owner able to distinguish committed,
   rolled-back and unknown outcomes before any retry.

No secret value belongs in the repository, this runbook or command output.

## Equivalence and history decision

For each candidate ID, the reviewer must compare the original protected phase
hash with the proposed payload hash and record separate statement, effect,
security-invariant, lifecycle and transaction-boundary relations. Hash equality
is required for unchanged bytes; it is not claimed for the structured payload
because the executor transaction anchors and phase-030 retired bridge differ.

The C-state history-only receipt may be prepared only if the equivalence record
proves that the proposed payload cannot be represented as the original E6 SQL
receipt. No manual history DML, migration repair, or new installation receipt
is permitted. If the relation or target history semantics are uncertain, the
reconciliation remains `BLOCKED`.

## Release gate

Release remains blocked until all of the following are independently verified:

- mandatory executor integration, including bootstrap order and exact
  grantor-specific cleanup;
- protected guard/package identity and all H01/H02/realtime/WMS checkpoints;
- clean-install A and historical-upgrade B qualification using actual candidate
  files;
- negative/recovery tests for source, target, authorization, package, phase,
  cleanup and unknown outcome drift;
- ordinary-runner rejection;
- provenance/readiness v2 validation;
- independent Foundation Owner and integration review of the resulting Draft
  Promotion PR.

Until then, the only truthful status is `ACTIVE_PROMOTION_BLOCKED` with local
qualification evidence retained as local-only evidence.
