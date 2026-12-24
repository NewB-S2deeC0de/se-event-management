import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {projectBootstrap,makeLifecycle,phaseNames,phaseObservation,validateLifecycle} from '../tools/evidence-phases.mjs';
import {assertMembershipPolicy,creatorRoles} from '../tools/foundation-policy-candidate.mjs';
import {acceptExactRealtimeResiduals,approvedRealtimeResidualAcceptance} from '../tools/realtime-deny.mjs';
import {assertPolicy} from '../tools/catalog-policy.mjs';
import {evidenceEligibility,captureReceipts} from '../tools/manifest-evidence.mjs';
import {materializeVerifiedFoundation} from '../tools/materialize-foundation-candidate.mjs';
import {fingerprint} from '../tools/strict-manifest.mjs';
import {digest} from '../tools/realtime-scope.mjs';
import {localEvidence} from './support/r2-evidence.mjs';

const empty={actors:[],context:{roles:[],schemas:[],memberships:[],schemaPrivileges:[],effectivePrivileges:[],defaultPrivileges:[]},functions:[]};
const plan={policy:'B',owner:'wms_test_owner',deployer:'wms_test_deployer',grantor:'supabase_admin',maintenanceBoundary:true};
const rtFn={identity:'realtime.apply_rls(wal jsonb, max_record_bytes integer)',owner:'supabase_realtime_admin',securityDefiner:false,dependencies:[]};
const fixture=JSON.parse(readFileSync(new URL('./fixtures/r2-local-policy.json',import.meta.url),'utf8'));
const sources=Object.fromEntries([['roles','foundation/010_roles_acl.sql'],['helpers','foundation/020_shared_helpers.sql'],['provisioning','foundation/030_provisioning.sql'],['routines','issue3/040_routines.sql']].map(([k,p])=>[k,readFileSync(new URL('../../database/drafts/'+p,import.meta.url),'utf8')]));

