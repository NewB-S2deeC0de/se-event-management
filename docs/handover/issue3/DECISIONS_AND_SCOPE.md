# Decisions and scope

As of 2026-12-23 UTC; anchor `1a1cb99474c24533fd4824b3598298d24533bce7`.

Frozen decisions: A1–A5 remain in force: Supabase is sole IdP; backend verifies tokens and trusted `public.users` roles; UI guards are UX only; reads/mutations use the four frozen RPC boundaries; actor identity is request-scoped; core mutations are atomic; layered Express architecture and feature flags default off.

The frozen RPCs are `get_my_profile(uuid)`, `assert_workshop_owner(uuid,bigint)`, `create_workshop(uuid,jsonb)`, and `set_workshop_banner(uuid,bigint,text)`. Preserve ownership/role rechecks, bigint/text handling, error precedence, banner path/public URL resolution and cleanup safety.

H01–H05 provider residual and lifecycle decisions remain conditional on exact identity/owner/ACL/dependency evidence. Historical approvals do not authorize this HEAD. Out of scope: completing Issues #5/#7–#15 or production readiness. Do not reopen agreed contract decisions without a concrete regression.
