// Disposable local PostgreSQL qualification for the inactive portable package.
// This tool accepts no remote URL, never contacts Hosted TEST, and never writes
// into supabase/migrations. It runs each A/B state in a separate pinned container
// so cluster-global roles cannot leak between the two qualification environments.
import {execFile as execFileCallback} from 'node:child_process';
import {promisify} from 'node:util';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,readdir,writeFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {executePortableQualification,makeGuardBinding,sha256,validateReleasePackage,loadProtectedAuthorization,GUARD_CHECK_NAMES,helperAclPostconditionsSql} from './portable-foundation-release.mjs';
import {createPostgresReleaseAdapter,establishLocalH04BFixture,loadProtectedGuardPackage} from './protected-release-adapter.mjs';
import {realtimeDenySql} from './realtime-deny.mjs';
import {inventoryStatements} from './sql-statement-groups.mjs';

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
  const localGuardHashes={bootstrap:sha256('local-preflight'),'010':sha256('local-policy'),'020':sha256('local-realtime'),'030':sha256('local-030'),'040':sha256('local-040'),'post-010':sha256('local-post-010'),'post-020':sha256('local-post-020'),'post-030':sha256('local-post-030'),'post-040':sha256('local-post-040'),postcleanup:sha256('local-postcleanup'),final:sha256('local-final')};
  const guard=makeGuardBinding({preflightSha256:localGuardHashes.bootstrap,postcleanupSha256:localGuardHashes.postcleanup,policySha256:localGuardHashes['010'],realtimeSha256:localGuardHashes['020'],checkHashes:localGuardHashes});
  manifest.protectedGuardBinding=guard;
  return {manifest,payloads,guard};
}

