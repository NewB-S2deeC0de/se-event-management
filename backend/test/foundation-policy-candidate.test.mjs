import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {roles,creatorRoles,assertMembershipPolicy,newOnlyProvisioning} from '../tools/foundation-policy-candidate.mjs';
const edges=roles.map(role=>({role,member:'postgres',grantor:'supabase_admin',admin:true,set:false,inherit:false}));
test('A remains default and B requires four exact retained edges',()=>{
 assert.equal(assertMembershipPolicy([]),true);assert.throws(()=>assertMembershipPolicy(edges));
 assert.equal(assertMembershipPolicy(edges,'B'),true);assert.throws(()=>assertMembershipPolicy(edges.slice(1),'B'));
 for(const key of ['member','grantor','admin','set','inherit']){
 const changed=structuredClone(edges);changed[0][key]=typeof changed[0][key]==='boolean'?!changed[0][key]:'attacker';
 assert.throws(()=>assertMembershipPolicy(changed,'B'));
 }
 assert.throws(()=>assertMembershipPolicy([...edges,edges[0]],'B'));
 assert.throws(()=>assertMembershipPolicy([...edges,{role:'attacker',member:roles[0]}],'B'));
});
test('F04 requires exact four local or six hosted creator role sets, never a count',()=>{
 const hostedEdges=creatorRoles.map(role=>({role,member:'postgres',grantor:'supabase_admin',admin:true,set:false,inherit:false}));
 const substituted=['wms_read_owner','wms_mutation_owner','wms_test_owner','wms_test_deployer'].map(role=>({role,member:'postgres',grantor:'supabase_admin',admin:true,set:false,inherit:false}));
 assert.throws(()=>assertMembershipPolicy(substituted,'B'),/Unexpected H04-B edge/);
 assert.throws(()=>assertMembershipPolicy(substituted,'B',{maintenanceBoundary:true}),/Missing retained creator edge/);
 assert.equal(assertMembershipPolicy(hostedEdges,'B',{maintenanceBoundary:true}),true);
 assert.throws(()=>assertMembershipPolicy(edges,'B',{maintenanceBoundary:true}),/Missing retained creator edge/);
 assert.throws(()=>assertMembershipPolicy(hostedEdges,'B'),/Unexpected H04-B edge/);
});
test('NEW-only candidate retires bridge without changing trigger or normalization',()=>{
 const source=readFileSync(new URL('../../database/drafts/foundation/030_provisioning.sql',import.meta.url),'utf8');
 const candidate=newOnlyProvisioning(source);
 assert.ok(!candidate.includes('CREATE FUNCTION wms.backfill_profiles'));
 assert.ok(candidate.includes('DROP FUNCTION IF EXISTS wms.backfill_profiles(boolean) RESTRICT'));
 assert.ok(candidate.includes('new.raw_user_meta_data'));assert.ok(candidate.includes("'student'"));
 assert.ok(!candidate.includes('GRANT SELECT (id,raw_user_meta_data) ON auth.users'));
});
test('NEW-only rendering rejects missing or duplicated baseline anchors',()=>{
 const source=readFileSync(new URL('../../database/drafts/foundation/030_provisioning.sql',import.meta.url),'utf8');
 const anchor='GRANT USAGE ON SCHEMA auth TO wms_provision_owner;';
 assert.throws(()=>newOnlyProvisioning(source.replace(anchor,'')));
 assert.throws(()=>newOnlyProvisioning(source+'\n'+anchor));
});
