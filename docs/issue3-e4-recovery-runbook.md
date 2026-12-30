# Issue #3 — E4 Post-Commit Evidence Recovery & E5–E7 Continuation Runbook

> Applies when **E4 COMMIT succeeded** on `isolated-test` (`mvvrejbrsiqihxkgwmtd`), post-commit read-only inspection confirmed the exact expected-after catalog state, and the original `e4-completion.json` bytes could not be written (`exit 4 COMMITTED_RECEIPT_WRITE_FAILED`).

## 1. Non-Negotiable Invariants

- **Never replay `--e4-commit`** and **never synthesize or forge `e4-completion.json`**.
- **Never reset `isolated-test`** or run compensation without separate Private Reviewer + Foundation Owner approval.
- Keep all protected files inside `$HOME/.config/wms-test/` (`0700` dirs, `0600` files, operator-owned, no symlinks). Never commit or paste raw provider definitions, DB URLs, or passwords.
- All 8 locked E1.7.4 files remain unchanged.

## 2. Protected Recovery Package (`recovery-package.json`)

Every entry has `{ "path": "<protected-abs-path>", "sha256": "<64-hex>" }`:

| Key | Format / Purpose |
|---|---|
| `record` | `wms-e4-commit-recovery/v1` — explicit E4 recovery predecessor (`originalReceiptBytesAvailable: false`, `canAuthorizeE4Replay: false`) binding `source` (`73535dbd...`), `recoverySourceRevision` (`<RECOVERY_SHA>`), `originalResultSha256`, `reportedCompletionSha256`, `beforeSha256`, `afterSha256`, `rehearsalPassedRef`. |
| `originalResult` | Exact stdout JSON from the historical E4 `exit 4` (`COMMITTED_RECEIPT_WRITE_FAILED`). |
| `approval` | Historical E4 `APPROVAL_JSON` valid at the time E4 committed. |
| `manifest` | Historical `CdYRNA` `manifest.json` (`672ecc06...`). |
| `artifact` | Historical `CdYRNA` `e4-artifact.pending.json` (`53fab90d...`). |
| `packet` | Historical `CdYRNA` `packet.json` (`2260cd2c...`). |
| `postcommit` | Read-only post-commit inspection output (`mutations: "NONE"`). |
| `recoveryAuthorization` | `wms-e4-recovery-authorization/v1` — authorization package with active execution window (`startsAt <= now < expiresAt`) and **two independent approval records** (`privateReviewerApproval` with `role: "PRIVATE_REVIEWER"` and `foundationOwnerApproval` with `role: "FOUNDATION_OWNER"`). Each approval record independently binds `approver` (distinct, neither equal to `operator`, single-actor only), `approvalReference` (distinct, single-ref only), `historicalSource` (`73535dbd...`), `sourceRevision` (`<RECOVERY_SHA>`), `allowedScope: ["E4_POSTCOMMIT_EVIDENCE_RECOVERY"]`, `evidenceHashes` (`manifestSha256`, `packetSha256`, `originalResultSha256`, `reportedCompletionSha256`, `postcommitInspectionSha256`), and exact `startsAt`/`expiresAt`. Legacy combined `approvedBy` strings are rejected fail-closed. |
| `continuationAuthorization` | `wms-e4-continuation-authorization/v1` — authorization package with active execution window (`startsAt <= now < expiresAt`) authorizing `["E5_OBSERVE","E6_INSTALL","E7_OBSERVE","FINAL_VERIFY"]` from `historicalSource` (`73535dbd...`) to `continuationSource` (`<RECOVERY_SHA>`), containing **two independent approval records** (`privateReviewerApproval` + `foundationOwnerApproval`, each binding distinct `approver` & `approvalReference`, `historicalSource`, `sourceRevision`, `allowedScope`, exact `evidenceHashes: { recoverySha256, manifestSha256, packetSha256, e5ArtifactSha256, e6ArtifactSha256, e7ArtifactSha256 }`, and exact `startsAt`/`expiresAt`). |
| `sourceTransition` | `wms-source-transition/v1` — binds `fromSource`, `toSource`, `recoverySha256`, `authorizationSha256`, and exact SHA-256 of the regenerated `E5`, `E6`, `E7` `wms-phase-operation/v1` artifacts for `<RECOVERY_SHA>`. |
| `freshAfterVerification` | `wms-e4-after-verification/v1` — catalog-backed read-only verification captured by `--e4-verify-after` (`snapshot` + `catalogPolicy`). |

