# Issue #3 handover

As of 2026-12-23 UTC. This is the single entry point for the Issue #3 continuation package.

## State

Execution source anchor: `1a1cb99474c24533fd4824b3598298d24533bce7` (`candidate/issue3-reconstructed`), clean before this documentation commit. Handover branch: `handover/issue3-complete` (documentation head will be newer). The source contains the reconstructed Auth and organizer workshop/banner implementation and the bounded local/Hosted verification infrastructure. Hosted release is **blocked**, not accepted.

Primary blocker: no fresh valid E1.7.4 bounded scope/capture and therefore no eligible E2/F01 candidate bound to the final source; E4–E7 have not been executed for this handover.

Read in order: [STATUS_AND_NEXT_STEPS.md](STATUS_AND_NEXT_STEPS.md), [DECISIONS_AND_SCOPE.md](DECISIONS_AND_SCOPE.md), [IMPLEMENTATION_MAP.md](IMPLEMENTATION_MAP.md), [EXECUTION_RUNBOOK.md](EXECUTION_RUNBOOK.md), [EVIDENCE_REGISTER.md](EVIDENCE_REGISTER.md), [VERIFICATION_AND_HISTORY.md](VERIFICATION_AND_HISTORY.md), [HANDOVER_GAPS.md](HANDOVER_GAPS.md).

Receiver first action: checkout the exact execution anchor in a new worktree, verify clean state and hashes, then obtain fresh authorized E1.7.4 read-only scope/capture. Do not run draft SQL, mutate Hosted, or treat historical receipts as current.

The application manages workshops for students and organizers. Supabase Auth remains the sole IdP; backend role/ownership checks and database RPC boundaries remain security boundaries. Private TEST credentials, fixture identities, raw provider evidence and authorization records are excluded from GitHub and are listed only by custodian in the evidence register.
