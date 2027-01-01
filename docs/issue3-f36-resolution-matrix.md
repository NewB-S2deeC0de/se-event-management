# PR #36 F36 correction matrix

This matrix records the implementation correction on source
`f9703b251b4a8db8ac46be99207cd1043061f56b`. It is not a release approval and
does not activate the candidate.

| Finding | Correction | Evidence/status |
|---|---|---|
| F36-01 | 010 now uses a deterministic executor-created-role assertion, exact policy-B H04-B membership predicate, helper-signature exception, effective privilege denial, and explicit policy/ACL postconditions. 020/030/040 remain portable WMS payloads; provider definitions and raw catalog snapshots are external guard bytes. | Candidate 010 `c744f27fc72a9f15915f06ab15b49e6bb3944f9f6021900b4905b68ba21b41fb`; 020 `f19f6f1766e06b549909c52742304ad920697fbcaf46da1a4d947c2e2f52eb75`; 030 `c50b371af2bc6d3454bf4db26698cb2c392eb0454fcb53bea418cba647d047cd`; 040 `97f7ec9c2837e5dc57347c6309dba50ae8132c15f19abfef29706c7f75529d6e`. Original protected E6 raw hashes remain recorded, not overwritten: 010 `2a6a10bc18596db177ebb409d05621fd415dfeab0dd671767937def0423f4886`, 020 `a92e91fcf746c28681ae9b6300685c3e2abe8083a93789b50e992d79e7f0e21d`, 030 `7b8fb9daf048d94af08cf8421077a761ec1b287b5ed9b7c1d91a2d27c7c6f9de`, 040 `5af9fb358ecb5d5caa98418dae18d499a25a07b01328c56304868061d84ad32f`. Byte equality is not claimed. |
| F36-02 | `protected-release-adapter.mjs` loads regular external guard files, verifies each byte hash, source, target, and binding, and executes the actual PostgreSQL lifecycle adapter. The production executor rejects callback-only adapters. Guards run before and after required phases, with fresh final observation. | Restricted PG17 A/B qualification: `PASS_LOCAL_ONLY`; no Hosted connection. Guard/package evidence is under the protected run root. |
| F36-03 | Executor adds durable operation/phase intents, predecessor hashes, committed records, unknown-commit classification, exclusive writes, failure ledger, and bounded grantor-specific recovery with fresh residual observation. | Focused executor tests pass; A/B ledgers contain phase intents through final observation. |
| F36-04 | Qualification uses separate pinned PG17 A/B clusters, managed `supabase_admin`, distinct non-superuser `postgres`, exact six H04-B retained edges, Auth helper/Realtimes inventory, migration history, A/B data preservation, fresh observer, C/D denial, and direct canonical backfill tests. | A and B `PASS LOCAL`; 10 backfill normalization cases, repeat-zero, preserve-existing-role, cleanup; C/D executor denial true. |
| F36-05 | Readiness v2 now has fixed criteria equal to the v1 evidence inventory, typed scope/provenance, reviewer relationship, artifact path/hash binding, package/current-source hashes, same-target validation, v1 inventory fields, and separate `partialIntegrity` from `releaseEligible`. | Readiness negative tests reject arbitrary scope, inheritance, artifact drift, and caller-selected criteria. Local evidence cannot make `releaseEligible` true for Hosted-required criteria. |
| F36-06 | Foundation CI now runs the portable qualification job. The runbook uses a new external output root, fixed candidate IDs/timestamp, exact C/D behavior, and documents `supabase migration repair` syntax and write/transport prerequisites without executing it. | Workflow update is pending exact-head GitHub Actions confirmation. |

## Remaining decisions and blockers

The candidate remains inactive. A reviewer must still accept the per-phase
effect/equivalence relation against the original protected E6 receipt and
target catalog evidence; the new payload hashes cannot satisfy the prior
byte-exact repair prerequisite. No migration history repair, Hosted execution,
release authorization, FINAL_ACCEPTANCE, or merge is represented here.
