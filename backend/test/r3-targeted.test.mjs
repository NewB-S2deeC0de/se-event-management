import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {localEvidence} from './support/r2-evidence.mjs';
import {evidenceEligibility,captureReceipts,buildFromCaptures,normalizeContext} from '../tools/manifest-evidence.mjs';
import {fingerprint,validateManifest} from '../tools/strict-manifest.mjs';
import {makeLifecycle,phaseNames,phaseObservation,recomputeRights,validateLifecycle,projectE4} from '../tools/evidence-phases.mjs';
import {assertPolicy,wmsRoles} from '../tools/catalog-policy.mjs';
import {canonical,canonicalSet} from '../tools/strict-json.mjs';
import {digest} from '../tools/realtime-scope.mjs';
const fixture=JSON.parse(readFileSync(new URL('./fixtures/r2-local-policy.json',import.meta.url),'utf8'));
const setup=()=>localEvidence(structuredClone(fixture.pre),structuredClone(fixture.post));
function rebind({manifest:m,evidencePacket:p}){
 const receipts=captureReceipts(p.captures);m.evidence=receipts.map(c=>({stage:c.stage,rawSha256:c.rawSha256,canonicalSha256:c.canonicalSha256,source:m.baselineSource,status:'OBSERVED_NOT_APPROVED'}));
 m.evidenceBinding.captureSetSha256=fingerprint(receipts.map(({raw,...r})=>r));p.register.captures=receipts.map(({raw,...r})=>r);
 m.evidenceBinding.contextSha256=fingerprint({coverage:normalizeContext(p.context),policy:JSON.parse(p.captures.find(c=>c.stage==='E1.7.4').text).catalogPolicy});
 m.evidenceBinding.postContextSha256=fingerprint(p.postPolicy);m.evidenceBinding.lifecycleSha256=p.lifecycle.planSha256;
 for(const k of ['contextSha256','postContextSha256','lifecycleSha256'])p.register[k]=m.evidenceBinding[k];
 p.register.phaseCaptures=captureReceipts(p.phaseCaptures).map(({raw,...r})=>r);
 p.register.coverage=Object.fromEntries(Object.entries(p.context).map(([k,s])=>[k,{querySha256:s.querySha256,captureStage:s.captureStage,rowsSha256:fingerprint(canonicalSet(s.rows))}]));
 let normalized;try{normalized=validateManifest(m)}catch{normalized=m}p.register.manifestSha256=fingerprint(normalized);p.register.privateReview.manifestSha256=fingerprint(normalized);p.registerSha256=fingerprint(p.register);return {m,p};
}
function denied(x,pattern){const {m,p}=rebind(x),r=evidenceEligibility(m,p);assert.equal(r.eligible,false,r.reason);if(pattern)assert.match(r.reason,pattern);return r;}
test('R2-F01: shape-versioned absent-role E1 builds E4 independently; projected E6 is never observed',()=>{
 const {manifest:m,evidencePacket:p}=setup();assert.equal(evidenceEligibility(m,p).eligible,true);assert.equal(p.lifecycle.e1.kind,'OBSERVED');assert.equal(p.lifecycle.e1.policy.context.roles.some(r=>wmsRoles.includes(r.name)),false);assert.equal(p.lifecycle.e1.policy.functions.find(f=>f.identity==='public.rls_auto_enable()').acl.length,5);assert.equal(p.lifecycle.e4After.policy.functions.find(f=>f.identity==='public.rls_auto_enable()').acl.length,4);
 for(const k of ['e4Before','e4After','e6Expected','postExpected'])assert.equal(p.lifecycle[k].kind,'PROJECTED');for(const k of ['e5','e6','post'])assert.equal(p.lifecycle[k].kind,'PENDING');
 assert.equal(evidenceEligibility(m,p,{purpose:'E4'}).eligible,true);assert.equal(evidenceEligibility(m,p,{purpose:'MATERIALIZE'}).eligible,true);assert.equal(evidenceEligibility(m,p,{purpose:'E6'}).eligible,false);assert.equal(evidenceEligibility(m,p,{purpose:'POSTCLEANUP'}).eligible,false);
 const review=localEvidence(fixture.pre,fixture.post,{e1Observed:p.lifecycle.e1.policy,bootstrapPlan:null});assert.equal(review.evidencePacket.prePolicy,null);assert.equal(evidenceEligibility(review.manifest,review.evidencePacket,{purpose:'E4'}).eligible,true);assert.equal(evidenceEligibility(review.manifest,review.evidencePacket,{purpose:'MATERIALIZE'}).eligible,false);
 const built=buildFromCaptures(m,{captures:p.captures,context:p.context,scopeRecordBytes:p.scopeRecordBytes});assert.equal(built.prePolicy,null);assert.equal(built.lifecycle.e6Expected.kind,'PENDING');
 for(const c of p.captures.filter(c=>c.stage.startsWith('E1.')))assert.equal(JSON.parse(c.text).captureFormat,c.stage==='E1.7.4'?'wms-e1-7-4-raw/v2':`wms-e1-${c.stage.split('.')[1]}-raw/v1`);
});
test('R2-F01: fully rehashed phase swaps, invented observations, wrong source/transition and incomplete captures reject',()=>{
 for(const mutate of [p=>[p.lifecycle.e4Before,p.lifecycle.e4After]=[p.lifecycle.e4After,p.lifecycle.e4Before],p=>p.lifecycle.e6Expected.kind='OBSERVED',p=>p.lifecycle.e4After.sourceSha256='a'.repeat(64),p=>p.lifecycle.e4After.transition='SKIP_REVOKE',p=>delete p.lifecycle.e5,p=>p.captures=p.captures.filter(c=>c.stage!=='E1.5')]){const x=setup();mutate(x.evidencePacket);denied(x);}
 const x=setup(),p=x.evidencePacket,c=p.captures.find(c=>c.stage==='E1.7.4'),raw=JSON.parse(c.text);raw.catalogPolicy.context.roles.push(fixture.pre.context.roles.find(r=>r.name==='wms_app_runtime'));c.text=JSON.stringify(raw);denied(x);
});
test('R2-F01: separate phase observations bind exact raw receipts and expected transition; E6 residual gate stays blocked',()=>{
 const x=setup(),p=x.evidencePacket,rt=JSON.parse(p.captures.find(c=>c.stage==='E1.7.4').text);
 let prev='GENESIS';let seq=0;const add=(key,policy)=>{seq+=1;const raw=phaseObservation(phaseNames[key],policy,{sourceRevision:x.manifest.baselineSource,authorizationReference:'SYNTHETIC_NOT_APPROVAL',target:rt.target,identity:rt.identity,sequence:seq,previousReceiptSha256:prev});const text=JSON.stringify(raw);prev=digest(text);return {stage:phaseNames[key],text};};
 p.phaseCaptures=[add('e5',p.lifecycle.e4After.policy),add('e6',p.lifecycle.e6Expected.policy),add('post',p.lifecycle.postExpected.policy)];
 p.lifecycle=makeLifecycle(rt.catalogPolicy,digest(p.captures.find(c=>c.stage==='E1.7.4').text),{bootstrapPlan:p.lifecycle.plan.bootstrapPlan,observations:captureReceipts(p.phaseCaptures)});rebind(x);
 assert.equal(evidenceEligibility(x.manifest,p).eligible,true,JSON.stringify(evidenceEligibility(x.manifest,p)));assert.match(evidenceEligibility(x.manifest,p,{purpose:'E6'}).reason,/RESIDUAL_OWNER_DECISION/);
 const c=p.phaseCaptures[0],r=JSON.parse(c.text);r.catalogPolicy.context.roles.push(fixture.pre.context.roles.find(r=>r.name==='wms_app_runtime'));c.text=JSON.stringify(r);denied(x);
});
test('R2-F02: reviewer arbitrary caller and nested UNKNOWN probes fail after all digests are recomputed',()=>{
 for(const mutate of [c=>c.callers.rows=[{unrelated:'not a caller record'}],c=>c.dynamicPaths.rows=[{status:'UNKNOWN'}],c=>c.callers.rows.pop(),c=>c.memberships.rows.push({role:'unrelated',member:'postgres',grantor:'postgres',admin:false,set:false,inherit:false}),c=>c.dependencies.rows[0].referencedIdentity='unrelated',c=>c.sharedDependencies.rows[0].role='unrelated',c=>c.roles.scope='another scope',c=>c.schemas.captureStage='E5',c=>c.dynamicPaths.status='OBSERVED',c=>c.dynamicPaths.rows[0].assessment='UNKNOWN',c=>c.dynamicPaths.rows[0].reviewerRef='UNKNOWN',c=>c.roles.querySha256='a'.repeat(64),c=>c.storedOidPaths.rows=[{status:'OBSERVED_EMPTY'}]]){const x=setup();mutate(x.evidencePacket.context);denied(x);}
 const x=setup();x.manifest.dependencies[0].referencedIdentity='unrelated';denied(x,/DEPENDENCY_COVERAGE/);
});
test('R2-F02: legitimate bounded empty membership/default/stored paths pass without sentinels',()=>{
 const {manifest:m,evidencePacket:p}=setup();for(const k of ['memberships','defaultPrivileges','storedOidPaths']){assert.deepEqual(p.context[k].rows,[]);assert.equal(p.context[k].status,'OBSERVED');assert.match(p.context[k].querySha256,/^[a-f0-9]{64}$/u);}assert.equal(p.context.dynamicPaths.status,'REVIEWED_BOUNDED');assert.equal(evidenceEligibility(m,p).eligible,true);
});
test('R2-F03: effective Realtime USAGE rejects raw matrix probe and explicit/PUBLIC/inherited ACL projections',()=>{
 const pre=structuredClone(fixture.pre);pre.context.schemaPrivileges.find(r=>r.role==='wms_app_runtime'&&r.schema==='realtime').usage=true;assert.throws(()=>assertPolicy(pre,'B'),/UNSAFE_NAMESPACE/);
 for(const mode of ['explicit','PUBLIC','inherited']){const p=structuredClone(fixture.pre),s=p.context.schemas.find(s=>s.name==='realtime');let grantee=mode==='PUBLIC'?'PUBLIC':'wms_app_runtime';if(mode==='inherited'){grantee='bridge';p.context.roles.push({...p.context.roles.find(r=>r.name==='wms_read_owner'),name:grantee});p.context.memberships.push({role:grantee,member:'wms_app_runtime',grantor:'supabase_admin',admin:false,set:false,inherit:true});}s.acl.push({grantee,grantor:s.owner,privilege:'USAGE',grantable:false});const q=recomputeRights(p);assert.throws(()=>assertPolicy(q,'B'));}
 const x=setup();assert.equal(x.evidencePacket.lifecycle.realtimeResiduals.length,4);assert.ok(x.evidencePacket.lifecycle.realtimeResiduals.every(r=>r.disposition==='OWNER_DECISION_REQUIRED_NOT_APPROVED_SAFE'&&r.namespaceUsage===false));assert.equal(x.evidencePacket.prePolicy.functions.find(f=>f.identity.startsWith('realtime.')).acl.some(a=>a.grantee==='PUBLIC'),true);
});
test('R2-F03: stored dependency to Realtime fails policy/classifier rather than claiming namespace denial is exhaustive',()=>{
 const p=structuredClone(fixture.pre),rt=p.functions.find(f=>f.identity.startsWith('realtime.'));rt.dependencies.push({class:'pg_rewrite',identity:'rule _RETURN on view public.bridge',subid:0,referencedClass:'pg_proc',referencedIdentity:'function realtime.apply_rls(jsonb,integer)',referencedSubid:0,type:'n'});assert.throws(()=>assertPolicy(p,'B'),/REALTIME_STORED_PATH/);
});

