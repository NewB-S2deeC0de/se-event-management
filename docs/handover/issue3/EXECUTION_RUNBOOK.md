# Execution runbook

As of 2026-12-23 UTC; anchor `1a1cb99474c24533fd4824b3598298d24533bce7`.

1. Clone/fetch the handover branch or restore the verified bundle. Create a new worktree, checkout the execution anchor, verify `git status --porcelain`, `git fsck --full`, and SHA256SUMS.
2. Use an authorized operator's own TEST environment and protected config. Never copy `.env.supabase-test.local`, `~/.config/wms-test`, fixture tokens, CA material or provider authorization into GitHub.
3. Run only the current scripts' `--help` and read-only preflight first. Confirm target, TLS, actor, no concurrent mutations and feature flags off.
4. E1.7.4: create fresh bounded scope, run collector immediately, retain raw evidence privately and sanitize the shareable index.
5. E2/E3: validate immutable evidence/authority/source bindings, materialize actual candidate, run exact-HEAD local regression and request fresh owner/private review.
6. E4–E7: execute only with legitimate authority and exact gates; record before/after, rollback/compensation and actual POCs. Stop on mismatch, timeout, unknown outcome or stale scope.

The handover itself performs no Hosted mutation. Receiver must not use old `/tmp` paths or historical receipts as current evidence.

## Delegated single-owner continuation

The current draft adds a separate protected governance transition for the remaining Issue #3 isolated-test work. It is inactive until real delegation records from `DatBui1826` (Private Reviewer) and `chaengnchang` (Foundation Owner) are supplied and independently verifiable. The owner is `NewB-S2deeC0de`; the transition does not cover production or unrelated projects. Use [the consolidated E4–E7 runbook](../../issue3-e4-recovery-runbook.md) after activation. Legacy dual-approval records and historical evidence remain valid under their original rules.
