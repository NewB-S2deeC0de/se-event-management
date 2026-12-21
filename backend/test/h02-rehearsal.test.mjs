import test from 'node:test';
import assert from 'node:assert/strict';
import {rehearseH02,snapshotSql} from '../tools/h02-rehearsal.mjs';
const acl=['PUBLIC','postgres','anon','authenticated','service_role'].map(grantee=>({grantee,grantor:'postgres',privilege:'EXECUTE',grantable:false}));
const before={identity:'public.rls_auto_enable()',owner:'postgres',definition:'fixture',config:null,securityDefiner:false,events:[],dependencies:[],sharedDependencies:[],acl};
const after={...before,acl:acl.slice(1)};
function db({drift=false,failRevoke=false}={}){const calls=[];let captures=0;return {calls,async query(sql){calls.push(sql);if(sql===snapshotSql)return {rows:[{snapshot:++captures===2?(drift?{...after,owner:'wrong'}:after):before}]};if(sql.startsWith('SELECT current_user'))return {rows:[{current_user:'postgres',session_user:'postgres',database:'postgres',version:'170012'}]};if(failRevoke&&sql.startsWith('REVOKE'))throw Error('private secret');return {rows:[]};}};}
test('missing external gate performs zero SQL',async()=>{const c=db();await assert.rejects(rehearseH02(c,{before,after}));assert.equal(c.calls.length,0);});
test('exact revoke rehearsal verifies expected delta and restore, always rolls back',async()=>{const c=db();const r=await rehearseH02(c,{before,after,gateVerified:true});assert.equal(r.committed,false);assert.equal(c.calls.at(-1),'ROLLBACK');assert.ok(c.calls.includes('ROLLBACK TO SAVEPOINT h02_restore'));assert.ok(!c.calls.includes('COMMIT'));});
test('unexpected after drift fails and rolls back',async()=>{const c=db({drift:true});await assert.rejects(rehearseH02(c,{before,after,gateVerified:true}));assert.equal(c.calls.at(-1),'ROLLBACK');});
test('permission failure rolls back',async()=>{const c=db({failRevoke:true});await assert.rejects(rehearseH02(c,{before,after,gateVerified:true}));assert.equal(c.calls.at(-1),'ROLLBACK');});
test('wrong PUBLIC grantor rejected before transaction',async()=>{const c=db();await assert.rejects(rehearseH02(c,{before:{...before,acl:[{...acl[0],grantor:'other'},...acl.slice(1)]},after,gateVerified:true}));assert.equal(c.calls.length,0);});