test('R2-F02: raw dependency coverage cannot be malformed or disagree with the policy even with fresh hashes',()=>{
 for(const dependencies of [[{unrelated:'not a dependency'}],[{object_catalog:'pg_proc',object_identity:'function public.unrelated()',objsubid:0,referenced_catalog:'pg_namespace',referenced_identity:'schema public',refobjsubid:0,deptype:'n'}]]){const x=setup(),c=x.evidencePacket.captures.find(c=>c.stage==='E1.4'),r=JSON.parse(c.text);r.dependencies=dependencies;c.text=JSON.stringify(r);const p=x.evidencePacket;p.lifecycle=makeLifecycle(p.lifecycle.e1.policy,digest(p.captures.find(c=>c.stage==='E1.7.4').text),{bootstrapPlan:p.lifecycle.plan.bootstrapPlan});denied(x,/RAW_DEPENDENCY/);}
});
test('R2-F03: fully bound unsafe PUBLIC Realtime candidate fails semantic eligibility and classifier',()=>{
 const pre=structuredClone(fixture.pre),post=structuredClone(fixture.post);for(const p of [pre,post])p.context.schemas.find(s=>s.name==='realtime').acl.push({grantee:'PUBLIC',grantor:'supabase_admin',privilege:'USAGE',grantable:false});const x=localEvidence(recomputeRights(pre),recomputeRights(post));const r=evidenceEligibility(x.manifest,x.evidencePacket);assert.equal(r.eligible,false);assert.match(r.reason,/UNSAFE_NAMESPACE/);
});

