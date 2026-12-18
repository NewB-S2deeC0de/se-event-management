import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {inspectReadiness,REQUIRED_EVIDENCE,REQUIRED_ROUTINES} from '../tools/readiness.mjs';
test('WP5 readiness fails closed absent approval/target/drift, reports integrity without fabricating runtime PASS',async()=>{
 await assert.rejects(inspectReadiness({}),e=>e.code==='EVIDENCE_REQUIRED');
 const dir=await mkdtemp(join(tmpdir(),'wms-preflight-'));try{
  const artifact='synthetic unit-only report';await writeFile(join(dir,'proof.txt'),artifact);
  const sha=createHash('sha256').update(artifact).digest('hex'),commit='a'.repeat(40),project='abcdefghijklmnopqrst';
  const binding={project,transport:'direct',databaseHost:`db.${project}.supabase.co`,databasePort:'5432',tlsPolicy:'verify-full'};
  const evidence={...binding,version:1,environment:'isolated-test',commit,operator:'unit-fixture',approvedReadOnly:true,project,runtimeRole:'wms_app_runtime',routines:REQUIRED_ROUTINES,permissions:{runtimeDirectAccess:false,browserBusinessWrite:false,ownerMembership:false,scopedRpcExecute:true,reviewedBy:'unit-only'},bucket:{name:'wms-fixture',publicRead:true,serverOnlyWrite:true,reviewedBy:'unit-only'},providerControls:{publicSignupIsolated:true,reviewedBy:'unit-only'},migrations:['20260101000000_baseline','20260102000000_foundation','20260103000000_provision','20260104000000_rpc'],checks:Object.fromEntries(REQUIRED_EVIDENCE.map(k=>[k,{...binding,status:'PASS',scope:'SUPABASE_TEST',project,commit,reviewedBy:'unit-fixture',reviewedAt:'2026-12-18T00:00:00Z',path:'proof.txt',sha256:sha}]))};
  const file=join(dir,'evidence.json'),env={WMS_TEST_BANNER_BUCKET:'wms-fixture',WMS_TEST_PROJECT_REF:project,WMS_TEST_SUPABASE_URL:`https://${project}.supabase.co`,WMS_TEST_RUNTIME_DB_URL:`postgresql://wms_app_runtime:sentinel@db.${project}.supabase.co/postgres?sslmode=verify-full`};
  await writeFile(file,JSON.stringify(evidence));
  await assert.rejects(inspectReadiness({file,expectedCommit:commit,env:{}}),e=>e.code==='STORAGE_OR_PROVIDER_APPROVAL_REQUIRED');
  const result=await inspectReadiness({file,expectedCommit:commit,env});assert.equal(result.actualProbe,'NOT RUN');assert.equal(result.runtimeReadiness,'REQUIRES_OPERATOR_REVIEW');assert.ok(!JSON.stringify(result).includes('sentinel'));
  const inspect=()=>inspectReadiness({file,expectedCommit:commit,env});
  for(const url of [
    env.WMS_TEST_RUNTIME_DB_URL.replace('verify-full','require'),
    env.WMS_TEST_RUNTIME_DB_URL.replace('?sslmode=verify-full',''),
    env.WMS_TEST_RUNTIME_DB_URL+'&sslmode=verify-full',
    env.WMS_TEST_RUNTIME_DB_URL+'&sslmode=require',
  ])await assert.rejects(inspectReadiness({file,expectedCommit:commit,env:{...env,WMS_TEST_RUNTIME_DB_URL:url}}));
  for(const port of ['5432','6543'])await assert.rejects(inspectReadiness({file,expectedCommit:commit,env:{...env,WMS_TEST_RUNTIME_DB_URL:`postgresql://wms_app_runtime.${project}:sentinel@aws-0-ap-southeast-1.pooler.supabase.com:${port}/postgres?sslmode=verify-full`}}),e=>e.code==='EVIDENCE_TARGET_MISMATCH');
  for(const field of ['project','transport','databaseHost','databasePort','tlsPolicy','commit']){
    const item=evidence.checks.pooler,old=item[field];item[field]='stale';await writeFile(file,JSON.stringify(evidence));
    await assert.rejects(inspect(),e=>e.code==='UNVERIFIED_EVIDENCE');item[field]=old;
  }
  for(const ids of [[],[...evidence.migrations,evidence.migrations[0]],[...evidence.migrations].reverse(),evidence.migrations.map(x=>x.replace(/_.*$/,'_same')) .map((x,i,a)=>i===1?a[0]:x)]){
    await writeFile(file,JSON.stringify({...evidence,migrations:ids}));await assert.rejects(inspect(),e=>e.code==='REVIEWED_MIGRATION_INVENTORY_REQUIRED');
  }
  await writeFile(file,JSON.stringify(evidence));
  await writeFile(join(dir,'proof.txt'),'changed');await assert.rejects(inspectReadiness({file,expectedCommit:commit,env}),e=>e.code==='ARTIFACT_DRIFT');
  evidence.fixture=true;await writeFile(file,JSON.stringify(evidence));await assert.rejects(inspectReadiness({file,expectedCommit:commit,env}),e=>e.code==='APPROVAL_OR_REVISION_MISMATCH');
 }finally{await rm(dir,{recursive:true,force:true})}
});
