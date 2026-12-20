import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {inventoryConfig,inventoryExitCode,runInventoryCli} from '../tools/acl-inventory.mjs';
import {checkoutRevision} from '../tools/build-provenance.mjs';
test('DEC-06 inventory blocks absent/unapproved/mismatched target principal and TLS without guessing',()=>{
 const project='abcdefghijklmnopqrst',env={WMS_TEST_PROJECT_REF:project,WMS_TEST_SUPABASE_URL:`https://${project}.supabase.co`,WMS_TEST_MAINTENANCE_DB_URL:`postgresql://maintenance:fixture@db.${project}.supabase.co/postgres?sslmode=verify-full`};
 const a={version:1,environment:'isolated-test',scope:'preinstall-catalog',approvedReadOnly:true,operator:'unit-only',principal:'maintenance',maintenancePrincipal:'maintenance',deploymentPrincipal:'deployer',project,databaseHost:`db.${project}.supabase.co`,databasePort:'5432',transport:'direct',tlsPolicy:'verify-full',commit:checkoutRevision()};
 assert.equal(inventoryConfig(a,env).target.principal,'maintenance');
 for(const approval of [undefined,{}, {...a,fixture:true},{...a,project:'z'.repeat(20)},{...a,principal:'postgres'},{...a,scope:'mutations'},{...a,databasePort:'6543'}])assert.throws(()=>inventoryConfig(approval,env));
 for(const suffix of ['&sslmode=require','&sslmode=verify-full','&options=evil'])assert.throws(()=>inventoryConfig(a,{...env,WMS_TEST_MAINTENANCE_DB_URL:env.WMS_TEST_MAINTENANCE_DB_URL+suffix}));
 assert.throws(()=>inventoryConfig({...a,commit:'0'.repeat(40)},env),e=>e.code==='SOURCE_REVISION_MISMATCH');
});
test('DEC-06 actual CLI with no target fails before any network access',async()=>{
 await assert.rejects(promisify(execFile)(process.execPath,['tools/acl-inventory.mjs'],{cwd:new URL('..',import.meta.url),env:{PATH:process.env.PATH},timeout:5000}),e=>e.code===2&&JSON.parse(e.stdout.trim()).status==='BLOCKED_TARGET'&&!e.stdout.includes('postgresql://'));
});

test('I28-02 CLI exits zero only for complete advisory eligibility; failures sanitized',async()=>{
 for(const status of ['ELIGIBLE_FOR_POLICY_REVIEW','DRIFT','BLOCKED_TARGET','INSUFFICIENT_AUTHORITY','UNEXPECTED',undefined]){
  const result={status,observed:{visibility:{dependencies:true,memberships:true,settings:true}}},expected=status==='ELIGIBLE_FOR_POLICY_REVIEW'?0:2;let captured;
  assert.equal(inventoryExitCode(result),expected);
  assert.equal(await runInventoryCli(['fixture'],{},{read:async()=> '{}',run:async()=>result,write:r=>captured=r}),expected);assert.deepEqual(captured,result);
 }
 assert.equal(inventoryExitCode({status:'ELIGIBLE_FOR_POLICY_REVIEW',observed:'INCOMPLETE'}),2);
 let captured;assert.equal(await runInventoryCli(['fixture'],{},{read:async()=>{throw new Error('secret connection text')},write:r=>captured=r}),2);
 assert.equal(captured.status,'INSUFFICIENT_AUTHORITY');assert.equal(captured.code,'INVENTORY_FAILED');assert.ok(!JSON.stringify(captured).includes('secret'));
});