test('G01: E2 plan digest is immutable while later matching observations append',()=>{
 const x=setup(),p=x.evidencePacket,planSha=p.lifecycle.planSha256,plan=structuredClone(p.lifecycle.plan);
 let previous='GENESIS';const receipts=[];for(const [sequence,key] of [[1,'e5'],[2,'e6'],[3,'post']]){const source=key==='e5'?p.lifecycle.e4After:key==='e6'?p.lifecycle.e6Expected:p.lifecycle.postExpected;const raw=phaseObservation(phaseNames[key],source.policy,{sourceRevision:x.manifest.baselineSource,authorizationReference:'SYNTHETIC_NOT_APPROVAL',target:JSON.parse(p.captures.find(c=>c.stage==='E1.7.4').text).target,identity:JSON.parse(p.captures.find(c=>c.stage==='E1.7.4').text).identity,sequence,previousReceiptSha256:previous});const text=JSON.stringify(raw);previous=digest(text);receipts.push({stage:phaseNames[key],text});}
 const next=makeLifecycle(p.lifecycle.e1.policy,p.lifecycle.e1.observationSha256,{bootstrapPlan:p.lifecycle.plan.bootstrapPlan,observations:captureReceipts(receipts)});assert.equal(next.planSha256,planSha);assert.deepEqual(next.plan,plan);assert.notEqual(next.e5.kind,'PENDING');
});