*(Optional keys `register` and `lifecycle` may also be included; when omitted, verified `packet.register` and `packet.lifecycle` are used.)*

### Approval Provenance & Trust Model

- **What machine validation proves:** Offline JSON validators (`e4-recovery.mjs`, `test-operation-gates.mjs`, `manifest-evidence.mjs`) enforce strict schema, separation of the two approval records (`PRIVATE_REVIEWER` vs `FOUNDATION_OWNER`), non-overlapping identities/references, exact historical/recovery source revisions, evidence digests, allowed scopes, and active execution windows.
- **What machine validation does NOT prove (`EXTERNALLY_ATTESTED_NOT_CRYPTOGRAPHICALLY_SIGNED`):** Local JSON validation is structural and cross-binding verification — it does **not** cryptographically verify GitHub identities or signatures of the human reviewers. The TEST Operator and reviewers must independently verify each `approvalReference` against the actual PR #32 / PR #34 approval comments before generating protected authorization packages or executing any Hosted step.

## 3. Operator Continuation Commands (After Code Review & Fresh Continuation Authorization)

```bash
git checkout <RECOVERY_SHA>
git status --porcelain   # must be empty; Node must be v24.24.0

# Step 0 — Fresh catalog-backed read-only E4-after verification (mutations: NONE)
# Output dir MUST NOT already exist (executor reserves 0700 dir before connecting).
node backend/tools/hosted-phase-executor.mjs --e4-verify-after \
  <HIST_MANIFEST_JSON> <HIST_PACKET_JSON> <E4_RECOVERY_RECORD_JSON> \
  <CONTINUATION_AUTH_JSON> <ENV_FILE> <CA_FILE> <RECOVERY_SHA> \
  ~/.config/wms-test/e4-verify-after-<TAG>

# Add the resulting e4-after-verification.json path + sha256 into <RECOVERY_PACKAGE_JSON>.

# Step 1 — E5 OBSERVE (read-only) with E4 recovery predecessor + protected recovery package
node backend/tools/hosted-phase-executor.mjs --e5-observe \
  <E5_APPROVAL_JSON> <HIST_MANIFEST_JSON> <HIST_PACKET_JSON> <E5_ARTIFACT_JSON> \
  <E4_RECOVERY_RECORD_JSON> <ENV_FILE> <CA_FILE> <RECOVERY_SHA> \
  ~/.config/wms-test/e5-out-<TAG> <RECOVERY_PACKAGE_JSON>

# Step 2 — E6 INSTALL (writes durable e6-intent.json before mutation; atomic receipts)
node backend/tools/hosted-phase-executor.mjs --e6-install \
  <E6_APPROVAL_JSON> <HIST_MANIFEST_JSON> <HIST_PACKET_JSON> <E6_ARTIFACT_JSON> \
  ~/.config/wms-test/e5-out-<TAG>/e5-completion.json \
  ~/.config/wms-test/e5-out-<TAG>/e5-observation.json \
  <GENERATED_DIR_CDYRNA> <ENV_FILE> <CA_FILE> <RECOVERY_SHA> \
  ~/.config/wms-test/e6-out-<TAG> <RECOVERY_PACKAGE_JSON>

# Step 3 — E7 POSTCLEANUP OBSERVE (read-only)
node backend/tools/hosted-phase-executor.mjs --e7-observe \
  <E7_APPROVAL_JSON> <HIST_MANIFEST_JSON> <HIST_PACKET_JSON> <E7_ARTIFACT_JSON> \
  ~/.config/wms-test/e6-out-<TAG>/e6-completion.json \
  ~/.config/wms-test/e6-out-<TAG>/e6-observation.json \
  <ENV_FILE> <CA_FILE> <RECOVERY_SHA> \
  ~/.config/wms-test/e7-out-<TAG> <RECOVERY_PACKAGE_JSON>

# Step 4 — Out-of-source runtime credential + Issue #3 runtime acceptance
node backend/test/runtime-preflight.mjs
node backend/test/runtime-issue3.mjs
```