test('D1/D2/D5 projects six creator ADMIN edges with distinct grantor policy',()=>{
 const p=projectBootstrap(empty,plan);
 assert.deepEqual(p.context.roles.filter(r=>creatorRoles.includes(r.name)).map(r=>r.name).sort(),[...creatorRoles].sort());
 assert.equal(p.context.memberships.filter(e=>e.grantor==='supabase_admin'&&e.admin===true).length,6);
 assert.ok(p.context.memberships.filter(e=>e.admin===true).every(e=>e.set===false&&e.inherit===false));
 assert.equal(p.context.memberships.filter(e=>e.role===plan.owner&&e.member===plan.deployer&&e.grantor==='postgres'&&e.set===true&&e.admin===false&&e.inherit===false).length,1);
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

test('D3 accepts only the exact four residual identities and bounded namespace state',()=>{
 const p=projectBootstrap(empty,plan);
 const policy={...p,functions:[rtFn],context:{...p.context,effectivePrivileges:creatorRoles.slice(0,4).map(role=>({role,signature:rtFn.identity,execute:true,grantable:false})),schemaPrivileges:creatorRoles.slice(0,4).map(role=>({role,schema:'realtime',usage:false,create:false}))}};
 const accepted=acceptExactRealtimeResiduals(policy,approvedRealtimeResidualAcceptance);
 assert.equal(accepted.length,4);assert.ok(accepted.every(r=>r.acceptanceBound));
 assert.throws(()=>acceptExactRealtimeResiduals({...policy,context:{...policy.context,effectivePrivileges:policy.context.effectivePrivileges.slice(1)}},approvedRealtimeResidualAcceptance),/REALTIME_RESIDUAL_SET/);
 assert.throws(()=>acceptExactRealtimeResiduals({...policy,context:{...policy.context,effectivePrivileges:policy.context.effectivePrivileges.map((r,i)=>i===0?{...r,grantable:true}:r)}},approvedRealtimeResidualAcceptance),/REALTIME_RESIDUAL_SET/);
 assert.throws(()=>acceptExactRealtimeResiduals({...policy,context:{...policy.context,schemaPrivileges:policy.context.schemaPrivileges.map((r,i)=>i===0?{...r,create:true}:r)}},approvedRealtimeResidualAcceptance),/REALTIME_RESIDUAL_SET/);
 assert.throws(()=>acceptExactRealtimeResiduals({...policy,context:{...policy.context,schemaPrivileges:policy.context.schemaPrivileges.map((r,i)=>i===0?{...r,usage:true}:r)}},approvedRealtimeResidualAcceptance),/REALTIME_RESIDUAL_SET/);
 assert.throws(()=>acceptExactRealtimeResiduals(policy,{...approvedRealtimeResidualAcceptance,roles:creatorRoles.slice(0,3)}),/REALTIME_ACCEPTANCE_REQUIRED/);
 assert.throws(()=>acceptExactRealtimeResiduals({...policy,functions:[{...rtFn,owner:'postgres'}]},approvedRealtimeResidualAcceptance),/REALTIME_RESIDUAL_SET/);
 assert.throws(()=>acceptExactRealtimeResiduals({...policy,functions:[{...rtFn,dependencies:[{referencedClass:'pg_proc',referencedIdentity:'function realtime.apply_rls(jsonb,integer)'}]}]},approvedRealtimeResidualAcceptance),/REALTIME_RESIDUAL_SET/);
});

test('Hosted lifecycle rehearsal separates provenance and enforces F02/F03/F04 end to end',()=>{
 const authorizedSourceRevision='b'.repeat(40);
 const baseLocal=localEvidence(structuredClone(fixture.pre),structuredClone(fixture.post));
 const e1Observed=structuredClone(baseLocal.evidencePacket.lifecycle.e1.policy);
 const hostedPlan={...plan,realtimeAcceptance:approvedRealtimeResidualAcceptance};
 const x=localEvidence(structuredClone(fixture.pre),structuredClone(fixture.post),{e1Observed,bootstrapPlan:hostedPlan,authorizedSourceRevision});
 assert.deepEqual(evidenceEligibility(x.manifest,x.evidencePacket,{purpose:'REVIEW'}),{eligible:true,status:'ELIGIBLE_LOCAL_FIXTURE',releaseAuthorized:false});
 assert.deepEqual(evidenceEligibility(x.manifest,x.evidencePacket,{purpose:'MATERIALIZE'}),{eligible:true,status:'ELIGIBLE_LOCAL_FIXTURE',releaseAuthorized:false});
 const rendered=materializeVerifiedFoundation({sources,manifestText:JSON.stringify(x.manifest),expectedManifestSha256:fingerprint(x.manifest),evidencePacket:x.evidencePacket,policy:'B',localFixture:true});
 assert.equal(rendered.receipt.conditionalResidualAcceptanceSha256,fingerprint(approvedRealtimeResidualAcceptance));
 assert.equal(rendered.receipt.realtimeResiduals.length,4);
 assert.ok(rendered.receipt.realtimeResiduals.every(r=>r.acceptanceBound===true));

 // Observe E5 -> E6 -> POSTCLEANUP signed with authorizedSourceRevision (different from baselineSource).
 const p=x.evidencePacket,rt=JSON.parse(p.captures.find(c=>c.stage==='E1.7.4').text);
 let prev='GENESIS',seq=0;
 const add=(key,policy)=>{seq+=1;const raw=phaseObservation(phaseNames[key],policy,{sourceRevision:authorizedSourceRevision,authorizationReference:'SYNTHETIC_NOT_APPROVAL',target:rt.target,identity:rt.identity,sequence:seq,previousReceiptSha256:prev});const text=JSON.stringify(raw);prev=digest(text);return {stage:phaseNames[key],text};};
 p.phaseCaptures=[add('e5',p.lifecycle.e4After.policy),add('e6',p.lifecycle.e6Expected.policy),add('post',p.lifecycle.postExpected.policy)];
 p.lifecycle=makeLifecycle(rt.catalogPolicy,digest(p.captures.find(c=>c.stage==='E1.7.4').text),{bootstrapPlan:hostedPlan,observations:captureReceipts(p.phaseCaptures)});
 p.register.phaseCaptures=captureReceipts(p.phaseCaptures).map(({raw,...r})=>r);
 p.registerSha256=fingerprint(p.register);
 assert.equal(evidenceEligibility(x.manifest,p,{purpose:'E6'}).eligible,true);
 assert.equal(evidenceEligibility(x.manifest,p,{purpose:'POSTCLEANUP'}).eligible,true);

 // F03 negatives: wrong temp grantor in Hosted E6; retained temp edge at POSTCLEANUP.
 const badGrantorE6=structuredClone(p.lifecycle.e6Expected.policy);
 badGrantorE6.context.memberships.find(e=>e.role===plan.owner&&e.member===plan.deployer).grantor='supabase_admin';
 assert.throws(()=>assertPolicy(badGrantorE6,'B',{phase:'E6',bootstrapPlan:hostedPlan}),/TEMPORARY_SET_EDGE/);
 const residualEdgePost=structuredClone(p.lifecycle.postExpected.policy);
 residualEdgePost.context.memberships.push({role:plan.owner,member:plan.deployer,grantor:'postgres',admin:false,set:true,inherit:false});
 assert.throws(()=>assertPolicy(residualEdgePost,'B',{phase:'POSTCLEANUP',bootstrapPlan:hostedPlan}),/TEMPORARY_SET_EDGE/);

 // Provenance negatives: wrong historical E1.2 baselineSourceRevision; mismatched E1.7.4 authorizedSourceRevision.
 const wrongHist=structuredClone(p);
 const e12=wrongHist.captures.find(c=>c.stage==='E1.2'),e12Raw=JSON.parse(e12.text);e12Raw.baselineSourceRevision='c'.repeat(40);e12.text=JSON.stringify(e12Raw);
 assert.equal(evidenceEligibility(x.manifest,wrongHist,{purpose:'REVIEW'}).eligible,false);
 const wrongAuth=structuredClone(p);
 const rtCap=wrongAuth.captures.find(c=>c.stage==='E1.7.4'),rtRaw=JSON.parse(rtCap.text);rtRaw.authorizedSourceRevision='c'.repeat(40);rtCap.text=JSON.stringify(rtRaw);
 assert.equal(evidenceEligibility(x.manifest,wrongAuth,{purpose:'REVIEW'}).eligible,false);
});

test('Hosted maintenanceBoundary preserves implicit pg_database_owner CREATE and grantor on public schema',()=>{
 const baseLocal=localEvidence(structuredClone(fixture.pre),structuredClone(fixture.post));
 const e1=structuredClone(baseLocal.evidencePacket.lifecycle.e1.policy);
 const pub=e1.context.schemas.find(s=>s.name==='public');
 pub.owner='pg_database_owner';
 pub.acl=[
  {grantee:'PUBLIC',grantor:'pg_database_owner',privilege:'USAGE',grantable:false},
  {grantee:'pg_database_owner',grantor:'pg_database_owner',privilege:'CREATE',grantable:false},
  {grantee:'pg_database_owner',grantor:'pg_database_owner',privilege:'USAGE',grantable:false},
  {grantee:'postgres',grantor:'pg_database_owner',privilege:'USAGE',grantable:false},
 ];
 e1.context.schemaPrivileges=e1.context.schemaPrivileges.map(r=>r.role==='postgres'&&r.schema==='public'?{...r,usage:true,create:true}:r);
 const life=makeLifecycle(e1,'0'.repeat(64),{bootstrapPlan:{...plan,realtimeAcceptance:approvedRealtimeResidualAcceptance}});
 assert.deepEqual(life.e6Expected.policy.context.schemaPrivileges.find(r=>r.role==='postgres'&&r.schema==='public'),{create:true,role:'postgres',schema:'public',usage:true});
 assert.deepEqual(life.postExpected.policy.context.schemaPrivileges.find(r=>r.role==='postgres'&&r.schema==='public'),{create:true,role:'postgres',schema:'public',usage:true});
 const postPub=life.postExpected.policy.context.schemas.find(s=>s.name==='public');
 for(const role of creatorRoles.slice(0,4)){
  assert.ok(postPub.acl.some(a=>a.grantee===role&&a.privilege==='USAGE'&&a.grantor==='pg_database_owner'&&a.grantable===false),role);
 }
});
