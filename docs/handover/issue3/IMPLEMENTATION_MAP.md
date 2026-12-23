# Implementation map

As of 2026-12-23 UTC; source anchor `1a1cb99474c24533fd4824b3598298d24533bce7`.

| Area | Current paths | Purpose / verification |
|---|---|---|
| Backend auth | `backend/src/modules/auth/`, `backend/src/middleware/authenticate.ts`, `backend/src/shared/auth/` | token/profile/role boundaries; `backend/test/runtime-issue3.mjs` |
| Workshop/banner | `backend/src/modules/workshop-management/` | RPC-backed create, ownership, image validation, storage lifecycle |
| Frontend | `frontend/src/auth/`, `frontend/src/lib/createWorkshop.ts`, `frontend/src/pages/CreateWorkshopPage.tsx` | session/role UX and organizer flow; frontend/browser tests |
| SQL/schema | `database/`, `supabase/migrations/` | canonical schema and migration source; draft Hosted SQL is not run by handover |
| Tests | `backend/test/`, `frontend/test/`, `frontend/src/**/*.test.ts` | unit, runtime, browser fixtures; exact historical SHA mapping is in verification history |
| Docs/contracts | `docs/API_CONTRACT.md`, `docs/TAI_LIEU_THIET_KE.md`, `docs/TAI_LIEU_KIEM_THU.md`, `backend/README.md` | canonical contract and test sources |

Historical candidate/tool paths and exact hashes are protected inventory, not assumed to exist on a receiver machine. Review `git log --all -- path` and the candidate history before changing source.
