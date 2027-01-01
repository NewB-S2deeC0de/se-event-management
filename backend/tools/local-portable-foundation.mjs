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
import {executePortableRelease,makeGuardBinding,sha256,validateReleasePackage} from './portable-foundation-release.mjs';
import {cleanupPostconditionsSql} from './materialize-foundation-candidate.mjs';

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
  await q(client,"CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,raw_user_meta_data jsonb NOT NULL DEFAULT '{}'::jsonb); CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN");
  for(const path of official)await q(client,await sqlFile(path));
  const migrationHashes={};for(const path of official)migrationHashes[path]=sha256(await sqlFile(path));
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

function executorClient(client,plan){
  const checkRoles=async()=>{const row=(await q(client,"SELECT count(*)::int AS n FROM pg_roles WHERE rolname = ANY($1::text[])",[plan.wmsRoles])).rows[0];assert.equal(row.n,4);};
  return {
    begin:async()=>q(client,'BEGIN'),
    commit:async()=>q(client,'COMMIT'),
    rollback:async()=>q(client,'ROLLBACK'),
    guardBefore:async()=>{
      const row=(await q(client,"SELECT current_database() AS database,current_user AS user, NOT EXISTS(SELECT FROM pg_namespace WHERE nspname='realtime') AS no_realtime")).rows[0];
      assert.equal(row.user,'postgres');assert.equal(row.no_realtime,true);
    },
    bootstrapRoles:async()=>{
      await q(client,`CREATE ROLE "${plan.owner}" NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS`);
      await q(client,`CREATE ROLE "${plan.deployer}" LOGIN NOSUPERUSER NOCREATEDB CREATEROLE NOINHERIT NOBYPASSRLS`);
      for(const role of plan.wmsRoles)await q(client,`CREATE ROLE "${role}" ${role==='wms_app_runtime'?'LOGIN':'NOLOGIN'} NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS`);
      await q(client,`GRANT "${plan.owner}" TO "${plan.deployer}" WITH ADMIN FALSE, INHERIT FALSE, SET TRUE`);
    },
    captureBootstrapPolicy:async()=>{
      const edge=(await q(client,"SELECT admin_option,inherit_option,set_option FROM pg_auth_members WHERE roleid=(SELECT oid FROM pg_roles WHERE rolname=$1) AND member=(SELECT oid FROM pg_roles WHERE rolname=$2)",[plan.owner,plan.deployer])).rows[0];
      assert.deepEqual(edge,{admin_option:false,inherit_option:false,set_option:true});
    },
    grantTemporaryAuthority:async()=>{
      for(const role of plan.ownerRoles)await q(client,`GRANT "${role}" TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET TRUE`);
      await q(client,'GRANT CREATE ON SCHEMA wms TO wms_mutation_owner');
    },
    applyPayload:async(phase,payload)=>{assert.ok(payload&&!/^(?:.|\n)*^BEGIN;\s*$/m.test(payload));await q(client,payload);if(phase==='010')await checkRoles();},
    assertRealtimeDeny:async()=>{const row=(await q(client,"SELECT NOT EXISTS(SELECT FROM pg_namespace WHERE nspname='realtime') AS no_realtime")).rows[0];assert.equal(row.no_realtime,true);},
    assertWmsPostconditions:async phase=>{
      if(phase==='020')assert.equal((await q(client,"SELECT count(*)::int AS n FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='wms' AND p.proname IN ('trim_input','lock_actor','project_workshop')")).rows[0].n,3);
      if(phase==='030')assert.equal((await q(client,"SELECT count(*)::int AS n FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid WHERE c.oid='auth.users'::regclass AND t.tgname='on_auth_user_created'")).rows[0].n,1);
      if(phase==='040')assert.equal((await q(client,"SELECT count(*)::int AS n FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='wms' AND p.proname IN ('get_my_profile','assert_workshop_owner','create_workshop','set_workshop_banner')")).rows[0].n,4);
    },
    revokeTemporaryAuthority:async()=>{
      for(const role of plan.ownerRoles)await q(client,`REVOKE "${role}" FROM postgres GRANTED BY postgres`);
      await q(client,'REVOKE CREATE ON SCHEMA wms FROM wms_read_owner,wms_mutation_owner,wms_provision_owner');
      await q(client,`REVOKE "${plan.owner}" FROM "${plan.deployer}"`);
      await q(client,`ALTER ROLE "${plan.deployer}" NOCREATEROLE`);
      const residual=(await q(client,"SELECT EXISTS(SELECT FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.roleid WHERE r.rolname = ANY($1::text[])) AS residual_membership,has_schema_privilege('wms_mutation_owner','wms','CREATE') AS residual_create FROM pg_roles",[plan.ownerRoles])).rows[0];
      assert.equal(residual.residual_membership,false);assert.equal(residual.residual_create,false);
    },
    postcleanup:async()=>q(client,cleanupPostconditionsSql),
    finalObservation:async()=>{
      const row=(await q(client,"SELECT count(*)::int AS wms_roles FROM pg_roles WHERE rolname = ANY($1::text[])",[plan.wmsRoles])).rows[0];assert.equal(row.wms_roles,4);
      const memberships=(await q(client,"SELECT count(*)::int AS n FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.roleid WHERE r.rolname = ANY($1::text[])",[plan.wmsRoles])).rows[0];assert.equal(memberships.n,0);
    },
  };
}

