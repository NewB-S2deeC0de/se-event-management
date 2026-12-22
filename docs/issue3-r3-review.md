# Issue #3 R3 local candidate

Base: `5b26d5a238a73a372d6fccfb1b45d41f559625c7`. Scope is R2-F01–F03 only. No application code, frozen API/RPC, accepted SQL baseline, default H04-A selection, Hosted inventory, feature flag or remote state changed.

## Resolution ledger

| Finding | Implementation | Verification |
| --- | --- | --- |
| R2-F01 | Typed immutable E1 observation; E4 identity/before and exact PUBLIC-EXECUTE removal forecast; separate E5, E6/bootstrap and postcleanup observation receipts. Predictions bind source frame, transition implementation hashes and A/B plan. Review/E4 may retain pending E5/E6; materialization requires explicit installation projections; runtime eligibility requires fresh phase observations. H02 revalidates the full E1 policy in its rollback-only transaction. | `r3-targeted.test.mjs`, existing manifest/materializer/H02 tests, actual PG17 H02 without WMS roles; unified restricted clean/upgrade installer. |
| R2-F02 | Section-specific canonical rows derive from E1 catalog snapshots and exact bounded query. Mandatory callers and membership closure; exact schemas/roles/defaults/effective/dependency/shared-dependency/path coverage. All raw dependency rows must be accounted for. Static paths are six exact-definition `REVIEWED_BOUNDED` attestations tied to the external private reviewer reference, never observed or exhaustive. Empty observed sets need the same query binding. | Fully rehashed arbitrary caller/nested UNKNOWN probes; wrong caller, edge, dependency, scope, query, phase and review status negatives; legitimate empty set positives. Existing digest mismatch tests retained. |
| R2-F03 | WMS effective Realtime USAGE denied; incoming stored dependencies fail bounded policy review. Shared SQL checks namespace USAGE and recursive stored dependencies through functions, rewrites/views and policies. Guard runs in preflight, before every installation COMMIT and postcleanup. Provider PUBLIC EXECUTE is preserved. Residual WMS raw EXECUTE without USAGE is explicitly `OWNER_DECISION_REQUIRED_NOT_APPROVED_SAFE`. | Actual PG17 PUBLIC/explicit/inherited USAGE, stored view and SQL-standard function negatives in preflight and postcleanup; provider call succeeds, WMS ordinary lookup denied. Fully bound unsafe synthetic policy fails eligibility. |

## Operator handoff and gates

1. Reconstruct this exact candidate from the base and source delta. Use Node 24.24.0 and locked dependencies. All local fixture records are labelled synthetic and cannot authorize Hosted work.
2. Keep actual E1.2–E1.6 captures immutable. The actual E1.6 raw digest remains `436eec1c04590f050b5c1ee75fff529f27c477e2742d887092d7182d6733ae2d`. The E1.7.4 collector and its raw v2 schema/snapshotConsistent logic are unchanged. A protected authorized scope must bind the current collector/support bytes before any real capture.
3. Build a review packet from the actual E1 catalog; use an explicit bootstrap plan only when that plan has independently established authority. `buildFromCaptures` without a plan creates a pending review/E4 candidate, with null installation aliases. `prePolicy` and `postPolicy` are compatibility aliases for projected installation states, never E1 observations.
4. External private review supplies bounded static attestations, immutable packet/register digests and the real E2 owner decision. `makeCoverage` only formats supplied review assertions; it does not perform human review or approve a manifest. Review eligibility always returns `releaseAuthorized:false`.
5. E4 uses the E1 policy and exact H02 before/after snapshots, checks the live catalog before REVOKE, restores the savepoint and rolls back the entire transaction. Preserve the existing protected E4 operation approval, TLS, source, exclusive window and restore gates. A rehearsal PASS never authorizes commit.
6. After independently authorized H02 commit, collect a fresh read-only E5 observation. After authorized bootstrap, collect E6 independently. Use phase captures with `wms-phase-capture/v1`, exact target/identity/source and authorization reference; register their raw/canonical receipts separately from E1. Predictions cannot fill these observations. Unexpected differences block, with no automatic provider repair.
7. Materialized 010→020→030→040 SQL is an unapplied review artifact. Revalidate all existing E6/E7 approvals, exact target, bootstrap, rollback, credentials/session channels and fresh observed phase gates before execution. The same rendered SQL must be reviewed and used; no second installation path. Preserve rollback capture/restore and failure cleanup from R2.
8. Run postcleanup checks after removing temporary installer privileges and collect a separate observed postcleanup receipt. A policy snapshot does not certify dynamic/cached execution paths. Recursive SQL is bounded to stored catalog dependencies; additional dynamic bodies remain outside the authorized capture scope.

Runtime eligibility deliberately blocks any residual Realtime EXECUTE requiring owner decision. R3 does not implement an approval shortcut for that residual. A human disposition and its exact authorized policy/gate binding are needed before any Hosted installation. Do not revoke provider PUBLIC EXECUTE as an automatic repair. Exact projected bootstrap rights are expectations, not evidence; unmodelled provider/implicit privileges must be reconciled with fresh authorized capture and review, never silently promoted.

## Reproduction

From the candidate root, use the locked Node version:

```sh
cd backend
npm ci --offline
npm run build
node --test --test-isolation=none test/*.test.mjs
node tools/local-h02-rehearsal.mjs
node tools/local-unified-candidate.mjs
cd ../frontend
npm ci --offline
npm run typecheck
npm test
npm run build
node test/run-browser.mjs
```

The PG17 harnesses own disposable pinned-image containers on loopback, accept no external target and remove their containers. The browser harness owns its local servers/profile and uses fake local auth/API fixtures. Existing Hosted prerequisites remain unsatisfied; none of these commands provide Supabase acceptance or owner approval. Detailed actual outputs, exact candidate HEAD and archive checks are in the R3 completion ZIP.
