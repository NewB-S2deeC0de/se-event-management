# Verification and history

As of 2026-12-23 UTC. Historical counts are not combined into a final-HEAD claim.

The candidate lineage is `1452ae3` → `67006d1` → `17f6a06` → `c0838eb` → `1a1cb994`. Reported historical checks include backend 168/168 and frontend 52/52 on reconstructed source, backend 169/169 on a later source, targeted 22/22, source-pinning 7/7, and Docker/H02/H04-B local reports. These remain `REPORTED_LOCAL_PASS` unless a machine log is re-bound to the exact anchor.

Historical Hosted evidence includes rollback-only H04-B and auth compensation on TEST fixtures, classified as qualified historical fixture evidence. It does not prove Foundation installation, postcleanup, runtime POCs, E6 or E7. CI for the new handover head is pending until pushed.

Restore verification procedure: fetch the bundle, compare SHA256SUMS, `git bundle verify`, clone from bundle, checkout the recorded anchor, and compare `git rev-parse HEAD` plus tree hash with the register. Record the actual output privately and attach only sanitized results.