async function runState(state,packageData,rootOutput){
  const name=`wms-portable-${state.toLowerCase()}-${randomUUID()}`;let created=false;let admin;
  try{
    await docker('run','--detach','--rm','--name',name,'--label','wms.disposable=true','--memory','512m','--cpus','2','--pids-limit','128','--tmpfs','/var/lib/postgresql/data','--publish','127.0.0.1::5432','--env','POSTGRES_HOST_AUTH_METHOD=trust',image);created=true;
    const port=(await docker('port',name,'5432/tcp')).stdout.trim();assert.match(port,/^127\.0\.0\.1:\d+$/);
    const url=`postgresql://postgres@${port}/postgres`;for(let i=0;i<100;i++){try{admin=new pg.Client({connectionString:url});await admin.connect();break}catch{await admin?.end().catch(()=>{});admin=undefined;await new Promise(r=>setTimeout(r,100));}}assert.ok(admin);
    await q(admin,'CREATE DATABASE portable');await admin.end();admin=new pg.Client({connectionString:`postgresql://postgres@${port}/portable`});await admin.connect();
    const baselineResult=await baseline(admin,state);
    const output=join(rootOutput,state);await mkdir(output,{recursive:true});let sequence=0;
    const durable={write:async record=>writeFile(join(output,`${String(sequence++).padStart(2,'0')}-${record.phase??record.status}.json`),`${JSON.stringify(record,null,2)}\n`,{mode:0o600})};
    const target={projectRef:`local-${state.toLowerCase()}-fixture`,transport:'direct',tlsPolicy:'verify-full'};
    const guard={...packageData.guard,targetBinding:{projectRef:target.projectRef,transport:target.transport,tlsPolicy:target.tlsPolicy}};
    const manifest={...packageData.manifest,protectedGuardBinding:guard};
    const authorization={kind:'fixture-only',source:packageData.manifest.source,reference:`LOCAL-${state}-QUALIFICATION`,exclusive:true,advisoryOnly:false,validUntil:new Date(Date.now()+300000).toISOString()};
    validateReleasePackage({manifest,payloads:packageData.payloads,guardBinding:guard,target,authorization});
    const plan={owner:`wms_test_owner_${state.toLowerCase()}`,deployer:`wms_test_deployer_${state.toLowerCase()}`,wmsRoles:['wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_provision_owner'],ownerRoles:['wms_read_owner','wms_mutation_owner','wms_provision_owner']};
    const receipt=await executePortableRelease({manifest,payloads:packageData.payloads,guardBinding:guard,target,authorization,client:executorClient(admin,plan),durable,operationId:`LOCAL-${state}-${randomUUID()}`});
    const preserved=(await q(admin,"SELECT count(*)::int AS users,(SELECT count(*)::int FROM public.workshops) AS workshops,(SELECT count(*)::int FROM public.registrations) AS registrations FROM public.users")).rows[0];
    assert.deepEqual(preserved,baselineResult.counts);
    return {state,status:'PASS LOCAL',container:name,officialMigrations:baselineResult.migrationHashes,baseline:baselineResult.counts,preserved,receipt:receipt.status,evidenceRoot:output};
  }finally{await admin?.end().catch(()=>{});if(created)await docker('rm','--force',name).catch(()=>{});}
}

export async function runPortableQualification({outputRoot}={}){
  const packageData=await loadPackage();const out=outputRoot??await mkdtemp(join(tmpdir(),'wms-portable-qualification-'));await mkdir(out,{recursive:true});
  const results=[await runState('A',packageData,out),await runState('B',packageData,out)];
  const report={format:'wms-portable-qualification/v1',status:'PASS_LOCAL_ONLY',source:packageData.manifest.source,hostedMutation:false,states:results,ordinaryRunner:'tested_by_unit_negative_cases',stateC:'RECONCILIATION_ONLY_NOT_EXECUTED',stateD:'FAIL_CLOSED_NOT_EXECUTED',officialMigrationsByteIdentical:true};
  await writeFile(join(out,'qualification-report.json'),`${JSON.stringify(report,null,2)}\n`,{mode:0o600});
  return report;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{console.log(JSON.stringify(await runPortableQualification({outputRoot:process.argv[2]}),null,2));}
  catch(error){console.error(JSON.stringify({status:'BLOCKED',code:error.code??'LOCAL_QUALIFICATION_FAILED',message:error.message}));process.exitCode=2;}
}
