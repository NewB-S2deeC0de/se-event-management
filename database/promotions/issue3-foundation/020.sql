SET LOCAL search_path=pg_catalog;
DO $helper_acl$ DECLARE actual pg_catalog.jsonb; expected pg_catalog.jsonb; BEGIN
 expected:=pg_catalog.jsonb_build_object(
  'auth.email()',pg_catalog.jsonb_build_array('PUBLIC','dashboard_user','supabase_auth_admin'),
  'auth.jwt()',pg_catalog.jsonb_build_array('PUBLIC','dashboard_user','postgres','supabase_auth_admin'),
  'auth.role()',pg_catalog.jsonb_build_array('PUBLIC','dashboard_user','supabase_auth_admin'),
  'auth.uid()',pg_catalog.jsonb_build_array('PUBLIC','dashboard_user','supabase_auth_admin'));
 FOR actual IN SELECT pg_catalog.jsonb_build_object('signature',p.oid::regprocedure::text,'owner',pg_catalog.pg_get_userbyid(p.proowner),'acl',COALESCE((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('grantee',CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_catalog.pg_get_userbyid(a.grantee) END,'grantor',pg_catalog.pg_get_userbyid(a.grantor),'privilege',a.privilege_type,'grantable',a.is_grantable) ORDER BY CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_catalog.pg_get_userbyid(a.grantee) END,pg_catalog.pg_get_userbyid(a.grantor),a.privilege_type,a.is_grantable) FROM pg_catalog.aclexplode(COALESCE(p.proacl,pg_catalog.acldefault('f',p.proowner))) a),'[]'::jsonb)) FROM pg_catalog.pg_proc p WHERE p.oid IN (pg_catalog.to_regprocedure('auth.email()'),pg_catalog.to_regprocedure('auth.jwt()'),pg_catalog.to_regprocedure('auth.role()'),pg_catalog.to_regprocedure('auth.uid()')) LOOP
  IF (actual->>'owner') IS DISTINCT FROM 'supabase_auth_admin' OR EXISTS(SELECT FROM pg_catalog.jsonb_array_elements(actual->'acl') a WHERE a->>'grantee' NOT IN (SELECT value FROM pg_catalog.jsonb_array_elements_text(expected->(actual->>'signature'))) OR (a->>'grantor') IS DISTINCT FROM 'supabase_auth_admin' OR (a->>'privilege') IS DISTINCT FROM 'EXECUTE' OR (a->>'grantable') IS DISTINCT FROM 'false') OR pg_catalog.jsonb_array_length(actual->'acl')<>pg_catalog.jsonb_array_length(expected->(actual->>'signature')) THEN RAISE EXCEPTION 'Auth helper ACL binding mismatch'; END IF;
 END LOOP;
 IF (SELECT count(*) FROM pg_catalog.pg_proc WHERE oid IN (pg_catalog.to_regprocedure('auth.email()'),pg_catalog.to_regprocedure('auth.jwt()'),pg_catalog.to_regprocedure('auth.role()'),pg_catalog.to_regprocedure('auth.uid()')))<>4 THEN RAISE EXCEPTION 'Auth helper inventory mismatch'; END IF;
