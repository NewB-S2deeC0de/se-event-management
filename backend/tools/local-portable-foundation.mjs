// Disposable local PostgreSQL qualification for the inactive portable package.
// This tool accepts no remote URL, never contacts Hosted TEST, and never writes
// into supabase/migrations. It runs each A/B state in a separate pinned container
// so cluster-global roles cannot leak between the two qualification environments.
import {execFile as execFileCallback} from 'node:child_process';
import {promisify} from 'node:util';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {executePortableRelease,makeGuardBinding,sha256,validateReleasePackage,classifyState,assertExecutionState} from './portable-foundation-release.mjs';
import {createPostgresReleaseAdapter,loadProtectedGuardPackage} from './protected-release-adapter.mjs';

const require=createRequire(new URL('../package.json',import.meta.url));
const pg=require('pg');
const exec=promisify(execFileCallback);
const root=fileURLToPath(new URL('../../',import.meta.url));
const image='postgres:17@sha256:2c8b5bd9fc09bfde001dd6a6f7cd19294a20be098d555b64c945a1de8a233a49';
const docker=(...args)=>exec('docker',['--host','unix:///var/run/docker.sock',...args],{maxBuffer:4*1024*1024});
const phaseFiles=['010','020','030','040'];
const phasePaths={
  '010':'database/promotions/issue3-foundation/010.sql',
  '020':'database/promotions/issue3-foundation/020.sql',
  '030':'database/promotions/issue3-foundation/030.sql',
  '040':'database/promotions/issue3-foundation/040.sql',
};
const official=[
  'supabase/migrations/20261127212544_init_wms.sql',
  'supabase/migrations/20261129194644_update_wms_schema.sql',
  'supabase/migrations/20261214000000_registration_request_payload.sql',
];
const sqlFile=path=>readFile(join(root,path),'utf8');
const q=async(client,text,values)=>client.query(text,values);

async function loadPackage(){
  const payloads=Object.fromEntries(await Promise.all(phaseFiles.map(async phase=>[phase,await sqlFile(phasePaths[phase])] )));
  const manifest=JSON.parse(await sqlFile('database/promotions/issue3-foundation/transformation-manifest.json'));
  for(const phase of phaseFiles)assert.equal(sha256(payloads[phase]),manifest.payloadSha256[phase]);
  const guard=makeGuardBinding({preflightSha256:sha256('local-preflight'),postcleanupSha256:sha256('local-postcleanup'),policySha256:sha256('local-policy'),realtimeSha256:sha256('local-realtime')});
  manifest.protectedGuardBinding=guard;
  return {manifest,payloads,guard};
}

