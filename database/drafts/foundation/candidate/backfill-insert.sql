-- LOCAL_CANDIDATE_PENDING_REVIEW. Requires separate exact mutation authorization.
-- Run as supported trusted operator with SELECT metadata, INSERT profile and
-- EXECUTE normalization privileges; never grant these to runtime/provision owner.
BEGIN;
WITH inserted AS (
 INSERT INTO public.users(id,full_name,role)
 SELECT a.id,wms.profile_display_name(a.raw_user_meta_data),'student'
 FROM auth.users a WHERE NOT EXISTS (SELECT FROM public.users u WHERE u.id=a.id)
 ON CONFLICT(id) DO NOTHING RETURNING id
) SELECT count(*)::text AS inserted_profile_count FROM inserted;
-- COMMIT intentionally absent: inspect authorized count, then explicitly commit.
-- Operator must ROLLBACK on mismatch; concurrent signup is protected by PK conflict.
