// Offline operator packet verification only. Never connects or executes SQL.
// Gate records are external attestations, not proof obtained by this program.
import {readFile,lstat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,dirname,relative,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {homedir} from 'node:os';
import {parseStrictJson,fixedKeys,canonical} from './strict-json.mjs';
import {phaseRequirements,singleOwnerAuthorizationFormat,validateSingleOwnerAuthorization,authorizationReference} from './governance-transition.mjs';
export const stages=Object.freeze({
 ...phaseRequirements,
});
const fail=()=>{throw Object.assign(Error('Operation gate not satisfied'),{code:'OPERATION_GATE_BLOCKED'})};
const digest=x=>createHash('sha256').update(x).digest('hex');
const hex=(s,n)=>typeof s==='string'&&new RegExp(`^[a-f0-9]{${n}}$`,'u').test(s);
const text=s=>typeof s==='string'&&s.trim().length>0&&!/[\x00-\x1f]/u.test(s);
const instant=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/u.test(s)&&new Date(s).toISOString().replace('.000','')===s;
const SINGLE_ACTOR=/^[^;,|&+/]+$/u;
const SINGLE_REF=/^[^;,]+$/u;
const normActor=s=>s.trim().replace(/^@+/u,'').toLowerCase();
export const ALLOWED_CONTINUATION_OPS=Object.freeze(['E5_OBSERVE','E6_INSTALL','E7_OBSERVE','FINAL_VERIFY']);
// Structural + cross-binding checks prove consistency and separation of externally recorded approvals;
// they do NOT cryptographically authenticate reviewer identities (operators/reviewers verify PR references out-of-band).
export const APPROVAL_PROVENANCE_TRUST_MODEL='EXTERNALLY_ATTESTED_NOT_CRYPTOGRAPHICALLY_SIGNED';
export function validateDualApprovals(container,{expectedHistoricalSource,expectedSource,expectedScope,expectedEvidenceHashes,window,operator=null,now=Date.now(),codePrefix='DUAL_APPROVAL'}={}){
 const pr=container?.privateReviewerApproval,fo=container?.foundationOwnerApproval;
 if(!pr||typeof pr!=='object'||Array.isArray(pr)||!fo||typeof fo!=='object'||Array.isArray(fo))throw Error(`${codePrefix}_REQUIRED`);
 const fields=['role','approver','approvalReference','historicalSource','sourceRevision','allowedScope','evidenceHashes','startsAt','expiresAt'];
 fixedKeys(pr,fields);fixedKeys(fo,fields);
 if(pr.role!=='PRIVATE_REVIEWER'||fo.role!=='FOUNDATION_OWNER')throw Error(`${codePrefix}_ROLE`);
 if(!hex(expectedHistoricalSource,40)||!hex(expectedSource,40))throw Error(`${codePrefix}_SOURCE`);
 if(!window||!instant(window.startsAt)||!instant(window.expiresAt)||Date.parse(window.expiresAt)<=Date.parse(window.startsAt)||!Number.isFinite(now)||Date.parse(window.startsAt)>now||now>=Date.parse(window.expiresAt))throw Error(`${codePrefix}_WINDOW`);
 if(!expectedEvidenceHashes||typeof expectedEvidenceHashes!=='object'||Array.isArray(expectedEvidenceHashes)||Object.keys(expectedEvidenceHashes).length===0)throw Error(`${codePrefix}_EVIDENCE`);
 for(const v of Object.values(expectedEvidenceHashes))if(!hex(v,64))throw Error(`${codePrefix}_EVIDENCE`);
 for(const item of [pr,fo]){
  if(!text(item.approver)||!SINGLE_ACTOR.test(item.approver.trim()))throw Error(`${codePrefix}_APPROVER`);
  if(!text(item.approvalReference)||!SINGLE_REF.test(item.approvalReference.trim()))throw Error(`${codePrefix}_REFERENCE`);
  if(!hex(item.historicalSource,40)||item.historicalSource!==expectedHistoricalSource)throw Error(`${codePrefix}_HISTORICAL_SOURCE`);
  if(!hex(item.sourceRevision,40)||item.sourceRevision!==expectedSource)throw Error(`${codePrefix}_SOURCE`);
  if(!Array.isArray(item.allowedScope)||canonical(item.allowedScope)!==canonical(expectedScope))throw Error(`${codePrefix}_SCOPE`);
  if(!item.evidenceHashes||typeof item.evidenceHashes!=='object'||Array.isArray(item.evidenceHashes)||canonical(item.evidenceHashes)!==canonical(expectedEvidenceHashes))throw Error(`${codePrefix}_EVIDENCE`);
  if(!instant(item.startsAt)||!instant(item.expiresAt)||item.startsAt!==window.startsAt||item.expiresAt!==window.expiresAt)throw Error(`${codePrefix}_WINDOW`);
 }
 const prActor=normActor(pr.approver),foActor=normActor(fo.approver);
 if(!prActor||!foActor||prActor===foActor)throw Error(`${codePrefix}_DISTINCT_APPROVERS`);
 if(operator&&(prActor===normActor(operator)||foActor===normActor(operator)))throw Error(`${codePrefix}_OPERATOR_SELF_APPROVAL`);
 if(pr.approvalReference.trim()===fo.approvalReference.trim())throw Error(`${codePrefix}_DISTINCT_REFERENCES`);
 return {privateReviewerApproval:pr,foundationOwnerApproval:fo,authority:APPROVAL_PROVENANCE_TRUST_MODEL};
}
export function hasValidDualApprovals(container,options){
 try{validateDualApprovals(container,options);return true;}catch{return false;}
}
export function checkOperationRecord(record,{stage,source,manifestBytes,artifactBytes,recordBytes=null,transitionBytes=null,now=Date.now(),continuationAuthorization=null}){
 if(record?.format===singleOwnerAuthorizationFormat){
  const result=validateSingleOwnerAuthorization(recordBytes??Buffer.from(JSON.stringify(record),'utf8'),{stage,source,manifestBytes,artifactBytes,transitionBytes,now});
  return {status:'SINGLE_OWNER_AUTHORIZED',stage,source,manifestSha256:record.manifestSha256,artifactSha256:record.artifactSha256,execution:'NOT_RUN',authority:'DELEGATED_SINGLE_OWNER',authorizationReference:authorizationReference(record),transitionSha256:result.transition.transitionSha256};
 }
 fixedKeys(record,['version','stage','environment','project','source','manifestSha256','artifactSha256','actor','operator','approvedBy','approvalReference','startsAt','expiresAt','requirements']);
 if(record.version!==1||record.stage!==stage||!Object.hasOwn(stages,stage)||record.environment!=='isolated-test'||record.project!=='mvvrejbrsiqihxkgwmtd'||!hex(source,40)||record.source!==source||!hex(record.manifestSha256,64)||record.manifestSha256!==digest(manifestBytes)||!hex(record.artifactSha256,64)||record.artifactSha256!==digest(artifactBytes)||!['actor','operator','approvedBy','approvalReference'].every(k=>text(record[k]))||!instant(record.startsAt)||!instant(record.expiresAt)||Date.parse(record.startsAt)>now||Date.parse(record.expiresAt)<=now||Date.parse(record.expiresAt)<=Date.parse(record.startsAt))fail();
 fixedKeys(record.requirements,stages[stage]);
 for(const value of Object.values(record.requirements))if(!text(value))fail();
 const manifest=parseStrictJson(manifestBytes.toString('utf8'));
 const continuationOperation={E5:'E5_OBSERVE',E6:'E6_INSTALL',E7:'E7_OBSERVE'}[stage];
 const expiredHistorical=Date.parse(manifest.review?.expiresAt)<=now;
 const contEv=continuationAuthorization?.privateReviewerApproval?.evidenceHashes;
 const continuationActive=continuationAuthorization?.purpose==='POST_E4_CONTINUATION'
  &&continuationAuthorization.continuationSource===source
  &&Array.isArray(continuationAuthorization.allowedOperations)
  &&canonical(continuationAuthorization.allowedOperations)===canonical(ALLOWED_CONTINUATION_OPS)
  &&continuationAuthorization.allowedOperations.includes(continuationOperation)
  &&hasValidDualApprovals(continuationAuthorization,{
   expectedHistoricalSource:continuationAuthorization.historicalSource,
   expectedSource:source,
   expectedScope:continuationAuthorization.allowedOperations,
   expectedEvidenceHashes:{
    recoverySha256:continuationAuthorization.recoverySha256,
    manifestSha256:digest(manifestBytes),
    packetSha256:contEv?.packetSha256,
    e5ArtifactSha256:stage==='E5'?digest(artifactBytes):contEv?.e5ArtifactSha256,
    e6ArtifactSha256:stage==='E6'?digest(artifactBytes):contEv?.e6ArtifactSha256,
    e7ArtifactSha256:stage==='E7'?digest(artifactBytes):contEv?.e7ArtifactSha256,
   },
   window:{startsAt:continuationAuthorization.startsAt,expiresAt:continuationAuthorization.expiresAt},
   operator:continuationAuthorization.operator,
   now,
  });
 if(manifest.status!=='LOCAL_CANDIDATE_PENDING_REVIEW'||manifest.review?.externalApprovalRequired!==true||(expiredHistorical&&!continuationActive))fail();
 // This is a readiness report only. Full manifest validation is independently required.
 return {status:'EXTERNAL_RECORDS_MATCH_ONLY',stage,source,manifestSha256:record.manifestSha256,artifactSha256:record.artifactSha256,execution:'NOT_RUN',authority:'EXTERNALLY_ATTESTED_NOT_VERIFIED',next:'Validate strict manifest; verify actual actor authority, before-state and rollback; execute only reviewed operation.'};
}
export async function protectedBytes(path,root=join(homedir(),'.config/wms-test')){
 const absolute=resolve(path),boundary=resolve(root),rel=relative(boundary,absolute);
 if(!rel||rel.startsWith('..')||rel.startsWith('/'))fail();
 for(let item=absolute;;item=dirname(item)){
  const meta=await lstat(item);
  if(meta.isSymbolicLink()||meta.uid!==process.getuid()||(meta.mode&0o077)!==0||item===absolute&&!meta.isFile()||item!==absolute&&!meta.isDirectory())fail();
  if(item===boundary)break;
 }
 return readFile(absolute);
}
// Historical completion is distinct from authorization for a new operation.
export function checkPhaseCompletion(receipt,{approvalBytes,completionBytes,manifestBytes,artifactBytes,queryBytes,source,stage,actor,operator,previousCompletionSha256,previousCompletedAt,transitionBytes=null,now=Date.now(),continuationAuthorization=null}){
 const approval=parseStrictJson(approvalBytes.toString('utf8'));
 const completion=parseStrictJson(completionBytes.toString('utf8'));
 const observed=Date.parse(receipt.observedAt);
 if(!Number.isFinite(observed)||!Number.isFinite(now)||observed>now)fail();
 checkOperationRecord(approval,{stage,source,manifestBytes,artifactBytes,recordBytes:approvalBytes,transitionBytes,now:observed,continuationAuthorization});
 const artifact=parseStrictJson(artifactBytes.toString('utf8'));
 if(artifact.format!=='wms-phase-operation/v1'||artifact.stage!==stage||artifact.source!==source||artifact.project!==approval.project||artifact.actor!==actor||artifact.operator!==operator||artifact.querySha256!==digest(queryBytes)||artifact.queryVersion!=='catalog-policy/v1')fail();
 fixedKeys(completion,['version','kind','stage','operationReference','approvalSha256','manifestSha256','artifactSha256','querySha256','source','project','actor','operator','startedAt','completedAt','outcome','previousCompletionSha256']);
 if(completion.version!==1||completion.kind!=='OPERATION_COMPLETION'||completion.outcome!=='SUCCEEDED'||completion.stage!==stage||completion.source!==source||completion.project!==approval.project||completion.actor!==actor||completion.operator!==operator||approval.actor!==actor||approval.operator!==operator||completion.approvalSha256!==digest(approvalBytes)||completion.manifestSha256!==digest(manifestBytes)||completion.artifactSha256!==digest(artifactBytes)||completion.querySha256!==digest(queryBytes)||receipt.querySha256!==digest(queryBytes)||receipt.authorizationRecordSha256!==digest(approvalBytes)||receipt.operationRecordSha256!==digest(completionBytes)||receipt.authorizationReference!==authorizationReference(approval)||receipt.operationReference!==completion.operationReference||receipt.windowStart!==approval.startsAt||receipt.windowEnd!==approval.expiresAt||completion.previousCompletionSha256!==previousCompletionSha256||!instant(completion.startedAt)||!instant(completion.completedAt))fail();
 const start=Date.parse(completion.startedAt),end=Date.parse(completion.completedAt);
 if(start<Date.parse(approval.startsAt)||end>=Date.parse(approval.expiresAt)||start>end||end>observed||!Number.isFinite(Date.parse(previousCompletedAt))||start<Date.parse(previousCompletedAt))fail();
 return {completedAt:completion.completedAt,completionSha256:digest(completionBytes),execution:'RECORDED_SUCCESS_NOT_PRIVILEGE_PROOF'};
}
export async function runGateCli(args,write=console.log){
 try{
  if(args.length===1&&args[0]==='--plan'){write(JSON.stringify({status:'PREPARED_NOT_AUTHORIZED',stages}));return 0;}
  let transitionPath=null;
  const transitionFlag=args.indexOf('--governance-transition');
  if(transitionFlag!==-1){if(transitionFlag!==args.length-2)fail();transitionPath=args[transitionFlag+1];args=args.slice(0,transitionFlag);}
  if(args.length!==5)fail();
  const [stage,approvalPath,manifestPath,artifactPath,source]=args;
  const [approval,manifestBytes,artifactBytes]=await Promise.all([protectedBytes(approvalPath),protectedBytes(manifestPath),protectedBytes(artifactPath)]);
  const parsedApproval=parseStrictJson(approval.toString('utf8'));
  const transitionBytes=parsedApproval.format===singleOwnerAuthorizationFormat?await protectedBytes(transitionPath):null;
  const result=checkOperationRecord(parsedApproval,{stage,source,manifestBytes,artifactBytes,recordBytes:approval,transitionBytes});
  write(JSON.stringify(result));return 0;
 }catch{write(JSON.stringify({status:'BLOCKED_APPROVAL',code:'OPERATION_GATE_BLOCKED',execution:'NOT_RUN'}));return 2;}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))process.exitCode=await runGateCli(process.argv.slice(2));
