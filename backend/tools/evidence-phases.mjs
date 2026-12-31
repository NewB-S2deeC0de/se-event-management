// Lifecycle forecasts are never observations or authorization.
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {digest} from './realtime-scope.mjs';
import {realtimeResiduals,acceptExactRealtimeResiduals} from './realtime-deny.mjs';
import {canonical,canonicalSet,fixedKeys} from './strict-json.mjs';
import {fingerprint,projectH02} from './strict-manifest.mjs';
import {normalizeSnapshot,snapshotFunction} from './h02-rehearsal.mjs';
import {normalizeCatalogContext,assertPolicy,wmsRoles,projectCleanup} from './catalog-policy.mjs';
import {creatorRoles} from './foundation-policy-candidate.mjs';
export const phaseNames={e1:'E1_OBSERVED_PREINSTALL',e4Before:'E4_BEFORE',e4After:'E4_EXPECTED_AFTER',e5:'E5_OBSERVED_AFTER',e6Expected:'E6_EXPECTED_BOOTSTRAP',e6:'E6_OBSERVED_BOOTSTRAP',postExpected:'POSTCLEANUP_EXPECTED',post:'POSTCLEANUP_OBSERVED'};
export const transitionSourceNames=Object.freeze([
 'evidence-phases.mjs',
 'catalog-policy.mjs',
 'semantic-coverage.mjs',
 'manifest-evidence.mjs',
 'realtime-deny.mjs',
 'test-operation-gates.mjs',
 'prepare-foundation-candidate.mjs',
]);
const SOURCE_ROOT=fileURLToPath(new URL('../../',import.meta.url));
export const historicalSourceProvenance=Object.freeze({
 'evidence-phases.mjs':Object.freeze({source:'9466a428641fd910265d9cd49cca285b92b1c63a',sha256:'d6b50c9eb1326bd5ae5fec0b4e4580f762c181aaddcdda02a1c303d0b3dccdca'}),
 'catalog-policy.mjs':Object.freeze({source:'0065b811a3bc4f5f0898019afeb2ccb11e4897db',sha256:'346ea6af7e81af8f3fb91d476f2fee3f6e30586c55154a7bd21d9984ef6fe4ae'}),
 'semantic-coverage.mjs':Object.freeze({source:'4fee0196e666d1d997da3f4301a24781e135c33d',sha256:'bf6e5f171912d26a052c5be271ac50dcd7702485094f8be7c909b593ba9b7c25'}),
 'manifest-evidence.mjs':Object.freeze({source:'e01c4e5499ab4555be48eb67645516eca8db05e8',sha256:'8904140085d0c8475009011912cf5ae9b68b2bbc924fab26504f91751dd281bd'}),
 'realtime-deny.mjs':Object.freeze({source:'0065b811a3bc4f5f0898019afeb2ccb11e4897db',sha256:'bace664373df8db56143a6cc257728cfee4a69eb959b64f601cca19adb781b5e'}),
 'test-operation-gates.mjs':Object.freeze({source:'a2b2820289b1abbbe7c8d7954dc13ef48685144d',sha256:'b3319dafde5d9b7b3a3aa8807a9a57c38ae709adc382aa08483195b5c8a25f19'}),
 'prepare-foundation-candidate.mjs':Object.freeze({source:'a2b2820289b1abbbe7c8d7954dc13ef48685144d',sha256:'8ae265f631968959b0bb4c1783caf7c15f849f33e5a0e9539cfb79e47ddac856'}),
});
const need=(b,s)=>{if(!b)throw Error(s);};
export function normalizePolicy(p){fixedKeys(p,['actors','context','functions']);return {actors:canonicalSet(p.actors),context:normalizeCatalogContext(p.context),functions:canonicalSet(p.functions.map(normalizeSnapshot))};}
export function samePolicy(a,b){return canonical(normalizePolicy(a))===canonical(normalizePolicy(b));}
export function inheritedRoles(context,name){const found=new Set([name]);let changed=true;while(changed){changed=false;for(const e of context.memberships)if(e.inherit&&found.has(e.member)&&!found.has(e.role)){found.add(e.role);changed=true;}}return found;}
export function privileges(context,name,owner,acl){const r=context.roles.find(r=>r.name===name),parents=inheritedRoles(context,name);const grants=acl.filter(a=>a.grantee==='PUBLIC'||parents.has(a.grantee));return {execute:!!r?.super||grants.some(a=>a.privilege==='EXECUTE'),grantable:!!r?.super||parents.has(owner)||grants.some(a=>a.privilege==='EXECUTE'&&a.grantable)};}
export function recomputeRights(policy){
 const p=normalizePolicy(policy),c=p.context;
 c.schemaPrivileges=canonicalSet(c.roles.flatMap(r=>c.schemas.map(s=>{const parents=inheritedRoles(c,r.name),a=s.acl.filter(a=>a.grantee==='PUBLIC'||parents.has(a.grantee));return {role:r.name,schema:s.name,usage:r.super||a.some(a=>a.privilege==='USAGE'),create:r.super||a.some(a=>a.privilege==='CREATE')};})));
 c.effectivePrivileges=canonicalSet(c.roles.flatMap(r=>p.functions.map(f=>({role:r.name,signature:f.identity,...privileges(c,r.name,f.owner,f.acl)}))));
 return normalizePolicy(p);
}
export const currentTransitionSources=()=>Object.fromEntries(transitionSourceNames.map(name=>[name,digest(readFileSync(new URL(name,import.meta.url)))]));
const historicalBlob=(source,name)=>execFileSync('git',['-C',SOURCE_ROOT,'cat-file','blob',`${source}:backend/tools/${name}`]);
export function verifyHistoricalTransitionSources(recorded,{currentSource,readBlob=historicalBlob}={}){
 fixedKeys(recorded,transitionSourceNames);
 need(typeof currentSource==='string'&&/^[a-f0-9]{40}$/u.test(currentSource),'HISTORICAL_CURRENT_SOURCE');
 const current=currentTransitionSources();
 const entries=transitionSourceNames.map(name=>{
  const expected=historicalSourceProvenance[name];
  need(expected,'HISTORICAL_SOURCE_PROVENANCE_MISSING');
  const bytes=readBlob(expected.source,name),actual=digest(bytes);
  need(actual===expected.sha256&&recorded[name]===expected.sha256,'HISTORICAL_SOURCE_BYTES_MISMATCH');
  return {name,source:expected.source,recordedSha256:recorded[name],historicalBytesSha256:actual,currentSha256:current[name],changed:recorded[name]!==current[name]};
 });
 return {status:'HISTORICAL_TRANSITION_SOURCES_VERIFIED',currentSource,entries,recorded:{...recorded},current};
}
export function projectE4(observed){
 const p=normalizePolicy(observed),f=p.functions.find(f=>f.identity==='public.rls_auto_enable()');need(f,'H02_MISSING');const after=projectH02(snapshotFunction(f));f.acl=after.acl;f.rawAcl=after.rawAcl;
 const projected=recomputeRights(p);projected.context.schemaPrivileges=p.context.schemaPrivileges;projected.context.effectivePrivileges=canonicalSet(p.context.effectivePrivileges.map(r=>r.signature==='public.rls_auto_enable()'?projected.context.effectivePrivileges.find(q=>q.role===r.role&&q.signature===r.signature):r));return normalizePolicy(projected);
}
const profile=(name,login,createRole=false)=>({name,login,super:false,bypass:false,createRole,createDb:false,inherit:false,replication:false,config:null});
export function validateBootstrapPlan(plan){if(!Object.hasOwn(plan,'maintenanceBoundary'))plan.maintenanceBoundary=false;if(!Object.hasOwn(plan,'realtimeAcceptance'))plan.realtimeAcceptance=null;fixedKeys(plan,['policy','owner','deployer','grantor','maintenanceBoundary','realtimeAcceptance']);need(['A','B'].includes(plan.policy)&&typeof plan.maintenanceBoundary==='boolean'&&plan.grantor==='supabase_admin'&&[plan.owner,plan.deployer].every(n=>typeof n==='string'&&/^\w{1,63}$/u.test(n))&&plan.owner!==plan.deployer&&[plan.owner,plan.deployer].every(n=>![...wmsRoles,'postgres','supabase_admin','anon','authenticated','service_role','dashboard_user','authenticator','supabase_auth_admin','supabase_realtime_admin'].includes(n)),'BOOTSTRAP_PLAN');return plan;}
export function projectBootstrap(after,plan){
 validateBootstrapPlan(plan);const p=normalizePolicy(after),c=p.context;need(!c.roles.some(r=>wmsRoles.includes(r.name)),'BOOTSTRAP_SOURCE_ROLES_PRESENT');
 for(const r of [profile(plan.owner,false),profile(plan.deployer,true,true)]){const old=c.roles.find(x=>x.name===r.name);if(old)need(canonical(old)===canonical(r),'BOOTSTRAP_ACTOR_PROFILE');else c.roles.push(r);}
 const retained=plan.maintenanceBoundary===true?creatorRoles:wmsRoles;
 c.roles.push(...retained.filter(n=>n!==plan.owner&&n!==plan.deployer).map(n=>profile(n,n==='wms_app_runtime')));
 if(plan.policy==='B')c.memberships.push(...retained.map(role=>({role,member:'postgres',grantor:plan.grantor,admin:true,set:false,inherit:false})));
 const tempGrantor=plan.maintenanceBoundary===true?'postgres':plan.grantor;
 const edge={role:plan.owner,member:plan.deployer,grantor:tempGrantor,admin:false,set:true,inherit:false};if(!c.memberships.some(e=>canonical(e)===canonical(edge)))c.memberships.push(edge);
 // Provider-owned schemas are never transferred as part of the candidate.
 // The exact owner and grantor tuples observed at E1 remain authoritative.
 const priorSchema=new Map(p.context.schemaPrivileges.map(r=>[`${r.role}|${r.schema}`,r]));
 p.actors=canonicalSet([plan.owner,plan.deployer]);
 const out=recomputeRights(p);
 out.context.schemaPrivileges=canonicalSet(out.context.schemaPrivileges.map(r=>priorSchema.get(`${r.role}|${r.schema}`)??r));
 return normalizePolicy(out);
}
export function phaseObservation(phase,policy,{sourceRevision,authorizationReference,target,identity,observedAt=new Date().toISOString(),sequence=1,previousReceiptSha256='GENESIS',querySha256=digest('wms-phase-capture/v1:'+phase),windowStart=observedAt,windowEnd=observedAt,operationReference=authorizationReference,authorizationRecordSha256='SYNTHETIC_NOT_APPROVAL',operationRecordSha256='SYNTHETIC_NOT_APPROVAL'}={}){
 // This serializes an operator-supplied observation; it neither captures nor approves one.
 return {captureFormat:'wms-phase-capture/v1',phase,kind:'OBSERVED',sourceRevision,authorizationReference,operationReference,authorizationRecordSha256,operationRecordSha256,target,identity,observedAt,sequence,previousReceiptSha256,querySha256,windowStart,windowEnd,mutations:'NONE',catalogPolicy:normalizePolicy(policy)};
}
const pending=phase=>({phase,kind:'PENDING'});
const projected=(phase,source,transition,policy)=>({phase,kind:'PROJECTED',sourceSha256:fingerprint(source),transition,policy:normalizePolicy(policy)});
function observed(phase,raw,textHash){return {phase,kind:'OBSERVED',observationSha256:textHash,policy:normalizePolicy(raw.catalogPolicy)};}
function projectPostCleanup(pre,plan){
 // shortcut: avoids invalidating frozen E1.7.4 catalog-policy.mjs hash; unify into projectCleanup on next E1.7.4 refresh.
 const post=projectCleanup(pre,plan);
 if(plan?.maintenanceBoundary===true){
  const prePub=pre.context.schemas.find(s=>s.name==='public');
  const postPub=post.context.schemas.find(s=>s.name==='public');
  if(postPub&&postPub.owner!==plan.owner){
   const preSet=new Set((prePub?.acl??[]).map(canonical));
   postPub.acl=postPub.acl.map(a=>!preSet.has(canonical(a))&&wmsRoles.includes(a.grantee)&&a.privilege==='USAGE'&&a.grantor===plan.owner?{...a,grantor:postPub.owner}:a);
   post.context=normalizeCatalogContext(post.context);
  }
 }
 return post;
}
export function makeLifecycle(e1Policy,e1RawSha,{bootstrapPlan=null,observations=[],transitionSources=null}={}){
 const e1={phase:phaseNames.e1,kind:'OBSERVED',observationSha256:e1RawSha,policy:normalizePolicy(e1Policy)};
 const e4Before=projected(phaseNames.e4Before,e1,'IDENTITY',e1.policy),e4After=projected(phaseNames.e4After,e4Before,'H02_PUBLIC_EXECUTE_ONLY',projectE4(e1.policy));
 const pick=key=>{const c=observations.find(c=>c.raw.phase===phaseNames[key]);return c?observed(phaseNames[key],c.raw,c.rawSha256):pending(phaseNames[key]);};
 const e5=pick('e5');
 // E2 projections are frozen from E1/E4. Later observations are compared to
 // them and never allowed to rewrite the approved plan.
 const e6Expected=bootstrapPlan?projected(phaseNames.e6Expected,e4After,'EXPLICIT_MINIMAL_BOOTSTRAP',projectBootstrap(e4After.policy,bootstrapPlan)):pending(phaseNames.e6Expected);
 const e6=pick('e6');
 const postExpected=e6Expected.kind!=='PENDING'?projected(phaseNames.postExpected,e6Expected,'INSTALL_AND_CLEANUP',projectPostCleanup(e6Expected.policy,bootstrapPlan)):pending(phaseNames.postExpected);
 const plan={format:'wms-e2-plan/v1',transitionSources:transitionSources??currentTransitionSources(),bootstrapPlan,e1,e4Before,e4After,e6Expected,postExpected,realtimeAcceptance:bootstrapPlan?.realtimeAcceptance??null};
 const residuals=e6Expected.kind==='PENDING'?[]:(plan.realtimeAcceptance?acceptExactRealtimeResiduals(e6Expected.policy,plan.realtimeAcceptance):realtimeResiduals(e6Expected.policy));
 return {format:'wms-lifecycle/v1',plan,planSha256:fingerprint(plan),realtimeResiduals:residuals,e1,e4Before,e4After,e5,e6Expected,e6,postExpected,post:pick('post')};
}
export function validateLifecycle(life,{e1Policy,e1RawSha,observations=[],policy,purpose='REVIEW',transitionSources=null}){
 fixedKeys(life,['format','plan','planSha256','realtimeResiduals',...Object.keys(phaseNames)]);need(life.format==='wms-lifecycle/v1'&&life.plan?.format==='wms-e2-plan/v1','LIFECYCLE_FORMAT');need(life.planSha256===fingerprint(life.plan),'E2_PLAN_DIGEST');
 const expected=makeLifecycle(e1Policy,e1RawSha,{bootstrapPlan:life.plan.bootstrapPlan,observations,transitionSources});
 need(canonical(life.plan)===canonical(expected.plan),'PHASE_SOURCE_TRANSITION_OR_KIND');
 for(const key of ['e1','e4Before','e4After','e6Expected','postExpected'])need(canonical(life[key])===canonical(expected[key]),'PHASE_PLAN_DRIFT');
 for(const key of ['e5','e6','post'])need(canonical(life[key])===canonical(expected[key]),'PHASE_OBSERVATION_BINDING');
 need(canonical(life.realtimeResiduals)===canonical(expected.realtimeResiduals),'REALTIME_RESIDUAL_BINDING');
 assertPolicy(life.e1.policy,policy,{phase:'E1'});

 need(!life.e1.policy.context.roles.some(r=>wmsRoles.includes(r.name)),'E1_INVENTED_ROLE_PRESENCE');
 need(snapshotFunction(life.e1.policy.functions.find(f=>f.identity==='public.rls_auto_enable()')).acl.length===5,'E1_H02_NOT_BEFORE');
 if(life.e5.kind==='OBSERVED'){need(samePolicy(life.e5.policy,life.e4After.policy),'E5_UNEXPECTED_DELTA');assertPolicy(life.e5.policy,policy,{phase:'E5'});}
 if(life.plan.bootstrapPlan){need(life.plan.bootstrapPlan.policy===policy,'BOOTSTRAP_POLICY');assertPolicy(life.e6Expected.policy,policy,{phase:'E6',bootstrapPlan:life.plan.bootstrapPlan});assertPolicy(life.postExpected.policy,policy,{phase:'POSTCLEANUP',bootstrapPlan:life.plan.bootstrapPlan});}
 if(life.e6.kind==='OBSERVED'){need(life.e6Expected.kind==='PROJECTED'&&samePolicy(life.e6.policy,life.e6Expected.policy),'E6_BOOTSTRAP_MISMATCH');assertPolicy(life.e6.policy,policy,{phase:'E6',bootstrapPlan:life.plan.bootstrapPlan});}
 if(life.post.kind==='OBSERVED'){need(life.postExpected.kind==='PROJECTED'&&samePolicy(life.post.policy,life.postExpected.policy),'POSTCLEANUP_MISMATCH');assertPolicy(life.post.policy,policy,{phase:'POSTCLEANUP',bootstrapPlan:life.plan.bootstrapPlan});}
 if(purpose==='MATERIALIZE')need(life.e6Expected.kind==='PROJECTED'&&life.postExpected.kind==='PROJECTED','PENDING_INSTALL_PROJECTION');
 if(['E6','POSTCLEANUP'].includes(purpose))need(life.plan.realtimeAcceptance?life.realtimeResiduals.length===4&&life.realtimeResiduals.every(r=>r.acceptanceBound):life.realtimeResiduals.length===0,'REALTIME_RESIDUAL_OWNER_DECISION_REQUIRED');
 if(purpose==='E6')need(life.e5.kind==='OBSERVED'&&life.e6.kind==='OBSERVED','E6_REQUIRES_FRESH_E5_AND_BOOTSTRAP');
 if(purpose==='POSTCLEANUP')need(life.e5.kind==='OBSERVED'&&life.e6.kind==='OBSERVED'&&life.post.kind==='OBSERVED','POST_REQUIRES_PHASE_OBSERVATIONS');
 need(['REVIEW','MATERIALIZE','E4','E6','POSTCLEANUP'].includes(purpose),'ELIGIBILITY_PURPOSE');return life;
}
