// Synthetic local analogue. Admin fixture connection only, never Hosted.
export async function runHostedEventLocal(admin,check){
 await admin.query('BEGIN');
 try{
 await admin.query(`CREATE SCHEMA event_other; CREATE FUNCTION public.fixture_rls_auto_enable() RETURNS event_trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $body$
 DECLARE obj record; BEGIN FOR obj IN SELECT * FROM pg_catalog.pg_event_trigger_ddl_commands() LOOP
 IF obj.schema_name='public' AND obj.object_type IN ('table','table partitioned') THEN
 BEGIN EXECUTE 'ALTER TABLE '||obj.object_identity||' ENABLE ROW LEVEL SECURITY'; EXCEPTION WHEN OTHERS THEN NULL; END;
 END IF; END LOOP; END $body$;
 CREATE EVENT TRIGGER fixture_ensure_rls ON ddl_command_end WHEN TAG IN ('CREATE TABLE','CREATE TABLE AS','SELECT INTO') EXECUTE FUNCTION public.fixture_rls_auto_enable();`);
 async function cases(suffix){await admin.query(`CREATE TABLE public."quoted ${suffix}"(id integer);CREATE TABLE public.ctas_${suffix} AS SELECT 1 AS id;SELECT 1 AS id INTO public.into_${suffix};CREATE TABLE public.part_${suffix}(id integer) PARTITION BY RANGE(id);CREATE TABLE event_other.other_${suffix}(id integer)`);const r=await admin.query(`SELECT n.nspname,c.relname,c.relrowsecurity FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE c.relname=ANY($1::text[])`,[[`quoted ${suffix}`,`ctas_${suffix}`,`into_${suffix}`,`part_${suffix}`,`other_${suffix}`]]);if(r.rows.length!==5||r.rows.some(x=>x.relrowsecurity!==(x.nspname==='public')))throw Error('Event RLS analogue mismatch');}
 await cases('before');await admin.query('REVOKE EXECUTE ON FUNCTION public.fixture_rls_auto_enable() FROM PUBLIC');await cases('after');await admin.query('GRANT EXECUTE ON FUNCTION public.fixture_rls_auto_enable() TO PUBLIC');await cases('restored');
 await check('H02 synthetic event before/revoke/restore: quoted CTAS SELECT INTO partition public-only',async()=>{});
 await admin.query(`CREATE OR REPLACE FUNCTION public.fixture_rls_auto_enable() RETURNS event_trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $body$
 DECLARE obj record; BEGIN FOR obj IN SELECT * FROM pg_catalog.pg_event_trigger_ddl_commands() LOOP
 IF obj.schema_name='public' AND obj.object_type IN ('table','table partitioned') THEN
 BEGIN IF obj.object_identity='public.fixture_enable_failure' THEN RAISE EXCEPTION 'Injected enable failure'; END IF;
 EXECUTE 'ALTER TABLE '||obj.object_identity||' ENABLE ROW LEVEL SECURITY'; EXCEPTION WHEN OTHERS THEN NULL; END;
 END IF; END LOOP; END $body$;
 CREATE TABLE public.fixture_enable_failure(id integer);`);
 if((await admin.query("SELECT relrowsecurity FROM pg_class WHERE oid='public.fixture_enable_failure'::regclass")).rows[0].relrowsecurity)throw Error('Expected caught enable failure');
 await admin.query('ALTER TABLE public.fixture_enable_failure ENABLE ROW LEVEL SECURITY; REVOKE ALL ON public.fixture_enable_failure FROM PUBLIC');
 if(!(await admin.query("SELECT relrowsecurity AND NOT relforcerowsecurity AS expected FROM pg_class WHERE oid='public.fixture_enable_failure'::regclass")).rows[0].expected)throw Error('Explicit RLS repair failed');
 if((await admin.query("SELECT count(*)::int AS n FROM pg_policy WHERE polrelid='public.fixture_enable_failure'::regclass")).rows[0].n!==0)throw Error('Unexpected synthetic policies');
 await check('H02 synthetic caught enable failure is fail-open; explicit RLS postcondition required, no FORCE/policies inferred',async()=>{});

 } finally {await admin.query('ROLLBACK');}
}
