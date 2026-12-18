// Disposable LOCAL PostgreSQL only. Never accepts a remote DB URL or remote Docker context.
import {execFile as execFileCallback} from 'node:child_process';
import {promisify} from 'node:util';
import {readFile,readdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {createDatabase} from '../dist/config/db.js';
const require=createRequire(new URL('../package.json',import.meta.url));const pg=require('pg');
const exec=promisify(execFileCallback),root=fileURLToPath(new URL('../../',import.meta.url));
const image='postgres:17@sha256:2c8b5bd9fc09bfde001dd6a6f7cd19294a20be098d555b64c945a1de8a233a49';
const name=`wms-local-draft-${randomUUID()}`;let created=false; let startupAdmin;
const docker=(...args)=>exec('docker',['--host','unix:///var/run/docker.sock',...args],{maxBuffer:2*1024*1024});
const results=[];let active='container startup';
const check=async(name,work)=>{active=name;await work();results.push({name,status:'PASS LOCAL'})};
const sql=path=>readFile(new URL(path,`file://${root}/`),'utf8');
const baseline=async(admin,mode)=>{
 await admin.query('CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,raw_user_meta_data jsonb DEFAULT \'{}\'::jsonb)');
 if(mode==='clean')await admin.query(await sql('database/schema.sql'));
 else for(const file of (await readdir(`${root}/supabase/migrations`)).filter(x=>x.endsWith('.sql')).sort())await admin.query(await sql(`supabase/migrations/${file}`));
 for(const file of ['010_roles_acl.sql','020_shared_helpers.sql','030_provisioning.sql'])await admin.query(await sql(`database/drafts/foundation/${file}`));
};
const uuid={student:'11111111-1111-4111-8111-111111111111',organizer:'22222222-2222-4222-8222-222222222222',other:'33333333-3333-4333-8333-333333333333'};
const denied=(work,code='42501')=>assert.rejects(work,e=>e.code===code);
async function suite(url,mode){
 const admin=new pg.Client({connectionString:url});await admin.connect();
 let runtime;
 try{
  await check(`${mode} baseline + ordered Foundation drafts`,()=>baseline(admin,mode));
  const runtimeUrl=new URL(url);runtimeUrl.username='wms_app_runtime';runtime=createDatabase(runtimeUrl.href,2000);
  await check(`${mode} actual runtime login, no privilege memberships`,async()=>{
   const row=(await runtime.query('SELECT current_user,session_user,pg_backend_pid() AS pid')).rows[0];assert.equal(row.current_user,'wms_app_runtime');assert.equal(row.session_user,'wms_app_runtime');
   for(const statement of ['SELECT * FROM public.users','SELECT * FROM public.workshops','SELECT * FROM public.registrations','SELECT * FROM public.waiting_list','SELECT * FROM auth.users','SET ROLE wms_read_owner','CREATE TABLE public.unsafe(id int)','TRUNCATE public.workshops',"SELECT wms.parse_eligibility('ALL')"] )await denied(runtime.query(statement));
   assert.equal((await runtime.query('SELECT pg_backend_pid() AS pid')).rows[0].pid,row.pid);
   const roles=await admin.query("SELECT rolname,rolcanlogin,rolsuper,rolbypassrls,rolcreaterole,rolcreatedb FROM pg_roles WHERE rolname IN ('wms_read_owner','wms_mutation_owner','wms_provision_owner')");
   assert.equal(roles.rows.length,3);for(const r of roles.rows)assert.ok(!r.rolcanlogin&&!r.rolsuper&&!r.rolbypassrls&&!r.rolcreaterole&&!r.rolcreatedb);
  });
  await check(`${mode} profile trigger ignores forged role/student metadata, safe name fallback`,async()=>{
   await admin.query('INSERT INTO auth.users(id,raw_user_meta_data) VALUES ($1,$2),($3,$4)',[uuid.student,{display_name:'  Local Student  ',role:'organizer',student_code:'forged',faculty_name:'forged'},uuid.organizer,{display_name:'x'.repeat(101)}]);
   const rows=(await admin.query('SELECT id,full_name,role,student_code,faculty_name FROM public.users ORDER BY id')).rows;
   assert.equal(rows[0].role,'student');assert.equal(rows[0].full_name,'Local Student');assert.equal(rows[0].student_code,null);assert.equal(rows[0].faculty_name,null);assert.equal(rows[1].full_name,'Sinh viên');
   for(const metadata of [{display_name:42},{display_name:{}},{display_name:'   '},{display_name:'😀'.repeat(101)}])assert.equal((await admin.query('SELECT wms.profile_display_name($1::jsonb) AS name',[JSON.stringify(metadata)])).rows[0].name,'Sinh viên');
   await admin.query("UPDATE public.users SET role='organizer' WHERE id=$1",[uuid.organizer]);
  });
  await check(`${mode} local Auth-table insert rolls back on provisioning failure (not actual AS-33)`,async()=>{
   await admin.query('REVOKE INSERT ON public.users FROM wms_provision_owner');
   // Column-level INSERT must also be revoked for the failure injection.
   await admin.query('REVOKE INSERT(id,full_name,role) ON public.users FROM wms_provision_owner');
   try{await denied(admin.query('INSERT INTO auth.users(id) VALUES ($1)',[uuid.other]));assert.equal((await admin.query('SELECT count(*)::int AS n FROM auth.users WHERE id=$1',[uuid.other])).rows[0].n,0)}
   finally{await admin.query('GRANT INSERT(id,full_name,role) ON public.users TO wms_provision_owner')}
  });
  await check(`${mode} trusted backfill dry run/idempotency/preserve roles`,async()=>{
   await admin.query('ALTER TABLE auth.users DISABLE TRIGGER on_auth_user_created');await admin.query('INSERT INTO auth.users(id,raw_user_meta_data) VALUES ($1,$2)',[uuid.other,{display_name:'Backfill',role:'organizer'}]);await admin.query('ALTER TABLE auth.users ENABLE TRIGGER on_auth_user_created');
   assert.equal((await admin.query('SELECT wms.backfill_profiles(true) AS n')).rows[0].n,'1');
   assert.equal((await admin.query('SELECT wms.backfill_profiles(NULL) AS n')).rows[0].n,'1');
   assert.equal((await admin.query('SELECT wms.backfill_profiles(false) AS n')).rows[0].n,'1');assert.equal((await admin.query('SELECT wms.backfill_profiles(false) AS n')).rows[0].n,'0');
   assert.equal((await admin.query('SELECT role FROM public.users WHERE id=$1',[uuid.organizer])).rows[0].role,'organizer');
   await denied(runtime.query('SELECT wms.backfill_profiles(false)'));
  });
  await check(`${mode} shared eligibility grammar/NFC/case/prefix semantics`,async()=>{
   const parse=x=>admin.query('SELECT wms.parse_eligibility($1) AS rules',[x]);
   for(const x of [null,'','ALL'])assert.deepEqual((await parse(x)).rows[0].rules,{});
   assert.deepEqual((await parse('FACULTY=  '+ 'Công Nghệ'.normalize('NFD')+' ;STUDENT_PREFIX=Ab')).rows[0].rules,{FACULTY:'công nghệ',STUDENT_PREFIX:'Ab'});
   for(const x of ['ALL;FACULTY=X','FACULTY=X;FACULTY=Y','STUDENT_PREFIX=','UNKNOWN=X'])await denied(parse(x),'W1015');
   assert.equal((await admin.query("SELECT wms.evaluate_eligibility('FACULTY=CÔNG NGHỆ;STUDENT_PREFIX=Ab','công nghệ','Ab123') AS ok")).rows[0].ok,true);
   assert.equal((await admin.query("SELECT wms.evaluate_eligibility('STUDENT_PREFIX=Ab',NULL,'ab123') AS ok")).rows[0].ok,false);
   await admin.query('SET ROLE wms_mutation_owner');try{assert.equal((await admin.query("SELECT wms.evaluate_eligibility('ALL',NULL,NULL) AS ok")).rows[0].ok,true)}finally{await admin.query('RESET ROLE')}
   await denied(runtime.query("SELECT wms.evaluate_eligibility('ALL',NULL,NULL)"));
  });
  await check(`${mode} private active rank and projection share full queue before consumer filters`,async()=>{
   const workshop=(await admin.query("INSERT INTO public.workshops(organizer_id,title,description,location,category,capacity,status,registration_enabled,registration_opens_at,registration_closes_at,starts_at,ends_at) VALUES($1,'Rank fixture','D','L','C',2,'published',true,now(),now()+interval '1 day',now()+interval '2 day',now()+interval '3 day') RETURNING id::text",[uuid.organizer])).rows[0].id;
   await admin.query("INSERT INTO public.registrations(user_id,workshop_id,status) VALUES($1,$3,'waiting'),($2,$3,'waiting')",[uuid.student,uuid.other,workshop]);
   await admin.query("UPDATE public.waiting_list SET joined_at='2026-01-01T00:00:00Z' WHERE workshop_id=$1",[workshop]);
   const rows=(await admin.query('SELECT * FROM wms.active_queue_rank($1)',[workshop])).rows;assert.deepEqual(rows.map(r=>r.queue_position),['1','2']);
   const projection=(await admin.query('SELECT wms.project_workshop($1,clock_timestamp()) AS data',[workshop])).rows[0].data;assert.equal(projection.waitlist_count,2);assert.equal(projection.is_registration_available,true);
   await denied(runtime.query('SELECT * FROM wms.active_queue_rank($1)',[workshop]));
  });
  await check(`${mode} column counter ACL and helper deny matrix`,async()=>{
   await admin.query('SET ROLE wms_mutation_owner');try{
    await denied(admin.query('UPDATE public.workshops SET confirmed_count=1'));
    await denied(admin.query("UPDATE public.users SET role='organizer'"));
   }finally{await admin.query('RESET ROLE')}
   for(const role of ['anon','authenticated']){await admin.query(`SET ROLE ${role}`);try{await denied(admin.query('SELECT wms.backfill_profiles(false)'));await denied(admin.query('SELECT * FROM public.users'))}finally{await admin.query('RESET ROLE')}}
  });
  await check(`${mode} local deployment owner transfer remains executable after temporary rights revoked`,async()=>{
   await admin.query("DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='wms_local_deployer') THEN CREATE ROLE wms_local_deployer LOGIN NOINHERIT; END IF; END $$");
   await admin.query('GRANT wms_read_owner TO wms_local_deployer; GRANT USAGE,CREATE ON SCHEMA wms TO wms_local_deployer; GRANT CREATE ON SCHEMA wms TO wms_read_owner');
   const deploymentUrl=new URL(url);deploymentUrl.username='wms_local_deployer';const deployment=new pg.Client({connectionString:deploymentUrl.href});await deployment.connect();
   try{await deployment.query("CREATE FUNCTION wms.transfer_probe() RETURNS int LANGUAGE sql SECURITY DEFINER SET search_path='' AS 'SELECT 1'; ALTER FUNCTION wms.transfer_probe() OWNER TO wms_read_owner")}
   finally{await deployment.end();await admin.query('REVOKE wms_read_owner FROM wms_local_deployer; REVOKE CREATE ON SCHEMA wms FROM wms_local_deployer,wms_read_owner')}
   await admin.query('REVOKE ALL ON FUNCTION wms.transfer_probe() FROM PUBLIC; GRANT EXECUTE ON FUNCTION wms.transfer_probe() TO wms_app_runtime');
   assert.equal((await runtime.query('SELECT wms.transfer_probe() AS n')).rows[0].n,1);await admin.query('DROP FUNCTION wms.transfer_probe()');
  });
  const issueFile=new URL('../../database/drafts/issue3/040_routines.sql',import.meta.url);
  if(process.argv.includes('--issue3')){
   await check(`${mode} Issue #3 draft routines apply`,async()=>admin.query(await readFile(issueFile,'utf8')));
   const {issue3Suite}=await import('./local-issue3-cases.mjs');await issue3Suite({admin,runtime,url,uuid,check,denied,mode});
  }
  await check(`${mode} real server statement_timeout before client deadline; recoverable 57014`,async()=>{
   // Local maintenance session only; not a proposed remote role/session change.
   await admin.query("ALTER ROLE wms_app_runtime IN DATABASE "+mode+" SET statement_timeout='100ms'");
   await runtime.close();runtime=createDatabase(runtimeUrl.href,2000);
   const pid=(await runtime.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
   await denied(runtime.query('SELECT pg_sleep(1)'),'57014');
   assert.equal((await runtime.query('SELECT pg_backend_pid() AS pid')).rows[0].pid,pid);
   assert.equal((await runtime.query('SHOW statement_timeout')).rows[0].statement_timeout,'100ms');
  });
  await check(`${mode} actual local CancelRequest interrupts own statement and connection recovers`,async()=>{
   await admin.query("ALTER ROLE wms_app_runtime IN DATABASE "+mode+" SET statement_timeout='0'");
   const target=new pg.Client({connectionString:runtimeUrl.href});await target.connect();const canceler=new pg.Client({connectionString:runtimeUrl.href});
   let fallback=false;let timer;
   try{
    const pid=(await target.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    const query=new pg.Query('SELECT pg_sleep(5)');
    const outcome=new Promise((resolve,reject)=>{query.once('error',reject);query.once('end',resolve)});target.query(query);
    // Install rejection observer immediately, then independently observe own local activity.
    const expected=denied(outcome,'57014');
    for(let i=0;i<100;i++){const active=(await admin.query("SELECT EXISTS(SELECT FROM pg_stat_activity WHERE pid=$1 AND state='active' AND query LIKE 'SELECT pg_sleep%') AS active",[pid])).rows[0].active;if(active)break;await new Promise(r=>setTimeout(r,10))}
    timer=setTimeout(()=>{fallback=true;void admin.query('SELECT pg_cancel_backend($1)',[pid])},2000);
    canceler.cancel(target,query);await expected;clearTimeout(timer);assert.equal(fallback,false,'CancelRequest must work without observer fallback');
    assert.equal((await target.query('SELECT 1 AS n')).rows[0].n,1);
   }finally{clearTimeout(timer);await target.end()}
  });
  return (await admin.query("SELECT table_name,column_name,data_type,is_nullable,column_default FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name,ordinal_position")).rows;
 }finally{await runtime?.close();await admin.end()}
}
try{
 await docker('info','--format','{{.OSType}}');
 await docker('run','--detach','--rm','--name',name,'--label','wms.disposable=true','--memory','512m','--cpus','2','--pids-limit','128','--tmpfs','/var/lib/postgresql/data','--publish','127.0.0.1::5432','--env','POSTGRES_HOST_AUTH_METHOD=trust',image);created=true;
 const port=(await docker('port',name,'5432/tcp')).stdout.trim();assert.match(port,/^127\.0\.0\.1:\d+$/);
 const base=`postgresql://postgres@${port}/postgres`;let admin;
 for(let i=0;i<100;i++){try{admin=new pg.Client({connectionString:base});await admin.connect();break}catch{await admin?.end().catch(()=>{});admin=undefined;await new Promise(r=>setTimeout(r,100))}}
 assert.ok(admin,'local PostgreSQL startup');startupAdmin=admin;
 const version=(await admin.query('SHOW server_version')).rows[0].server_version;
 await admin.query('CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN');
 await admin.query('CREATE DATABASE clean');await admin.query('CREATE DATABASE upgrade');await admin.end();startupAdmin=undefined;
 const cleanUrl=new URL(base);cleanUrl.pathname='/clean';const upgradeUrl=new URL(base);upgradeUrl.pathname='/upgrade';
 const clean=await suite(cleanUrl.href,'clean');const upgrade=await suite(upgradeUrl.href,'upgrade');
 await check('existing elevated owner drift is rejected before schema/grants',async()=>{
  const operator=new pg.Client({connectionString:base});await operator.connect();try{
   await operator.query('ALTER ROLE wms_read_owner LOGIN');
   await assert.rejects(operator.query(await sql('database/drafts/foundation/010_roles_acl.sql')),/role drift/);
  }finally{await operator.query('ALTER ROLE wms_read_owner NOLOGIN');await operator.end()}
 });
 assert.deepEqual(clean,upgrade);results.push({name:'clean/upgrade column snapshot parity',status:'PASS LOCAL'});
 console.log(JSON.stringify({status:'PASS LOCAL',image,postgres:version,checks:results,remote:'BLOCKED: no approved Supabase TEST',g2:'NOT CERTIFIED'}));
}catch(error){console.error(JSON.stringify({status:'FAIL LOCAL',test:active,code:error.code??error.name,message:error.message}));process.exitCode=1}
finally{await startupAdmin?.end().catch(()=>{});if(created)await docker('rm','--force',name).catch(()=>{})}
