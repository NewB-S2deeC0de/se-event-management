// Exact-name local PG17 analogue. No Hosted configuration or credentials accepted.
import {execFile as cb} from 'node:child_process';
import {promisify} from 'node:util';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
import {readFile} from 'node:fs/promises';
import {candidateRolesSql} from './hosted-policy-candidate.mjs';
import assert from 'node:assert/strict';
import {roles,assertMembershipPolicy} from './foundation-policy-candidate.mjs';
const exec=promisify(cb),name='wms-h04-'+randomUUID(),image='postgres:17@sha256:2c8b5bd9fc09bfde001dd6a6f7cd19294a20be098d555b64c945a1de8a233a49';
const docker=(...args)=>exec('docker',['--host','unix:///var/run/docker.sock',...args]);
let created=false,provider,maintenance;const evidence={status:'NOT_RUN',hosted:'NOT_RUN',checks:[]};
try{
 await docker('run','--detach','--rm','--name',name,'--memory','256m','--cpus','1','--pids-limit','100','--tmpfs','/var/lib/postgresql/data','--publish','127.0.0.1::5432','--env','POSTGRES_USER=supabase_admin','--env','POSTGRES_DB=postgres','--env','POSTGRES_HOST_AUTH_METHOD=trust',image);created=true;
 const host=(await docker('port',name,'5432/tcp')).stdout.trim();assert.match(host,/^127\.0\.0\.1:\d+$/);
 for(let i=0;i<100;i++){provider=new pg.Client({connectionString:`postgresql://supabase_admin@${host}/postgres`});try{await provider.connect();break}catch{await provider.end().catch(()=>{});provider=undefined;await new Promise(r=>setTimeout(r,100))}}
 assert.ok(provider);evidence.version=(await provider.query('SHOW server_version')).rows[0].server_version;
 await provider.query('CREATE ROLE postgres LOGIN CREATEROLE NOINHERIT; CREATE ROLE wms_temporary_installer LOGIN NOINHERIT');
 maintenance=new pg.Client({connectionString:`postgresql://postgres@${host}/postgres`});await maintenance.connect();
 for(const role of roles)await maintenance.query(`CREATE ROLE ${role} ${role==='wms_app_runtime'?'LOGIN':'NOLOGIN'} NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS`);
 const graph=async()=> (await provider.query("SELECT r.rolname AS role,u.rolname AS member,g.rolname AS grantor,m.admin_option AS admin,m.set_option AS set,m.inherit_option AS inherit FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.roleid JOIN pg_roles u ON u.oid=m.member JOIN pg_roles g ON g.oid=m.grantor")).rows;
 evidence.edges=await graph();assertMembershipPolicy(evidence.edges,'B');assert.throws(()=>assertMembershipPolicy(evidence.edges,'A'));
 const notices=[];maintenance.on('notice',n=>notices.push({code:n.code,message:n.message}));
 await maintenance.query('REVOKE wms_read_owner FROM postgres');assertMembershipPolicy(await graph(),'B');evidence.selfRevokeNotices=notices;assert.ok(notices.some(n=>n.code==='01000'));
 evidence.checks.push('exact four automatic creator edges B accepted; A rejected; creator self-revoke denied');
 await provider.query("CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN; CREATE ROLE supabase_auth_admin NOLOGIN; CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,raw_user_meta_data jsonb); CREATE FUNCTION auth.email() RETURNS text LANGUAGE sql AS 'SELECT NULL::text'; CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql AS 'SELECT NULL::jsonb'; CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS 'SELECT NULL::text'; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS 'SELECT NULL::uuid'");
 for(const f of ['email','jwt','role','uid'])await provider.query(`ALTER FUNCTION auth.${f}() OWNER TO supabase_auth_admin`);
 await provider.query(await readFile(new URL('../../database/schema.sql',import.meta.url),'utf8'));
 const bindings=(await provider.query("SELECT 'auth.'||p.proname||'()' AS signature,'supabase_auth_admin'::text AS owner,encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex') AS \"definitionSha256\",(SELECT jsonb_agg(jsonb_build_object('grantee',CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,'grantor',pg_get_userbyid(a.grantor),'privilege',a.privilege_type,'grantable',a.is_grantable)) FROM aclexplode(COALESCE(p.proacl,acldefault('f',p.proowner))) a) AS acl FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='auth'")).rows;
 const source=await readFile(new URL('../../database/drafts/foundation/010_roles_acl.sql',import.meta.url),'utf8');
 const candidate=candidateRolesSql(source,{policy:'B',reviewedHelpers:bindings});
 const prefix=candidate.slice(0,candidate.indexOf('CREATE SCHEMA wms;'))+'ROLLBACK;';
 await provider.query(prefix);
 for(const [inject,undo] of [
  ["CREATE FUNCTION auth.fixture_wrapper() RETURNS uuid LANGUAGE sql AS 'SELECT auth.uid()'",'DROP FUNCTION auth.fixture_wrapper()'],
  ["CREATE OR REPLACE FUNCTION auth.email() RETURNS text LANGUAGE sql AS 'SELECT ''forged''::text'","CREATE OR REPLACE FUNCTION auth.email() RETURNS text LANGUAGE sql AS 'SELECT NULL::text'"],
  ['CREATE VIEW public.fixture_stored_oid AS SELECT auth.uid() AS actor; GRANT SELECT ON public.fixture_stored_oid TO wms_app_runtime','DROP VIEW public.fixture_stored_oid'],
  ['GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated','REVOKE EXECUTE ON FUNCTION auth.uid() FROM authenticated'],
  ['GRANT CREATE ON SCHEMA auth TO wms_app_runtime','REVOKE CREATE ON SCHEMA auth FROM wms_app_runtime']
 ]){await provider.query(inject);try{await assert.rejects(provider.query(prefix),e=>e.code==='P0001')}finally{await provider.query('ROLLBACK');await provider.query(undo)}}
 await provider.query(candidate);
 evidence.checks.push('full candidate010 B install with four bound helpers; wrapper changed body and namespace CREATE fail closed');

 await maintenance.query('GRANT wms_mutation_owner TO wms_temporary_installer WITH ADMIN FALSE,INHERIT FALSE,SET TRUE');
 const installer=new pg.Client({connectionString:`postgresql://wms_temporary_installer@${host}/postgres`});await installer.connect();
 try{await installer.query('SET ROLE wms_mutation_owner');await installer.query('RESET ROLE');await maintenance.query('REVOKE wms_mutation_owner FROM wms_temporary_installer');await assert.rejects(installer.query('SET ROLE wms_mutation_owner'),e=>e.code==='42501')}finally{await installer.end()}
 assertMembershipPolicy(await graph(),'B');evidence.checks.push('temporary SET issuance and exact revocation; retained four edges survive cleanup');
 const existing=new pg.Client({connectionString:`postgresql://wms_app_runtime@${host}/postgres`});existing.on('error',()=>{});await existing.connect();
 const oldPid=(await existing.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
 await existing.query("SET request.jwt.claims='{\"sub\":\"forged\",\"role\":\"organizer\"}'");
 for(const statement of ['SELECT * FROM auth.users','SELECT auth.uid()','SELECT * FROM public.users','CREATE TABLE auth.attacker(id integer)'])await assert.rejects(existing.query(statement),e=>e.code==='42501');
 evidence.checks.push('forged claims cannot grant Auth lookup, profile SELECT, helper namespace access or namespace CREATE; stored-OID view exposure rejected');
 await maintenance.query('ALTER ROLE wms_app_runtime PASSWORD $secret$local-only-first$secret$');
 await maintenance.query('ALTER ROLE wms_app_runtime PASSWORD $secret$local-only-rotated$secret$');
 assert.equal((await maintenance.query("SELECT rolcreaterole FROM pg_roles WHERE rolname=current_user")).rows[0].rolcreaterole,true);
 await docker('exec',name,'sed','-i','1i host all wms_app_runtime all scram-sha-256','/var/lib/postgresql/data/pg_hba.conf');
 await provider.query('SELECT pg_reload_conf()');await new Promise(r=>setTimeout(r,150));
 const runtimeLogin=async password=>{const url=new URL(`postgresql://wms_app_runtime@${host}/postgres`);url.password=password;const c=new pg.Client({connectionString:url.href});try{await c.connect();return (await c.query('SELECT current_user')).rows[0].current_user}finally{await c.end().catch(()=>{})}};
 await assert.rejects(runtimeLogin('local-only-first'),e=>e.code==='28P01');assert.equal(await runtimeLogin('local-only-rotated'),'wms_app_runtime');
 assert.equal((await existing.query('SELECT current_user')).rows[0].current_user,'wms_app_runtime');
 assert.equal((await provider.query('SELECT pg_terminate_backend($1) AS terminated',[oldPid])).rows[0].terminated,true);await existing.end().catch(()=>{});
 evidence.checks.push('rotation does not kill existing session; independent provider analogue drains old session');
 evidence.checks.push('surviving restricted custodian rotation; SCRAM new connection old secret rejected; new secret login succeeds');
 evidence.status='PASS LOCAL ANALOGUE';
}catch(e){evidence.status='FAIL LOCAL';evidence.code=e.code??e.name;evidence.message=e.message;process.exitCode=1}
finally{await maintenance?.end().catch(()=>{});await provider?.end().catch(()=>{});if(created)await docker('rm','--force',name);console.log(JSON.stringify(evidence))}
