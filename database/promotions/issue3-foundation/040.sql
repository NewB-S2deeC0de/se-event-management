SET LOCAL search_path=pg_catalog;
-- REVIEW DRAFT. Frozen entry signatures; helper/ACL/order depends on Foundation review.
CREATE FUNCTION wms.get_my_profile(actor uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $body$
 SELECT pg_catalog.jsonb_build_object('id',u.id::text,'display_name',u.full_name,'role',u.role)
 FROM public.users u WHERE u.id=actor;
$body$;
ALTER FUNCTION wms.get_my_profile(uuid) OWNER TO wms_read_owner;
CREATE FUNCTION wms.assert_workshop_owner(actor uuid, workshop bigint) RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $body$
DECLARE owner_id uuid;
BEGIN
 PERFORM wms.assert_actor_role(actor,'organizer');
 SELECT w.organizer_id INTO owner_id FROM public.workshops w WHERE w.id=workshop AND w.status<>'draft';
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='W1014',MESSAGE='Not found'; END IF;
 IF owner_id<>actor THEN RAISE EXCEPTION USING ERRCODE='W1013',MESSAGE='Forbidden'; END IF;
END $body$;
ALTER FUNCTION wms.assert_workshop_owner(uuid,bigint) OWNER TO wms_read_owner;
CREATE FUNCTION wms.create_workshop(actor uuid, input jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $body$
DECLARE
 field text; v_title text; v_description text; v_location text; v_category text; v_speaker text;
 v_eligibility text; v_capacity integer; v_start timestamptz; v_end timestamptz; v_deadline timestamptz;
 decision_at timestamptz; new_id bigint;
BEGIN
 PERFORM wms.assert_actor_role(actor,'organizer');
 -- New resource has no workshop row to lock; profile SHARE protects trusted role.
 PERFORM wms.lock_actor(actor,'organizer');
 IF input IS NULL OR pg_catalog.jsonb_typeof(input)<>'object' THEN RAISE EXCEPTION USING ERRCODE='W1015',MESSAGE='Invalid input'; END IF;
 IF NOT input ?& ARRAY['title','description','location','category','capacity','start_at','end_at','registration_deadline']
 OR EXISTS(SELECT FROM pg_catalog.jsonb_object_keys(input) AS keys(key) WHERE NOT key=ANY(ARRAY['title','description','location','category','capacity','start_at','end_at','registration_deadline','speaker','eligibility_notes']))
 THEN RAISE EXCEPTION USING ERRCODE='W1015',MESSAGE='Invalid fields'; END IF;
 FOREACH field IN ARRAY ARRAY['title','description','location','category','start_at','end_at','registration_deadline'] LOOP
  IF pg_catalog.jsonb_typeof(input->field)<>'string' THEN RAISE EXCEPTION USING ERRCODE='W1015',MESSAGE='Invalid field type'; END IF;
 END LOOP;
 v_title:=wms.trim_input(input->>'title');v_description:=wms.trim_input(input->>'description');v_location:=wms.trim_input(input->>'location');v_category:=wms.trim_input(input->>'category');
 IF char_length(v_title) NOT BETWEEN 1 AND 200 OR char_length(v_description) NOT BETWEEN 1 AND 10000
 OR char_length(v_location) NOT BETWEEN 1 AND 200 OR char_length(v_category) NOT BETWEEN 1 AND 100
 THEN RAISE EXCEPTION USING ERRCODE='W1015',MESSAGE='Invalid text length'; END IF;
 FOREACH field IN ARRAY ARRAY['speaker','eligibility_notes'] LOOP
  IF input ? field AND input->field<>'null'::jsonb AND pg_catalog.jsonb_typeof(input->field)<>'string'
  THEN RAISE EXCEPTION USING ERRCODE='W1015',MESSAGE='Invalid optional type'; END IF;
 END LOOP;
 v_speaker:=wms.trim_input(input->>'speaker');v_eligibility:=nullif(wms.trim_input(input->>'eligibility_notes'),'');
 IF v_speaker IS NOT NULL AND char_length(v_speaker) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION USING ERRCODE='W1015',MESSAGE='Invalid speaker'; END IF;
 PERFORM wms.parse_eligibility(v_eligibility);
 IF pg_catalog.jsonb_typeof(input->'capacity')<>'number' OR (input->>'capacity')::numeric<>pg_catalog.trunc((input->>'capacity')::numeric)
 THEN RAISE EXCEPTION USING ERRCODE='W1015',MESSAGE='Invalid capacity'; END IF;
 v_capacity:=(input->>'capacity')::numeric::integer;
 IF v_capacity<1 THEN RAISE EXCEPTION USING ERRCODE='W1015',MESSAGE='Invalid capacity'; END IF;
 FOREACH field IN ARRAY ARRAY['start_at','end_at','registration_deadline'] LOOP
  IF (input->>field) !~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])T([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](\.[0-9]{1,6})?Z$' OR pg_catalog.substr(input->>field,1,4)='0000' OR pg_catalog.right(input->>field,1)<>'Z'
  THEN RAISE EXCEPTION USING ERRCODE='W1015',MESSAGE='UTC timestamp required'; END IF;
 END LOOP;
 v_start:=(input->>'start_at')::timestamptz;v_end:=(input->>'end_at')::timestamptz;v_deadline:=(input->>'registration_deadline')::timestamptz;
 decision_at:=pg_catalog.clock_timestamp();
 IF NOT (decision_at<v_deadline AND decision_at<v_start AND v_deadline<=v_start AND v_start<v_end)
 THEN RAISE EXCEPTION USING ERRCODE='W1015',MESSAGE='Invalid time order'; END IF;
 INSERT INTO public.workshops(organizer_id,title,description,location,category,speaker,eligibility_notes,capacity,
  status,registration_enabled,registration_opens_at,registration_closes_at,starts_at,ends_at,banner_path)
 VALUES(actor,v_title,v_description,v_location,v_category,v_speaker,v_eligibility,v_capacity,
  'published',true,decision_at,v_deadline,v_start,v_end,NULL) RETURNING id INTO new_id;
 RETURN wms.project_workshop(new_id,decision_at);
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range OR datetime_field_overflow OR invalid_datetime_format THEN
 RAISE EXCEPTION USING ERRCODE='W1015',MESSAGE='Invalid input value';
END $body$;
ALTER FUNCTION wms.create_workshop(uuid,jsonb) OWNER TO wms_mutation_owner;
CREATE FUNCTION wms.set_workshop_banner(actor uuid, workshop bigint, banner_path text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $body$
DECLARE new_path ALIAS FOR $3; current_row public.workshops%ROWTYPE; decision_at timestamptz;
BEGIN
 PERFORM wms.assert_actor_role(actor,'organizer');
 PERFORM wms.lock_workshop(workshop);
 PERFORM wms.lock_actor(actor,'organizer');
 SELECT w.* INTO current_row FROM public.workshops w WHERE w.id=workshop;
 IF current_row.organizer_id<>actor THEN RAISE EXCEPTION USING ERRCODE='W1013',MESSAGE='Forbidden'; END IF;
 decision_at:=pg_catalog.clock_timestamp();
 IF current_row.status='cancelled' THEN RAISE EXCEPTION USING ERRCODE='W1003',MESSAGE='Cancelled'; END IF;
 IF current_row.starts_at<=decision_at THEN RAISE EXCEPTION USING ERRCODE='W1002',MESSAGE='Started'; END IF;
 IF new_path IS NULL OR new_path !~ ('^workshops/'||workshop::text||'/[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\.(png|jpg|webp)$')
 THEN RAISE EXCEPTION USING ERRCODE='W1015',MESSAGE='Invalid trusted banner key'; END IF;
 UPDATE public.workshops SET banner_path=new_path WHERE id=workshop;
 RETURN wms.project_workshop(workshop,decision_at);
END $body$;
ALTER FUNCTION wms.set_workshop_banner(uuid,bigint,text) OWNER TO wms_mutation_owner;
REVOKE ALL ON FUNCTION wms.get_my_profile(uuid),wms.assert_workshop_owner(uuid,bigint),wms.create_workshop(uuid,jsonb),wms.set_workshop_banner(uuid,bigint,text) FROM PUBLIC,anon,authenticated,wms_app_runtime;
GRANT EXECUTE ON FUNCTION wms.get_my_profile(uuid),wms.assert_workshop_owner(uuid,bigint),wms.create_workshop(uuid,jsonb),wms.set_workshop_banner(uuid,bigint,text) TO wms_app_runtime;

DO $acl$
BEGIN
 IF EXISTS(SELECT FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
 CROSS JOIN LATERAL pg_catalog.aclexplode(coalesce(p.proacl,pg_catalog.acldefault('f',p.proowner))) a
 WHERE n.nspname='wms' AND p.proname IN ('get_my_profile','assert_workshop_owner','create_workshop','set_workshop_banner')
 AND (a.grantee NOT IN (p.proowner,(SELECT oid FROM pg_catalog.pg_roles WHERE rolname='wms_app_runtime'))
 OR a.is_grantable AND a.grantee<>p.proowner)) THEN RAISE EXCEPTION 'Unexpected entry point ACL'; END IF;
END $acl$;