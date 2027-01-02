# Issue #3 portable Foundation candidate

Status: `INACTIVE_CANDIDATE`

This directory is deliberately outside `supabase/migrations/`. The payloads are
candidate artifacts for the approved promotion architecture; they are not an
official migration history and cannot be applied by an ordinary migration
runner.

Source binding: `f9703b251b4a8db8ac46be99207cd1043061f56b`

The four payloads are derived from the reviewed Foundation/Issue #3 drafts. The
renderer performs two explicit transformations only:

1. It removes the outer `BEGIN;` and `COMMIT;` anchors so the mandatory release
   executor owns transaction boundaries.
2. In phase 030 it applies the existing `newOnlyProvisioning` transformation,
   which retires `wms.backfill_profiles(boolean)` and removes its provisioning
   owner privileges. The bounded R9 inline operator procedure remains outside
   this package at `database/drafts/foundation/candidate/backfill-insert.sql`.

Provider-managed definitions, raw catalog snapshots, credentials and protected
target guard bytes are not committed. `guard-binding.example.json` contains
placeholders only; a real executor invocation must receive a separately
validated protected guard package.

## Local commands

```sh
node backend/tools/portable-foundation-release.mjs --render database/promotions/issue3-foundation
node backend/tools/local-portable-foundation.mjs /tmp/issue3-portable-qualification
node --test backend/test/portable-foundation-release.test.mjs backend/test/readiness-v2.test.mjs
```

The local qualification creates separate loopback-only PostgreSQL 17 containers
for A (clean) and B (historical), applies the three byte-identical official
migrations once in each, and then invokes the candidate payloads through the
mandatory executor interface. It is `PASS_LOCAL_ONLY`; it is not Hosted
evidence, release approval, or a migration-history repair.

State C is reconciliation-only: an already-installed E6 target must not run
bootstrap or 010–040 again. State D (partial, unknown or drifted) is fail
closed and requires bounded recovery. `supabase db push` is rejected for this
candidate until D3 technical qualification and independent release review are
complete.
