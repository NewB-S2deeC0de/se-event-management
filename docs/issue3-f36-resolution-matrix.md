# PR #36 F36 correction matrix

This matrix records the implementation correction on source
`f9703b251b4a8db8ac46be99207cd1043061f56b`. It is not a release approval and
does not activate the candidate.

| Finding | Correction | Evidence/status |
|---|---|---|
| F36-01 | 010 now uses a deterministic executor-created-role assertion, exact policy-B H04-B membership predicate, helper-signature exception, effective privilege denial, and explicit policy/ACL/RLS postconditions. 020/030/040 remain portable WMS payloads; provider definitions and raw catalog snapshots are external guard bytes. | Candidate 010 `a015be8f2bddcbe9659f86f0cb6b550f2197a0d0b0871b5078d991e3bab936d8`; 020 `4ee7d7d36dd9aa9b656946fe1eff2de90e90fa05552cdff83ea84b699bcdfdfe`; 030 `8f2005800821e6604caaf2f7f9d697dc98d0040cd4e6f6e682ab8ee44e7793f4`; 040 `8070c2e325debb0b27c6d3cdb1e6b8e2e78c334feb9af2cae166ed58c4c4d131`. Original protected E6 raw hashes remain recorded, not overwritten. Byte equality is not claimed. |
| F36-02 | `protected-release-adapter.mjs` loads regular external guard files, verifies each byte hash, source, target, and binding, and executes the actual PostgreSQL lifecycle adapter. The production executor rejects callback-only adapters. Guards run before and after required phases, with fresh final observation. | Restricted PG17 A/B qualification: `PASS_LOCAL_ONLY`; no Hosted connection. Guard/package evidence is under the protected run root. |
| F36-03 | Executor adds durable operation/phase intents, predecessor hashes, committed records, unknown-commit classification, exclusive writes, failure ledger, and bounded grantor-specific recovery with fresh residual observation. | Focused executor tests pass; A/B ledgers contain phase intents through final observation. |
| F36-04 | Qualification uses separate pinned PG17 A/B clusters, managed `supabase_admin`, distinct non-superuser `postgres`, exact six H04-B retained edges, Auth helper/Realtime inventory, migration history, A/B data preservation, fresh observer, and catalog-derived C/D denial. | A and B `PASS LOCAL`; 10 backfill normalization cases, repeat-zero, preserve-existing-role, cleanup; C and D read actual catalog state and deny before durable intent or lifecycle mutation. |
| F36-05 | Readiness v2 now has fixed criteria equal to the v1 evidence inventory, typed scope/provenance, reviewer relationship, trusted regular-file/hash binding, package/current-source/phase-source hashes, same-target validation, mandatory effect-mapping records, v1 inventory fields, and separate `partialIntegrity` from `releaseEligible`. | Negative tests reject substitution, inheritance, relabeling, artifact drift, stale source, pooler targets, caller-selected criteria and symlinked evidence. Local evidence cannot make `releaseEligible` true for Hosted-required criteria. |
| F36-06 | Foundation CI runs portable A/B/C/D qualification and the portable guard/readiness/E6-equivalence test suite. The runbook uses a new external output root, fixed candidate IDs/timestamp, exact C/D behavior, and documents `supabase migration repair` syntax and write/transport prerequisites without executing it. | Pending exact-head GitHub Actions confirmation for this correction. |

## Remaining decisions and blockers

The candidate remains inactive. The offline equivalence record reports complete
candidate statement-group coverage but `BLOCKED_PROTECTED_BYTES_MISSING`: the
protected receipt/hash inventory is available, while the exact protected phase
bytes are not available in the inspected external directory. A reviewer must
still accept the per-phase effect/equivalence relation against the original
protected E6 receipt and target catalog evidence; the new payload hashes cannot
satisfy the prior byte-exact repair prerequisite. No migration history repair,
Hosted execution, release authorization, FINAL_ACCEPTANCE, or merge is
represented here.
