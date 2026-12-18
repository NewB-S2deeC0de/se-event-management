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
  const evidence={version:1,environment:'isolated-test',commit,operator:'unit-fixture',approvedReadOnly:true,project,runtimeRole:'wms_app_runtime',routines:REQUIRED_ROUTINES,permissions:{runtimeDirectAccess:false,browserBusinessWrite:false,ownerMembership:false,scopedRpcExecute:true,reviewedBy:'unit-only'},bucket:{name:'wms-fixture',publicRead:true,serverOnlyWrite:true,reviewedBy:'unit-only'},providerControls:{publicSignupIsolated:true,reviewedBy:'unit-only'},migrations:['20260101000000_baseline','20260102000000_foundation','20260103000000_provision','20260104000000_rpc'],checks:Object.fromEntries(REQUIRED_EVIDENCE.map(k=>[k,{status:'PASS',scope:'SUPABASE_TEST',project,commit,reviewedBy:'unit-fixture',reviewedAt:'2026-12-18T00:00:00Z',path:'proof.txt',sha256:sha}]))};
  const file=join(dir,'evidence.json'),env={WMS_TEST_BANNER_BUCKET:'wms-fixture',WMS_TEST_PROJECT_REF:project,WMS_TEST_SUPABASE_URL:`https://${project}.supabase.co`,WMS_TEST_RUNTIME_DB_URL:`postgresql://wms_app_runtime:sentinel@db.${project}.supabase.co/postgres?sslmode=verify-full`};
  await writeFile(file,JSON.stringify(evidence));
  await assert.rejects(inspectReadiness({file,expectedCommit:commit,env:{}}),e=>e.code==='STORAGE_OR_PROVIDER_APPROVAL_REQUIRED');
  const result=await inspectReadiness({file,expectedCommit:commit,env});assert.equal(result.actualProbe,'NOT RUN');assert.equal(result.runtimeReadiness,'REQUIRES_OPERATOR_REVIEW');assert.ok(!JSON.stringify(result).includes('sentinel'));
  await writeFile(join(dir,'proof.txt'),'changed');await assert.rejects(inspectReadiness({file,expectedCommit:commit,env}),e=>e.code==='ARTIFACT_DRIFT');
  evidence.fixture=true;await writeFile(file,JSON.stringify(evidence));await assert.rejects(inspectReadiness({file,expectedCommit:commit,env}),e=>e.code==='APPROVAL_OR_REVISION_MISMATCH');
 }finally{await rm(dir,{recursive:true,force:true})}
});
