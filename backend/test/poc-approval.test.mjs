import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkoutRevision} from '../tools/build-provenance.mjs';
import {approvedReadOnlyConfig,pocInventory} from '../tools/poc-readonly.mjs';
test('WP4 remote PoC preparation never accepts absent/fixture/operator-mismatched target as approval',()=>{
 for(const approval of [undefined,{}, {version:1,fixture:true}])assert.throws(()=>approvedReadOnlyConfig(approval,{}));
 assert.ok(pocInventory['POC-04']&&pocInventory['POC-06-storage']&&pocInventory['POC-06-db']);
 const project='abcdefghijklmnopqrst',env={WMS_TEST_PROJECT_REF:project,WMS_TEST_RUNTIME_DB_URL:`postgresql://wms_app_runtime:fixture@db.${project}.supabase.co/postgres?sslmode=verify-full`,WMS_TEST_SUPABASE_URL:`https://${project}.supabase.co`};
 const approved={version:1,environment:'isolated-test',approvedReadOnly:true,operator:'unit-only',foundationEvidenceRef:'unit-only',commit:checkoutRevision(),deployedDatabaseRevision:'b'.repeat(40),deployedDatabaseReviewedBy:'unit-only',project,transport:'direct',databaseHost:`db.${project}.supabase.co`,databasePort:'5432',tlsPolicy:'verify-full'};
 assert.throws(()=>approvedReadOnlyConfig(approved,env),e=>e.code==='APPROVED_ACTORS_REQUIRED');
 assert.throws(()=>approvedReadOnlyConfig({...approved,project:'z'.repeat(20)},env),e=>e.code==='APPROVAL_TARGET_OR_TLS_MISMATCH');
 const actors={student:'11111111-1111-4111-8111-111111111111',organizer:'22222222-2222-4222-8222-222222222222'};const configured={...env,WMS_TEST_SUPABASE_ANON_KEY:'fixture',WMS_TEST_STUDENT_ID:actors.student,WMS_TEST_ORGANIZER_ID:actors.organizer,WMS_TEST_STUDENT_TOKEN:'fixture-student',WMS_TEST_ORGANIZER_TOKEN:'fixture-organizer'};
 assert.throws(()=>approvedReadOnlyConfig(approved,configured),e=>e.code==='APPROVED_ACTOR_SCOPE_MISMATCH');assert.equal(approvedReadOnlyConfig({...approved,actors},configured).project,project);
 assert.throws(()=>approvedReadOnlyConfig({...approved,actors,commit:'a'.repeat(40)},configured),e=>e.code==='EXECUTING_REVISION_MISMATCH');
 assert.throws(()=>approvedReadOnlyConfig({...approved,actors,deployedDatabaseRevision:undefined},configured),e=>e.code==='DEPLOYED_REVISION_ATTESTATION_REQUIRED');
 for(const field of ['transport','databaseHost','databasePort','tlsPolicy'])assert.throws(()=>approvedReadOnlyConfig({...approved,actors,[field]:'mismatch'},configured),e=>e.code==='APPROVAL_TARGET_OR_TLS_MISMATCH');
 for(const suffix of ['&sslmode=require','&sslmode=verify-full'])assert.throws(()=>approvedReadOnlyConfig({...approved,actors},{...configured,WMS_TEST_RUNTIME_DB_URL:env.WMS_TEST_RUNTIME_DB_URL+suffix}),e=>e.code==='TEST_TLS_POLICY_MISMATCH');
});

test('U28-02 actual read-only CLI rejects approval for another checkout before connecting',async()=>{
 const {mkdtemp,writeFile,rm}=await import('node:fs/promises');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const {execFile}=await import('node:child_process');const {promisify}=await import('node:util');
 const dir=await mkdtemp(join(tmpdir(),'wms-poc-revision-'));try{
  const file=join(dir,'approval.json');await writeFile(file,JSON.stringify({version:1,environment:'isolated-test',approvedReadOnly:true,operator:'unit-only',foundationEvidenceRef:'unit-only',commit:'0'.repeat(40)}));
  await assert.rejects(promisify(execFile)(process.execPath,['tools/poc-readonly.mjs',file],{cwd:new URL('..',import.meta.url),env:{PATH:process.env.PATH},timeout:5000}),error=>error.code===2&&JSON.parse(error.stdout.trim()).code==='EXECUTING_REVISION_MISMATCH');
 }finally{await rm(dir,{recursive:true,force:true})}
});
