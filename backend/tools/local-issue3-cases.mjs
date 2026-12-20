import assert from 'node:assert/strict';
import {waitForBlocked} from './local-lock-wait.mjs';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {createIssue3App} from '../dist/application.js';
import {createProfileRepository} from '../dist/modules/auth/repository.js';
import {createDatabase} from '../dist/config/db.js';
import {createWorkshopRepository} from '../dist/modules/workshop-management/repository.js';
export async function issue3Suite({admin,runtime,url,uuid,check,denied,mode}){
 const input={title:'Local SQL fixture',description:'Description',location:'Room',category:'Free text',capacity:2,start_at:'2099-01-02T00:00:00Z',end_at:'2099-01-02T01:00:00Z',registration_deadline:'2099-01-01T00:00:00Z'};
 const create=(actor=uuid.organizer,value=input)=>runtime.query('SELECT wms.create_workshop($1,$2::jsonb) AS data',[actor,JSON.stringify(value)]);
 const banner=(actor,id,path)=>runtime.query('SELECT wms.set_workshop_banner($1,$2,$3) AS data',[actor,id,path]);
 let workshop;
 await check(`${mode} frozen profile NULL/own projection, role and strict create validation`,async()=>{
  assert.equal((await runtime.query('SELECT wms.get_my_profile($1) AS data',['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'])).rows[0].data,null);
  assert.deepEqual(Object.keys((await runtime.query('SELECT wms.get_my_profile($1) AS data',[uuid.student])).rows[0].data).sort(),['id','display_name','role'].sort());
  await denied(create(uuid.student),'W1013');
  const before=(await admin.query('SELECT count(*)::int AS n FROM public.workshops')).rows[0].n;
  for(const bad of [{...input,organizer_id:uuid.other},{...input,role:'organizer'},{...input,capacity:0},{...input,capacity:1.5},{...input,title:''},{...input,eligibility_notes:'ALL;FACULTY=X'},{...input,start_at:'2020-01-01T00:00:00Z'},{...input,registration_deadline:'2099-01-03T00:00:00Z'}])await denied(create(uuid.organizer,bad),'W1015');
  assert.equal((await admin.query('SELECT count(*)::int AS n FROM public.workshops')).rows[0].n,before);
  workshop=(await create()).rows[0].data;assert.equal(workshop.organizer_id,uuid.organizer);assert.equal(workshop.confirmed_count,0);assert.equal(workshop.remaining_slots,2);assert.equal(workshop.waitlist_count,0);assert.equal(workshop.banner_path,null);assert.equal(workshop.is_registration_available,true);assert.equal(workshop.registration_status,'open');assert.equal(workshop.event_status,'active');
 });
 await check(`${mode} create SQL/TS Unicode whitespace, code-point and timestamp boundaries`,async()=>{
  const {createWorkshopSchema}=await import('../dist/modules/workshop-management/schemas.js');
  const whitespace=['\t','\n','\u00a0','\ufeff','\u2003'];
  for(const ws of whitespace){
   const raw={...input,title:ws+'Tên 😀'+ws,description:ws+'Mô tả'+ws,location:ws+'Room'+ws,category:ws+'Topic'+ws,speaker:ws+'Speaker'+ws,eligibility_notes:ws+'FACULTY='+ws+'Công Nghệ'+ws};
   const parsed=createWorkshopSchema.parse(raw),row=(await create(uuid.organizer,raw)).rows[0].data;
   for(const key of ['title','description','location','category','speaker','eligibility_notes'])assert.equal(row[key],parsed[key]);
   for(const key of ['title','description','location','category','speaker']){
    const bad={...input,[key]:ws};assert.equal(createWorkshopSchema.safeParse(bad).success,false);await denied(create(uuid.organizer,bad),'W1015');
   }
  }
  for(const [key,max] of [['title',200],['description',10000],['location',200],['category',100],['speaker',200]])for(const n of [max,max+1]){
   const value={...input,[key]:'😀'.repeat(n)},valid=createWorkshopSchema.safeParse(value).success;assert.equal(valid,n===max);
   if(valid)assert.equal((await create(uuid.organizer,value)).rows[0].data[key],value[key]);else await denied(create(uuid.organizer,value),'W1015');
  }
  // DEC-04 lossless microsecond input; finer fractions are rejected before cast.
  const precise={...input,start_at:'2099-01-02T00:00:00.123456Z',end_at:'2099-01-02T00:00:00.123457Z'};
  assert.equal(createWorkshopSchema.safeParse(precise).success,true);
  const row=(await create(uuid.organizer,precise)).rows[0].data;assert.equal(row.start_at,precise.start_at);assert.equal(row.end_at,precise.end_at);
  const locale=(await admin.query("SELECT datcollate,datctype FROM pg_database WHERE datname=current_database()")).rows[0];assert.ok(locale.datcollate&&locale.datctype);
 });
 await check(`${mode} DEC-04 required timestamp parity matrix`,async()=>{
  const {createWorkshopSchema}=await import('../dist/modules/workshop-management/schemas.js');
  const cases=[
   ['Z','2099-01-02T00:00:00Z','2099-01-02T01:00:00Z',true,true],
   ['plus-zero','2099-01-02T00:00:00+00:00','2099-01-02T01:00:00+00:00',false,false],
   ['minus-zero','2099-01-02T00:00:00-00:00','2099-01-02T01:00:00-00:00',false,false],
   ['minute','2099-01-02T00:00Z','2099-01-02T01:00Z',false,false],
   ...[1,3,6,7].map(n=>['fraction-'+n,'2099-01-02T00:00:00.'+'1'.repeat(n)+'Z','2099-01-02T01:00:00.'+'1'.repeat(n)+'Z',n<=6,n<=6]),
   ['submicrosecond-collapse','2099-01-02T00:00:00.1234561Z','2099-01-02T00:00:00.1234562Z',false,false],
   ['invalid-calendar','2099-02-30T00:00:00Z','2099-03-01T01:00:00Z',false,false],
   ...['2100-02-29T00:00:00Z','2099-01-02T24:00:00Z','2099-01-02T00:00:60Z','2099-01-02T00:00:00z','2099-01-02T00:00:00Z\n',' 2099-01-02T00:00:00Z','0000-01-02T00:00:00Z','10000-01-02T00:00:00Z',null,42].map(x=>['invalid-'+String(x),x,input.end_at,false,false]),
   ['leap','2400-02-29T00:00:00Z','2400-03-01T00:00:00Z',true,true],
   ['max-year','9999-01-02T00:00:00Z','9999-12-31T23:59:59.999999Z',true,true],
   ['equal-trailing-zeros','2099-01-02T00:00:00.1Z','2099-01-02T00:00:00.100000Z',false,false],
  ];
  for(const [label,start_at,end_at,ts,sql] of cases){const value={...input,start_at,end_at};assert.equal(createWorkshopSchema.safeParse(value).success,ts,label);if(sql)await create(uuid.organizer,value);else {const before=(await admin.query('SELECT count(*)::int AS n FROM public.workshops')).rows[0].n;await denied(create(uuid.organizer,value),'W1015');assert.equal((await admin.query('SELECT count(*)::int AS n FROM public.workshops')).rows[0].n,before,label)}}
  assert.equal((await admin.query("SELECT to_char('0001-01-01T00:00:00Z'::timestamptz AT TIME ZONE 'UTC','YYYY-MM-DD') AS day")).rows[0].day,'0001-01-01');
  const equal={...input,registration_deadline:input.start_at};assert.equal(createWorkshopSchema.safeParse(equal).success,true);await create(uuid.organizer,equal);
 });
 await check(`${mode} guard role/resource/owner precedence and atomic banner lifecycle recheck`,async()=>{
  await denied(runtime.query('SELECT wms.assert_workshop_owner($1,$2)',[uuid.student,'9999999']),'W1013');
  await denied(runtime.query('SELECT wms.assert_workshop_owner($1,$2)',[uuid.organizer,'9999999']),'W1014');
  await admin.query("UPDATE public.users SET role='organizer' WHERE id=$1",[uuid.other]);
  await denied(runtime.query('SELECT wms.assert_workshop_owner($1,$2)',[uuid.other,workshop.id]),'W1013');
  await denied(banner(uuid.organizer,workshop.id,'https://unsafe'),'W1015');
  const path=`workshops/${workshop.id}/11111111-1111-4111-8111-111111111111.png`;
  assert.equal((await banner(uuid.organizer,workshop.id,path)).rows[0].data.banner_path,path);
  const before=(await admin.query('SELECT banner_path,updated_at::text FROM public.workshops WHERE id=$1',[workshop.id])).rows[0];
  await denied(banner(uuid.other,workshop.id,`workshops/${workshop.id}/22222222-2222-4222-8222-222222222222.webp`),'W1013');
  assert.deepEqual((await admin.query('SELECT banner_path,updated_at::text FROM public.workshops WHERE id=$1',[workshop.id])).rows[0],before);
  await admin.query("UPDATE public.workshops SET status='draft' WHERE id=$1",[workshop.id]);await denied(banner(uuid.organizer,workshop.id,path),'W1014');
  await admin.query("UPDATE public.workshops SET status='cancelled' WHERE id=$1",[workshop.id]);await denied(banner(uuid.organizer,workshop.id,path),'W1003');
  await admin.query("UPDATE public.workshops SET status='published',registration_opens_at=now()-interval '3 day',registration_closes_at=now()-interval '2 day',starts_at=now()-interval '1 day',ends_at=now()+interval '1 day' WHERE id=$1",[workshop.id]);await denied(banner(uuid.organizer,workshop.id,path),'W1002');
 });
 await check(`${mode} role/lifecycle races recheck after workshop lock and DB decision clock`,async()=>{
  const row=(await create()).rows[0].data;
  await admin.query('BEGIN');await admin.query('SELECT id FROM public.workshops WHERE id=$1 FOR UPDATE',[row.id]);
  const path=`workshops/${row.id}/11111111-1111-4111-8111-111111111111.png`;
  const waitLock=async pid=>{let waiting=false;for(let i=0;i<100;i++){await admin.query('SELECT pg_stat_clear_snapshot()');waiting=(await admin.query("SELECT coalesce(wait_event_type='Lock',false) AS waiting FROM pg_stat_activity WHERE pid=$1",[pid])).rows[0]?.waiting;if(waiting)break;await new Promise(r=>setTimeout(r,10))}assert.equal(waiting,true,'RPC must actually be waiting on workshop lock')};
  const pid=(await runtime.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
  const pending=banner(uuid.organizer,row.id,path);const rejection=denied(pending,'W1013');
  await waitLock(pid);await admin.query("UPDATE public.users SET role='student' WHERE id=$1",[uuid.organizer]);await admin.query('COMMIT');await rejection;
  await admin.query("UPDATE public.users SET role='organizer' WHERE id=$1",[uuid.organizer]);
  await admin.query("UPDATE public.workshops SET registration_opens_at=now()-interval '1 hour',registration_closes_at=now()+interval '500 millisecond',starts_at=now()+interval '1 second',ends_at=now()+interval '1 day' WHERE id=$1",[row.id]);
  await admin.query('BEGIN');await admin.query('SELECT id FROM public.workshops WHERE id=$1 FOR UPDATE',[row.id]);
  const started=banner(uuid.organizer,row.id,path);const late=denied(started,'W1002');await waitLock(pid);await new Promise(r=>setTimeout(r,1200));await admin.query('COMMIT');await late;
  assert.equal((await admin.query('SELECT banner_path FROM public.workshops WHERE id=$1',[row.id])).rows[0].banner_path,null);
 });
 await check(`${mode} baseline FK/counter compatibility under UPDATE and NO KEY UPDATE (not shared-mode freeze)`,async()=>{
  const {createRequire}=await import('node:module');const require=createRequire(new URL('../package.json',import.meta.url));const pg=require('pg');
  for(const lock of ['UPDATE','NO KEY UPDATE']){
   const row=(await create(uuid.organizer,{...input,capacity:1})).rows[0].data;
   await admin.query('BEGIN');await admin.query('SET LOCAL ROLE wms_mutation_owner');await admin.query(`SELECT id FROM public.workshops WHERE id=$1 FOR ${lock}`,[row.id]);
   await admin.query('RESET ROLE'); // local observer regains catalog visibility; transaction keeps the lock
   const blocker=(await admin.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
   const writer=new pg.Client({connectionString:url});await writer.connect();let write;try{
    const pid=(await writer.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    write=writer.query("INSERT INTO public.registrations(user_id,workshop_id,status) VALUES($1,$2,'confirmed')",[uuid.student,row.id]);write.catch(()=>{});
    await waitForBlocked(admin,pid,blocker);await admin.query('COMMIT');await write;
    assert.equal((await admin.query('SELECT confirmed_count FROM public.workshops WHERE id=$1',[row.id])).rows[0].confirmed_count,1);
    await denied(writer.query("INSERT INTO public.registrations(user_id,workshop_id,status) VALUES($1,$2,'confirmed')",[uuid.other,row.id]),'23514');
    assert.equal((await admin.query('SELECT count(*)::int AS n FROM public.registrations WHERE workshop_id=$1',[row.id])).rows[0].n,1);
   }finally{await admin.query('ROLLBACK');await write?.catch(()=>{});await writer.end()}
  }
 });
 await check(`${mode} bigint JSONB projection above2^53 and maximum signed64 remains text`,async()=>{
  for(const id of ['9007199254740993','9223372036854775807']){
   await admin.query("INSERT INTO public.workshops(id,organizer_id,title,description,location,category,capacity,status,registration_enabled,registration_opens_at,registration_closes_at,starts_at,ends_at) OVERRIDING SYSTEM VALUE VALUES($1,$2,'Bigint fixture','D','L','C',1,'published',true,now(),now()+interval '1 day',now()+interval '2 day',now()+interval '3 day')",[id,uuid.organizer]);
   const data=(await runtime.query('SELECT wms.set_workshop_banner($1,$2,$3) AS data',[uuid.organizer,id,`workshops/${id}/11111111-1111-4111-8111-111111111111.png`])).rows[0].data;assert.equal(data.id,id);assert.equal(typeof data.id,'string');
  }
 });
 await check(`${mode} actual local HTTP+runtime RPC integration with explicit fake Auth/Storage fixtures`,async()=>{
  const objects=new Map(),notices=[];let flip=false,corruptOutput=false,createCalls=0;
  const dbPort={query:async(...args)=>{if(args[0].includes('wms.create_workshop'))createCalls++;const result=await runtime.query(...args);return corruptOutput&&args[0].includes('set_workshop_banner')?{...result,rows:[{data:{id:'broken'}}]}:result}};
  const app=createIssue3App({auth:{getUser:async token=>token==='local-organizer'?{data:{user:{id:uuid.organizer,email:'fixture@example.test'}},error:null}:{data:{user:null},error:Error('fixture-invalid')},...createProfileRepository(runtime)},workshops:createWorkshopRepository(dbPort),storage:{upload:async(path,file)=>{objects.set(path,file);if(flip){const id=path.split('/')[1];await admin.query("UPDATE public.workshops SET status='cancelled' WHERE id=$1",[id])}},remove:async path=>{objects.delete(path)},publicUrl:path=>path?`https://fixture.invalid/${path}`:null},recordCleanup:n=>notices.push(n)});
  const server=createServer(app);server.listen(0,'127.0.0.1');await once(server,'listening');const base=`http://127.0.0.1:${server.address().port}/api/v1`;
  try{
   assert.equal((await fetch(`${base}/auth/me`)).status,401);
   const me=await fetch(`${base}/auth/me`,{headers:{Authorization:'Bearer local-organizer'}});assert.equal(me.status,200);assert.equal((await me.json()).data.role,'organizer');
   const before=(await admin.query('SELECT count(*)::int AS n FROM public.workshops')).rows[0].n;
   for(const key of ['title','description','location','category','speaker','eligibility_notes'])for(const invalid of ['x\0y','x\ud800y','x\udfffy']){
    const value=key==='eligibility_notes'?'FACULTY='+invalid:invalid;
    const response=await fetch(`${base}/workshops`,{method:'POST',headers:{Authorization:'Bearer local-organizer','Content-Type':'application/json'},body:JSON.stringify({...input,[key]:value})});
    assert.equal(response.status,400,`${key} invalid Unicode`);assert.equal((await response.json()).error.code,'VALIDATION_ERROR');
   }
   for(const field of ['start_at','end_at','registration_deadline'])for(const invalid of ['2099-01-02T00:00:00.1234567Z','2099-01-02T00:00:00+00:00','2099-01-02T00:00Z','2099-01-02T00:00:00z','2099-02-30T00:00:00Z','2099-01-02T24:00:00Z','0000-01-02T00:00:00Z',null,42]){
    const response=await fetch(`${base}/workshops`,{method:'POST',headers:{Authorization:'Bearer local-organizer','Content-Type':'application/json'},body:JSON.stringify({...input,[field]:invalid})});assert.equal(response.status,400);assert.equal((await response.json()).error.code,'VALIDATION_ERROR');
   }
   assert.equal(createCalls,0);assert.equal((await admin.query('SELECT count(*)::int AS n FROM public.workshops')).rows[0].n,before);
   const emoji=await fetch(`${base}/workshops`,{method:'POST',headers:{Authorization:'Bearer local-organizer','Content-Type':'application/json'},body:JSON.stringify({...input,title:'😀 Tiếng Việt',speaker:null,start_at:'2099-01-02T00:00:00.123456Z',end_at:'2099-01-02T00:00:00.123457Z',registration_deadline:'2099-01-02T00:00:00.123456Z'})});
   assert.equal(emoji.status,201);const precise=(await emoji.json()).data;assert.equal(precise.title,'😀 Tiếng Việt');assert.equal(precise.start_at,'2099-01-02T00:00:00.123456Z');assert.equal(precise.end_at,'2099-01-02T00:00:00.123457Z');assert.equal(createCalls,1);
   const created=await fetch(`${base}/workshops`,{method:'POST',headers:{Authorization:'Bearer local-organizer','Content-Type':'application/json'},body:JSON.stringify(input)});assert.equal(created.status,201);const data=(await created.json()).data;assert.equal(data.banner_url,null);assert.ok(!('banner_path' in data));
   const {readFile}=await import('node:fs/promises');const fixture=JSON.parse(await readFile(new URL('../test/fixtures/banner-images.json',import.meta.url),'utf8'));
   const form=()=>{const body=new FormData();body.append('file',new Blob([Buffer.from(fixture.png,'base64')],{type:'image/png'}),'ok.png');return body};
   const result=await fetch(`${base}/workshops/${data.id}/banner`,{method:'POST',headers:{Authorization:'Bearer local-organizer'},body:form()});assert.equal(result.status,201);assert.deepEqual(Object.keys((await result.json()).data).sort(),['workshop_id','banner_url'].sort());assert.equal(objects.size,1);
   flip=true;const rejected=await fetch(`${base}/workshops/${data.id}/banner`,{method:'POST',headers:{Authorization:'Bearer local-organizer'},body:form()});assert.equal(rejected.status,409);assert.equal(objects.size,1);assert.deepEqual(notices,[]);
   flip=false;corruptOutput=true;await admin.query("UPDATE public.workshops SET status='published' WHERE id=$1",[data.id]);
   const uncertain=await fetch(`${base}/workshops/${data.id}/banner`,{method:'POST',headers:{Authorization:'Bearer local-organizer'},body:form()});assert.equal(uncertain.status,500);assert.equal(objects.size,2);assert.equal(notices.at(-1).reason,'commit-uncertain');
   assert.ok(objects.has((await admin.query('SELECT banner_path FROM public.workshops WHERE id=$1',[data.id])).rows[0].banner_path));
  }finally{server.closeAllConnections();await new Promise(r=>server.close(r))}
 });
}


export async function managedIssue3Extension({admin,url,pg,check}){
 const uuid={student:'11111111-1111-4111-8111-111111111111',organizer:'22222222-2222-4222-8222-222222222222',other:'33333333-3333-4333-8333-333333333333'};
 await admin.query('INSERT INTO auth.users(id) VALUES($1),($2),($3)',[uuid.student,uuid.organizer,uuid.other]);
 await admin.query("UPDATE public.users SET role='organizer' WHERE id=$1",[uuid.organizer]);
 const runtimeUrl=new URL(url);runtimeUrl.username='wms_app_runtime';const runtime=createDatabase(runtimeUrl.href,2000);
 try{
  for(const fn of ['wms.get_my_profile(uuid)','wms.assert_workshop_owner(uuid,bigint)','wms.create_workshop(uuid,jsonb)','wms.set_workshop_banner(uuid,bigint,text)']){
   const row=(await admin.query("SELECT has_function_privilege('wms_app_runtime',$1,'EXECUTE') AS runtime,has_function_privilege('anon',$1,'EXECUTE') AS anon,has_function_privilege('authenticated',$1,'EXECUTE') AS authenticated",[fn])).rows[0];assert.deepEqual(row,{runtime:true,anon:false,authenticated:false});
  }
  for(const statement of ['SELECT * FROM public.users',"SELECT wms.parse_eligibility('ALL')",'UPDATE public.workshops SET confirmed_count=0'])await assert.rejects(runtime.query(statement),e=>e.code==='42501');
  await issue3Suite({admin,runtime,url,uuid,check,denied:(work,code='42501')=>assert.rejects(work,e=>e.code===code),mode:'runtime-after-managed-cleanup'});
 }finally{await runtime.close()}
}

export async function inventoryFixture({base,pg,sql,check}){
 const {collectCatalog}=await import('./acl-inventory.mjs');
 const bootstrap=new pg.Client({connectionString:base});await bootstrap.connect();await bootstrap.query('CREATE DATABASE inventory_fixture');await bootstrap.end();
 const url=new URL(base);url.pathname='/inventory_fixture';const client=new pg.Client({connectionString:url.href});await client.connect();
 try{await client.query("CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,raw_user_meta_data jsonb DEFAULT '{}'::jsonb)");await client.query(await sql('database/schema.sql'));
  const cfg={target:{principal:'postgres'},maintenancePrincipal:'postgres',deploymentPrincipal:'postgres'};
  await check('DEC-06 actual local read-only catalog shape/target-independent classification (NOT remote evidence)',async()=>{
   assert.equal((await collectCatalog(client,cfg)).status,'ELIGIBLE_FOR_POLICY_REVIEW');
   await client.query('GRANT EXECUTE ON FUNCTION public.wms_set_updated_at() TO PUBLIC');
   try{const drift=await collectCatalog(client,cfg);assert.equal(drift.status,'DRIFT');assert.ok(drift.drift.some(d=>d.object.includes('wms_set_updated_at')))}finally{await client.query('REVOKE EXECUTE ON FUNCTION public.wms_set_updated_at() FROM PUBLIC')}
   assert.equal((await collectCatalog(client,cfg)).status,'ELIGIBLE_FOR_POLICY_REVIEW');
  });
  const inspect=()=>collectCatalog({query:(text,values)=>{
   assert.match(text,/^(SELECT|WITH|BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY|SET LOCAL|ROLLBACK)/);return client.query(text,values);
  }},cfg);
  const rejected010=async()=>{await assert.rejects(client.query(await sql('database/drafts/foundation/010_roles_acl.sql')),e=>e.code==='P0001'&&e.message.includes('role drift'));await client.query('ROLLBACK')};
  await check('I28-01 relation kinds, PUBLIC view and absent-role effects match accepted010',async()=>{
   await client.query('CREATE VIEW public.inventory_view AS SELECT 1 AS value; CREATE MATERIALIZED VIEW public.inventory_materialized AS SELECT 1 AS value; CREATE FOREIGN DATA WRAPPER inventory_fdw; CREATE SERVER inventory_server FOREIGN DATA WRAPPER inventory_fdw; CREATE FOREIGN TABLE public.inventory_foreign(value int) SERVER inventory_server; GRANT SELECT ON public.inventory_view TO PUBLIC');
   try{
    let evidence=await inspect();assert.equal(evidence.status,'DRIFT');for(const kind of ['v','m','f'])assert.ok(evidence.observed.relations.some(r=>r.kind===kind));
    assert.ok(evidence.drift.some(d=>d.object==='public.inventory_view'&&d.role==='PUBLIC'&&d.privilege==='SELECT'));await rejected010();
    await client.query('ALTER ROLE wms_read_owner RENAME TO inventory_absent_owner');
    try{evidence=await inspect();assert.ok(evidence.observed.rolePresence.some(r=>r.role==='wms_read_owner'&&!r.present));assert.ok(evidence.drift.some(d=>d.object==='public.inventory_view'&&d.affectedAbsentRoles?.includes('wms_read_owner')))}finally{await client.query('ALTER ROLE inventory_absent_owner RENAME TO wms_read_owner')}
   }finally{await client.query('DROP VIEW public.inventory_view; DROP MATERIALIZED VIEW public.inventory_materialized; DROP FOREIGN TABLE public.inventory_foreign; DROP SERVER inventory_server; DROP FOREIGN DATA WRAPPER inventory_fdw')}
  });
  await check('I28-01 shared dependencies outside enumerated schemas have actionable evidence and guard rejection',async()=>{
   await client.query('CREATE SCHEMA inventory_other; GRANT USAGE ON SCHEMA inventory_other TO wms_read_owner');
   try{const evidence=await inspect();assert.equal(evidence.status,'DRIFT');assert.ok(evidence.drift.some(d=>d.kind==='SHARED_DEPENDENCY'&&d.role==='wms_read_owner'&&d.dependency==='a'&&d.object.includes('inventory_other')));await rejected010()}finally{await client.query('DROP SCHEMA inventory_other')}
  });
  await check('I28-01 explicit browser business column/private EXECUTE deny; legitimate Auth grants separate',async()=>{
   await client.query('GRANT SELECT(title) ON public.workshops TO anon; GRANT SELECT ON public.workshops TO authenticated; GRANT EXECUTE ON FUNCTION public.wms_set_updated_at() TO authenticated; GRANT SELECT ON auth.users TO authenticated');
   try{const evidence=await inspect();assert.equal(evidence.status,'DRIFT');assert.ok(evidence.observed.browserDrift.some(d=>d.role==='anon'&&d.object==='public.workshops'&&d.column==='title'&&d.privilege==='SELECT'));assert.ok(evidence.observed.browserDrift.some(d=>d.role==='authenticated'&&d.object==='public.workshops'&&d.kind==='RELATION_PRIVILEGE'&&d.privilege==='SELECT'));assert.ok(evidence.observed.browserDrift.some(d=>d.role==='authenticated'&&d.privilege==='EXECUTE'));assert.ok(!evidence.observed.browserDrift.some(d=>d.object==='auth.users'));
    assert.equal((await client.query("SELECT has_column_privilege('anon','public.workshops','title','SELECT') AS forbidden")).rows[0].forbidden,true);
   }finally{await client.query('REVOKE SELECT(title) ON public.workshops FROM anon; REVOKE SELECT ON public.workshops FROM authenticated; REVOKE EXECUTE ON FUNCTION public.wms_set_updated_at() FROM authenticated; REVOKE SELECT ON auth.users FROM authenticated')}
  });
  await check('I28-01 missing visibility and identity mismatch fail closed; collector remains read-only',async()=>{
   const missing={query:(text,values)=>text.includes("AS dependencies,")?Promise.resolve({rows:[{dependencies:false,memberships:true,settings:true}]}):client.query(text,values)};
   assert.equal((await collectCatalog(missing,cfg)).status,'INSUFFICIENT_AUTHORITY');
   await assert.rejects(collectCatalog(client,{...cfg,target:{principal:'not_the_connected_role'}}),e=>e.code==='PRINCIPAL_MISMATCH');
   assert.equal((await inspect()).status,'ELIGIBLE_FOR_POLICY_REVIEW');
  });
 }finally{await client.end()}
}
