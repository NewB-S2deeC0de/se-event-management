BEGIN;
-- REVIEW DRAFT ONLY. Not a Supabase migration. Named owner/order/IC approvals pending.
-- No passwords. LOGIN credentials are provisioned out of source by the operator.
DO $body$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname='wms_app_runtime') THEN
    CREATE ROLE wms_app_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname='wms_read_owner') THEN
    CREATE ROLE wms_read_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname='wms_mutation_owner') THEN
    CREATE ROLE wms_mutation_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname='wms_provision_owner') THEN
    CREATE ROLE wms_provision_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
END $body$;
-- Existing role drift must fail closed, never silently preserve elevated owners.
DO $body$
BEGIN
 IF EXISTS(SELECT FROM pg_catalog.pg_roles WHERE rolname IN ('wms_read_owner','wms_mutation_owner','wms_provision_owner')
   AND (rolcanlogin OR rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolinherit OR rolreplication OR rolconnlimit<>-1 OR rolvaliduntil IS NOT NULL OR rolconfig IS NOT NULL))
 OR EXISTS(SELECT FROM pg_catalog.pg_roles WHERE rolname='wms_app_runtime' AND (NOT rolcanlogin OR rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolinherit OR rolreplication OR rolconnlimit<>-1 OR rolvaliduntil IS NOT NULL OR rolconfig IS NOT NULL))
 OR EXISTS(SELECT FROM pg_catalog.pg_db_role_setting s JOIN pg_catalog.pg_roles r ON r.oid=s.setrole WHERE s.setdatabase IN (0,(SELECT oid FROM pg_catalog.pg_database WHERE datname=pg_catalog.current_database())) AND cardinality(s.setconfig)>0 AND r.rolname IN ('wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_provision_owner'))
 OR EXISTS(SELECT FROM pg_catalog.pg_auth_members m JOIN pg_catalog.pg_roles r ON r.oid=m.member OR r.oid=m.roleid
   WHERE r.rolname IN ('wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_provision_owner'))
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
   WHERE n.nspname IN ('public','auth') AND EXISTS(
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
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM wms_app_runtime;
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
COMMIT;
