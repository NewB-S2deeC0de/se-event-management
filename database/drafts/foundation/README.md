# Foundation review drafts (WP1/WP2/WP4)

These files are **not applied migrations**. Ownership is still proposed: chaengnchang owner, NewB-S2deeC0de reviewer. The user authorized local disposable implementation/testing only. No Supabase change, ownership assignment, G0/G2/G3 PASS or production activation is implied.

Order for review: historical three migrations (unchanged) or canonical schema snapshot →010 roles/ACL/RLS →020 shared helpers →030 provisioning →separate Issue #3 SQL draft PR040. Official migration IDs, deployment transfer procedure and schema snapshot update need owner approval before anything enters `supabase/migrations`.

Pending IC decisions: helper names/return shapes; dedicated provisioning owner and fallback `Sinh viên`; narrow UPDATE(full_name) privilege needed for profile SHARE locks; shared lock mode/profile-update protocol; actual counter trigger owner inventory and production default privileges. Conservative FOR UPDATE is used in the draft, not an official FOR NO KEY UPDATE freeze. Existing counter trigger ownership and transitional service_role grants are unchanged. Runtime has no owner memberships, business table/sequence/DDL access or private-helper execution. Schema-qualified SECURITY DEFINER functions have empty search_path and exact entry-point grants.

Run only on a Unix-local Docker daemon, Node24:

```sh
npm ci --prefix backend
npm run build --prefix backend
node backend/tools/local-foundation.mjs
```

Harness pins official PostgreSQL17 image digest, creates a random labeled tmpfs container with only127.0.0.1 published, synthetic Auth table/users and trust authentication for disposable fixtures only. It accepts no remote target argument, uses no Supabase/production credentials, and removes only its own container in finally. Do not use trust auth for a real deployment. Tests apply clean snapshot and unchanged historical-upgrade paths separately; compare columns, roles/ACL/RLS, forged metadata denial, provisioning rollback/backfill, eligibility, private full-queue rank/projection, role drift denial and server timeout/CancelRequest. PASS LOCAL is not actual Supabase Auth/AS-33, pooler/Storage or G2 evidence.

Backfill is operator-only: inspect dry-run count first, authorize execution separately; never overwrite profiles/roles. No automatic execution occurs in the draft. Local role statement_timeout100ms is a test-only mutation, not deployment configuration or a change to the application’s10s client default. Operator must decide measured server/client timeout ordering on isolated TEST.

Remote POC-01–04 and POC-06 Storage/DB subchecks remain separate BLOCKED work until operator approves project, actors, bucket, roles/migration revision and protected credentials. POC-05 remains #9-only. Full FIFO is not implemented.

Draft helper review inventory (not an IC freeze): `assert_actor_role(uuid,text)→void`; `lock_actor(uuid,text)→void` with profile SHARE; `lock_workshop(bigint)→void` with conservative FOR UPDATE; `parse_eligibility(text)→jsonb`; `evaluate_eligibility(text,text,text)→boolean`; `project_workshop(bigint,timestamptz)→internal JSONB`; `active_queue_rank(bigint)→TABLE(registration_id bigint,queue_position bigint)`. Rank is computed over the complete active queue before any consumer filter/pagination; native helper IDs stay bigint until the consumer’s JSONB projection casts to text. Helpers are not granted to runtime/browser roles.

Existing elevated/login owner, dangerous runtime role, memberships or ownership of business tables cause the draft to fail closed rather than silently adopt drift. Each file is intended for a transactional migration runner with an approved version ledger; rerunning complete CREATE statements after partial deployment is not a repair strategy. Before conversion to official migrations, owner must review temporary transfer rights, forward-repair/rollback, clean+upgrade evidence and resulting schema/privilege snapshot. No remote application is authorized by this README.
