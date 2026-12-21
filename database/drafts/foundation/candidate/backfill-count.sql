-- LOCAL_CANDIDATE_PENDING_REVIEW. Trusted operator only; no installed bridge.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT count(*)::text AS missing_profile_count FROM auth.users a
WHERE NOT EXISTS (SELECT FROM public.users u WHERE u.id=a.id);
ROLLBACK;
