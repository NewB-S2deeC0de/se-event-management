// LOCAL CANDIDATE ONLY. Invoked only inside the existing disposable Docker harness.
// Maintenance pre-provisions roles; accepted role/membership guard is unchanged.
import assert from 'node:assert/strict';
import {newOnlyProvisioning} from './foundation-policy-candidate.mjs';
import {materializeVerifiedFoundation,effectiveDenySql} from './materialize-foundation-candidate.mjs';
import {capturePolicy,projectCleanup} from './catalog-policy.mjs';
import {realtimeDenySql} from './realtime-deny.mjs';
import {localEvidence} from '../test/support/r2-evidence.mjs';
import {fingerprint} from './strict-manifest.mjs';
import {readdir} from 'node:fs/promises';
import {waitForBlocked} from './local-lock-wait.mjs';
async function runCandidate({base,pg,sql,issue3Extension,membershipPolicy='A'},policy,injectFailure=false,mode='clean',install040=false,fail040=false) {
 const suffix=(policy==='owner-acl'?'owner_acl':'exact_deny')+(injectFailure?'_failure':'')+(install040?'_'+mode+'_040':'')+(fail040?'_failed':''),database=`managed_candidate_${suffix}`;
 const owner=`wms_candidate_${suffix}_owner`,deployer=`wms_candidate_${suffix}_deployer`;
 const bootstrap=new pg.Client({connectionString:base});await bootstrap.connect();
 let admin,actor,phase='bootstrap',cleanup='NOT RUN';const notices=[];
 const checks=[];const evidence={policy,mode,phaseLedger:[]};let result;
 try {
  await bootstrap.query(`CREATE DATABASE ${database};`);
  await bootstrap.query(`CREATE ROLE ${owner} NOLOGIN NOINHERIT; CREATE ROLE ${deployer} LOGIN CREATEROLE NOINHERIT`);
  const target=new URL(base);target.pathname='/'+database;admin=new pg.Client({connectionString:target.href});await admin.connect();if(membershipPolicy==='B')await admin.query('SET search_path=pg_catalog');
  await admin.query("CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,raw_user_meta_data jsonb DEFAULT '{}'::jsonb)");
  if(mode==='clean')await admin.query(await sql('database/schema.sql'));
  else for(const file of (await readdir(new URL('../../supabase/migrations/',import.meta.url))).filter(x=>x.endsWith('.sql')).sort())await admin.query(await sql(`supabase/migrations/${file}`));
  const initialColumns=(await admin.query("SELECT table_name,column_name,data_type,is_nullable,column_default FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name,ordinal_position")).rows;
  const roles=await sql('database/drafts/foundation/010_roles_acl.sql');
  // Explicit authorized-maintenance provisioning avoids automatic creator ADMIN
  // membership. Do not make an exception in the accepted inventory for it.
  if(membershipPolicy==='A')await admin.query(roles.slice(roles.indexOf('DO $body$'),roles.indexOf('-- Existing role drift')));
  if(membershipPolicy==='B'){
   await admin.query("CREATE SCHEMA realtime; GRANT USAGE ON SCHEMA realtime TO supabase_realtime_admin; CREATE FUNCTION realtime.apply_rls(wal jsonb,max_record_bytes integer) RETURNS jsonb LANGUAGE sql STABLE AS 'SELECT NULL::jsonb'; ALTER FUNCTION realtime.apply_rls(jsonb,integer) OWNER TO supabase_realtime_admin; CREATE FUNCTION auth.email() RETURNS text LANGUAGE sql STABLE AS 'SELECT NULL::text'; CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS 'SELECT NULL::jsonb'; CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS 'SELECT NULL::text'; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS 'SELECT NULL::uuid /* $guard$ $context$ $wms_block_0$ */'");
   for(const fn of ['email','jwt','role','uid'])await admin.query(`ALTER FUNCTION auth.${fn}() OWNER TO supabase_auth_admin`);
   await admin.query("CREATE FUNCTION public.rls_auto_enable() RETURNS event_trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$BEGIN RETURN;END$$; ALTER FUNCTION public.rls_auto_enable() OWNER TO postgres; GRANT EXECUTE ON FUNCTION public.rls_auto_enable() TO anon,authenticated,service_role; CREATE EVENT TRIGGER ensure_rls ON ddl_command_end WHEN TAG IN ('CREATE TABLE','CREATE TABLE AS','SELECT INTO') EXECUTE FUNCTION public.rls_auto_enable()");
   const maintenanceUrl=new URL(target);maintenanceUrl.username='postgres';const maintenance=new pg.Client({connectionString:maintenanceUrl.href});await maintenance.connect();try{await maintenance.query('REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC RESTRICT')}finally{await maintenance.end()}
  }
  for(const table of ['users','workshops','registrations','waiting_list'])await admin.query(`ALTER TABLE public.${table} OWNER TO ${owner}`);
  await admin.query(`ALTER TABLE auth.users OWNER TO ${owner}; ALTER SCHEMA public OWNER TO ${owner}; ALTER SCHEMA auth OWNER TO ${owner}; GRANT CREATE ON DATABASE ${database} TO ${owner}`);
  const login=new URL(target);login.username=deployer;actor=new pg.Client({connectionString:login.href});await actor.connect();actor.on('notice',n=>notices.push({code:n.code,severity:n.severity}));
  const denied=work=>assert.rejects(work,e=>e.code==='42501');
  await denied(actor.query(`SET ROLE ${owner}`));checks.push('ungranted maintenance SET denied');
  await admin.query(`GRANT ${owner} TO ${deployer} WITH ADMIN FALSE,INHERIT FALSE,SET TRUE`);
  evidence.temporaryInstallerMembership=(await admin.query("SELECT grantor::regrole::text AS grantor,admin_option,inherit_option,set_option FROM pg_auth_members WHERE roleid=(SELECT oid FROM pg_roles WHERE rolname=$1) AND member=(SELECT oid FROM pg_roles WHERE rolname=$2)",[owner,deployer])).rows;
  assert.deepEqual(evidence.temporaryInstallerMembership,[{grantor:(await admin.query('SELECT current_user AS name')).rows[0].name,admin_option:false,inherit_option:false,set_option:true}]);
  await actor.query(`SET ROLE ${owner}`);
  const broad='REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM wms_app_runtime;';
  assert.equal(roles.split(broad).length,2,'candidate maps only the known failing statement');
  const catalog=()=>admin.query("SELECT format('%I.%I(%s)',n.nspname,p.proname,pg_get_function_identity_arguments(p.oid)) AS signature,r.rolname AS owner,p.proacl::text AS acl,has_function_privilege('wms_app_runtime',p.oid,'EXECUTE') AS runtime_execute FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace JOIN pg_roles r ON r.oid=p.proowner WHERE n.nspname='public' ORDER BY p.proname");
  const context=client=>client.query('SELECT current_user,session_user');
  evidence.before=(await catalog()).rows;evidence.managedContext=(await context(actor)).rows[0];
  assert.equal(evidence.before.length,membershipPolicy==='B'?5:4);
  phase='reproduce exact broad REVOKE authority failure';
  await assert.rejects(actor.query(broad),error=>{evidence.reproduced={statement:broad,code:error.code,message:error.message};return error.code==='42501'});
  evidence.afterFailure=(await catalog()).rows;assert.deepEqual(evidence.afterFailure,evidence.before);
  checks.push('exact42501 statement/current/session/function-owner/ACL before-after captured');
  let rendered;
  if(membershipPolicy==='B'){
   const prePolicy=await capturePolicy(admin,[owner,deployer]);const postPolicy=projectCleanup(prePolicy,{owner,deployer});evidence.prePolicy=prePolicy;evidence.postPolicy=postPolicy;const packet=localEvidence(prePolicy,postPolicy);
   rendered=materializeVerifiedFoundation({sources:{roles,helpers:await sql('database/drafts/foundation/020_shared_helpers.sql'),provisioning:await sql('database/drafts/foundation/030_provisioning.sql'),routines:await sql('database/drafts/issue3/040_routines.sql')},manifestText:JSON.stringify(packet.manifest),expectedManifestSha256:fingerprint(packet.manifest),evidencePacket:packet.evidencePacket,policy:'B',localFixture:true});
   evidence.materialization=rendered.receipt;evidence.generatedSql=rendered.sql;evidence.generatedPostcleanupSql=rendered.postcleanupSql;
  }
  const realtimeCases=[
   'GRANT USAGE ON SCHEMA realtime TO PUBLIC',
   'GRANT USAGE ON SCHEMA realtime TO wms_app_runtime',
   'CREATE ROLE wms_rt_bridge; GRANT USAGE ON SCHEMA realtime TO wms_rt_bridge; GRANT wms_rt_bridge TO wms_app_runtime WITH INHERIT TRUE',
   "CREATE VIEW public.rt_oid_bridge AS SELECT realtime.apply_rls('{}'::jsonb,1) AS value; GRANT SELECT ON public.rt_oid_bridge TO wms_app_runtime",
   "CREATE FUNCTION public.rt_stored_wrapper() RETURNS jsonb LANGUAGE SQL BEGIN ATOMIC SELECT realtime.apply_rls('{}'::jsonb,1); END"
  ];
  const assertRealtime=async()=>{await admin.query(realtimeDenySql);for(const inject of realtimeCases){await admin.query('BEGIN');try{await admin.query(inject);await assert.rejects(admin.query(realtimeDenySql),e=>e.code==='P0001');}finally{await admin.query('ROLLBACK')}}await admin.query(realtimeDenySql);};
  if(rendered){await assertRealtime();
   await admin.query('BEGIN');try{await admin.query('SET LOCAL ROLE supabase_realtime_admin');await admin.query("SELECT realtime.apply_rls('{}'::jsonb,1)");}finally{await admin.query('ROLLBACK')}
   await admin.query('BEGIN');try{await admin.query('SET LOCAL ROLE wms_app_runtime');await assert.rejects(admin.query("SELECT realtime.apply_rls('{}'::jsonb,1)"),e=>e.code==='42501');}finally{await admin.query('ROLLBACK')}
   checks.push('Realtime standalone deny: PUBLIC/explicit/inherited USAGE and stored view/function paths; provider lookup preserved, WMS lookup denied');
  }
  const prefix=(rendered?.sql['010']??roles).slice(0,(rendered?.sql['010']??roles).indexOf('CREATE SCHEMA wms;'));
  const guard=()=>actor.query(prefix+'ROLLBACK;');
  await guard();
  phase='adversarial accepted preflight remains fail closed';
  const attacks=[
   ['GRANT EXECUTE ON FUNCTION public.wms_set_updated_at() TO wms_app_runtime','REVOKE EXECUTE ON FUNCTION public.wms_set_updated_at() FROM wms_app_runtime'],
   ['GRANT EXECUTE ON FUNCTION public.wms_set_updated_at() TO PUBLIC','REVOKE EXECUTE ON FUNCTION public.wms_set_updated_at() FROM PUBLIC'],
   ['GRANT wms_mutation_owner TO authenticated WITH ADMIN FALSE,INHERIT FALSE,SET TRUE','REVOKE wms_mutation_owner FROM authenticated'],
   [`GRANT ${owner} TO wms_app_runtime WITH ADMIN FALSE,INHERIT FALSE,SET TRUE`,`REVOKE ${owner} FROM wms_app_runtime`],
   ['GRANT UPDATE(confirmed_count) ON public.workshops TO wms_mutation_owner','REVOKE UPDATE(confirmed_count) ON public.workshops FROM wms_mutation_owner'],
  ];
  for(const [inject,undo] of attacks){await admin.query(inject);try{await assert.rejects(guard(),e=>e.code==='P0001')}finally{await actor.query('ROLLBACK');await admin.query(undo)}}
  checks.push('explicit/PUBLIC/function/column and incoming/outgoing membership drift rejected before repair');
  if(rendered){
   for(const [inject,undo] of [
    ...realtimeCases.map(inject=>[inject,null]),
    ['GRANT USAGE ON SCHEMA auth TO PUBLIC','REVOKE USAGE ON SCHEMA auth FROM PUBLIC'],
    ["CREATE FUNCTION public.jsonb_build_object(text,jsonb,text,jsonb,text,jsonb,text,jsonb,text,jsonb,text,jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$BEGIN RAISE EXCEPTION USING ERRCODE='P0099',MESSAGE='Untrusted shadow invoked';END$$",'DROP FUNCTION public.jsonb_build_object(text,jsonb,text,jsonb,text,jsonb,text,jsonb,text,jsonb,text,jsonb)'],

    ['ALTER FUNCTION auth.uid() COST 234','ALTER FUNCTION auth.uid() COST 100'],
    ['ALTER FUNCTION auth.uid() PARALLEL SAFE','ALTER FUNCTION auth.uid() PARALLEL UNSAFE'],
    ["CREATE FUNCTION auth.extra_wrapper() RETURNS uuid LANGUAGE sql STABLE AS 'SELECT auth.uid()'",'DROP FUNCTION auth.extra_wrapper()'],
    ["CREATE VIEW public.oid_wrapper AS SELECT auth.uid() AS id; GRANT SELECT ON public.oid_wrapper TO wms_app_runtime",'DROP VIEW public.oid_wrapper'],
    ['GRANT EXECUTE ON FUNCTION auth.uid() TO postgres','REVOKE EXECUTE ON FUNCTION auth.uid() FROM postgres'],
    [`ALTER DEFAULT PRIVILEGES FOR ROLE ${owner} GRANT EXECUTE ON FUNCTIONS TO authenticated`,`ALTER DEFAULT PRIVILEGES FOR ROLE ${owner} REVOKE EXECUTE ON FUNCTIONS FROM authenticated`]
   ]){await admin.query('BEGIN');try{await admin.query(inject);await admin.query(`SET LOCAL ROLE ${owner}`);await admin.query('SET LOCAL search_path=public,pg_catalog');await assert.rejects(admin.query(prefix+'ROLLBACK;'),e=>e.code==='P0001')}finally{await admin.query('ROLLBACK')}}
   checks.push('bound SQL negatives: PUBLIC Auth USAGE, cost/parallel, wrapper/stored-OID, ACL and creator defaults reject before commit');
  }

  const assertDenied=effectiveDenySql;
  phase='same-transaction default PUBLIC regression';
  await assert.rejects(actor.query("BEGIN;"+assertDenied+"CREATE FUNCTION public.candidate_default_leak() RETURNS int LANGUAGE sql AS 'SELECT 1';"+assertDenied+"COMMIT;"),e=>e.code==='42501');await actor.query('ROLLBACK');
  assert.equal((await admin.query("SELECT to_regprocedure('public.candidate_default_leak()') AS fn")).rows[0].fn,null);
  checks.push('default PUBLIC function creation fails exact-deny assertion and rolls back atomically');
  if(policy==='owner-acl'){
   phase='authorized existing-function owner narrow ACL phase';
   evidence.ownerContext=(await context(admin)).rows[0];
   for(const fn of evidence.before){assert.equal(fn.owner,evidence.ownerContext.current_user);await admin.query(`REVOKE ALL ON FUNCTION ${fn.signature} FROM wms_app_runtime`)}
   checks.push('actual existing-function owner executes exact ACL phase; no delegation/ownership or global default change');
  }else checks.push('exact-deny alternative tested only with already-denied preflight, no ACL repair');
  evidence.afterOwnerPhase=(await catalog()).rows;
  // Isolated policy candidate ONLY. The accepted SQL file is never edited.
  // Keep its preflight intact, substitute the unsupported broad REVOKE with
  // explicit effective-deny assertions in this SAME deployment transaction.
  const candidateRoles=rendered?.sql['010']??roles.replace(broad,assertDenied).replace(/COMMIT;\s*$/,assertDenied+'COMMIT;');
  phase='isolated010 candidate, accepted guard unchanged';await actor.query(candidateRoles);evidence.phaseLedger.push('010-candidate');
  checks.push('candidate010 preflight and pre-commit effective deny assertions; accepted010 file unchanged');
  // The operator, not the managed LOGIN, authorizes this temporary installer
  // authority. INHERIT is deliberate and privileged, not a hidden guard bypass.
  for(const role of ['wms_read_owner','wms_mutation_owner','wms_provision_owner']){
   await admin.query(`GRANT ${role} TO ${owner} WITH ADMIN FALSE,INHERIT TRUE,SET TRUE`);
   await admin.query(`GRANT CREATE ON SCHEMA wms TO ${role}`);
  }
  evidence.temporaryOwnerMemberships=(await admin.query("SELECT grantor::regrole::text AS grantor,admin_option,inherit_option,set_option FROM pg_auth_members WHERE member=(SELECT oid FROM pg_roles WHERE rolname=$1)",[owner])).rows;
  assert.equal(evidence.temporaryOwnerMemberships.length,3);for(const edge of evidence.temporaryOwnerMemberships)assert.deepEqual(edge,{grantor:(await admin.query('SELECT current_user AS name')).rows[0].name,admin_option:false,inherit_option:true,set_option:true});
  phase='accepted020/030 creator/transfer/trigger installation';
  for(const file of ['020_shared_helpers.sql','030_provisioning.sql']){
   const original=await sql(`database/drafts/foundation/${file}`);
   if(file==='030_provisioning.sql'){
    await admin.query(`CREATE FUNCTION wms.backfill_profiles(boolean) RETURNS bigint LANGUAGE sql AS 'SELECT 0::bigint'; ALTER FUNCTION wms.backfill_profiles(boolean) OWNER TO ${owner}; CREATE VIEW public.fixture_backfill_dependency AS SELECT wms.backfill_profiles(true) AS n`);
    await assert.rejects(actor.query(newOnlyProvisioning(original)),e=>e.code==='2BP01');await actor.query('ROLLBACK');
    assert.notEqual((await admin.query("SELECT to_regprocedure('wms.backfill_profiles(boolean)') AS fn")).rows[0].fn,null);
    await admin.query('DROP VIEW public.fixture_backfill_dependency; DROP FUNCTION wms.backfill_profiles(boolean) RESTRICT');
    checks.push('legacy bridge retirement RESTRICT dependency fails atomically before retry');
   }
   await actor.query(rendered?.sql[file.slice(0,3)]??(file==='030_provisioning.sql'?newOnlyProvisioning(original):original));evidence.phaseLedger.push(file.slice(0,3));
   if(injectFailure&&file==='020_shared_helpers.sql'){
    phase='expected failure after020 with open transaction';
    await actor.query("BEGIN; CREATE FUNCTION wms.candidate_rollback_probe() RETURNS int LANGUAGE sql AS 'SELECT 1'");
    throw Object.assign(new Error('Candidate injected failure'),{code:'CANDIDATE_FAILURE_INJECTION'});
   }
  }
  checks.push('non-super current-role020/030 atomic creation ownership transfer ACL and trigger');
  if(install040){
   phase='managed040 exact RPC ownership/grants';let draft=rendered?.sql['040']??await sql('database/drafts/issue3/040_routines.sql');
   if(fail040)draft=draft.replace(/COMMIT;\s*$/,"DO $fault$ BEGIN RAISE EXCEPTION USING ERRCODE='P0099',MESSAGE='Candidate040 injected failure'; END $fault$; COMMIT;");
   await actor.query(draft);evidence.phaseLedger.push('040');checks.push('managed040 committed under non-super installer');
  }
  await actor.query('RESET ROLE');
  phase='revoke temporary authority';
  for(const role of ['wms_read_owner','wms_mutation_owner','wms_provision_owner']){
   await admin.query(`REVOKE ${role} FROM ${owner}; REVOKE CREATE ON SCHEMA wms FROM ${role}`);
  }
  await admin.query(`REVOKE ${owner} FROM ${deployer}; REVOKE CREATE ON DATABASE ${database} FROM ${owner}`);
  const edges=await admin.query("SELECT count(*)::int AS n FROM pg_auth_members WHERE roleid IN (SELECT oid FROM pg_roles WHERE rolname IN ('wms_read_owner','wms_mutation_owner','wms_provision_owner','wms_app_runtime') OR rolname=$1) OR member IN (SELECT oid FROM pg_roles WHERE rolname IN ('wms_read_owner','wms_mutation_owner','wms_provision_owner','wms_app_runtime'))",[owner]);assert.equal(edges.rows[0].n,membershipPolicy==='B'?4:0);
  await denied(actor.query(`SET ROLE ${owner}`));await denied(actor.query('SET ROLE wms_mutation_owner'));
  await denied(actor.query('GRANT wms_mutation_owner TO authenticated'));
  await denied(actor.query('UPDATE public.workshops SET confirmed_count=1'));
  await denied(actor.query("CREATE FUNCTION wms.unapproved() RETURNS int LANGUAGE sql AS 'SELECT 1'"));
  checks.push('no residual owner SET ADMIN delegation DML or schema CREATE for managed LOGIN');
  if(install040){
   await admin.query(`ALTER ROLE ${deployer} NOCREATEROLE`);
   evidence.deployerLifecycle=(await admin.query('SELECT rolcanlogin,rolsuper,rolcreaterole,rolcreatedb,rolbypassrls FROM pg_roles WHERE rolname=$1',[deployer])).rows[0];
   assert.deepEqual(evidence.deployerLifecycle,{rolcanlogin:true,rolsuper:false,rolcreaterole:false,rolcreatedb:false,rolbypassrls:false});
   evidence.residualMaintenanceOwnership={role:owner,roleCanLogin:(await admin.query('SELECT rolcanlogin FROM pg_roles WHERE rolname=$1',[owner])).rows[0].rolcanlogin,objects:(await admin.query("SELECT n.nspname||'.'||c.relname AS object FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_roles r ON r.oid=c.relowner WHERE r.rolname=$1 AND n.nspname IN ('public','auth','wms') ORDER BY object",[owner])).rows};
   assert.equal(evidence.residualMaintenanceOwnership.roleCanLogin,false);
   checks.push('local lifecycle revokes CREATEROLE; retained NOLOGIN maintenance ownership explicitly inventoried');
  }
  if(rendered){await assertRealtime();for(const inject of realtimeCases){await admin.query('BEGIN');try{await admin.query(inject);await assert.rejects(admin.query(rendered.postcleanupSql),e=>e.code==='P0001');}finally{await admin.query('ROLLBACK')}}checks.push('late Realtime schema and stored-path grants rejected by postcleanup');await admin.query(rendered.postcleanupSql);await admin.query(`GRANT CREATE ON SCHEMA wms TO ${deployer}`);try{await assert.rejects(admin.query(rendered.postcleanupSql),e=>e.code==='P0001')}finally{await admin.query(`REVOKE CREATE ON SCHEMA wms FROM ${deployer}`)}await admin.query(rendered.postcleanupSql);
   for(const [create,drop] of [["CREATE FUNCTION public.late_wrapper() RETURNS int LANGUAGE sql AS 'SELECT 1'",'DROP FUNCTION public.late_wrapper()'],["CREATE FUNCTION auth.late_wrapper() RETURNS uuid LANGUAGE sql AS 'SELECT NULL::uuid'",'DROP FUNCTION auth.late_wrapper()']]){await admin.query(create);try{await assert.rejects(admin.query(rendered.postcleanupSql),e=>['42501','P0001'].includes(e.code))}finally{await admin.query(drop)}}
   await admin.query(rendered.postcleanupSql);checks.push('same rendered SQL full context/H02 postcleanup PASS; retained effective CREATE and late PUBLIC/Auth wrappers reject');}
  const id='77777777-7777-4777-8777-777777777777';
  await admin.query('INSERT INTO auth.users(id,raw_user_meta_data) VALUES($1,$2)',[id,{display_name:'Candidate',role:'organizer'}]);
  assert.equal((await admin.query('SELECT role FROM public.users WHERE id=$1',[id])).rows[0].role,'student');
  const failedSignup='99999999-9999-4999-8999-999999999999';
  await admin.query("ALTER TABLE public.users ADD CONSTRAINT fixture_signup_failure CHECK(full_name<>'AS33 injected') NOT VALID");
  try{await assert.rejects(admin.query('INSERT INTO auth.users(id,raw_user_meta_data) VALUES($1,$2)',[failedSignup,{display_name:'AS33 injected'}]),e=>e.code==='23514');assert.equal((await admin.query('SELECT count(*)::int AS n FROM auth.users WHERE id=$1',[failedSignup])).rows[0].n,0)}finally{await admin.query('ALTER TABLE public.users DROP CONSTRAINT fixture_signup_failure')}
  checks.push('NEW-only failed signup trigger rejects atomically; Auth row absent (AS33 local analogue)');
  for(const role of ['wms_app_runtime','anon','authenticated']){
   const acl=(await admin.query("SELECT to_regprocedure('wms.backfill_profiles(boolean)') IS NOT NULL AS execute,has_any_column_privilege($1,'public.users','SELECT,INSERT,UPDATE') AS direct",[role])).rows[0];assert.deepEqual(acl,{execute:false,direct:false});
  }
  const owners=(await admin.query("SELECT DISTINCT r.rolname,r.rolcanlogin,r.rolsuper,r.rolbypassrls,r.rolcreatedb,r.rolcreaterole,r.rolreplication,r.rolinherit FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace JOIN pg_roles r ON r.oid=p.proowner WHERE n.nspname='wms'")).rows;
  assert.equal(owners.length,3);for(const r of owners)assert.ok(!r.rolcanlogin&&!r.rolsuper&&!r.rolbypassrls&&!r.rolcreatedb&&!r.rolcreaterole&&!r.rolreplication&&!r.rolinherit);
  for(const role of ['wms_app_runtime','anon','authenticated'])for(const table of ['users','workshops','registrations','waiting_list']){
   const wide=(await admin.query("SELECT has_table_privilege($1,$2,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege($1,$2,'SELECT,INSERT,UPDATE,REFERENCES') AS broad",[role,'public.'+table])).rows[0].broad;assert.equal(wide,false);
  }
  const missing='88888888-8888-4888-8888-888888888888';
  await admin.query('ALTER TABLE auth.users DISABLE TRIGGER on_auth_user_created');
  try{await admin.query('INSERT INTO auth.users(id,raw_user_meta_data) VALUES($1,$2)',[missing,{display_name:'Backfill candidate',role:'organizer'}])}finally{await admin.query('ALTER TABLE auth.users ENABLE TRIGGER on_auth_user_created')}
  assert.equal((await admin.query('SELECT count(*)::text AS n FROM auth.users a WHERE NOT EXISTS(SELECT FROM public.users u WHERE u.id=a.id)')).rows[0].n,'1');
  const backfillSql="WITH inserted AS (INSERT INTO public.users(id,full_name,role) SELECT a.id,wms.profile_display_name(a.raw_user_meta_data),'student' FROM auth.users a WHERE NOT EXISTS(SELECT FROM public.users u WHERE u.id=a.id) ON CONFLICT(id) DO NOTHING RETURNING id) SELECT count(*)::text AS n FROM inserted";
  const backfill=()=>admin.query(backfillSql);
  assert.equal((await backfill()).rows[0].n,'1');assert.equal((await backfill()).rows[0].n,'0');
  assert.equal((await admin.query("SELECT has_schema_privilege('wms_provision_owner','auth','USAGE') AS usage,has_any_column_privilege('wms_provision_owner','auth.users','SELECT') AS read")).rows[0].read,false);
  checks.push('NEW-only owner Auth read denied; bridge absent; operator count/insert idempotent');
  assert.equal((await admin.query('SELECT role FROM public.users WHERE id=$1',[missing])).rows[0].role,'student');
  phase='NEW-only concurrent signup and trusted operator backfill';
  const concurrentSignup='61616161-6161-4161-8161-616161616161',historical='62626262-6262-4262-8262-626262626262',parallelHistorical='63636363-6363-4363-8363-636363636363';
  const signup=new pg.Client({connectionString:target.href}),operator=new pg.Client({connectionString:target.href});
  await signup.connect();await operator.connect();let pendingBackfill;
  try{
   await admin.query('ALTER TABLE auth.users DISABLE TRIGGER on_auth_user_created');
   try{await admin.query('INSERT INTO auth.users(id,raw_user_meta_data) VALUES($1,$2)',[historical,{display_name:'  Đồng bộ 🌱  ',role:'organizer'}])}finally{await admin.query('ALTER TABLE auth.users ENABLE TRIGGER on_auth_user_created')}
   await admin.query("UPDATE public.users SET role='organizer' WHERE id=$1",[id]);
   await signup.query('BEGIN');
   await signup.query('INSERT INTO auth.users(id,raw_user_meta_data) VALUES($1,$2)',[concurrentSignup,{display_name:'  Đồng bộ 🌱  ',role:'organizer'}]);
   assert.equal((await signup.query('SELECT count(*)::int AS n FROM public.users WHERE id=$1',[concurrentSignup])).rows[0].n,1);
   assert.equal((await admin.query('SELECT count(*)::int AS n FROM auth.users WHERE id=$1',[concurrentSignup])).rows[0].n,0);
   assert.equal((await operator.query('SELECT count(*)::text AS n FROM auth.users a WHERE NOT EXISTS(SELECT FROM public.users u WHERE u.id=a.id)')).rows[0].n,'1');
   assert.equal((await operator.query(backfillSql)).rows[0].n,'1');
   await signup.query('COMMIT');
   assert.equal((await backfill()).rows[0].n,'0');
   const normalized=(await admin.query('SELECT full_name,role FROM public.users WHERE id=ANY($1::uuid[]) ORDER BY id',[[concurrentSignup,historical]])).rows;
   assert.deepEqual(normalized,[{full_name:'Đồng bộ 🌱',role:'student'},{full_name:'Đồng bộ 🌱',role:'student'}]);
   assert.equal((await admin.query('SELECT role FROM public.users WHERE id=$1',[id])).rows[0].role,'organizer');
   await admin.query('ALTER TABLE auth.users DISABLE TRIGGER on_auth_user_created');
   try{await admin.query('INSERT INTO auth.users(id,raw_user_meta_data) VALUES($1,$2)',[parallelHistorical,{display_name:'  Parallel 🌱  ',role:'organizer'}])}finally{await admin.query('ALTER TABLE auth.users ENABLE TRIGGER on_auth_user_created')}
   await signup.query('BEGIN');assert.equal((await signup.query(backfillSql)).rows[0].n,'1');
   const firstPid=(await signup.query('SELECT pg_backend_pid() AS pid')).rows[0].pid,secondPid=(await operator.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
   pendingBackfill=operator.query(backfillSql);pendingBackfill.catch(()=>{});
   await waitForBlocked(admin,secondPid,firstPid);
   await signup.query('COMMIT');assert.equal((await pendingBackfill).rows[0].n,'0');pendingBackfill=undefined;
   assert.deepEqual((await admin.query('SELECT full_name,role FROM public.users WHERE id=$1',[parallelHistorical])).rows,[{full_name:'Parallel 🌱',role:'student'}]);
   assert.equal((await backfill()).rows[0].n,'0');
   evidence.provisioningConcurrency={signupUncommittedHidden:true,historicalCount:'1',firstInsert:'1',postSignupInsert:'0',concurrentOperatorCounts:['1','0'],organizerPreserved:true,barrier:'pg_blocking_pids exact writer/blocker'};
   checks.push('concurrent NEW signup/operator backfill shared Unicode normalization student role and organizer preservation; simultaneous backfills wait exact lock then insert1/0');
  }finally{
   await signup.query('ROLLBACK').catch(()=>{});await pendingBackfill?.catch(()=>{});
   await signup.end();await operator.end();
  }
  const rls=(await admin.query("SELECT relrowsecurity FROM pg_class WHERE oid IN ('public.users'::regclass,'public.workshops'::regclass,'public.registrations'::regclass,'public.waiting_list'::regclass)")).rows;assert.equal(rls.length,4);assert.ok(rls.every(r=>r.relrowsecurity));
  assert.equal((await admin.query("SELECT has_column_privilege('wms_mutation_owner','public.workshops','confirmed_count','INSERT,UPDATE') AS counter,has_column_privilege('wms_mutation_owner','public.users','role','UPDATE') AS role")).rows[0].counter,false);
  assert.equal((await admin.query("SELECT has_column_privilege('wms_mutation_owner','public.users','role','UPDATE') AS role")).rows[0].role,false);
  evidence.finalFunctions=(await catalog()).rows;assert.deepEqual(evidence.finalFunctions,evidence.before,'historical function owner/grantor/effective ACL preserved');
  evidence.schema=(await admin.query("SELECT table_name,column_name,data_type,is_nullable,column_default FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name,ordinal_position")).rows;
  assert.deepEqual(evidence.schema,initialColumns,'public column snapshot unchanged');
  checks.push('trusted synthetic Auth trigger/backfill after cleanup; final RLS NOLOGIN owners and denied runtime/browser/counter/role ACL');
  if(install040&&issue3Extension){phase='managed040 runtime regression after cleanup';await issue3Extension({admin,url:target.href,pg,check:async(name,work)=>{await work();checks.push(mode+' managed '+name)}})}
  result={status:'PASS LOCAL CANDIDATE',checks,evidence,notices,policy:'NEEDS OWNER/OPERATOR APPROVAL',remote:'NOT RUN',g2:'NOT CERTIFIED'};
 } catch(error) {result={status:(injectFailure&&error.code==='CANDIDATE_FAILURE_INJECTION'||fail040&&error.code==='P0099')?'EXPECTED FAILURE CANDIDATE':'BLOCKED CANDIDATE',phase,code:error.code??error.name,localDiagnostic:error.message,permissionDiagnostic:error.code==='42501'?error.message:undefined,checks,evidence,notices,policy:'NOT APPROVED',remote:'NOT RUN'};}
 finally {
  await actor?.query('ROLLBACK').catch(()=>{});await actor?.query('RESET ROLE').catch(()=>{});
  if(admin){
   const failures=[];
   const attempt=async statement=>{try{await admin.query(statement)}catch(e){failures.push(e.code??e.name)}};
   const schema=(await admin.query("SELECT to_regnamespace('wms') IS NOT NULL AS present")).rows[0].present;
   for(const role of ['wms_read_owner','wms_mutation_owner','wms_provision_owner']){
    await attempt(`REVOKE ${role} FROM ${owner}`);
    if(schema)await attempt(`REVOKE CREATE ON SCHEMA wms FROM ${role}`);
   }
   await attempt(`REVOKE ${owner} FROM ${deployer}`);
   await attempt(`REVOKE CREATE ON DATABASE ${database} FROM ${owner}`);
   const residual=(await admin.query("SELECT pg_has_role($1,$2,'MEMBER') AS member",[deployer,owner])).rows[0].member;
   const wmsEdges=(await admin.query("SELECT count(*)::int AS n FROM pg_auth_members WHERE roleid IN (SELECT oid FROM pg_roles WHERE rolname IN ('wms_read_owner','wms_mutation_owner','wms_provision_owner','wms_app_runtime')) OR member IN (SELECT oid FROM pg_roles WHERE rolname IN ('wms_read_owner','wms_mutation_owner','wms_provision_owner','wms_app_runtime'))")).rows[0].n;
   if(fail040&&schema)evidence.failed040RolledBack=(await admin.query("SELECT NOT EXISTS(SELECT FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='wms' AND p.proname IN ('get_my_profile','assert_workshop_owner','create_workshop','set_workshop_banner')) AS absent")).rows[0].absent;
   if(injectFailure&&schema){evidence.rollbackProbeAbsent=(await admin.query("SELECT to_regprocedure('wms.candidate_rollback_probe()') IS NULL AS absent")).rows[0].absent;}
   if(install040){
    await attempt(`ALTER ROLE ${deployer} NOCREATEROLE`);
    evidence.finalDeployerRole=(await admin.query('SELECT rolcanlogin,rolcreaterole,rolsuper,rolbypassrls FROM pg_roles WHERE rolname=$1',[deployer])).rows[0];
    if(evidence.finalDeployerRole.rolcreaterole||evidence.finalDeployerRole.rolsuper||evidence.finalDeployerRole.rolbypassrls)failures.push('RESIDUAL_DEPLOYER_AUTHORITY');
    evidence.maintenanceSchemas=(await admin.query('SELECT nspname FROM pg_namespace WHERE nspowner=(SELECT oid FROM pg_roles WHERE rolname=$1) ORDER BY nspname',[owner])).rows.map(r=>r.nspname);
   }
   evidence.cleanup={residualMaintenanceMembership:residual,wmsMembershipEdges:wmsEdges};
   if(schema){evidence.cleanup.deployerSchemaCreate=(await admin.query("SELECT has_schema_privilege($1,'wms','CREATE') AS allowed",[deployer])).rows[0].allowed;if(evidence.cleanup.deployerSchemaCreate)failures.push('RESIDUAL_CREATE')}
   cleanup=failures.length||residual||(wmsEdges!==(membershipPolicy==='B'?4:0))||(injectFailure&&!evidence.rollbackProbeAbsent)||(fail040&&!evidence.failed040RolledBack)?'BLOCKED; disposable container teardown required':'TEMPORARY RIGHTS REVOKED';
  }
  await actor?.end().catch(()=>{});await admin?.end().catch(()=>{});await bootstrap.end();
 }
 return {...result,cleanup};
}


export async function managedDeploymentCandidate(args){
 const variants=[];
 if(args.issue3Extension){for(const mode of ['clean','upgrade'])variants.push(await runCandidate(args,'exact-deny',false,mode,true));}
 else for(const policy of ['owner-acl','exact-deny'])variants.push(await runCandidate(args,policy));
 const failureProbe=args.issue3Extension?await runCandidate(args,'exact-deny',false,'upgrade',true,true):await runCandidate(args,'owner-acl',true);
 return {status:failureProbe.status==='EXPECTED FAILURE CANDIDATE'&&failureProbe.cleanup==='TEMPORARY RIGHTS REVOKED'&&variants.every(v=>v.status==='PASS LOCAL CANDIDATE'&&v.cleanup==='TEMPORARY RIGHTS REVOKED')?'PASS LOCAL CANDIDATE':'BLOCKED CANDIDATE',variants,failureProbe,acceptedPolicy:'UNCHANGED; ACTUAL INVENTORY/AUTHORITY STILL REQUIRED',remote:'NOT RUN',g2:'NOT CERTIFIED'};
}
