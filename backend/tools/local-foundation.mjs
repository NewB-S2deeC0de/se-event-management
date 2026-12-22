// Disposable LOCAL PostgreSQL only. Never accepts a remote DB URL or remote Docker context.
import {execFile as execFileCallback} from 'node:child_process';
import {promisify} from 'node:util';
import {readFile,readdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {waitForBlocked} from './local-lock-wait.mjs';
import {createDatabase} from '../dist/config/db.js';
const require=createRequire(new URL('../package.json',import.meta.url));const pg=require('pg');
const exec=promisify(execFileCallback),root=fileURLToPath(new URL('../../',import.meta.url));
const image='postgres:17@sha256:2c8b5bd9fc09bfde001dd6a6f7cd19294a20be098d555b64c945a1de8a233a49';
const name=`wms-local-draft-${randomUUID()}`;let created=false; let startupAdmin;
const docker=(...args)=>exec('docker',['--host','unix:///var/run/docker.sock',...args],{maxBuffer:2*1024*1024});
const results=[];let managedCandidate;let managedCreatorMembership;let active='container startup';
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
   const regs=(await admin.query("INSERT INTO public.registrations(user_id,workshop_id,status) VALUES($1,$3,'waiting'),($2,$3,'waiting') RETURNING id::text,user_id",[uuid.student,uuid.other,workshop])).rows;
   const first=regs.find(r=>r.user_id===uuid.other).id,last=regs.find(r=>r.user_id===uuid.student).id;
   assert.ok(BigInt(first)>BigInt(last));
   await admin.query('DELETE FROM public.waiting_list WHERE workshop_id=$1',[workshop]);
   await admin.query('INSERT INTO public.waiting_list(registration_id,workshop_id) VALUES($1,$3),($2,$3)',[first,last,workshop]);
   await admin.query("UPDATE public.waiting_list SET joined_at='2026-01-01T00:00:00Z' WHERE workshop_id=$1",[workshop]);
   const rows=(await admin.query('SELECT * FROM wms.active_queue_rank($1)',[workshop])).rows;assert.deepEqual(rows,[{registration_id:first,queue_position:'1'},{registration_id:last,queue_position:'2'}]);
   const projection=(await admin.query('SELECT wms.project_workshop($1,clock_timestamp()) AS data',[workshop])).rows[0].data;assert.equal(projection.waitlist_count,2);assert.equal(projection.is_registration_available,true);
   await denied(runtime.query('SELECT * FROM wms.active_queue_rank($1)',[workshop]));
   await admin.query("UPDATE public.registrations SET status='cancelled',cancelled_at=now(),cancellation_reason='student_cancelled' WHERE id=$1",[first]);
   assert.deepEqual((await admin.query('SELECT * FROM wms.active_queue_rank($1)',[workshop])).rows,[{registration_id:last,queue_position:'1'}]);
   // Adversarial stale queue row: inactive registration must still be excluded.
   await admin.query('INSERT INTO public.waiting_list(registration_id,workshop_id) VALUES($1,$2)',[first,workshop]);
   assert.deepEqual((await admin.query('SELECT * FROM wms.active_queue_rank($1)',[workshop])).rows,[{registration_id:last,queue_position:'1'}]);
   assert.deepEqual((await admin.query('SELECT * FROM wms.active_queue_rank($1)',[-1])).rows,[]);
   await admin.query('DELETE FROM public.waiting_list WHERE registration_id=$1',[first]);
  });
  await check(`${mode} column counter ACL and helper deny matrix`,async()=>{
   await admin.query('SET ROLE wms_mutation_owner');try{
    await denied(admin.query('UPDATE public.workshops SET confirmed_count=1'));
    await denied(admin.query("UPDATE public.users SET role='organizer'"));
   }finally{await admin.query('RESET ROLE')}
   const insert="INSERT INTO public.workshops(organizer_id,title,description,location,category,capacity,status,registration_enabled,registration_opens_at,registration_closes_at,starts_at,ends_at";
   const values=" VALUES($1,'Counter ACL','D','L','C',2,'published',true,now(),now()+interval '1 day',now()+interval '2 day',now()+interval '3 day'";
   const count=async()=>(await admin.query('SELECT count(*)::int AS n FROM public.workshops')).rows[0].n;
   const before=await count();await admin.query('SET ROLE wms_mutation_owner');
   try{
    for(const n of [0,1])await denied(admin.query(insert+',confirmed_count)'+values+','+n+')',[uuid.organizer]));
    const row=(await admin.query(insert+')'+values+') RETURNING id::text,confirmed_count',[uuid.organizer])).rows[0];assert.equal(row.confirmed_count,0);
   }finally{await admin.query('RESET ROLE')}
   assert.equal(await count(),before+1);
   for(const role of ['anon','authenticated']){await admin.query(`SET ROLE ${role}`);try{await denied(admin.query('SELECT wms.backfill_profiles(false)'));await denied(admin.query('SELECT * FROM public.users'))}finally{await admin.query('RESET ROLE')}}
  });
  await check(`${mode} T26-01 candidate private projection excludes draft, absent NULL and keeps cancelled`,async()=>{
   const id=(await admin.query('SELECT id::text FROM public.workshops ORDER BY id LIMIT 1')).rows[0].id;
   assert.equal((await admin.query('SELECT wms.project_workshop(-1,now()) AS data')).rows[0].data,null);
   await admin.query("UPDATE public.workshops SET status='draft' WHERE id=$1",[id]);assert.equal((await admin.query('SELECT wms.project_workshop($1,now()) AS data',[id])).rows[0].data,null);
   await admin.query("UPDATE public.workshops SET status='cancelled' WHERE id=$1",[id]);assert.equal((await admin.query('SELECT wms.project_workshop($1,now()) AS data',[id])).rows[0].data.event_status,'cancelled');
   await admin.query("UPDATE public.workshops SET status='published' WHERE id=$1",[id]);assert.equal((await admin.query('SELECT wms.project_workshop($1,now()) AS data',[id])).rows[0].data.event_status,'active');
  });
  await check(`${mode} T26-04 profile SHARE blocks actual profile update until release`,async()=>{
   const blocker=(await admin.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
   const writer=new pg.Client({connectionString:url});await writer.connect();let pending;
   try{
    const pid=(await writer.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    await admin.query('BEGIN');await admin.query('SET LOCAL ROLE wms_mutation_owner');await admin.query("SELECT wms.lock_actor($1,'organizer')",[uuid.organizer]);await admin.query('RESET ROLE');
    pending=writer.query("UPDATE public.users SET full_name='Profile lock fixture' WHERE id=$1",[uuid.organizer]);pending.catch(()=>{});
    await waitForBlocked(admin,pid,blocker);await admin.query('ROLLBACK');await pending;
    assert.equal((await admin.query('SELECT full_name FROM public.users WHERE id=$1',[uuid.organizer])).rows[0].full_name,'Profile lock fixture');
   }finally{await admin.query('ROLLBACK');await pending?.catch(()=>{});await writer.end()}
  });
  await check(`${mode} D26-02 managed Auth trigger creation requires TRIGGER and EXECUTE`,async()=>{
   await admin.query("DO $$ BEGIN IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='wms_trigger_installer') THEN CREATE ROLE wms_trigger_installer NOLOGIN NOINHERIT; CREATE ROLE wms_auth_dispatcher NOLOGIN NOINHERIT; END IF; END $$");
   await admin.query('GRANT USAGE ON SCHEMA auth,wms TO wms_trigger_installer; GRANT TRIGGER ON auth.users TO wms_trigger_installer');
   await admin.query('SET ROLE wms_trigger_installer');try{await denied(admin.query('CREATE TRIGGER managed_probe AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION wms.on_auth_user_created()'))}finally{await admin.query('RESET ROLE')}
   await admin.query('GRANT EXECUTE ON FUNCTION wms.on_auth_user_created() TO wms_trigger_installer');
   await admin.query('SET ROLE wms_trigger_installer');try{await admin.query('CREATE TRIGGER managed_probe AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION wms.on_auth_user_created()')}finally{await admin.query('RESET ROLE')}
   await admin.query('DROP TRIGGER managed_probe ON auth.users; REVOKE EXECUTE ON FUNCTION wms.on_auth_user_created() FROM wms_trigger_installer; REVOKE TRIGGER ON auth.users FROM wms_trigger_installer');
   await admin.query('GRANT USAGE ON SCHEMA auth TO wms_auth_dispatcher; GRANT INSERT(id,raw_user_meta_data) ON auth.users TO wms_auth_dispatcher');
   const id='66666666-6666-4666-8666-666666666666';await admin.query('SET ROLE wms_auth_dispatcher');
   try{await admin.query('INSERT INTO auth.users(id,raw_user_meta_data) VALUES($1,$2)',[id,{display_name:'Managed trigger',role:'organizer'}])}finally{await admin.query('RESET ROLE')}
   assert.equal((await admin.query('SELECT role FROM public.users WHERE id=$1',[id])).rows[0].role,'student');
   await admin.query('REVOKE INSERT(id,raw_user_meta_data) ON auth.users FROM wms_auth_dispatcher');
  });
  await check(`${mode} actual creator global default leak, atomic revoke and owner transfer ACL`,async()=>{
   await admin.query("DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='wms_local_deployer') THEN CREATE ROLE wms_local_deployer LOGIN NOINHERIT; END IF; END $$");
   // Demonstrate the original bug using the actual maintenance creator: schema REVOKE
   // cannot remove global PUBLIC default. Roll back the deliberately unsafe probe.
   await admin.query('BEGIN');
   try{
    await admin.query("ALTER DEFAULT PRIVILEGES IN SCHEMA wms REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC; CREATE FUNCTION wms.default_leak() RETURNS int LANGUAGE sql AS 'SELECT 1'");
    assert.equal((await admin.query("SELECT has_function_privilege('wms_app_runtime','wms.default_leak()','EXECUTE') AS leak")).rows[0].leak,true);
   }finally{await admin.query('ROLLBACK')}
   for(const creator of ['postgres','wms_local_deployer','wms_read_owner','wms_mutation_owner','wms_provision_owner']){
    await admin.query(`GRANT USAGE,CREATE ON SCHEMA wms TO ${creator}`);
    if(creator==='wms_local_deployer')await admin.query('GRANT wms_read_owner TO wms_local_deployer; GRANT CREATE ON SCHEMA wms TO wms_read_owner');
    const deploymentUrl=new URL(url);deploymentUrl.username=creator;
    // NOLOGIN approved function owners can only create via explicit SET ROLE maintenance.
    const deployment=new pg.Client({connectionString:creator.endsWith('_owner')?url:deploymentUrl.href});await deployment.connect();
    try{
     await deployment.query('BEGIN');if(creator.endsWith('_owner'))await deployment.query(`SET LOCAL ROLE ${creator}`);
     await deployment.query("CREATE FUNCTION wms.transfer_probe() RETURNS int LANGUAGE sql SECURITY DEFINER SET search_path='' AS 'SELECT 1'; REVOKE ALL ON FUNCTION wms.transfer_probe() FROM PUBLIC,anon,authenticated,wms_app_runtime");
     if(creator==='wms_local_deployer')await deployment.query('ALTER FUNCTION wms.transfer_probe() OWNER TO wms_read_owner');
     await deployment.query('COMMIT');
    }finally{await deployment.end()}
    for(const role of ['wms_app_runtime','anon','authenticated']){
     assert.equal((await admin.query("SELECT has_function_privilege($1,'wms.transfer_probe()','EXECUTE') AS ok",[role])).rows[0].ok,false);
     await admin.query(`SET ROLE ${role}`);try{await denied(admin.query('SELECT wms.transfer_probe()'))}finally{await admin.query('RESET ROLE')}
    }
    await admin.query('GRANT EXECUTE ON FUNCTION wms.transfer_probe() TO wms_app_runtime');
    if(creator==='wms_local_deployer')await admin.query('REVOKE wms_read_owner FROM wms_local_deployer');
    await admin.query(`REVOKE CREATE ON SCHEMA wms FROM ${creator==='postgres'?'wms_local_deployer':creator}`);
    assert.equal((await runtime.query('SELECT wms.transfer_probe() AS n')).rows[0].n,1);
    await admin.query('DROP FUNCTION wms.transfer_probe()');
   }
   await admin.query('REVOKE CREATE ON SCHEMA wms FROM wms_read_owner,wms_mutation_owner,wms_provision_owner');
  });
  await check(`${mode} JS whitespace/code-point eligibility/provision/backfill parity`,async()=>{
   const {validEligibility}=await import('../dist/modules/workshop-management/schemas.js');
   const whitespace='\t\n\v\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff';
   for(const char of [...whitespace,'\u0085','\u200b','😀']){
    assert.equal((await admin.query('SELECT wms.trim_input($1) AS v',[char+'X'+char])).rows[0].v,(char+'X'+char).trim());
    const raw='FACULTY='+char,accepted=validEligibility(raw.trim());
    if(accepted)await admin.query('SELECT wms.parse_eligibility($1)',[raw]);else await denied(admin.query('SELECT wms.parse_eligibility($1)',[raw]),'W1015');
    const name=char+'Tên'+char;
    assert.equal((await admin.query('SELECT wms.profile_display_name($1) AS v',[{display_name:name}])).rows[0].v,name.trim());
   }
   for(const raw of [null,'',' ALL ','FACULTY=\t','FACULTY=\nX\u00a0','FACULTY=X;FACULTY=Y',' FACULTY=X','FACULTY=X; STUDENT_PREFIX=A','STUDENT_PREFIX=Ab','STUDENT_PREFIX='+'😀'.repeat(500)]){
    const trimmed=raw?.trim()??'',ok=[...trimmed].length<=1000&&validEligibility(trimmed);
    if(ok)await admin.query('SELECT wms.parse_eligibility($1)',[raw]);else await denied(admin.query('SELECT wms.parse_eligibility($1)',[raw]),'W1015');
   }
   for(const count of [100,101])assert.equal((await admin.query('SELECT wms.profile_display_name($1) AS v',[{display_name:'\t'+'😀'.repeat(count)+'\u00a0'}])).rows[0].v,count===100?'😀'.repeat(100):'Sinh viên');
   const id='44444444-4444-4444-8444-444444444444';
   await admin.query('INSERT INTO auth.users(id,raw_user_meta_data) VALUES($1,$2)',[id,{display_name:'\t\u00a0'}]);
   assert.equal((await admin.query('SELECT full_name FROM public.users WHERE id=$1',[id])).rows[0].full_name,'Sinh viên');
   await admin.query('ALTER TABLE auth.users DISABLE TRIGGER on_auth_user_created');
   try{await admin.query('INSERT INTO auth.users(id,raw_user_meta_data) VALUES($1,$2)',['55555555-5555-4555-8555-555555555555',{display_name:'\nBackfill\ufeff'}])}finally{await admin.query('ALTER TABLE auth.users ENABLE TRIGGER on_auth_user_created')}
   await admin.query('SELECT wms.backfill_profiles(false)');
   assert.equal((await admin.query("SELECT full_name FROM public.users WHERE id='55555555-5555-4555-8555-555555555555'")).rows[0].full_name,'Backfill');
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
 if(process.argv.includes('--managed-candidate'))await (await import('./hosted-event-local.mjs')).runHostedEventLocal(admin,check);
 if(process.argv.includes('--managed-candidate'))await (await import('./local-helper-binding.mjs')).localHelperBinding(admin,check);
 await admin.query('CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN');
 await check('D26-01 actual local non-super CREATEROLE automatic membership conflicts with strict draft inventory',async()=>{
  await admin.query('CREATE ROLE wms_managed_creator LOGIN CREATEROLE NOINHERIT');
  const managedUrl=new URL(base);managedUrl.username='wms_managed_creator';const managed=new pg.Client({connectionString:managedUrl.href});await managed.connect();
  try{
   await managed.query('CREATE ROLE wms_read_owner NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS');
   const grants=(await admin.query("SELECT grantor::regrole::text AS grantor,admin_option,inherit_option,set_option FROM pg_auth_members WHERE roleid=(SELECT oid FROM pg_roles WHERE rolname='wms_read_owner') AND member=(SELECT oid FROM pg_roles WHERE rolname='wms_managed_creator')")).rows;
   assert.equal(grants.length,1);assert.equal(grants[0].admin_option,true);managedCreatorMembership=grants[0];
   assert.equal(typeof managedCreatorMembership.grantor,'string');assert.equal(typeof managedCreatorMembership.inherit_option,'boolean');assert.equal(typeof managedCreatorMembership.set_option,'boolean');
   await assert.rejects(admin.query(await sql('database/drafts/foundation/010_roles_acl.sql')),/role drift/);await admin.query('ROLLBACK');
   assert.equal((await admin.query("SELECT to_regnamespace('wms') AS ns")).rows[0].ns,null);
  }finally{await managed.end();await admin.query('DROP ROLE wms_read_owner; DROP ROLE wms_managed_creator')}
 });
 await admin.query('CREATE DATABASE clean');await admin.query('CREATE DATABASE upgrade');await admin.end();startupAdmin=undefined;
 const cleanUrl=new URL(base);cleanUrl.pathname='/clean';const upgradeUrl=new URL(base);upgradeUrl.pathname='/upgrade';
 const clean=await suite(cleanUrl.href,'clean');const upgrade=await suite(upgradeUrl.href,'upgrade');
 await check('adversarial preexisting role attributes, memberships, ownership and effective ACL fail closed',async()=>{
  const operator=new pg.Client({connectionString:base});await operator.connect();
  try{
   await operator.query('CREATE TABLE public.drift_probe(id int,confirmed_count int); CREATE ROLE drift_bridge NOLOGIN');
   const cases=[
    ['ALTER ROLE wms_read_owner LOGIN','ALTER ROLE wms_read_owner NOLOGIN'],
    ['ALTER ROLE wms_read_owner INHERIT','ALTER ROLE wms_read_owner NOINHERIT'],
    ['ALTER ROLE wms_read_owner IN DATABASE postgres SET statement_timeout=0','ALTER ROLE wms_read_owner IN DATABASE postgres RESET ALL'],
    ['ALTER ROLE wms_read_owner REPLICATION','ALTER ROLE wms_read_owner NOREPLICATION'],
    ['ALTER ROLE wms_app_runtime CONNECTION LIMIT 1','ALTER ROLE wms_app_runtime CONNECTION LIMIT -1'],
    ["ALTER ROLE wms_read_owner SET search_path=public",'ALTER ROLE wms_read_owner RESET ALL'],
    ['GRANT wms_mutation_owner TO authenticated WITH INHERIT FALSE, SET TRUE','REVOKE wms_mutation_owner FROM authenticated'],
    ['GRANT wms_read_owner TO drift_bridge; GRANT drift_bridge TO anon','REVOKE drift_bridge FROM anon; REVOKE wms_read_owner FROM drift_bridge'],
    ['GRANT drift_bridge TO wms_app_runtime','REVOKE drift_bridge FROM wms_app_runtime'],
    ['GRANT UPDATE(confirmed_count) ON public.drift_probe TO wms_mutation_owner','REVOKE UPDATE(confirmed_count) ON public.drift_probe FROM wms_mutation_owner'],
    ['GRANT ALL ON public.drift_probe TO wms_read_owner','REVOKE ALL ON public.drift_probe FROM wms_read_owner'],
    ['GRANT SELECT(id) ON public.drift_probe TO PUBLIC','REVOKE SELECT(id) ON public.drift_probe FROM PUBLIC'],
    ['ALTER TABLE public.drift_probe OWNER TO wms_read_owner','ALTER TABLE public.drift_probe OWNER TO postgres'],
    ["CREATE FUNCTION public.drift_fn() RETURNS int LANGUAGE sql SECURITY DEFINER AS 'SELECT 1'",'DROP FUNCTION public.drift_fn()'],
    ["CREATE FUNCTION public.drift_fn() RETURNS int LANGUAGE sql AS 'SELECT 1'; REVOKE ALL ON FUNCTION public.drift_fn() FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.drift_fn() TO wms_read_owner",'DROP FUNCTION public.drift_fn()'],
   ];
   for(const [inject,undo] of cases){
    await operator.query(inject);
    try{await assert.rejects(operator.query(await sql('database/drafts/foundation/010_roles_acl.sql')),/role drift/)}
    finally{await operator.query('ROLLBACK');await operator.query(undo)}
    assert.equal((await operator.query("SELECT to_regnamespace('wms') AS ns")).rows[0].ns,null);
   }
  }finally{await operator.end()}
 });
 await check('unexpected creator global default grant rejects helper transaction before publication',async()=>{
  const operator=new pg.Client({connectionString:base});await operator.connect();
  try{await operator.query('CREATE DATABASE creator_acl_drift')}finally{await operator.end()}
  const candidateUrl=new URL(base);candidateUrl.pathname='/creator_acl_drift';
  const candidate=new pg.Client({connectionString:candidateUrl.href});await candidate.connect();
  try{
   // Local disposable actual creator only: model inherited Supabase creator defaults.
   // Original schema-local REVOKE + named REVOKE would preserve this unexpected ACL.
   await candidate.query('ALTER DEFAULT PRIVILEGES GRANT EXECUTE ON FUNCTIONS TO drift_bridge');
   await assert.rejects(baseline(candidate,'clean'),/Unexpected effective private routine ACL/);
   await candidate.query('ROLLBACK');
   assert.equal((await candidate.query("SELECT to_regprocedure('wms.trim_input(text)') AS routine")).rows[0].routine,null);
  }finally{await candidate.end()}
 });
 if(process.argv.includes('--managed-candidate')){const {managedDeploymentCandidate}=await import('./managed-deployment-candidate.mjs');const issue3Extension=process.argv.includes('--issue3')?(await import('./local-issue3-cases.mjs')).managedIssue3Extension:undefined;managedCandidate=await managedDeploymentCandidate({base,pg,sql,issue3Extension})}
 if(process.argv.includes('--inventory-candidate'))await (await import('./local-issue3-cases.mjs')).inventoryFixture({base,pg,sql,check})
 assert.deepEqual(clean,upgrade);results.push({name:'clean/upgrade column snapshot parity',status:'PASS LOCAL'});
 if(managedCandidate?.status==='BLOCKED CANDIDATE')process.exitCode=2;
 console.log(JSON.stringify({status:managedCandidate?.status==='BLOCKED CANDIDATE'?'BLOCKED CANDIDATE':'PASS LOCAL',foundationChecks:'PASS LOCAL',image,postgres:version,managedCreatorMembership,managedCandidate,checks:results,remote:'BLOCKED: no approved Supabase TEST',g2:'NOT CERTIFIED'}));
}catch(error){console.error(JSON.stringify({status:'FAIL LOCAL',test:active,code:error.code??error.name,message:error.message}));process.exitCode=1}
finally{await startupAdmin?.end().catch(()=>{});if(created)await docker('rm','--force',name).catch(()=>{})}
