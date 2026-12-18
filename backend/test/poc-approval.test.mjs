import {test} from 'node:test';
import assert from 'node:assert/strict';
import {approvedReadOnlyConfig,pocInventory} from '../tools/poc-readonly.mjs';
test('WP4 remote PoC preparation never accepts absent/fixture/operator-mismatched target as approval',()=>{
 for(const approval of [undefined,{}, {version:1,fixture:true}])assert.throws(()=>approvedReadOnlyConfig(approval,{}));
 assert.ok(pocInventory['POC-04']&&pocInventory['POC-06-storage']&&pocInventory['POC-06-db']);
 const project='abcdefghijklmnopqrst',env={WMS_TEST_PROJECT_REF:project,WMS_TEST_RUNTIME_DB_URL:`postgresql://wms_app_runtime:fixture@db.${project}.supabase.co/postgres?sslmode=verify-full`,WMS_TEST_SUPABASE_URL:`https://${project}.supabase.co`};
 const approved={version:1,environment:'isolated-test',approvedReadOnly:true,operator:'unit-only',foundationEvidenceRef:'unit-only',commit:'a'.repeat(40),project,transport:'direct'};
 assert.throws(()=>approvedReadOnlyConfig(approved,env),e=>e.code==='APPROVED_ACTORS_REQUIRED');
 assert.throws(()=>approvedReadOnlyConfig({...approved,project:'z'.repeat(20)},env),e=>e.code==='APPROVAL_TARGET_OR_TLS_MISMATCH');
});