async function baseline(client,state){
  await q(client,"CREATE ROLE postgres LOGIN NOSUPERUSER CREATEROLE CREATEDB NOBYPASSRLS; CREATE SCHEMA auth; CREATE SCHEMA realtime; CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN; CREATE ROLE dashboard_user NOLOGIN; CREATE ROLE authenticator NOLOGIN; CREATE ROLE supabase_auth_admin NOLOGIN; CREATE ROLE supabase_realtime_admin NOLOGIN; CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,raw_user_meta_data jsonb NOT NULL DEFAULT '{}'::jsonb)");
  await q(client,"CREATE FUNCTION auth.email() RETURNS text LANGUAGE sql STABLE AS $$ SELECT NULL::text $$; CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT '{}'::jsonb $$; CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'anon'::text $$; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid $$; ALTER FUNCTION auth.email() OWNER TO supabase_auth_admin; ALTER FUNCTION auth.jwt() OWNER TO supabase_auth_admin; ALTER FUNCTION auth.role() OWNER TO supabase_auth_admin; ALTER FUNCTION auth.uid() OWNER TO supabase_auth_admin; GRANT USAGE ON SCHEMA auth TO supabase_auth_admin; SET ROLE supabase_auth_admin; REVOKE ALL ON FUNCTION auth.email(),auth.jwt(),auth.role(),auth.uid() FROM PUBLIC,postgres,dashboard_user,supabase_auth_admin; GRANT EXECUTE ON FUNCTION auth.email(),auth.role(),auth.uid() TO PUBLIC,dashboard_user,supabase_auth_admin; GRANT EXECUTE ON FUNCTION auth.jwt() TO PUBLIC,dashboard_user,postgres,supabase_auth_admin; RESET ROLE; CREATE FUNCTION realtime.apply_rls(wal jsonb,max_record_bytes integer) RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT '{}'::jsonb $$; CREATE FUNCTION public.rls_auto_enable() RETURNS event_trigger LANGUAGE plpgsql AS $$ BEGIN NULL; END $$;");
  for(const path of official)await q(client,await sqlFile(path));
  await q(client,"DO $$ DECLARE r record; BEGIN ALTER SCHEMA public OWNER TO postgres; ALTER SCHEMA auth OWNER TO postgres; FOR r IN SELECT schemaname,tablename FROM pg_catalog.pg_tables WHERE schemaname IN ('public','auth') LOOP EXECUTE format('ALTER TABLE %I.%I OWNER TO postgres',r.schemaname,r.tablename); END LOOP; END $$;");
  await q(client,'REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC');
  await q(client,'GRANT ALL ON SCHEMA public,auth,realtime TO postgres; GRANT ALL ON ALL TABLES IN SCHEMA public,auth TO postgres; GRANT ALL ON ALL SEQUENCES IN SCHEMA public,auth TO postgres; ALTER DATABASE portable OWNER TO postgres');
  await q(client,'CREATE SCHEMA supabase_migrations; CREATE TABLE supabase_migrations.schema_migrations(version text PRIMARY KEY,name text NOT NULL); GRANT USAGE ON SCHEMA supabase_migrations TO postgres; GRANT SELECT ON supabase_migrations.schema_migrations TO postgres');
  const migrationHashes={};for(const path of official)migrationHashes[path]=sha256(await sqlFile(path));
  for(const path of official){const id=path.split('/').at(-1).replace(/\.sql$/,'');await q(client,'INSERT INTO supabase_migrations.schema_migrations(version,name) VALUES($1,$2)',[id,id]);}
  if(state==='B'){
    await q(client,"INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES ('11111111-1111-4111-8111-111111111111','historical@example.invalid','{\"display_name\":\"Historical student\"}'),('22222222-2222-4222-8222-222222222222','historical-organizer@example.invalid','{\"display_name\":\"Historical organizer\"}')");
    await q(client,"INSERT INTO public.users(id,full_name,role) VALUES ('11111111-1111-4111-8111-111111111111','Historical student','student'),('22222222-2222-4222-8222-222222222222','Historical organizer','organizer')");
    await q(client,"INSERT INTO public.workshops(organizer_id,title,description,location,category,capacity,status,registration_enabled,registration_opens_at,registration_closes_at,starts_at,ends_at) VALUES ('22222222-2222-4222-8222-222222222222','Historical workshop','preserved','local','General',3,'published',true,now(),now()+interval '1 day',now()+interval '2 days',now()+interval '3 days')");
    await q(client,"INSERT INTO public.registrations(user_id,workshop_id,status) SELECT '11111111-1111-4111-8111-111111111111',id,'confirmed' FROM public.workshops");
  }
  const counts=(await q(client,"SELECT (SELECT count(*)::int FROM public.users) AS users,(SELECT count(*)::int FROM public.workshops) AS workshops,(SELECT count(*)::int FROM public.registrations) AS registrations")).rows[0];
  if(state==='A'||state==='C'||state==='D')assert.deepEqual(counts,{users:0,workshops:0,registrations:0});
  else assert.deepEqual(counts,{users:2,workshops:1,registrations:1});
  return {migrationHashes,counts};
}

