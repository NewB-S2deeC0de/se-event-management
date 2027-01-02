-- LOCAL_CANDIDATE_PENDING_REVIEW. This is an operator-only, bounded alternative
-- procedure; it is not a migration and it does not restore the retired bridge.
-- Bind $1 to exactly one disposable Auth UUID after reference checks. The caller
-- owns BEGIN/COMMIT and must inspect the returned row before deciding to commit.
-- Never grant this procedure's table privileges or normalization authority to
-- wms_app_runtime or wms_provision_owner merely to make it executable.
WITH bounded_auth AS (
 SELECT a.id,a.raw_user_meta_data
 FROM auth.users a
 WHERE a.id=$1::uuid
), inserted AS (
 INSERT INTO public.users(id,full_name,role)
 SELECT a.id,
        CASE
          WHEN pg_catalog.jsonb_typeof(a.raw_user_meta_data->'display_name')='string'
           AND pg_catalog.char_length(pg_catalog.btrim(a.raw_user_meta_data->>'display_name',U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')) BETWEEN 1 AND 100
            THEN pg_catalog.btrim(a.raw_user_meta_data->>'display_name',U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')
          ELSE 'Sinh viên'
        END,
        'student'
 FROM bounded_auth a
 WHERE NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id=a.id)
 ON CONFLICT(id) DO NOTHING
 RETURNING id::text,full_name,role
)
SELECT id,full_name,role FROM inserted;
-- A zero-row result is the required idempotent result when the profile exists.
-- Roll back on any count, identity, role or reference mismatch; never run this
-- statement as an unbounded SELECT over all auth.users.