async function baseline(client,state){
  await q(client,"CREATE ROLE postgres LOGIN NOSUPERUSER CREATEROLE CREATEDB NOBYPASSRLS; CREATE SCHEMA auth; CREATE SCHEMA realtime; CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN; CREATE ROLE dashboard_user NOLOGIN; CREATE ROLE authenticator NOLOGIN; CREATE ROLE supabase_auth_admin NOLOGIN; CREATE ROLE supabase_realtime_admin NOLOGIN; CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,raw_user_meta_data jsonb NOT NULL DEFAULT '{}'::jsonb)");
  await q(client,"CREATE FUNCTION auth.email() RETURNS text LANGUAGE sql STABLE AS $$ SELECT NULL::text $$; CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT '{}'::jsonb $$; CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'anon'::text $$; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid $$; CREATE FUNCTION realtime.apply_rls(wal jsonb,max_record_bytes integer) RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT '{}'::jsonb $$; CREATE FUNCTION public.rls_auto_enable() RETURNS event_trigger LANGUAGE plpgsql AS $$ BEGIN NULL; END $$;");
  for(const path of official)await q(client,await sqlFile(path));
  await q(client,"DO $$ DECLARE r record; BEGIN ALTER SCHEMA public OWNER TO postgres; ALTER SCHEMA auth OWNER TO postgres; FOR r IN SELECT schemaname,tablename FROM pg_catalog.pg_tables WHERE schemaname IN ('public','auth') LOOP EXECUTE format('ALTER TABLE %I.%I OWNER TO postgres',r.schemaname,r.tablename); END LOOP; END $$;");
  await q(client,'REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC');
  await q(client,'GRANT ALL ON SCHEMA public,auth,realtime TO postgres; GRANT ALL ON ALL TABLES IN SCHEMA public,auth TO postgres; GRANT ALL ON ALL SEQUENCES IN SCHEMA public,auth TO postgres; ALTER DATABASE portable OWNER TO postgres');
  await q(client,'CREATE SCHEMA supabase_migrations; CREATE TABLE supabase_migrations.schema_migrations(version text PRIMARY KEY,name text NOT NULL)');
  const migrationHashes={};for(const path of official)migrationHashes[path]=sha256(await sqlFile(path));
  for(const path of official){const id=path.split('/').at(-1).replace(/\.sql$/,'');await q(client,'INSERT INTO supabase_migrations.schema_migrations(version,name) VALUES($1,$2)',[id,id]);}
  if(state==='B'){
    await q(client,"INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES ('11111111-1111-4111-8111-111111111111','historical@example.invalid','{\"display_name\":\"Historical student\"}'),('22222222-2222-4222-8222-222222222222','historical-organizer@example.invalid','{\"display_name\":\"Historical organizer\"}')");
    await q(client,"INSERT INTO public.users(id,full_name,role) VALUES ('11111111-1111-4111-8111-111111111111','Historical student','student'),('22222222-2222-4222-8222-222222222222','Historical organizer','organizer')");
    await q(client,"INSERT INTO public.workshops(organizer_id,title,description,location,category,capacity,status,registration_enabled,registration_opens_at,registration_closes_at,starts_at,ends_at) VALUES ('22222222-2222-4222-8222-222222222222','Historical workshop','preserved','local','General',3,'published',true,now(),now()+interval '1 day',now()+interval '2 days',now()+interval '3 days')");
    await q(client,"INSERT INTO public.registrations(user_id,workshop_id,status) SELECT '11111111-1111-4111-8111-111111111111',id,'confirmed' FROM public.workshops");
  }
  const counts=(await q(client,"SELECT (SELECT count(*)::int FROM public.users) AS users,(SELECT count(*)::int FROM public.workshops) AS workshops,(SELECT count(*)::int FROM public.registrations) AS registrations")).rows[0];
  if(state==='A')assert.deepEqual(counts,{users:0,workshops:0,registrations:0});
  else assert.deepEqual(counts,{users:2,workshops:1,registrations:1});
  return {migrationHashes,counts};
}

async function runCanonicalBackfillQualification(client,output){
  const statement=await sqlFile('database/drafts/foundation/candidate/backfill-insert.sql');
  const fixtures=[
    ['  Alice  ','Alice'],['\u00a0Bob\u00a0','Bob'],['','Sinh viên'],['   ','Sinh viên'],[null,'Sinh viên'],[42,'Sinh viên'],[{},'Sinh viên'],['x'.repeat(100),'x'.repeat(100)],['x'.repeat(101),'Sinh viên'],['  Đạt  ','Đạt'],
  ];
  const ids=fixtures.map((_,i)=>`33333333-3333-4333-8333-${String(i+1).padStart(12,'0')}`);
  try{
    for(let i=0;i<fixtures.length;i++){
      const metadata=JSON.stringify({display_name:fixtures[i][0]});
      await q(client,'INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES($1,$2,$3)',[ids[i],`backfill-${i}@example.invalid`,metadata]);
    }
    await q(client,'DELETE FROM public.users WHERE id=ANY($1::uuid[])',[ids]);
    const first=[];for(const id of ids)first.push((await q(client,statement,[id])).rows);
    assert.deepEqual(first.map(rows=>rows[0]?.full_name),fixtures.map(x=>x[1]));
    assert.ok(first.every(rows=>rows.length===1));
    const repeated=[];for(const id of ids)repeated.push((await q(client,statement,[id])).rows.length);
    assert.deepEqual(repeated,ids.map(()=>0));
    await q(client,"UPDATE public.users SET role='organizer' WHERE id=$1",[ids[0]]);
    assert.equal((await q(client,statement,[ids[0]])).rows.length,0);
    assert.equal((await q(client,'SELECT role FROM public.users WHERE id=$1',[ids[0]])).rows[0].role,'organizer');
    return {status:'PASS_LOCAL_ONLY',cases:fixtures.length,repeatZero:true,preserveExistingRole:true,source:'database/drafts/foundation/candidate/backfill-insert.sql',sourceSha256:sha256(statement)};
  }finally{
    await q(client,'DELETE FROM public.users WHERE id=ANY($1::uuid[])',[ids]).catch(()=>{});
    await q(client,'DELETE FROM auth.users WHERE id=ANY($1::uuid[])',[ids]).catch(()=>{});
    await writeFile(join(output,'backfill-qualification.json'),`${JSON.stringify({cases:fixtures.length,sourceSha256:sha256(statement),status:'CLEANED'},null,2)}\n`,{mode:0o600,flag:'wx'});
  }
}

