# Issue #3 single-owner governance transition

This document defines the versioned transition implemented on the draft branch. It applies only to the remaining isolated-test work for project `mvvrejbrsiqihxkgwmtd` and Issue #3. It does not apply to production or another project.

The implementation is inactive until two genuine, independently verifiable delegation records are supplied:

| Existing authority | Required delegation |
| --- | --- |
| `DatBui1826` — Private Reviewer | `DELEGATE_SINGLE_OWNER` |
| `chaengnchang` — Foundation Owner | `DELEGATE_SINGLE_OWNER` |

The repository never creates either delegation. Each record must be supplied as a protected owner-only file and must contain a real GitHub review/comment reference, exact source SHA, exact Issue #3 scope, transition-plan digest, statement digest, and an unexpired validity window. A URL or identity string alone is not accepted as a delegation record.

## Versioned schemas

The schemas are implemented in `backend/tools/governance-transition.mjs`.
The reviewable JSON Schema is [`docs/governance/issue3-single-owner-governance.schema.json`](governance/issue3-single-owner-governance.schema.json).

`wms-governance-transition/v1` is the protected transition record. A proposed record has `status: "PROPOSED"` and an empty `delegationApprovals` array. It is intentionally inactive. An active record has exactly one validated delegation summary for each required authority and an activation record. The transition binds:

- accountable owner `NewB-S2deeC0de` / Nguyễn Thế Anh;
- the exact `reviewedGovernanceSourceRevision`;
- `isolated-test`, project `mvvrejbrsiqihxkgwmtd`, Issue `3`;
- no production or unrelated-project scope;
- historical E4 `COMMITTED_VERIFIED`, unrecoverable original receipt, no E4 replay, no database reset, and no protected historical-evidence mutation.

`wms-delegation-approval/v1` is external input. The two records are validated independently and then summarized into the active transition. The activation command does not sign, invent, or edit either approval.

`wms-single-owner-authorization/v1` is used for recovery, continuation, E5/E6/E7 phase authorization, exclusive windows, runtime acceptance, and final acceptance. It has an explicit `authorizationType`, `accountableOwner`, active `transitionSha256`, exact source/manifest/artifact hashes, phase requirements, and a source-bound execution window. It does not contain `approvedBy`, `privateReviewer`, `foundationOwner`, or a fabricated dual-approval field.

Legacy v1 operation records and historical dual-approval evidence remain on their original validators. The new path is additive and never rewrites historical reviewer records.

## Activation procedure

Use a clean checkout and set `SOURCE` to the exact final clean source revision that was reviewed. The source must be the same SHA used by the manifest, phase artifacts, transition plan, and operator checkout.

```sh
export SOURCE="<FINAL_CLEAN_SOURCE_SHA>"
export WMS_PROTECTED="$HOME/.config/wms-test"
install -d -m 700 "$WMS_PROTECTED"

node backend/tools/governance-transition.mjs --propose \
  "$SOURCE" "$WMS_PROTECTED/issue3-governance-proposed.json"
```

Send the generated proposed record’s `transitionPlanSha256` to Đạt and Trang. They must return their actual delegation records through the approved private channel. Do not create, edit, or copy those records on their behalf. After both files have been independently checked, activate:

```sh
node backend/tools/governance-transition.mjs --activate \
  "$WMS_PROTECTED/issue3-governance-proposed.json" \
  "$WMS_PROTECTED/delegation-private-reviewer.json" \
  "$WMS_PROTECTED/delegation-foundation-owner.json" \
  "$WMS_PROTECTED/issue3-governance-active.json"
```

Before activation, the command must fail closed if either delegation is absent, expired, misidentified, bound to another source, bound to another project/scope, or has a non-verifiable reference. Until activation succeeds, all single-owner operation authorization is rejected.

## Technical gates that do not change

Single-owner governance removes repeated human approval dependencies only within the delegated scope. It does not remove exact source checkout and clean-tree checks, protected input ownership, manifest and artifact/SQL hashes, target/database identity, verify-full TLS, active windows, fresh catalog-backed observations, predecessor chains, transaction outcomes, durable failure ledgers, recovery controls, or atomic no-overwrite evidence output.

The former `approvedBy` record is not reused. Historical E4 remains a committed verification fact; the missing original completion receipt is not reconstructed. `backend/tools/e4-recovery.mjs` accepts only a fresh read-only E4 verify-after record and creates an E5 predecessor marked `VERIFY_AFTER_ONLY`. It cannot authorize `--e4-commit` or any E4 replay.