END $helper_acl$;
-- Private draft: exactly ECMAScript String.trim, not locale-dependent whitespace.
CREATE FUNCTION wms.trim_input(value text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT SET search_path='' AS $body$
 SELECT pg_catalog.btrim(value,U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF');
$body$;
ALTER FUNCTION wms.trim_input(text) OWNER TO wms_read_owner;
-- IC-07 helper names/shapes are DRAFT, unlike the four frozen Issue #3 entry points.
CREATE FUNCTION wms.assert_actor_role(actor uuid, expected text) RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $body$
BEGIN
 IF NOT EXISTS (SELECT FROM public.users u WHERE u.id=actor AND u.role=expected) THEN
  RAISE EXCEPTION USING ERRCODE='W1013', MESSAGE='Forbidden';
 END IF;
END $body$;
ALTER FUNCTION wms.assert_actor_role(uuid,text) OWNER TO wms_read_owner;
CREATE FUNCTION wms.lock_actor(actor uuid, expected text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $body$
DECLARE actual text;
BEGIN
 SELECT u.role INTO actual FROM public.users u WHERE u.id=actor FOR SHARE;
 IF actual IS DISTINCT FROM expected THEN RAISE EXCEPTION USING ERRCODE='W1013',MESSAGE='Forbidden'; END IF;
END $body$;
ALTER FUNCTION wms.lock_actor(uuid,text) OWNER TO wms_mutation_owner;
CREATE FUNCTION wms.lock_workshop(workshop bigint) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $body$
BEGIN
 -- Conservative FOR UPDATE DRAFT. FOR NO KEY UPDATE is NOT certified/frozen.
 PERFORM w.id FROM public.workshops w WHERE w.id=workshop AND w.status<>'draft' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='W1014',MESSAGE='Not found'; END IF;
END $body$;
ALTER FUNCTION wms.lock_workshop(bigint) OWNER TO wms_mutation_owner;
CREATE FUNCTION wms.parse_eligibility(raw text) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $body$
DECLARE text_value text := wms.trim_input(coalesce(raw,'')); rule text; key text; value text; result jsonb := '{}'::jsonb;
BEGIN
 IF char_length(text_value)>1000 THEN RAISE EXCEPTION USING ERRCODE='W1015',MESSAGE='Invalid eligibility'; END IF;
 IF text_value IN ('','ALL') THEN RETURN result; END IF;
 FOREACH rule IN ARRAY pg_catalog.string_to_array(text_value,';') LOOP
  key := pg_catalog.split_part(rule,'=',1);
  value := wms.trim_input(pg_catalog.substr(rule,pg_catalog.strpos(rule,'=')+1));
  IF pg_catalog.strpos(rule,'=')=0 OR key COLLATE "C" NOT IN ('FACULTY','STUDENT_PREFIX') OR value='' OR result ? key THEN
   RAISE EXCEPTION USING ERRCODE='W1015',MESSAGE='Invalid eligibility';
  END IF;
  IF key='FACULTY' THEN value := pg_catalog.lower(normalize(value,NFC)); END IF;
  result := result || pg_catalog.jsonb_build_object(key,value);
 END LOOP;
 RETURN result;
END $body$;
ALTER FUNCTION wms.parse_eligibility(text) OWNER TO wms_read_owner;
CREATE FUNCTION wms.evaluate_eligibility(raw text, faculty text, student_code text) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $body$
DECLARE rules jsonb := wms.parse_eligibility(raw);
BEGIN
 RETURN (NOT rules ? 'FACULTY' OR coalesce(pg_catalog.lower(normalize(wms.trim_input(faculty),NFC))=rules->>'FACULTY',false))
 AND (NOT rules ? 'STUDENT_PREFIX' OR coalesce(pg_catalog.starts_with(wms.trim_input(student_code),rules->>'STUDENT_PREFIX'),false));
END $body$;
ALTER FUNCTION wms.evaluate_eligibility(text,text,text) OWNER TO wms_read_owner;
CREATE FUNCTION wms.project_workshop(workshop bigint, read_at timestamptz) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $body$
 SELECT pg_catalog.jsonb_build_object(
  'id',w.id::text,'organizer_id',w.organizer_id::text,'title',w.title,'description',w.description,
  'speaker',w.speaker,'location',w.location,'category',w.category,'banner_path',w.banner_path,
  'start_at',pg_catalog.to_char(w.starts_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
  'end_at',pg_catalog.to_char(w.ends_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
  'registration_deadline',pg_catalog.to_char(w.registration_closes_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
  'capacity',w.capacity,'confirmed_count',w.confirmed_count,'remaining_slots',w.capacity-w.confirmed_count,
  'waitlist_count',(SELECT pg_catalog.count(q.workshop_id)::integer FROM public.waiting_list q WHERE q.workshop_id=w.id),
  'registration_status',CASE WHEN w.registration_enabled THEN 'open' ELSE 'closed' END,
  'event_status',CASE WHEN w.status='cancelled' THEN 'cancelled' ELSE 'active' END,
  'is_registration_available',w.status='published' AND w.registration_enabled AND w.registration_opens_at<=read_at AND read_at<w.registration_closes_at AND read_at<w.starts_at,
  'created_at',pg_catalog.to_char(w.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
  'updated_at',pg_catalog.to_char(w.updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
  'eligibility_notes',w.eligibility_notes)
 -- T26-01 candidate: private v1 projection omits draft; owner freeze pending.
 FROM public.workshops w WHERE w.id=workshop AND w.status<>'draft';
$body$;
ALTER FUNCTION wms.project_workshop(bigint,timestamptz) OWNER TO wms_read_owner;
-- Native internal bigint output; public consumers must cast nested IDs to text.
CREATE FUNCTION wms.active_queue_rank(workshop bigint) RETURNS TABLE(registration_id bigint, queue_position bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $body$
 SELECT q.registration_id,pg_catalog.row_number() OVER (ORDER BY q.joined_at,q.id)
 FROM public.waiting_list q JOIN public.registrations r ON r.id=q.registration_id
 WHERE q.workshop_id=workshop AND r.status='waiting';
$body$;
ALTER FUNCTION wms.active_queue_rank(bigint) OWNER TO wms_read_owner;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA wms FROM PUBLIC,anon,authenticated,wms_app_runtime;
GRANT EXECUTE ON FUNCTION wms.trim_input(text),wms.assert_actor_role(uuid,text),wms.parse_eligibility(text),wms.evaluate_eligibility(text,text,text),wms.project_workshop(bigint,timestamptz),wms.active_queue_rank(bigint) TO wms_mutation_owner;

GRANT EXECUTE ON FUNCTION wms.trim_input(text) TO wms_provision_owner;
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