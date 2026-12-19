// LOCAL CANDIDATE ONLY. Invoked only inside the existing disposable Docker harness.
// Maintenance pre-provisions roles; accepted role/membership guard is unchanged.
import assert from 'node:assert/strict';
export async function managedDeploymentCandidate({base,pg,sql}) {
 const owner='wms_candidate_owner',deployer='wms_candidate_deployer';
 const bootstrap=new pg.Client({connectionString:base});await bootstrap.connect();
 let admin,actor,phase='bootstrap',cleanup='NOT RUN';const notices=[];
 const checks=[];let result;
 try {
  await bootstrap.query(`CREATE DATABASE managed_candidate;`);
  await bootstrap.query(`CREATE ROLE ${owner} NOLOGIN NOINHERIT; CREATE ROLE ${deployer} LOGIN CREATEROLE NOINHERIT`);
  const target=new URL(base);target.pathname='/managed_candidate';admin=new pg.Client({connectionString:target.href});await admin.connect();
  await admin.query("CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,raw_user_meta_data jsonb DEFAULT '{}'::jsonb)");
  await admin.query(await sql('database/schema.sql'));
  const roles=await sql('database/drafts/foundation/010_roles_acl.sql');
  // Explicit authorized-maintenance provisioning avoids automatic creator ADMIN
  // membership. Do not make an exception in the accepted inventory for it.
  await admin.query(roles.slice(roles.indexOf('DO $body$'),roles.indexOf('-- Existing role drift')));
  for(const table of ['users','workshops','registrations','waiting_list'])await admin.query(`ALTER TABLE public.${table} OWNER TO ${owner}`);
  await admin.query(`ALTER TABLE auth.users OWNER TO ${owner}; ALTER SCHEMA public OWNER TO ${owner}; ALTER SCHEMA auth OWNER TO ${owner}; GRANT CREATE ON DATABASE managed_candidate TO ${owner}`);
  const login=new URL(target);login.username=deployer;actor=new pg.Client({connectionString:login.href});await actor.connect();actor.on('notice',n=>notices.push({code:n.code,severity:n.severity}));
  const denied=work=>assert.rejects(work,e=>e.code==='42501');
  await denied(actor.query(`SET ROLE ${owner}`));checks.push('ungranted maintenance SET denied');
  await admin.query(`GRANT ${owner} TO ${deployer} WITH ADMIN FALSE,INHERIT FALSE,SET TRUE`);
  await actor.query(`SET ROLE ${owner}`);
  phase='accepted010 under non-super maintenance role';await actor.query(roles);checks.push('strict010 unchanged; maintenance-provisioned WMS roles');
  // The operator, not the managed LOGIN, authorizes this temporary installer
  // authority. INHERIT is deliberate and privileged, not a hidden guard bypass.
  for(const role of ['wms_read_owner','wms_mutation_owner','wms_provision_owner']){
   await admin.query(`GRANT ${role} TO ${owner} WITH ADMIN FALSE,INHERIT TRUE,SET TRUE`);
   await admin.query(`GRANT CREATE ON SCHEMA wms TO ${role}`);
  }
  phase='accepted020/030 creator/transfer/trigger installation';
  for(const file of ['020_shared_helpers.sql','030_provisioning.sql'])await actor.query(await sql(`database/drafts/foundation/${file}`));
  checks.push('non-super current-role020/030 atomic creation ownership transfer ACL and trigger');
  await actor.query('RESET ROLE');
  phase='revoke temporary authority';
  for(const role of ['wms_read_owner','wms_mutation_owner','wms_provision_owner']){
   await admin.query(`REVOKE ${role} FROM ${owner}; REVOKE CREATE ON SCHEMA wms FROM ${role}`);
  }
  await admin.query(`REVOKE ${owner} FROM ${deployer}; REVOKE CREATE ON DATABASE managed_candidate FROM ${owner}`);
  const edges=await admin.query("SELECT count(*)::int AS n FROM pg_auth_members WHERE roleid IN (SELECT oid FROM pg_roles WHERE rolname IN ('wms_read_owner','wms_mutation_owner','wms_provision_owner','wms_app_runtime','wms_candidate_owner')) OR member IN (SELECT oid FROM pg_roles WHERE rolname IN ('wms_read_owner','wms_mutation_owner','wms_provision_owner','wms_app_runtime'))");assert.equal(edges.rows[0].n,0);
  await denied(actor.query(`SET ROLE ${owner}`));await denied(actor.query('SET ROLE wms_mutation_owner'));
  await denied(actor.query('GRANT wms_mutation_owner TO authenticated'));
  await denied(actor.query('UPDATE public.workshops SET confirmed_count=1'));
  await denied(actor.query("CREATE FUNCTION wms.unapproved() RETURNS int LANGUAGE sql AS 'SELECT 1'"));
  checks.push('no residual owner SET ADMIN delegation DML or schema CREATE for managed LOGIN');
  const id='77777777-7777-4777-8777-777777777777';
  await admin.query('INSERT INTO auth.users(id,raw_user_meta_data) VALUES($1,$2)',[id,{display_name:'Candidate',role:'organizer'}]);
  assert.equal((await admin.query('SELECT role FROM public.users WHERE id=$1',[id])).rows[0].role,'student');
  for(const role of ['wms_app_runtime','anon','authenticated']){
   const acl=(await admin.query("SELECT has_function_privilege($1,'wms.backfill_profiles(boolean)','EXECUTE') AS execute,has_any_column_privilege($1,'public.users','SELECT,INSERT,UPDATE') AS direct",[role])).rows[0];assert.deepEqual(acl,{execute:false,direct:false});
  }
  const owners=(await admin.query("SELECT DISTINCT r.rolname,r.rolcanlogin,r.rolsuper,r.rolbypassrls FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace JOIN pg_roles r ON r.oid=p.proowner WHERE n.nspname='wms'")).rows;
  assert.equal(owners.length,3);for(const r of owners)assert.ok(!r.rolcanlogin&&!r.rolsuper&&!r.rolbypassrls);
  checks.push('trusted synthetic Auth trigger after cleanup; final NOLOGIN function owners and denied runtime/browser ACL');
  result={status:'PASS LOCAL CANDIDATE',checks,notices,policy:'NEEDS OWNER/OPERATOR APPROVAL',remote:'NOT RUN',g2:'NOT CERTIFIED'};
 } catch(error) {result={status:'BLOCKED CANDIDATE',phase,code:error.code??error.name,permissionDiagnostic:error.code==='42501'?error.message:undefined,checks,notices,policy:'NOT APPROVED',remote:'NOT RUN'};}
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
   await attempt(`REVOKE CREATE ON DATABASE managed_candidate FROM ${owner}`);
   const residual=(await admin.query("SELECT pg_has_role($1,$2,'MEMBER') AS member",[deployer,owner])).rows[0].member;
   cleanup=failures.length||residual?'BLOCKED; disposable container teardown required':'TEMPORARY RIGHTS REVOKED';
  }
  await actor?.end().catch(()=>{});await admin?.end().catch(()=>{});await bootstrap.end();
 }
 return {...result,cleanup};
}
