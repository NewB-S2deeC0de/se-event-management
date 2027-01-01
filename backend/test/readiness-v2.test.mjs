import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {inspectReadinessV2} from '../tools/readiness-v2.mjs';
import {REQUIRED_EVIDENCE,REQUIRED_ROUTINES} from '../tools/readiness.mjs';

test('readiness v2 preserves all evidence groups and rejects automatic inheritance',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'wms-readiness-v2-'));try{
    const proof='criterion-specific disposable qualification';const proofSha=createHash('sha256').update(proof).digest('hex');await writeFile(join(dir,'proof.txt'),proof);
    const commit='f'.repeat(40),project='abcdefghijklmnopqrst';const env={WMS_TEST_PROJECT_REF:project,WMS_TEST_SUPABASE_URL:`https://${project}.supabase.co`,WMS_TEST_RUNTIME_DB_URL:`postgresql://wms_app_runtime@db.${project}.supabase.co/postgres?sslmode=verify-full`};
    const target={project,transport:'direct',databaseHost:`db.${project}.supabase.co`,databasePort:'5432',tlsPolicy:'verify-full'};
    const item={...target,status:'PASS',scope:'SUPABASE_TEST',provenance:'EXACT_CURRENT_SOURCE',commit,reviewedBy:'reviewed-fixture',reviewedAt:'2027-01-01T00:00:00Z',path:'proof.txt',sha256:proofSha};
    const evidence={format:'wms-readiness/v2',version:2,environment:'isolated-test',commit,sourceBinding:{currentCommit:commit,relation:'EXACT_CURRENT_SOURCE'},target,runtimeRole:'wms_app_runtime',routines:REQUIRED_ROUTINES,provenancePolicy:{automaticInheritance:false,effectRelationRequired:true,hostedCannotBeSatisfiedByLocal:true},checks:Object.fromEntries(REQUIRED_EVIDENCE.map(name=>[name,{...item}])),criteria:[{...item,id:'portable-A-qualification',evidenceReference:'proof.txt',requiredForRelease:false}],releaseApproval:'NOT_GRANTED',targetAuthorization:'FIXTURE_ONLY'};
    const file=join(dir,'readiness.json');await writeFile(file,JSON.stringify(evidence));const result=await inspectReadinessV2({file,expectedCommit:commit,env});assert.equal(result.status,'READINESS_V2_INTEGRITY_PASS');assert.equal(result.evidenceGroups,12);assert.equal(result.hostedEvidenceNotInferred,true);
    const inherited={...evidence,checks:{...evidence.checks,poc01:{...item,provenance:'IMMUTABLE_INHERITED',commit:'e'.repeat(40),originalCommit:'e'.repeat(40),inheritanceRelation:'AUTOMATIC'}}};await writeFile(file,JSON.stringify(inherited));await assert.rejects(inspectReadinessV2({file,expectedCommit:commit,env}),e=>e.code==='AUTOMATIC_INHERITANCE_REJECTED');
    const partial={...evidence,criteria:[{...evidence.criteria[0],status:'PARTIAL',requiredForRelease:true}]};await writeFile(file,JSON.stringify(partial));await assert.rejects(inspectReadinessV2({file,expectedCommit:commit,env}),e=>e.code==='RELEASE_CRITERION_INCOMPLETE');
  }finally{await rm(dir,{recursive:true,force:true})}
});