## 4. Final Protected Chain Verification & Stop Conditions

- Populate the protected phase index with `E5_OBSERVED_AFTER` referencing `predecessorPath = <E4_RECOVERY_RECORD_JSON>` and `recoveryPackagePath = <RECOVERY_PACKAGE_JSON>`, plus `E6_OBSERVED_BOOTSTRAP` and `POSTCLEANUP_OBSERVED`, then verify via `loadProtectedPhaseContext` + `verifyProtectedPhaseObservations`.
- **Stop immediately** on any non-zero exit (`exit 2`, `exit 3` unknown commit, `exit 4` receipt/gate failure), validator mismatch, or unexpected catalog drift. Never rerun a mutation blindly; preserve all evidence and send sanitized logs / `e6-failure-ledger.json` to Private Reviewer and Foundation Owner.
- **Durable atomic no-overwrite writes:** `atomicWriteFile` writes and `fsync`s a `0o600` temp file, publishes it via kernel-atomic `link()` (`EEXIST` under concurrent races, never overwriting an existing receipt), unlinks the temp file, and `fsync`s the parent directory.
- **Test-scope boundary:** `backend/test/e4-recovery-executor.test.mjs` exercises the full recovery-to-E7 CLI flow against an in-memory mocked DB client and in-memory filesystem (plus a separate temp-dir concurrency test for `atomicWriteFile`); it validates executor logic and fail-closed gates offline and is **not** Hosted Supabase TEST acceptance.

## 5. Single-owner governance overlay

For the remaining Issue #3 isolated-test work, the active transition is scoped to project `mvvrejbrsiqihxkgwmtd`, Issue `3`, and the final reviewed source SHA supplied at activation. It does not authorize production, unrelated projects, E4 replay, database reset, or Hosted operations during implementation.

Prepare and activate only with actual, independently verifiable delegation records from `DatBui1826` (Private Reviewer) and `chaengnchang` (Foundation Owner):

```bash
node backend/tools/governance-transition.mjs --plan "$SOURCE"
node backend/tools/governance-transition.mjs --propose \
  "$SOURCE" \
  "$HOME/.config/wms-test/issue3-governance-proposed.json"
node backend/tools/governance-transition.mjs --activate \
  "$HOME/.config/wms-test/issue3-governance-proposed.json" \
  "$HOME/.config/wms-test/delegation-private-reviewer.json" \
  "$HOME/.config/wms-test/delegation-foundation-owner.json" \
  "$HOME/.config/wms-test/issue3-governance-active.json"
```

The transition remains inactive until both real records validate. After activation, use `wms-single-owner-authorization/v1` records and append `--governance-transition <ACTIVE_TRANSITION>` to E5/E6/E7 executor commands. The explicit E4 verify-after predecessor is generated offline with:

```bash
node backend/tools/e4-recovery.mjs --verify-after \
  <HISTORICAL_STATUS> <FRESH_AFTER> <RECOVERY_AUTH> <ACTIVE_TRANSITION> \
  <MANIFEST> <ARTIFACT> <SOURCE_SHA> <OUTPUT_COMPLETION>
```

For the actual catalog-backed single-owner E4 boundary, run the executor with the historical status, recovery authorization, and verify-after artifact. It performs the read-only snapshot/policy/identity/TLS checks and writes the fresh verification plus the E4-shaped predecessor used by E5:

