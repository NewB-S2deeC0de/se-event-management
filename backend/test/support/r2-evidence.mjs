// Synthetic local fixtures ONLY; never owner approval or provider evidence.
import {canonicalSet} from '../../tools/strict-json.mjs';
import {readFileSync} from 'node:fs';
import {fixture} from './manifest-fixtures.mjs';
import {snapshotFunction} from '../../tools/h02-rehearsal.mjs';
import {projectH02,fingerprint,normalizeFunction,validateManifest} from '../../tools/strict-manifest.mjs';
import {supportSourceNames,digest,realtimeTarget,realtimeCaptureScope,evidenceRevision} from '../../tools/realtime-scope.mjs';
import {buildFromCaptures,captureReceipts,contextSections} from '../../tools/manifest-evidence.mjs';
import {policyQueryText} from '../../tools/catalog-policy.mjs';
export function localEvidence(prePolicy,postPolicy){
 const collectorBytes=readFileSync(new URL('../../tools/realtime-review-candidate.mjs',import.meta.url));
 const supportSources=Object.fromEntries(supportSourceNames.map(n=>[n,readFileSync(new URL('../../tools/'+n,import.meta.url))]));
 const extractorBytes=readFileSync(new URL('../../tools/strict-manifest.mjs',import.meta.url));
 const scope={format:'wms-e17-scope/v1',environment:'isolated-test',operation:'E1.7.4_BOUNDED_READ_ONLY_CAPTURE',operator:'anhnguyen',ownerAuthorizationReference:'SYNTHETIC_NOT_APPROVAL',operatorAuthorizationReference:'SYNTHETIC_NOT_APPROVAL',reviewer:'fixture',reviewerAccessReference:'SYNTHETIC_NOT_APPROVAL',evidenceSourceRevision:evidenceRevision,collectorSha256:digest(collectorBytes),supportSources:Object.fromEntries(Object.entries(supportSources).map(([k,v])=>[k,digest(v)])),target:{...realtimeTarget},scope:[...realtimeCaptureScope],restrictions:{readOnlyTransaction:true,functionInvocation:false,additionalBodies:false,userData:false,mutations:false},validFrom:new Date(Date.now()-60000).toISOString(),expiresAt:new Date(Date.now()+3600000).toISOString()};
 const scopeRecordBytes=Buffer.from(JSON.stringify(scope)),scopeRecordSha256=digest(scopeRecordBytes);
 const functions=prePolicy.functions.map(snapshotFunction);
 const before=structuredClone(functions.find(f=>f.signature==='public.rls_auto_enable()'));
 before.acl.push({grantee:'PUBLIC',grantor:'postgres',privilege:'EXECUTE',grantable:false});before.rawAcl.push('=X/postgres');
 const m=fixture();m.status='LOCAL_CANDIDATE_PENDING_REVIEW';m.baselineSource=evidenceRevision;m.extractor.sha256=digest(extractorBytes);m.review.expiresAt='2099-01-01T00:00:00Z';
 const target={project:realtimeTarget.project,host:realtimeTarget.host,port:5432,transport:'session-pooler',tlsPolicy:'verify-full'};
 const identity={current_user:'postgres',session_user:'postgres',database:'postgres',version_num:'170012'};
 const stages=['B5','E1.2','E1.3','E1.4','E1.5','E1.6','E1.7.4'];
 const captures=stages.map(stage=>({stage,text:JSON.stringify({captureFormat:'SYNTHETIC_LOCAL',baselineSourceRevision:evidenceRevision,target,identity,mutations:'NONE',...(stage==='E1.2'?{functions:functions.filter(f=>f.signature.startsWith('auth.'))}:{}),...(stage==='E1.3'?{functions:[before],eventTriggers:prePolicy.functions.find(f=>f.identity==='public.rls_auto_enable()').events.map(e=>({event_name:e.name,owner:e.owner,event_type:e.event,enabled:e.enabled,tags:e.tags,function_schema:'public',function_name:'rls_auto_enable',function_arguments:''}))}:{}),...(stage==='E1.7.4'?{routine:functions.find(f=>f.signature.startsWith('realtime.')),catalogPolicy:prePolicy,schemas:prePolicy.context.schemas,callerEdges:prePolicy.context.memberships.map(e=>({role_name:e.role,member:e.member,grantor:e.grantor,admin_option:e.admin,set_option:e.set,inherit_option:e.inherit})),scopeBinding:{scopeRecordSha256,collectorSha256:digest(collectorBytes)}}:{})})}));
 const context=Object.fromEntries(contextSections.map(k=>{const rows=k==='callers'?prePolicy.context.roles.filter(r=>['postgres','dashboard_user','supabase_realtime_admin'].includes(r.name)):k==='dependencies'?prePolicy.functions.flatMap(f=>f.dependencies):k==='sharedDependencies'?prePolicy.functions.flatMap(f=>f.sharedDependencies):k==='storedOidPaths'?[]:k==='dynamicPaths'?[{status:'BOUNDED_SYNTHETIC_REVIEW_NOT_EXHAUSTIVE',definitionDigests:functions.map(f=>digest(f.definition))}]:prePolicy.context[k];const unique=[...new Map(rows.map(r=>[JSON.stringify(r),r])).values()];return [k,{status:'OBSERVED',scope:'Bounded local synthetic catalog; no provider claim',captureStage:'E1.7.4',querySha256:digest(policyQueryText(prePolicy.actors)),rows:unique}];}));
 const built=buildFromCaptures(m,{captures,context,scopeRecordBytes,prePolicy,postPolicy});
 const manifest=built.manifest;
 const register={provenance:'SYNTHETIC_LOCAL',expiresAt:new Date(Date.now()+3600000).toISOString(),baselineSource:evidenceRevision,manifestSha256:fingerprint(manifest),extractorVersion:manifest.extractor.version,extractorSha256:digest(extractorBytes),contextSha256:manifest.evidenceBinding.contextSha256,postContextSha256:manifest.evidenceBinding.postContextSha256,scopeRecordSha256,catalogQuerySha256:digest(policyQueryText(prePolicy.actors)),captures:captureReceipts(captures).map(({raw,...r})=>r),coverage:Object.fromEntries(Object.entries(context).map(([k,s])=>[k,{querySha256:s.querySha256,captureStage:s.captureStage,rowsSha256:fingerprint(canonicalSet(s.rows))}])),privateReview:{complete:true,manifestSha256:fingerprint(manifest),reviewerRef:'SYNTHETIC_NOT_APPROVAL'}};
 return {manifest,evidencePacket:{captures,register,registerSha256:fingerprint(register),context,prePolicy,postPolicy,scopeRecordBytes,scopeRecordSha256,collectorBytes,supportSources,extractorBytes}};
}
