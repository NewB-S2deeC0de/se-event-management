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
DECLARE text_value text := btrim(coalesce(raw,'')); rule text; key text; value text; result jsonb := '{}'::jsonb;
BEGIN
 IF char_length(text_value)>1000 THEN RAISE EXCEPTION USING ERRCODE='W1015',MESSAGE='Invalid eligibility'; END IF;
 IF text_value IN ('','ALL') THEN RETURN result; END IF;
 FOREACH rule IN ARRAY pg_catalog.string_to_array(text_value,';') LOOP
  key := pg_catalog.split_part(rule,'=',1);
  value := btrim(pg_catalog.substr(rule,pg_catalog.strpos(rule,'=')+1));
  IF pg_catalog.strpos(rule,'=')=0 OR key NOT IN ('FACULTY','STUDENT_PREFIX') OR value='' OR result ? key THEN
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
 RETURN (NOT rules ? 'FACULTY' OR coalesce(pg_catalog.lower(normalize(btrim(faculty),NFC))=rules->>'FACULTY',false))
 AND (NOT rules ? 'STUDENT_PREFIX' OR coalesce(pg_catalog.starts_with(btrim(student_code),rules->>'STUDENT_PREFIX'),false));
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
 FROM public.workshops w WHERE w.id=workshop;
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
GRANT EXECUTE ON FUNCTION wms.assert_actor_role(uuid,text),wms.parse_eligibility(text),wms.evaluate_eligibility(text,text,text),wms.project_workshop(bigint,timestamptz),wms.active_queue_rank(bigint) TO wms_mutation_owner;
