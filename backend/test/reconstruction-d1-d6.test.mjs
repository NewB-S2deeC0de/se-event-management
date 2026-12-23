import {test} from 'node:test';
import assert from 'node:assert/strict';
import {projectBootstrap} from '../tools/evidence-phases.mjs';
import {assertMembershipPolicy,creatorRoles} from '../tools/foundation-policy-candidate.mjs';

const empty={actors:[],context:{roles:[],schemas:[],memberships:[],schemaPrivileges:[],effectivePrivileges:[],defaultPrivileges:[]},functions:[]};
const plan={policy:'B',owner:'wms_test_owner',deployer:'wms_test_deployer',grantor:'supabase_admin',maintenanceBoundary:true};

test('D1/D2/D5 projects six creator ADMIN edges with distinct grantor policy',()=>{
 const p=projectBootstrap(empty,plan);
 assert.deepEqual(p.context.roles.filter(r=>creatorRoles.includes(r.name)).map(r=>r.name).sort(),[...creatorRoles].sort());
 assert.equal(p.context.memberships.filter(e=>e.grantor==='supabase_admin'&&e.admin===true).length,6);
 assert.ok(p.context.memberships.filter(e=>e.admin===true).every(e=>e.set===false&&e.inherit===false));
});

test('D4 rejects temporary SET delegation as a retained creator edge',()=>{
 assert.throws(()=>assertMembershipPolicy([
  {role:'wms_test_owner',member:'postgres',grantor:'postgres',admin:false,set:true,inherit:false}
 ],'B'),/Unexpected H04-B edge/);
});

test('D6 rejects runtime membership into maintenance boundary',()=>{
 assert.throws(()=>assertMembershipPolicy([
  {role:'wms_test_owner',member:'wms_app_runtime',grantor:'postgres',admin:false,set:true,inherit:true}
 ],'B'),/Unexpected H04-B edge/);
});
