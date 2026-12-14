-- Additive alignment after 20261129194644_update_wms_schema.sql.
-- No UPDATE/backfill: legacy key + NULL payload is deliberately preserved.
-- Do not edit already-applied migrations. Inventory the actual test project first.
alter table public.registrations
    add column request_accept_waitlist boolean,
    add constraint registrations_payload_requires_key check (
        request_accept_waitlist is null or idempotency_key is not null
    );

-- New registration API routines must write key AND normalized payload atomically.
-- An existing key with unknown payload must not replay as if consent were known.
-- No grants, timestamp defaults, history constraints or business RPC change here.
