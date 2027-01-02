SET LOCAL search_path=pg_catalog;
-- REVIEW DRAFT ONLY. Not a Supabase migration. Named owner/order/IC approvals pending.
-- No passwords. LOGIN credentials are provisioned out of source by the operator.
DO $bootstrap_roles$
BEGIN
 IF (SELECT count(*) FROM pg_catalog.pg_roles WHERE rolname IN ('wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_provision_owner'))<>4
 OR EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname IN ('wms_read_owner','wms_mutation_owner','wms_provision_owner') AND (rolcanlogin OR rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolinherit OR rolreplication OR rolconnlimit<>-1 OR rolvaliduntil IS NOT NULL OR rolconfig IS NOT NULL))
 OR EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname='wms_app_runtime' AND (NOT rolcanlogin OR rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolinherit OR rolreplication OR rolconnlimit<>-1 OR rolvaliduntil IS NOT NULL OR rolconfig IS NOT NULL))
 THEN RAISE EXCEPTION 'Bootstrap roles must be created by the lifecycle executor'; END IF;
END $bootstrap_roles$;
DO $namespace_binding$ BEGIN IF EXISTS(SELECT FROM pg_catalog.pg_roles r CROSS JOIN pg_catalog.pg_namespace n WHERE r.rolname IN ('wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_provision_owner') AND n.nspname IN ('auth','public') AND (n.nspowner=r.oid OR pg_catalog.has_schema_privilege(r.oid,n.oid,'CREATE') OR n.nspname='auth' AND pg_catalog.has_schema_privilege(r.oid,n.oid,'USAGE'))) THEN RAISE EXCEPTION 'Unsafe namespace authority'; END IF; END $namespace_binding$;
-- Existing role drift must fail closed, never silently preserve elevated owners.
DO $body$
BEGIN
 IF EXISTS(SELECT FROM pg_catalog.pg_roles WHERE rolname IN ('wms_read_owner','wms_mutation_owner','wms_provision_owner')
   AND (rolcanlogin OR rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolinherit OR rolreplication OR rolconnlimit<>-1 OR rolvaliduntil IS NOT NULL OR rolconfig IS NOT NULL))
 OR EXISTS(SELECT FROM pg_catalog.pg_roles WHERE rolname='wms_app_runtime' AND (NOT rolcanlogin OR rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolinherit OR rolreplication OR rolconnlimit<>-1 OR rolvaliduntil IS NOT NULL OR rolconfig IS NOT NULL))
 OR EXISTS(SELECT FROM pg_catalog.pg_db_role_setting s JOIN pg_catalog.pg_roles r ON r.oid=s.setrole WHERE s.setdatabase IN (0,(SELECT oid FROM pg_catalog.pg_database WHERE datname=pg_catalog.current_database())) AND cardinality(s.setconfig)>0 AND r.rolname IN ('wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_provision_owner'))
 OR EXISTS(SELECT FROM pg_catalog.pg_auth_members m JOIN pg_catalog.pg_roles r ON r.oid=m.member OR r.oid=m.roleid JOIN pg_catalog.pg_roles member_role ON member_role.oid=m.member JOIN pg_catalog.pg_roles grantor_role ON grantor_role.oid=m.grantor WHERE r.rolname IN ('wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_provision_owner') AND NOT (r.oid=m.roleid AND member_role.rolname='postgres' AND grantor_role.rolname='supabase_admin' AND m.admin_option AND NOT m.set_option AND NOT m.inherit_option))
 OR 4<>(SELECT count(*) FROM pg_catalog.pg_auth_members m JOIN pg_catalog.pg_roles r ON r.oid=m.roleid JOIN pg_catalog.pg_roles member_role ON member_role.oid=m.member JOIN pg_catalog.pg_roles grantor_role ON grantor_role.oid=m.grantor WHERE r.rolname IN ('wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_provision_owner') AND r.oid=m.roleid AND member_role.rolname='postgres' AND grantor_role.rolname='supabase_admin' AND m.admin_option AND NOT m.set_option AND NOT m.inherit_option)
 OR EXISTS(SELECT FROM pg_catalog.pg_shdepend d JOIN pg_catalog.pg_roles r ON r.oid=d.refobjid
   WHERE d.refclassid='pg_catalog.pg_authid'::regclass AND d.deptype IN ('o','a','i') AND d.dbid IN (0,(SELECT oid FROM pg_catalog.pg_database WHERE datname=pg_catalog.current_database()))
     AND r.rolname IN ('wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_provision_owner'))
 -- Named roles must arrive with no ownership/ACL dependencies in this database (or shared objects).
 -- Membership edges touching these roles are forbidden in either direction: this also
 -- rejects every transitive path, regardless of INHERIT/SET/ADMIN option.
 OR EXISTS(SELECT FROM pg_catalog.pg_roles r CROSS JOIN pg_catalog.pg_class c
   JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
   WHERE r.rolname IN ('wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_provision_owner')
   AND n.nspname IN ('public','auth') AND c.relkind IN ('r','p','v','m','f')
   AND (pg_catalog.has_table_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
     OR pg_catalog.has_any_column_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')))
 OR EXISTS(SELECT FROM pg_catalog.pg_roles r CROSS JOIN pg_catalog.pg_class c
   JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
   WHERE r.rolname IN ('wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_provision_owner')
     AND n.nspname IN ('public','auth') AND c.relkind='S'
     AND pg_catalog.has_sequence_privilege(r.oid,c.oid,'SELECT,UPDATE,USAGE'))
 -- Unexpected effective EXECUTE on existing business/auth routines is not repaired silently.
 OR EXISTS(SELECT FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
   WHERE n.nspname IN ('public','auth') AND p.oid NOT IN (pg_catalog.to_regprocedure('auth.email()'),pg_catalog.to_regprocedure('auth.jwt()'),pg_catalog.to_regprocedure('auth.role()'),pg_catalog.to_regprocedure('auth.uid()')) AND EXISTS(
     SELECT FROM pg_catalog.pg_roles r WHERE r.rolname IN ('wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_provision_owner')
       AND pg_catalog.has_function_privilege(r.oid,p.oid,'EXECUTE')))

 THEN RAISE EXCEPTION 'Foundation role drift requires owner review'; END IF;
END $body$;
CREATE SCHEMA wms;
REVOKE ALL ON SCHEMA wms FROM PUBLIC, anon, authenticated;
REVOKE CREATE ON SCHEMA public FROM PUBLIC, wms_app_runtime;
GRANT USAGE ON SCHEMA public,wms TO wms_app_runtime,wms_read_owner,wms_mutation_owner,wms_provision_owner;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM wms_app_runtime;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM wms_app_runtime;
DO $candidate_deny$ BEGIN IF EXISTS(SELECT FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace CROSS JOIN pg_catalog.pg_roles r WHERE n.nspname='public' AND r.rolname IN ('wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_provision_owner') AND pg_catalog.has_function_privilege(r.oid,p.oid,'EXECUTE')) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Candidate effective EXECUTE drift'; END IF; END $candidate_deny$;
REVOKE ALL ON SCHEMA auth FROM wms_app_runtime;
REVOKE ALL ON ALL TABLES IN SCHEMA auth FROM wms_app_runtime;
-- Existing transitional service_role grants are deliberately not retired here.
GRANT SELECT (id,full_name,role,student_code,faculty_name) ON public.users TO wms_read_owner,wms_mutation_owner;
GRANT SELECT ON public.workshops TO wms_read_owner,wms_mutation_owner;
GRANT SELECT (id,workshop_id,status) ON public.registrations TO wms_read_owner,wms_mutation_owner;
GRANT SELECT (id,registration_id,joined_at,workshop_id) ON public.waiting_list TO wms_read_owner,wms_mutation_owner;
GRANT INSERT (organizer_id,title,description,location,eligibility_notes,capacity,status,registration_enabled,
 registration_opens_at,registration_closes_at,starts_at,ends_at,speaker,category,banner_path)
 ON public.workshops TO wms_mutation_owner;
GRANT UPDATE (banner_path) ON public.workshops TO wms_mutation_owner;
GRANT USAGE ON SEQUENCE public.workshops_id_seq TO wms_mutation_owner;
-- IC-07 REVIEW ITEM: row SHARE lock requires an UPDATE column privilege.
-- No exported function updates names; owner is NOLOGIN and runtime has no membership.
GRANT UPDATE (full_name) ON public.users TO wms_mutation_owner;
CREATE POLICY wms_profile_read ON public.users FOR SELECT TO wms_read_owner,wms_mutation_owner USING (true);
CREATE POLICY wms_profile_lock ON public.users FOR UPDATE TO wms_mutation_owner USING (true) WITH CHECK (true);
CREATE POLICY wms_workshop_read ON public.workshops FOR SELECT TO wms_read_owner,wms_mutation_owner USING (true);
CREATE POLICY wms_workshop_insert ON public.workshops FOR INSERT TO wms_mutation_owner WITH CHECK (true);
CREATE POLICY wms_workshop_banner ON public.workshops FOR UPDATE TO wms_mutation_owner USING (true) WITH CHECK (true);
CREATE POLICY wms_registration_read ON public.registrations FOR SELECT TO wms_read_owner,wms_mutation_owner USING (true);
CREATE POLICY wms_queue_read ON public.waiting_list FOR SELECT TO wms_read_owner,wms_mutation_owner USING (true);
GRANT SELECT (id) ON public.users TO wms_provision_owner;
GRANT INSERT (id,full_name,role) ON public.users TO wms_provision_owner;
CREATE POLICY wms_provision_read ON public.users FOR SELECT TO wms_provision_owner USING (true);
CREATE POLICY wms_provision_insert ON public.users FOR INSERT TO wms_provision_owner WITH CHECK (role='student');
-- U26-01: schema-local REVOKE cannot subtract global PUBLIC EXECUTE.
-- Do NOT alter shared Supabase creator defaults. Every following draft file must
-- CREATE + explicit REVOKE from PUBLIC/browser/runtime + exact GRANT atomically,
-- then assert effective ACL. OWNER transfer does not change creation-time defaults.
-- A dedicated creator's global REVOKE is a separate owner-approved rollout choice.
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY; ALTER TABLE public.workshops ENABLE ROW LEVEL SECURITY; ALTER TABLE public.registrations ENABLE ROW LEVEL SECURITY; ALTER TABLE public.waiting_list ENABLE ROW LEVEL SECURITY;
DO $rls$ BEGIN IF EXISTS(SELECT FROM pg_catalog.pg_class WHERE oid IN ('public.users'::regclass,'public.workshops'::regclass,'public.registrations'::regclass,'public.waiting_list'::regclass) AND NOT relrowsecurity) THEN RAISE EXCEPTION 'RLS postcondition'; END IF; END $rls$;
DO $access$ BEGIN
 IF (SELECT count(*) FROM pg_policy WHERE polname IN ('wms_profile_read','wms_profile_lock','wms_workshop_read','wms_workshop_insert','wms_workshop_banner','wms_registration_read','wms_queue_read','wms_provision_read','wms_provision_insert') AND polrelid IN ('public.users'::regclass,'public.workshops'::regclass,'public.registrations'::regclass,'public.waiting_list'::regclass))<>9 THEN RAISE EXCEPTION 'Policy postcondition'; END IF;
 IF EXISTS(SELECT FROM pg_roles r CROSS JOIN pg_class c WHERE r.rolname IN ('anon','authenticated','wms_app_runtime') AND c.oid IN ('public.users'::regclass,'public.workshops'::regclass,'public.registrations'::regclass,'public.waiting_list'::regclass) AND (has_table_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,REFERENCES'))) THEN RAISE EXCEPTION 'Unexpected direct business exposure'; END IF;
 IF has_column_privilege('wms_mutation_owner','public.workshops','confirmed_count','INSERT,UPDATE') THEN RAISE EXCEPTION 'Counter exposure'; END IF;
END $access$;