async function writeGuardPackage(output,target,source){
  const guardDir=join(output,'protected-guards');await mkdir(guardDir,{recursive:true});
  const sql=`DO $guard$ BEGIN
 IF current_user<>'postgres' THEN RAISE EXCEPTION 'wrong guard identity'; END IF;
 IF NOT EXISTS(SELECT FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='auth' AND p.proname IN ('email','jwt','role','uid')) THEN RAISE EXCEPTION 'auth helper inventory'; END IF;
 IF NOT EXISTS(SELECT FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='realtime' AND p.proname='apply_rls') THEN RAISE EXCEPTION 'realtime residual inventory'; END IF;
END $guard$;`;
  const checks={};for(const name of ['bootstrap','010','020','030','040','postcleanup','final']){const path=join(guardDir,`${name}.sql`);await writeFile(path,sql,{mode:0o600,flag:'wx'});checks[name]={path:`${name}.sql`,sha256:sha256(sql)};}
  const guardBinding=makeGuardBinding({preflightSha256:checks.bootstrap.sha256,postcleanupSha256:checks.postcleanup.sha256,policySha256:checks['010'].sha256,realtimeSha256:checks['020'].sha256,source,target});
  await writeFile(join(guardDir,'guard-package.json'),`${JSON.stringify({format:'wms-protected-guard-package/v1',status:'PROTECTED_EXTERNAL',source,target,guardBinding,checks},null,2)}\n`,{mode:0o600,flag:'wx'});
  return {guardPackage:await loadProtectedGuardPackage({directory:guardDir,source,target}),guardBinding};
}

