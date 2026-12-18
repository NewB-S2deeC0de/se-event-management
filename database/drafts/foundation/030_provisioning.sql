-- REVIEW ITEM: dedicated provisioning owner + safe fallback requires team agreement.
GRANT USAGE ON SCHEMA auth TO wms_provision_owner;
GRANT SELECT (id,raw_user_meta_data) ON auth.users TO wms_provision_owner;
CREATE FUNCTION wms.profile_display_name(metadata jsonb) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path='' AS $body$
 SELECT CASE WHEN pg_catalog.jsonb_typeof(metadata->'display_name')='string' AND char_length(btrim(metadata->>'display_name')) BETWEEN 1 AND 100
             THEN btrim(metadata->>'display_name') ELSE 'Sinh viên' END;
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
CREATE FUNCTION wms.backfill_profiles(dry_run boolean DEFAULT true) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $body$
DECLARE missing bigint;
BEGIN
 IF dry_run IS DISTINCT FROM false THEN SELECT count(*) INTO missing FROM auth.users a WHERE NOT EXISTS (SELECT FROM public.users u WHERE u.id=a.id); RETURN missing; END IF;
 INSERT INTO public.users(id,full_name,role)
 SELECT a.id,wms.profile_display_name(a.raw_user_meta_data),'student' FROM auth.users a
 ON CONFLICT(id) DO NOTHING;
 GET DIAGNOSTICS missing=ROW_COUNT;
 RETURN missing;
END $body$;
ALTER FUNCTION wms.backfill_profiles(boolean) OWNER TO wms_provision_owner;
REVOKE ALL ON FUNCTION wms.backfill_profiles(boolean) FROM PUBLIC,anon,authenticated,wms_app_runtime;
-- No backfill is run automatically; operator reviews dry-run count before execution.
