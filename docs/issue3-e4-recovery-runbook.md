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
| `recoveryAuthorization` | `wms-e4-recovery-authorization/v1` — explicit Private Reviewer + Foundation Owner authorization for E4 evidence recovery. |
| `continuationAuthorization` | `wms-e4-continuation-authorization/v1` — active continuation window (`startsAt <= now < expiresAt`) authorizing `["E5_OBSERVE","E6_INSTALL","E7_OBSERVE","FINAL_VERIFY"]` from `historicalSource` (`73535dbd...`) to `continuationSource` (`<RECOVERY_SHA>`). |
| `sourceTransition` | `wms-source-transition/v1` — binds `fromSource`, `toSource`, `recoverySha256`, `authorizationSha256`, and exact SHA-256 of the regenerated `E5`, `E6`, `E7` `wms-phase-operation/v1` artifacts for `<RECOVERY_SHA>`. |
| `freshAfterVerification` | `wms-e4-after-verification/v1` — catalog-backed read-only verification captured by `--e4-verify-after` (`snapshot` + `catalogPolicy`). |

*(Optional keys `register` and `lifecycle` may also be included; when omitted, verified `packet.register` and `packet.lifecycle` are used.)*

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
