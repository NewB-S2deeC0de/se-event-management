// Synthetic local fixtures ONLY; never owner approval or provider evidence.
import {canonicalSet} from '../../tools/strict-json.mjs';
import {readFileSync} from 'node:fs';
import {fixture} from './manifest-fixtures.mjs';
import {snapshotFunction} from '../../tools/h02-rehearsal.mjs';
import {projectH02,fingerprint,normalizeFunction,validateManifest} from '../../tools/strict-manifest.mjs';
import {supportSourceNames,digest,realtimeTarget,realtimeCaptureScope,evidenceRevision,verifyRealtimeScope} from '../../tools/realtime-scope.mjs';
import {buildFromCaptures,captureReceipts,contextSections} from '../../tools/manifest-evidence.mjs';
import {makeLifecycle,recomputeRights} from '../../tools/evidence-phases.mjs';
import {makeCoverage} from '../../tools/semantic-coverage.mjs';
import {policyQueryText,wmsRoles} from '../../tools/catalog-policy.mjs';
export function localEvidence(prePolicy,postPolicy,{e1Observed,bootstrapPlan:givenPlan,authorizedSourceRevision=evidenceRevision}={}){
 const owner=prePolicy.context.roles.find(r=>prePolicy.actors.includes(r.name)&&!r.login)?.name;
 const deployer=prePolicy.context.roles.find(r=>prePolicy.actors.includes(r.name)&&r.login)?.name;
 const bootstrapPlan=givenPlan===null?null:givenPlan??{policy:'B',owner,deployer,grantor:'supabase_admin'};
 // Synthetic inverse only. Production E1 must come from the immutable collector receipt.
 let e1=structuredClone(e1Observed??prePolicy);
 if(!e1Observed){e1.actors=[];e1.context.roles=e1.context.roles.filter(r=>!wmsRoles.includes(r.name)&&![owner,deployer].includes(r.name));e1.context.memberships=e1.context.memberships.filter(e=>!([...wmsRoles,owner,deployer].includes(e.role)&&e.member==='postgres')&&![owner,deployer].includes(e.member));
 const f=e1.functions.find(f=>f.identity==='public.rls_auto_enable()');if(!f.acl.some(a=>a.grantee==='PUBLIC')){f.acl.push({grantee:'PUBLIC',grantor:'postgres',privilege:'EXECUTE',grantable:false});f.rawAcl.push('=X/postgres');}e1=recomputeRights(e1);}

 const collectorBytes=readFileSync(new URL('../../tools/realtime-review-candidate.mjs',import.meta.url));
 const supportSources=Object.fromEntries(supportSourceNames.map(n=>[n,readFileSync(new URL('../../tools/'+n,import.meta.url))]));
 const extractorBytes=readFileSync(new URL('../../tools/strict-manifest.mjs',import.meta.url));
 const scope={format:'wms-e17-scope/v1',environment:'isolated-test',operation:'E1.7.4_BOUNDED_READ_ONLY_CAPTURE',operator:'anhnguyen',ownerAuthorizationReference:'SYNTHETIC_NOT_APPROVAL',operatorAuthorizationReference:'SYNTHETIC_NOT_APPROVAL',reviewer:'fixture',reviewerAccessReference:'SYNTHETIC_NOT_APPROVAL',evidenceSourceRevision:evidenceRevision,authorizedSourceRevision,collectorSha256:digest(collectorBytes),supportSources:Object.fromEntries(Object.entries(supportSources).map(([k,v])=>[k,digest(v)])),target:{...realtimeTarget},scope:[...realtimeCaptureScope],restrictions:{readOnlyTransaction:true,functionInvocation:false,additionalBodies:false,userData:false,mutations:false},validFrom:new Date(Date.now()-60000).toISOString(),expiresAt:new Date(Date.now()+3600000).toISOString()};
 const scopeRecordBytes=Buffer.from(JSON.stringify(scope)),scopeRecordSha256=digest(scopeRecordBytes);
 const scopeBinding=verifyRealtimeScope(scopeRecordBytes,{expectedRecordSha256:scopeRecordSha256,collectorBytes,supportSources,sourceRevision:authorizedSourceRevision});
 const functions=e1.functions.map(snapshotFunction);
 const before=structuredClone(functions.find(f=>f.signature==='public.rls_auto_enable()'));

 const m=fixture();m.status='LOCAL_CANDIDATE_PENDING_REVIEW';m.baselineSource=evidenceRevision;m.extractor.sha256=digest(extractorBytes);m.review.expiresAt='2099-01-01T00:00:00Z';
 const target={project:realtimeTarget.project,host:realtimeTarget.host,port:5432,transport:'session-pooler',tlsPolicy:'verify-full'};
 const identity={current_user:'postgres',session_user:'postgres',database:'postgres',server_version:'17.12',version_num:'170012',read_only:'on',recovery:false};
 const rawFunction=f=>({oid:'12345',schema_name:f.signature.split('.')[0],function_name:f.signature.split('.')[1].split('(')[0],identity_arguments:f.signature.slice(f.signature.indexOf('(')+1,-1),return_type:f.returnType,owner:f.owner,language:f.language,kind:f.kind,security_definer:f.securityDefiner,volatility:f.volatility,parallel:f.parallel,leakproof:f.leakproof,strict:f.strict,returns_set:f.returnsSet,cost:f.cost,estimated_rows:f.rows,support_function:f.support??'-',configuration:f.configuration,raw_acl:f.rawAcl===null?null:'{'+f.rawAcl.map(x=>JSON.stringify(x)).join(',')+'}',acl:f.acl,definition:f.definition});
 const stages=['B5','E1.2','E1.3','E1.4','E1.5','E1.6','E1.7.4'];
 const captures=stages.map(stage=>({stage,text:JSON.stringify({captureFormat:stage==='B5'?'wms-hosted-inventory/v1':stage==='E1.7.4'?'wms-e1-7-4-raw/v2':`wms-e1-${stage.split('.')[1]}-raw/v1`,status:'OBSERVED_NOT_APPROVED',snapshotConsistent:true,rolePresenceConsistent:true,schemaPresenceConsistent:true,rolePresence:wmsRoles.map(role=>({role,present:false})),baselineSourceRevision:evidenceRevision,target,identity,mutations:'NONE',...(stage==='E1.2'?{functions:functions.filter(f=>f.signature.startsWith('auth.')).map(rawFunction)}:{}),...(stage==='E1.3'?{functions:[rawFunction(before)],eventTriggers:e1.functions.find(f=>f.identity==='public.rls_auto_enable()').events.map(e=>({event_name:e.name,owner:e.owner,event_type:e.event,enabled:e.enabled,tags:e.tags,function_schema:'public',function_name:'rls_auto_enable',function_arguments:''}))}:{}),...(stage==='E1.7.4'?{authorizedSourceRevision,routine:rawFunction(functions.find(f=>f.signature.startsWith('realtime.'))),catalogPolicy:e1,schemas:e1.context.schemas,callerEdges:e1.context.memberships.map(e=>({role_name:e.role,member:e.member,grantor:e.grantor,admin_option:e.admin,set_option:e.set,inherit_option:e.inherit})),scopeBinding}:{})})}));
 const context=makeCoverage(e1,'SYNTHETIC_NOT_APPROVAL');
 const phaseCaptures=[];
 const lifecycle=makeLifecycle(e1,digest(captures.find(c=>c.stage==='E1.7.4').text),{bootstrapPlan});
 // Installation aliases are projections, never E1 observations.
 if(givenPlan===null){prePolicy=null;postPolicy=null;}
 else {prePolicy=lifecycle.e6Expected.policy;postPolicy=lifecycle.postExpected.policy;}
 const built=buildFromCaptures(m,{captures,context,scopeRecordBytes,prePolicy,postPolicy,lifecycle,phaseCaptures});
 const manifest=built.manifest;
 const register={provenance:'SYNTHETIC_LOCAL',expiresAt:new Date(Date.now()+3600000).toISOString(),baselineSource:evidenceRevision,manifestSha256:fingerprint(manifest),extractorVersion:manifest.extractor.version,extractorSha256:digest(extractorBytes),contextSha256:manifest.evidenceBinding.contextSha256,postContextSha256:manifest.evidenceBinding.postContextSha256,scopeRecordSha256,lifecycleSha256:lifecycle.planSha256,phaseCaptures:[],catalogQuerySha256:digest(policyQueryText(e1.actors)),captures:captureReceipts(captures).map(({raw,...r})=>r),coverage:Object.fromEntries(Object.entries(context).map(([k,s])=>[k,{querySha256:s.querySha256,captureStage:s.captureStage,rowsSha256:fingerprint(canonicalSet(s.rows))}])),privateReview:{complete:true,manifestSha256:fingerprint(manifest),reviewerRef:'SYNTHETIC_NOT_APPROVAL'}};
 return {manifest,evidencePacket:{captures,register,registerSha256:fingerprint(register),context,prePolicy,postPolicy,lifecycle,phaseCaptures,scopeRecordBytes,scopeRecordSha256,collectorBytes,supportSources,extractorBytes}};
}