async function prepareCatalogClassification(client,state,candidateIds){
  if(state==='C'){
    await q(client,'CREATE SCHEMA wms');
    await q(client,"CREATE ROLE wms_app_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS; CREATE ROLE wms_read_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS; CREATE ROLE wms_mutation_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS; CREATE ROLE wms_provision_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;");
    await q(client,"CREATE FUNCTION wms.get_my_profile(uuid) RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT '{}'::jsonb $$; CREATE FUNCTION wms.assert_workshop_owner(uuid,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$; CREATE FUNCTION wms.create_workshop(text) RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid $$; CREATE FUNCTION wms.set_workshop_banner(uuid,text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN NULL; END $$;");
  }else if(state==='D'){
    await q(client,'CREATE SCHEMA wms');
  }else throw new Error(`UNKNOWN_CATALOG_CLASSIFICATION:${state}`);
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

async function writeGuardPackage(output,target,source,promotionSource,state,payloads){
  const guardDir=join(output,'protected-guards');await mkdir(guardDir,{recursive:true,mode:0o700});
  const checksSql={
    bootstrap:`DO $g$ BEGIN IF current_user<>'postgres' OR current_database()<>'portable' THEN RAISE EXCEPTION 'guard identity'; END IF; END $g$;`,
    '010':`DO $g$ BEGIN IF (SELECT count(*) FROM pg_catalog.pg_auth_members m JOIN pg_catalog.pg_roles r ON r.oid=m.roleid JOIN pg_catalog.pg_roles mr ON mr.oid=m.member JOIN pg_catalog.pg_roles gr ON gr.oid=m.grantor WHERE r.rolname=ANY(ARRAY['wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_provision_owner','wms_test_owner_${state.toLowerCase()}','wms_test_deployer_${state.toLowerCase()}']) AND mr.rolname='postgres' AND gr.rolname='supabase_admin' AND m.admin_option AND NOT m.set_option AND NOT m.inherit_option)<>6 THEN RAISE EXCEPTION 'membership binding'; END IF; END $g$;`,
    '020':`DO $g$ BEGIN IF (SELECT count(*) FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace JOIN pg_catalog.pg_roles r ON r.oid=p.proowner WHERE n.nspname='auth' AND p.proname IN ('email','jwt','role','uid') AND r.rolname='supabase_auth_admin')<>4 THEN RAISE EXCEPTION 'helper binding'; END IF; END $g$;`,
    '030':`DO $g$ BEGIN IF to_regclass('auth.users') IS NULL OR NOT EXISTS(SELECT FROM pg_catalog.pg_roles WHERE rolname='wms_provision_owner') THEN RAISE EXCEPTION 'provisioning precondition'; END IF; END $g$;`,
    '040':`DO $g$ BEGIN IF (SELECT count(*) FROM pg_catalog.pg_class WHERE oid IN ('public.users'::regclass,'public.workshops'::regclass,'public.registrations'::regclass,'public.waiting_list'::regclass) AND relrowsecurity)<>4 THEN RAISE EXCEPTION 'entry precondition'; END IF; END $g$;`,
    'post-010':`${realtimeDenySql}\nDO $g$ BEGIN IF (SELECT count(*) FROM pg_catalog.pg_class WHERE oid IN ('public.users'::regclass,'public.workshops'::regclass,'public.registrations'::regclass,'public.waiting_list'::regclass) AND relrowsecurity)<>4 THEN RAISE EXCEPTION 'rls binding'; END IF; END $g$;`,
    'post-020':`${helperAclPostconditionsSql}\nDO $g$ BEGIN IF (SELECT count(*) FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='wms' AND p.proname IN ('trim_input','lock_actor','project_workshop'))<>3 THEN RAISE EXCEPTION 'helper binding'; END IF; END $g$;`,
    'post-030':`DO $g$ BEGIN IF (SELECT count(*) FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_class c ON c.oid=t.tgrelid WHERE c.oid='auth.users'::regclass AND t.tgname='on_auth_user_created')<>1 THEN RAISE EXCEPTION 'provisioning binding'; END IF; END $g$;`,
    'post-040':`DO $g$ BEGIN IF (SELECT count(*) FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='wms' AND p.proname IN ('get_my_profile','assert_workshop_owner','create_workshop','set_workshop_banner'))<>4 THEN RAISE EXCEPTION 'entry binding'; END IF; END $g$;`,
    postcleanup:`DO $g$ BEGIN IF EXISTS(SELECT FROM pg_catalog.pg_roles r WHERE r.rolname=ANY(ARRAY['wms_read_owner','wms_mutation_owner','wms_provision_owner']) AND pg_catalog.has_schema_privilege(r.oid,'wms','CREATE')) THEN RAISE EXCEPTION 'residual authority'; END IF; END $g$;`,
    final:`DO $g$ BEGIN IF (SELECT count(*) FROM pg_catalog.pg_roles WHERE rolname IN ('wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_provision_owner'))<>4 OR EXISTS(SELECT FROM pg_catalog.pg_namespace WHERE nspname='realtime' AND has_schema_privilege('wms_app_runtime',oid,'USAGE')) THEN RAISE EXCEPTION 'final policy'; END IF; END $g$;`,
  };
  const sourcePhase=Object.fromEntries(GUARD_CHECK_NAMES.map(name=>[name,`local-${name}`]));
  const checkpoint={bootstrap:'bootstrap-policy','010':'before-010','020':'before-020','030':'before-030','040':'before-040','post-010':'after-010','post-020':'after-020','post-030':'after-030','post-040':'after-040',postcleanup:'postcleanup',final:'independent-final-observation'};
  const phaseCount=Object.fromEntries(phaseFiles.map(phase=>[phase,inventoryStatements(phase,payloads[phase]).length]));
  const execution=name=>name==='bootstrap'?'pre-010':name==='postcleanup'?'after-postcleanup':name==='final'?'final-observation':'after-payload';
  const currentPhase=name=>name.startsWith('post-')?name.slice(5):name;
  const statementChecks=[];const checks={};for(const [index,name] of GUARD_CHECK_NAMES.entries()){const sql=checksSql[name];const path=join(guardDir,`${name}.sql`);await writeFile(path,sql,{mode:0o600,flag:'wx'});const digest=sha256(sql);const mode=execution(name);const phase=currentPhase(name);const after=mode==='after-payload'?phaseCount[phase]:undefined;checks[name]={checkName:name,sourcePhase:sourcePhase[name],checkpoint:checkpoint[name],state:'LOCAL_SYNTHETIC',path:`${name}.sql`,sha256:digest,statementCount:1,statementHashes:[digest],sourceOrdinals:[1],checkpointOrder:[index+1]};statementChecks.push({statementId:`local-${name}:1`,phase:`local-${name}`,ordinal:1,checkName:name,checkpoint:checkpoint[name],state:'LOCAL_SYNTHETIC',checkpointOrder:index+1,execution:mode,currentPhase:mode==='after-payload'?phase:undefined,currentAfterOrdinal:after,path:`${name}.sql`,sha256:digest});}
  const guardBinding=makeGuardBinding({preflightSha256:checks.bootstrap.sha256,postcleanupSha256:checks.postcleanup.sha256,policySha256:checks['010'].sha256,realtimeSha256:checks['020'].sha256,checkHashes:Object.fromEntries(GUARD_CHECK_NAMES.map(name=>[name,checks[name].sha256])),source,promotionSource,target});
  const checkpoints=Object.fromEntries(GUARD_CHECK_NAMES.map(name=>[name,{checkName:name,sourcePhase:sourcePhase[name],checkpoint:checkpoint[name],state:'LOCAL_SYNTHETIC',hash:checks[name].sha256,sourceOrdinals:[1],checkpointOrder:checks[name].checkpointOrder}]));
  const statementMap={format:'wms-e6-checkpoint-map/v1',provenance:'LOCAL_SYNTHETIC_QUALIFICATION',completeStatementCoverage:false,entries:statementChecks.map(statement=>({...statement,start:0,end:0,guardFileSha256:statement.sha256}))};
  const guardManifest={format:'wms-protected-guard-package/v1',status:'PROTECTED_EXTERNAL',approvalStatus:'UNAPPROVED',releaseAuthorized:false,source,promotionSource,target,guardBinding,checks,checkpoints,statementMap,statementChecks};
  const manifestBytes=`${JSON.stringify(guardManifest,null,2)}\n`;await writeFile(join(guardDir,'guard-package.json'),manifestBytes,{mode:0o600,flag:'wx'});
  await writeFile(join(guardDir,'trust-anchor.json'),`${JSON.stringify({format:'wms-protected-guard-trust/v1',source,promotionSource,approvalStatus:'UNAPPROVED',releaseAuthorized:false,target,manifestSha256:sha256(manifestBytes),requiredChecks:[...GUARD_CHECK_NAMES]},null,2)}\n`,{mode:0o600,flag:'wx'});
  return {guardPackage:await loadProtectedGuardPackage({directory:guardDir,source,promotionSource,target}),guardBinding};
}

async function runState(state,packageData,rootOutput){
  const name=`wms-portable-${state.toLowerCase()}-${randomUUID()}`;let created=false;let admin;
  try{
    await docker('run','--detach','--rm','--name',name,'--label','wms.disposable=true','--memory','512m','--cpus','2','--pids-limit','128','--tmpfs','/var/lib/postgresql/data','--publish','127.0.0.1::5432','--env','POSTGRES_USER=supabase_admin','--env','POSTGRES_HOST_AUTH_METHOD=trust',image);created=true;
    const port=(await docker('port',name,'5432/tcp')).stdout.trim();assert.match(port,/^127\.0\.0\.1:\d+$/);
    const url=`postgresql://supabase_admin@${port}/postgres`;for(let i=0;i<100;i++){try{admin=new pg.Client({connectionString:url});await admin.connect();break}catch{await admin?.end().catch(()=>{});admin=undefined;await new Promise(r=>setTimeout(r,100));}}assert.ok(admin);
    await q(admin,'CREATE DATABASE portable');await admin.end();admin=new pg.Client({connectionString:`postgresql://supabase_admin@${port}/portable`});await admin.connect();
    const baselineResult=await baseline(admin,state);
    const classificationOnly=state==='C'||state==='D';
    if(classificationOnly)await prepareCatalogClassification(admin,state,packageData.manifest.candidateIds);
    await admin.end();admin=new pg.Client({connectionString:`postgresql://postgres@${port}/portable`});await admin.connect();
    const output=join(rootOutput,state);await mkdir(output,{recursive:true,mode:0o700});let sequence=0;
    const durable={write:async record=>writeFile(join(output,`${String(sequence++).padStart(2,'0')}-${record.phase??record.status}.json`),`${JSON.stringify(record,null,2)}\n`,{mode:0o600,flag:'wx'})};
    const target={projectRef:`local-${state.toLowerCase()}-fixture`,transport:'direct',tlsPolicy:'fixture-no-tls',database:'portable'};
    const currentCheckoutCommit=(await exec('git',['rev-parse','HEAD'])).stdout.trim();
    const guardPackageData=await writeGuardPackage(join(rootOutput,state),target,packageData.manifest.source,currentCheckoutCommit,state,packageData.payloads);
    const guard=guardPackageData.guardBinding;
    const manifest={...packageData.manifest,protectedGuardBinding:guard,promotionSource:currentCheckoutCommit};
    const authorizationRecord={format:'wms-portable-qualification-authorization/v1',status:'ACTIVE',kind:'fixture-only',source:currentCheckoutCommit,historicalSource:packageData.manifest.source,checkoutCommit:currentCheckoutCommit,reference:`LOCAL-${state}-QUALIFICATION`,exclusive:true,advisoryOnly:false,scope:['PORTABLE_FOUNDATION_QUALIFICATION'],target,validUntil:new Date(Date.now()+300000).toISOString()};
    const authPath=join(output,'authorization.json');const authBytes=`${JSON.stringify(authorizationRecord,null,2)}\n`;await writeFile(authPath,authBytes,{mode:0o600,flag:'wx'});
    const authorization=await loadProtectedAuthorization({file:authPath,expectedSha256:sha256(authBytes),source:currentCheckoutCommit,target,currentCheckoutCommit});
    validateReleasePackage({manifest,payloads:packageData.payloads,guardBinding:guard,target,authorization,currentCheckoutCommit,requireProtectedAuthorization:false});
    const plan={owner:`wms_test_owner_${state.toLowerCase()}`,deployer:`wms_test_deployer_${state.toLowerCase()}`,executorRole:'postgres',candidateIds:packageData.manifest.candidateIds,wmsRoles:['wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_provision_owner'],ownerRoles:['wms_read_owner','wms_mutation_owner','wms_provision_owner'],adminClient:async()=>{const adminClient=new pg.Client({connectionString:`postgresql://supabase_admin@${port}/portable`});await adminClient.connect();return adminClient;},grantorClient:async()=>{const grantor=new pg.Client({connectionString:`postgresql://supabase_admin@${port}/portable`});await grantor.connect();return grantor;}};
    plan.establishH04B=async()=>establishLocalH04BFixture({grantorClient:plan.grantorClient,plan});
    const adapter=createPostgresReleaseAdapter({client:admin,freshClient:async()=>{const observer=new pg.Client({connectionString:`postgresql://postgres@${port}/portable`});await observer.connect();return observer;},guardPackage:guardPackageData.guardPackage,guardBinding:guard,target,source:packageData.manifest.source,plan,localQualification:true});
    if(classificationOnly){
      const detected=await adapter.inspectState({candidateIds:packageData.manifest.candidateIds});
      assert.equal(detected.state,state);
      let denial;
      try{await executePortableQualification({manifest,payloads:packageData.payloads,guardBinding:guard,target,authorization,currentCheckoutCommit,client:adapter,durable,operationId:`LOCAL-${state}-${randomUUID()}`});assert.fail('classification unexpectedly executed');}
      catch(error){denial={code:error.code,classification:detected.classification};assert.equal(error.code,state==='C'?'STATE_C_RECONCILIATION_ONLY':'STATE_D_UNKNOWN_OR_PARTIAL_FAIL_CLOSED');}
      const files=await readdir(output);
      const durableFiles=files.filter(file=>/^\d{2}-/.test(file));
      assert.equal(durableFiles.length,0);
      const result={state,status:'FAIL_CLOSED_LOCAL_ONLY',classification:detected.classification,historyReconciled:detected.historyReconciled??false,installedEffectVerified:detected.installedEffectVerified??false,catalog:detected.catalog,executorDenied:true,mutationAttempted:false,durableIntentWritten:false,denial,evidenceRoot:output};
      await writeFile(join(output,'classification-result.json'),`${JSON.stringify(result,null,2)}\n`,{mode:0o600,flag:'wx'});
      return result;
    }
    const receipt=await executePortableQualification({manifest,payloads:packageData.payloads,guardBinding:guard,target,authorization,currentCheckoutCommit,client:adapter,durable,operationId:`LOCAL-${state}-${randomUUID()}`});
    const checkpointDispatch=adapter.checkpointDispatch();
    assert.ok(checkpointDispatch.some(entry=>entry.checkName==='bootstrap'&&entry.dispatchStep==='010'&&entry.execution==='pre-010'));
    assert.equal(checkpointDispatch.some(entry=>entry.checkName==='bootstrap'&&entry.dispatchStep==='bootstrap-roles'),false);
    const backfill=await runCanonicalBackfillQualification(admin,output);
    const preserved=(await q(admin,"SELECT count(*)::int AS users,(SELECT count(*)::int FROM public.workshops) AS workshops,(SELECT count(*)::int FROM public.registrations) AS registrations FROM public.users")).rows[0];
    assert.deepEqual(preserved,baselineResult.counts);
    return {state,status:'PASS LOCAL',container:name,officialMigrations:baselineResult.migrationHashes,baseline:baselineResult.counts,preserved,receipt:receipt.status,backfill,checkpointDispatch,checkpointDispatchVerified:true,qualificationScope:'LOCAL_SYNTHETIC_QUALIFICATION',exactRecoveredTargetGuardsExecuted:false,evidenceRoot:output};
  }finally{await admin?.end().catch(()=>{});if(created)await docker('rm','--force',name).catch(()=>{});}
}

export async function runPortableQualification({outputRoot}={}){
  const packageData=await loadPackage();const out=outputRoot??await mkdtemp(join(tmpdir(),'wms-portable-qualification-'));await mkdir(out,{recursive:true,mode:0o700});
  const results=[await runState('A',packageData,out),await runState('B',packageData,out),await runState('C',packageData,out),await runState('D',packageData,out)];
  const stateC=results.find(result=>result.state==='C');const stateD=results.find(result=>result.state==='D');
  const report={format:'wms-portable-qualification/v1',status:'PASS_LOCAL_ONLY',qualificationScope:'LOCAL_SYNTHETIC_QUALIFICATION',checkpointDispatch:'MAPPED_FIXTURE_SAFE_GUARDS',exactRecoveredTargetGuardsExecuted:false,source:packageData.manifest.source,hostedMutation:false,states:results,ordinaryRunner:'tested_by_unit_negative_cases',stateC,stateD,actualCatalogDerivedStates:true,officialMigrationsByteIdentical:true};
  await writeFile(join(out,'qualification-report.json'),`${JSON.stringify(report,null,2)}\n`,{mode:0o600,flag:'wx'});
  return report;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{console.log(JSON.stringify(await runPortableQualification({outputRoot:process.argv[2]}),null,2));}
  catch(error){console.error(JSON.stringify({status:'BLOCKED',code:error.code??'LOCAL_QUALIFICATION_FAILED',message:error.message}));process.exitCode=2;}
}