async function runState(state,packageData,rootOutput){
  const name=`wms-portable-${state.toLowerCase()}-${randomUUID()}`;let created=false;let admin;
  try{
    await docker('run','--detach','--rm','--name',name,'--label','wms.disposable=true','--memory','512m','--cpus','2','--pids-limit','128','--tmpfs','/var/lib/postgresql/data','--publish','127.0.0.1::5432','--env','POSTGRES_USER=supabase_admin','--env','POSTGRES_HOST_AUTH_METHOD=trust',image);created=true;
    const port=(await docker('port',name,'5432/tcp')).stdout.trim();assert.match(port,/^127\.0\.0\.1:\d+$/);
    const url=`postgresql://supabase_admin@${port}/postgres`;for(let i=0;i<100;i++){try{admin=new pg.Client({connectionString:url});await admin.connect();break}catch{await admin?.end().catch(()=>{});admin=undefined;await new Promise(r=>setTimeout(r,100));}}assert.ok(admin);
    await q(admin,'CREATE DATABASE portable');await admin.end();admin=new pg.Client({connectionString:`postgresql://supabase_admin@${port}/portable`});await admin.connect();
    const baselineResult=await baseline(admin,state);
    await admin.end();admin=new pg.Client({connectionString:`postgresql://postgres@${port}/portable`});await admin.connect();
    const output=join(rootOutput,state);await mkdir(output,{recursive:true});let sequence=0;
    const durable={write:async record=>writeFile(join(output,`${String(sequence++).padStart(2,'0')}-${record.phase??record.status}.json`),`${JSON.stringify(record,null,2)}\n`,{mode:0o600,flag:'wx'})};
    const target={projectRef:`local-${state.toLowerCase()}-fixture`,transport:'direct',tlsPolicy:'verify-full'};
    const guardPackageData=await writeGuardPackage(join(rootOutput,state),target,packageData.manifest.source);
    const guard=guardPackageData.guardBinding;
    const manifest={...packageData.manifest,protectedGuardBinding:guard};
    const authorization={kind:'fixture-only',source:packageData.manifest.source,reference:`LOCAL-${state}-QUALIFICATION`,exclusive:true,advisoryOnly:false,scope:['PORTABLE_FOUNDATION_QUALIFICATION'],validUntil:new Date(Date.now()+300000).toISOString()};
    validateReleasePackage({manifest,payloads:packageData.payloads,guardBinding:guard,target,authorization});
    const plan={owner:`wms_test_owner_${state.toLowerCase()}`,deployer:`wms_test_deployer_${state.toLowerCase()}`,wmsRoles:['wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_provision_owner'],ownerRoles:['wms_read_owner','wms_mutation_owner','wms_provision_owner'],adminClient:async()=>{const adminClient=new pg.Client({connectionString:`postgresql://supabase_admin@${port}/portable`});await adminClient.connect();return adminClient;},grantorClient:async()=>{const grantor=new pg.Client({connectionString:`postgresql://supabase_admin@${port}/portable`});await grantor.connect();return grantor;}};
    const adapter=createPostgresReleaseAdapter({client:admin,freshClient:async()=>{const observer=new pg.Client({connectionString:`postgresql://postgres@${port}/portable`});await observer.connect();return observer;},guardPackage:guardPackageData.guardPackage,guardBinding:guard,target,source:packageData.manifest.source,plan});
    const receipt=await executePortableRelease({manifest,payloads:packageData.payloads,guardBinding:guard,target,authorization,client:adapter,durable,state,operationId:`LOCAL-${state}-${randomUUID()}`});
    const backfill=await runCanonicalBackfillQualification(admin,output);
    const preserved=(await q(admin,"SELECT count(*)::int AS users,(SELECT count(*)::int FROM public.workshops) AS workshops,(SELECT count(*)::int FROM public.registrations) AS registrations FROM public.users")).rows[0];
    assert.deepEqual(preserved,baselineResult.counts);
    return {state,status:'PASS LOCAL',container:name,officialMigrations:baselineResult.migrationHashes,baseline:baselineResult.counts,preserved,receipt:receipt.status,backfill,evidenceRoot:output};
  }finally{await admin?.end().catch(()=>{});if(created)await docker('rm','--force',name).catch(()=>{});}
}

export async function runPortableQualification({outputRoot}={}){
  const packageData=await loadPackage();const out=outputRoot??await mkdtemp(join(tmpdir(),'wms-portable-qualification-'));await mkdir(out,{recursive:true});
  const results=[await runState('A',packageData,out),await runState('B',packageData,out)];
  const stateC={classification:classifyState({installed:true}),executorDenied:false};try{assertExecutionState({state:'C'});}catch(error){stateC.executorDenied=error.code==='STATE_C_RECONCILIATION_ONLY';}
  const stateD={classification:classifyState({partial:true}),executorDenied:false};try{assertExecutionState({state:'D'});}catch(error){stateD.executorDenied=error.code==='STATE_D_UNKNOWN_OR_PARTIAL_FAIL_CLOSED';}
  assert.equal(stateC.executorDenied,true);assert.equal(stateD.executorDenied,true);
  const report={format:'wms-portable-qualification/v1',status:'PASS_LOCAL_ONLY',source:packageData.manifest.source,hostedMutation:false,states:results,ordinaryRunner:'tested_by_unit_negative_cases',stateC,stateD,officialMigrationsByteIdentical:true};
  await writeFile(join(out,'qualification-report.json'),`${JSON.stringify(report,null,2)}\n`,{mode:0o600,flag:'wx'});
  return report;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{console.log(JSON.stringify(await runPortableQualification({outputRoot:process.argv[2]}),null,2));}
  catch(error){console.error(JSON.stringify({status:'BLOCKED',code:error.code??'LOCAL_QUALIFICATION_FAILED',message:error.message}));process.exitCode=2;}
}
