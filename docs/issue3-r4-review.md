# Issue #3 R4 review

R4 continues \`4fee0196e666d1d997da3f4301a24781e135c33d\` and ends at the exact HEAD recorded in \`HEAD.txt\`. The delta is limited to G01–G03.

G01 now separates an immutable \`wms-e2-plan/v1\` and \`planSha256\` from later E5, E6 and postcleanup observations. Appending a matching receipt does not change the E2 digest. A later drift is compared to the frozen projection and cannot rebaseline it.

G02 phase receipts carry operation reference, query binding, sequence, predecessor receipt digest and an explicit observation window. Eligibility rejects stale, future, out-of-window, out-of-order, replayed, cross-target and mismatched-chain receipts. Synthetic receipts remain local-only and never authorize release.

G03 bootstrap projection preserves observed provider schema owners, ACL tuples and grantors. It creates only the candidate WMS bootstrap roles/memberships in the projection. The local fixture no longer rewrites provider ownership to make a candidate pass.

Targeted G01–G03 and retained R2 tests pass. The affected backend regression passes 160/160, frontend 52/52, H02 rollback-only passes on pinned PostgreSQL 17.12, and unified clean/historical 010→040 passes in disposable local containers. No remote database, Hosted mutation, owner approval, push, CI or merge was performed.

The only required human action is to provide the protected TEST environment file and actual operator/owner/private-reviewer authorization for the bounded E1.7.4 capture. After that, the exact E2 digest and operation records must be reviewed before E4–E7. Issue #3 cannot be reported closed until actual G2, #3 G3 and POC evidence exists.
