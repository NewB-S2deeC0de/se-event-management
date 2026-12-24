# Issue #3 reconstructed release review

Final candidate HEAD: `67006d185341ecbbca7f3b434d43363195a1b53f`

Backend regression: 168/168 PASS with loopback/subprocess permissions.
Frontend regression: 52/52 PASS, typecheck and production build PASS.
D1-D6 targeted coverage: 17/17 PASS. H02, H04-B local analogue and unified Docker PASS.

The reconstructed delta adds the Hosted bootstrap plan, explicit maintenance-boundary mode,
six creator ADMIN projections, temporary SET negative coverage, and lifecycle compatibility
for local four-edge fixtures. Local four-edge mode is selected only when
`maintenanceBoundary` is false; Hosted E2 uses `maintenanceBoundary: true`.

The fresh E2 read-only draft was written to protected local storage and produced canonical
manifest digest `c7591d390bbd4ee57f4983bea0e14e7c4c63bac4371fc9b7ef113bdec98ae991` and raw
manifest digest `963f563b88ae9302ed81b019fffc85216d4f9bd79759c1790af505d60fd009e1`.
Eligibility returned `Protected external scope required`; no Hosted mutation was attempted.

Release status: pending valid protected external scope binding. The latest protected E2 draft
after F02-F04 is `actual-e2-Y6ANve`, canonical digest
`f201b3f1a2559ec8242c613ed440d985e93d7e33c3789be5f1f2ea33032d841b`, raw digest
`0d8dd82c5765fb02a44fcfa4ccd65ae2134b4989dcd964b18cd61ae1e5cbc1f6`, and eligibility remains
`Protected external scope required`. No generated SQL is presented as evidence for this candidate
until materialization accepts the protected packet.
