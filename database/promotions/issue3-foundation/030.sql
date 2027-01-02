SET LOCAL search_path=pg_catalog;
-- REVIEW ITEM: dedicated provisioning owner + safe fallback requires team agreement.
REVOKE USAGE ON SCHEMA auth FROM wms_provision_owner;
REVOKE SELECT (id,raw_user_meta_data) ON auth.users FROM wms_provision_owner;
CREATE FUNCTION wms.profile_display_name(metadata jsonb) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path='' AS $body$
 SELECT CASE WHEN pg_catalog.jsonb_typeof(metadata->'display_name')='string' AND char_length(wms.trim_input(metadata->>'display_name')) BETWEEN 1 AND 100
             THEN wms.trim_input(metadata->>'display_name') ELSE 'Sinh viên' END;
$body$;
ALTER FUNCTION wms.profile_display_name(jsonb) OWNER TO wms_provision_owner;
CREATE FUNCTION wms.on_auth_user_created() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $body$
BEGIN
 INSERT INTO public.users(id,full_name,role) VALUES (new.id,wms.profile_display_name(new.raw_user_meta_data),'student')
 ON CONFLICT (id) DO NOTHING;
 RETURN new;
END $body$;
ALTER FUNCTION wms.on_auth_user_created() OWNER TO wms_provision_owner;
REVOKE ALL ON FUNCTION wms.profile_display_name(jsonb),wms.on_auth_user_created() FROM PUBLIC,anon,authenticated,wms_app_runtime;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION wms.on_auth_user_created();
-- Legacy privileged bridge retired; unrelated dependencies stop retirement.
DROP FUNCTION IF EXISTS wms.backfill_profiles(boolean) RESTRICT;
DO $retirement$ BEGIN
 IF pg_catalog.to_regprocedure('wms.backfill_profiles(boolean)') IS NOT NULL THEN
 RAISE EXCEPTION 'Legacy backfill remains'; END IF;
END $retirement$;

DO $acl$
BEGIN
 IF EXISTS(SELECT FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
 CROSS JOIN pg_catalog.pg_roles r WHERE n.nspname='wms' AND r.rolname IN ('anon','authenticated','wms_app_runtime')
 AND pg_catalog.has_function_privilege(r.oid,p.oid,'EXECUTE'))
 OR EXISTS(SELECT FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
 CROSS JOIN LATERAL pg_catalog.aclexplode(coalesce(p.proacl,pg_catalog.acldefault('f',p.proowner))) a
 WHERE n.nspname='wms' AND (a.is_grantable AND a.grantee<>p.proowner OR
  a.grantee<>p.proowner AND NOT (
    a.grantee=(SELECT oid FROM pg_catalog.pg_roles WHERE rolname='wms_mutation_owner')
      AND p.proname IN ('trim_input','assert_actor_role','parse_eligibility','evaluate_eligibility','project_workshop','active_queue_rank')
    OR a.grantee=(SELECT oid FROM pg_catalog.pg_roles WHERE rolname='wms_provision_owner') AND p.proname='trim_input'
  ))) THEN RAISE EXCEPTION 'Unexpected effective private routine ACL'; END IF;
END $acl$;