```bash
node backend/tools/hosted-phase-executor.mjs --e4-verify-after \
  "$WMS_PROTECTED/manifest.json" "$WMS_PROTECTED/evidence-packet.json" \
  "$WMS_PROTECTED/historical-e4-status.json" \
  "$WMS_PROTECTED/e4-recovery-authorization.json" \
  "$WMS_PROTECTED/e4-verify-after-artifact.json" \
  "$WMS_PROTECTED/test.env" "$WMS_PROTECTED/supabase-ca.crt" "$SOURCE" \
  "$WMS_PROTECTED/e4-verify-after-output" \
  --governance-transition "$WMS_PROTECTED/issue3-governance-active.json"
```

This path preserves historical dual-approval validation for the recovery package. It does not rewrite legacy records or create approvals for either authority.

## 6. Exact PR #35 single-owner executor sequence

For the PR #35 compatibility acceptance fixture, keep the historical values exact: `historicalSourceRevision=73535dbd319d94ed5d94abf295ce7cad762adf2b`, `review.expiresAt=register.expiresAt=2026-12-29T14:28:54Z`, a different active `$SOURCE`, `originalCompletionReceiptAvailable=false`, and no original E4 receipt. The fixture must be disposable evidence with the repository schemas; do not replace it with an unexpired historical manifest or provider evidence.

After the read-only E4 verify-after command above has produced the bound output directory, the remaining commands are:

```bash
# E5 OBSERVE — the verify-after predecessor and active transition are mandatory.
node backend/tools/hosted-phase-executor.mjs --e5-observe \
  "$WMS_PROTECTED/e5-authorization.json" \
  "$WMS_PROTECTED/manifest.json" "$WMS_PROTECTED/evidence-packet.json" \
  "$WMS_PROTECTED/e5-artifact.json" \
  "$WMS_PROTECTED/e4-verify-after-output/e4-verify-after-completion.json" \
  "$WMS_PROTECTED/test.env" "$WMS_PROTECTED/supabase-ca.crt" "$SOURCE" \
  "$WMS_PROTECTED/e5-out" \
  --governance-transition "$WMS_PROTECTED/issue3-governance-active.json"

# E6 INSTALL — preserve the durable generated receipt and post-cleanup observation.
node backend/tools/hosted-phase-executor.mjs --e6-install \
  "$WMS_PROTECTED/e6-authorization.json" \
  "$WMS_PROTECTED/manifest.json" "$WMS_PROTECTED/evidence-packet.json" \
  "$WMS_PROTECTED/e6-artifact.json" \
  "$WMS_PROTECTED/e5-out/e5-completion.json" \
  "$WMS_PROTECTED/e5-out/e5-observation.json" \
  "$WMS_PROTECTED/generated" \
  "$WMS_PROTECTED/test.env" "$WMS_PROTECTED/supabase-ca.crt" "$SOURCE" \
  "$WMS_PROTECTED/e6-out" \
  --governance-transition "$WMS_PROTECTED/issue3-governance-active.json"

# E7 POSTCLEANUP OBSERVE.
node backend/tools/hosted-phase-executor.mjs --e7-observe \
  "$WMS_PROTECTED/e7-authorization.json" \
  "$WMS_PROTECTED/manifest.json" "$WMS_PROTECTED/evidence-packet.json" \
  "$WMS_PROTECTED/e7-artifact.json" \
  "$WMS_PROTECTED/e6-out/e6-completion.json" \
  "$WMS_PROTECTED/e6-out/e6-observation.json" \
  "$WMS_PROTECTED/test.env" "$WMS_PROTECTED/supabase-ca.crt" "$SOURCE" \
  "$WMS_PROTECTED/e7-out" \
  --governance-transition "$WMS_PROTECTED/issue3-governance-active.json"

# Fresh CI-equivalent verification from the clean checkout.
(cd backend && npm test)
```

The protected phase index must bind the E5 predecessor plus the five verify-after files written under `e4-verify-after-output` (`historical-e4-status.json`, `e4-fresh-after-verification.json`, `e4-recovery-authorization.json`, `e4-verify-after-artifact.json`, and `issue3-governance-active.json`) by exact SHA-256 before `verifyProtectedPhaseObservations` is accepted. A wrong historical `afterSha256`, expired or missing authorization, or substituted predecessor/evidence must stop the chain.