test('G02: phase receipts require monotonic sequence, receipt chain, approved window and freshness',()=>{
 const x=setup(),p=x.evidencePacket,rt=JSON.parse(p.captures.find(c=>c.stage==='E1.7.4').text);
 const stale=phaseObservation(phaseNames.e5,p.lifecycle.e4After.policy,{sourceRevision:x.manifest.baselineSource,authorizationReference:'SYNTHETIC_NOT_APPROVAL',target:rt.target,identity:rt.identity,observedAt:'2000-01-01T00:00:00.000Z',windowStart:'1999-12-31T00:00:00.000Z',windowEnd:'2000-01-02T00:00:00.000Z'});
 p.phaseCaptures=[{stage:phaseNames.e5,text:JSON.stringify(stale)}];assert.equal(evidenceEligibility(x.manifest,p).eligible,false);
});

test('G02a: rehashed stale and future receipts are rejected after register rebinding',()=>{
 const x=setup(),p=x.evidencePacket,rt=JSON.parse(p.captures.find(c=>c.stage==='E1.7.4').text);
 for(const observedAt of ['2000-01-01T00:00:00.000Z','2099-01-01T00:00:00.000Z']){
  const raw=phaseObservation(phaseNames.e5,p.lifecycle.e4After.policy,{sourceRevision:x.manifest.baselineSource,authorizationReference:'SYNTHETIC_NOT_APPROVAL',target:rt.target,identity:rt.identity,observedAt,windowStart:'1999-01-01T00:00:00.000Z',windowEnd:'2100-01-01T00:00:00.000Z'});
  p.phaseCaptures=[{stage:phaseNames.e5,text:JSON.stringify(raw)}];p.register.phaseCaptures=captureReceipts(p.phaseCaptures).map(({raw,...r})=>r);p.registerSha256=fingerprint(p.register);
  assert.match(evidenceEligibility(x.manifest,p).reason,/PHASE_OBSERVATION/);
 }
});

test('G02b: invented lifecycle observations and cleared residuals fail without receipt evidence',()=>{
 const x=setup(),p=x.evidencePacket,life=structuredClone(p.lifecycle);
 life.e5={phase:phaseNames.e5,kind:'OBSERVED',observationSha256:'0'.repeat(64),policy:life.e4After.policy};
 life.e6={phase:phaseNames.e6,kind:'OBSERVED',observationSha256:'0'.repeat(64),policy:life.e6Expected.policy};
 life.realtimeResiduals=[];p.lifecycle=life;
 assert.equal(evidenceEligibility(x.manifest,p).eligible,false);
});

test('G03: bootstrap projection preserves provider schema owners and unrelated ACL grantors',()=>{
 const x=setup(),before=x.evidencePacket.lifecycle.e1.policy,ownerMap=new Map(before.context.schemas.map(s=>[s.name,{owner:s.owner,acl:canonicalSet(s.acl)}])),projected=x.evidencePacket.lifecycle.e6Expected.policy;
 for(const s of projected.context.schemas.filter(s=>ownerMap.has(s.name))){assert.equal(s.owner,ownerMap.get(s.name).owner);assert.deepEqual(s.acl,ownerMap.get(s.name).acl);}
});
