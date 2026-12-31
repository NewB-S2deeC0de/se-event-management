// Offline E4 postcommit recovery validation, catalog-backed verification, and continuation package.
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {homedir} from 'node:os';
import {parseStrictJson,fixedKeys,canonical} from './strict-json.mjs';
import {fingerprint,normalizeFunction} from './strict-manifest.mjs';
import {normalizeSnapshot,snapshotSql} from './h02-rehearsal.mjs';
import {assertPolicy,policyQueryText} from './catalog-policy.mjs';
import {samePolicy} from './evidence-phases.mjs';
import {ALLOWED_CONTINUATION_OPS,APPROVAL_PROVENANCE_TRUST_MODEL,protectedBytes,validateDualApprovals} from './test-operation-gates.mjs';
import {assertActiveGovernanceTransition,validateSingleOwnerAuthorization,singleOwnerAuthorizationFormat,phaseRequirements,readProtectedGovernanceRecord,writeProtectedGovernanceRecord} from './governance-transition.mjs';

const SHA64=/^[a-f0-9]{64}$/u, SHA40=/^[a-f0-9]{40}$/u, PROJECT='mvvrejbrsiqihxkgwmtd';
export const recoveryFormat='wms-e4-commit-recovery/v1';
export const recoveryAuthorizationFormat='wms-e4-recovery-authorization/v1';
export const continuationFormat='wms-e4-continuation-authorization/v1';
export const sourceTransitionFormat='wms-source-transition/v1';
export const freshAfterFormat='wms-e4-after-verification/v1';
export const ALLOWED_RECOVERY_SCOPE=Object.freeze(['E4_POSTCOMMIT_EVIDENCE_RECOVERY']);
const MAX_VERIFICATION_AGE_MS=24*60*60*1000;

const text=s=>typeof s==='string'&&s.trim().length>0&&!/[\x00-\x1f]/u.test(s);
const instant=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/u.test(s)&&Number.isFinite(Date.parse(s))&&new Date(Date.parse(s)).toISOString().replace(/\.\d{3}Z$/u,'Z')===s;
const digest=b=>createHash('sha256').update(b).digest('hex');
const need=(v,c)=>{if(!v)throw Error(c);};
const json=(b,c)=>{need(Buffer.isBuffer(b),c);try{return parseStrictJson(b.toString('utf8'));}catch{throw Error(c);}};
const verified=(b,key,expected)=>{const v=json(b,`RECOVERY_${key}_JSON`);need(digest(b)===expected,`RECOVERY_${key}_DIGEST`);return v;};
const sortEvents=x=>x.map(e=>({...e,tags:[...e.tags].sort()})).sort((a,b)=>a.name.localeCompare(b.name));

function snapshotAsManifestFn(snap){
 return normalizeFunction({
  signature:snap.identity,
  owner:snap.owner,
  definition:snap.definition,
  configuration:snap.config,
  securityDefiner:snap.securityDefiner,
  ...Object.fromEntries(['returnType','language','kind','volatility','parallel','leakproof','strict','returnsSet','cost','rows','support','rawAcl','acl'].map(k=>[k,snap[k]])),
 });
}

function validateH02SnapshotBinding(artifact,manifest,packet,record){
 const before=normalizeSnapshot(artifact.before);
 const after=normalizeSnapshot(artifact.after);
 need(digest(canonical(before))===record.beforeSha256&&digest(canonical(after))===record.afterSha256,'RECOVERY_SNAPSHOT_DIGEST');
 need((before.identity==='rls_auto_enable()'||before.identity==='public.rls_auto_enable()')&&before.owner==='postgres','RECOVERY_SNAPSHOT_IDENTITY');
 const removed=before.acl.filter(a=>a.grantee==='PUBLIC');
 need(before.acl.length===5&&after.acl.length===4&&removed.length===1&&removed[0].grantor==='postgres'&&removed[0].privilege==='EXECUTE'&&removed[0].grantable===false,'RECOVERY_H02_ACL_DELTA');
 need(digest(canonical(before.acl.filter(a=>a.grantee!=='PUBLIC')))===digest(canonical(after.acl)),'RECOVERY_H02_ACL_DELTA');
 for(const k of Object.keys(before).filter(k=>!['acl','rawAcl','sharedDependencies'].includes(k))){
  need(digest(canonical(before[k]))===digest(canonical(after[k])),'RECOVERY_H02_METADATA_DELTA');
 }
 const context=packet.lifecycle?.e1?.policy?.functions?.find(f=>f.identity==='public.rls_auto_enable()');
 need(context,'RECOVERY_H02_CONTEXT_REQUIRED');
 for(const [snap,fn] of [[before,manifest.h02?.before],[after,manifest.h02?.after]]){
  need(fn&&canonical(snapshotAsManifestFn(snap))===canonical(fn),'RECOVERY_MANIFEST_SEMANTICS');
  need(Array.isArray(manifest.events)&&canonical(sortEvents(snap.events))===canonical(sortEvents(manifest.events)),'RECOVERY_EVENT_SEMANTICS');
  need(canonical(snap.dependencies)===canonical(context.dependencies)&&canonical(snap.sharedDependencies)===canonical(context.sharedDependencies),'RECOVERY_DEPENDENCY_SEMANTICS');
 }
}

function validateRecord(record,files,{source,historicalSource=source,operator,now=Date.now()}={}){
 fixedKeys(record,['format','stage','status','source','project','actor','operator','approvalSha256','manifestSha256','artifactSha256','packetSha256','registerSha256','lifecycleSha256','originalResultSha256','reportedCompletionSha256','originalReceiptBytesAvailable','startedAt','completedAt','beforeSha256','afterSha256','rehearsalPassedRef','postcommitInspectionSha256','recoveryAuthorizationSha256','recoveryObservedAt','recoverySourceRevision']);
 need(record.format===recoveryFormat&&record.stage==='E4'&&record.status==='COMMITTED_RECEIPT_UNRECOVERABLE','RECOVERY_SHAPE');
 need(SHA40.test(record.source)&&record.source===historicalSource&&record.project===PROJECT&&record.actor==='postgres'&&record.operator===operator&&text(record.operator),'RECOVERY_IDENTITY');
 need(record.originalReceiptBytesAvailable===false&&SHA64.test(record.originalResultSha256)&&SHA64.test(record.reportedCompletionSha256),'RECOVERY_ORIGINAL_RECEIPT');
 need(instant(record.startedAt)&&instant(record.completedAt)&&Date.parse(record.startedAt)<=Date.parse(record.completedAt)&&Date.parse(record.completedAt)<=now,'RECOVERY_TIME');
 need(SHA64.test(record.beforeSha256)&&SHA64.test(record.afterSha256)&&text(record.rehearsalPassedRef)&&instant(record.recoveryObservedAt)&&Date.parse(record.recoveryObservedAt)>=Date.parse(record.completedAt)&&Date.parse(record.recoveryObservedAt)<=now,'RECOVERY_STATE_BINDING');
 need(SHA40.test(record.recoverySourceRevision)&&(!source||record.recoverySourceRevision===source),'RECOVERY_SOURCE_TRANSITION');

 const result=json(files.originalResultBytes,'RECOVERY_RESULT_JSON');
 need(digest(files.originalResultBytes)===record.originalResultSha256&&result.status==='COMMITTED_RECEIPT_WRITE_FAILED'&&result.stage==='E4'&&result.committed===true&&result.unknownOutcome===false&&result.receiptWritten===false,'RECOVERY_RESULT_SEMANTICS');
 need(result.completionSha256===record.reportedCompletionSha256&&result.startedAt===record.startedAt&&result.completedAt===record.completedAt&&result.beforeSha256===record.beforeSha256&&result.afterSha256===record.afterSha256,'RECOVERY_RESULT_BINDING');

 const approval=json(files.approvalBytes,'RECOVERY_APPROVAL_JSON');
 fixedKeys(approval,['version','stage','environment','project','source','manifestSha256','artifactSha256','actor','operator','approvedBy','approvalReference','startsAt','expiresAt','requirements']);
 need(approval.version===1&&approval.stage==='E4'&&approval.environment==='isolated-test'&&approval.project===PROJECT&&approval.source===historicalSource&&approval.manifestSha256===record.manifestSha256&&approval.artifactSha256===record.artifactSha256&&approval.actor===record.actor&&approval.operator===record.operator,'RECOVERY_APPROVAL_SEMANTICS');
 need(instant(approval.startsAt)&&instant(approval.expiresAt)&&Date.parse(approval.startsAt)<=Date.parse(record.startedAt)&&Date.parse(record.completedAt)<Date.parse(approval.expiresAt),'RECOVERY_HISTORICAL_AUTHORITY');
 need(digest(files.approvalBytes)===record.approvalSha256,'RECOVERY_APPROVAL_DIGEST');

 const manifest=verified(files.manifestBytes,'MANIFEST',record.manifestSha256);
 const artifact=verified(files.artifactBytes,'ARTIFACT',record.artifactSha256);
 const packet=verified(files.packetBytes,'PACKET',record.packetSha256);
 const inspection=verified(files.postcommitBytes,'POSTCOMMIT',record.postcommitInspectionSha256);
 const recoveryAuth=verified(files.recoveryAuthorizationBytes,'AUTHORIZATION',record.recoveryAuthorizationSha256);

 need((manifest.target?.project===PROJECT||manifest.project===PROJECT),'RECOVERY_MANIFEST_SEMANTICS');
 need(artifact.version===1&&artifact.operation==='H02_REVOKE_PUBLIC_EXECUTE_COMMIT'&&artifact.project===PROJECT&&artifact.manifestCanonicalSha256===fingerprint(manifest)&&artifact.rehearsalPassedRef===record.rehearsalPassedRef&&artifact.before&&artifact.after,'RECOVERY_ARTIFACT_SEMANTICS');
 validateH02SnapshotBinding(artifact,manifest,packet,record);

 const capture=packet.captures?.find(c=>c.stage==='E1.7.4');
 const captureRaw=capture?.text?json(Buffer.from(capture.text),'RECOVERY_CAPTURE_JSON'):capture?.raw;
 need((packet.project===PROJECT||captureRaw?.target?.project===PROJECT)&&packet.lifecycle?.e4After?.policy,'RECOVERY_PACKET_SEMANTICS');

 const register=files.registerBytes?json(files.registerBytes,'RECOVERY_REGISTER_JSON'):packet.register;
 const lifecycle=files.lifecycleBytes?json(files.lifecycleBytes,'RECOVERY_LIFECYCLE_JSON'):packet.lifecycle;
 need(register&&lifecycle,'RECOVERY_REGISTER_SEMANTICS');
 if(files.registerBytes){
  need(digest(files.registerBytes)===record.registerSha256||fingerprint(register)===record.registerSha256,'RECOVERY_REGISTER_DIGEST');
 } else {
  need(fingerprint(register)===record.registerSha256&&packet.registerSha256===record.registerSha256,'RECOVERY_REGISTER_DIGEST');
 }
 need(register.manifestSha256===fingerprint(manifest)&&register.lifecycleSha256===record.lifecycleSha256&&lifecycle.planSha256===record.lifecycleSha256&&lifecycle.e4After?.policy,'RECOVERY_REGISTER_SEMANTICS');

 need((inspection.status==='OBSERVED_NOT_APPROVED'||inspection.status==='PASS')&&inspection.mutations==='NONE'&&inspection.target?.project===PROJECT,'RECOVERY_INSPECTION_SEMANTICS');
 if(inspection.afterSha256!==undefined)need(inspection.afterSha256===record.afterSha256,'RECOVERY_INSPECTION_AFTER_BINDING');

 fixedKeys(recoveryAuth,['format','project','historicalSource','recoverySourceRevision','originalResultSha256','reportedCompletionSha256','allowedScope','startsAt','expiresAt','privateReviewerApproval','foundationOwnerApproval']);
 need(recoveryAuth.format===recoveryAuthorizationFormat&&recoveryAuth.project===PROJECT&&recoveryAuth.historicalSource===historicalSource&&recoveryAuth.recoverySourceRevision===record.recoverySourceRevision&&recoveryAuth.originalResultSha256===record.originalResultSha256&&recoveryAuth.reportedCompletionSha256===record.reportedCompletionSha256&&Array.isArray(recoveryAuth.allowedScope)&&canonical(recoveryAuth.allowedScope)===canonical(ALLOWED_RECOVERY_SCOPE),'RECOVERY_AUTHORIZATION_SEMANTICS');
 need(instant(recoveryAuth.startsAt)&&instant(recoveryAuth.expiresAt)&&Date.parse(recoveryAuth.expiresAt)>Date.parse(recoveryAuth.startsAt)&&Date.parse(recoveryAuth.startsAt)<=now&&now<Date.parse(recoveryAuth.expiresAt),'RECOVERY_AUTHORIZATION_WINDOW');
 validateDualApprovals(recoveryAuth,{
  expectedHistoricalSource:historicalSource,
  expectedSource:record.recoverySourceRevision,
  expectedScope:ALLOWED_RECOVERY_SCOPE,
  expectedEvidenceHashes:{
   manifestSha256:record.manifestSha256,
   packetSha256:record.packetSha256,
   originalResultSha256:record.originalResultSha256,
   reportedCompletionSha256:record.reportedCompletionSha256,
   postcommitInspectionSha256:record.postcommitInspectionSha256,
  },
  window:{startsAt:recoveryAuth.startsAt,expiresAt:recoveryAuth.expiresAt},
  operator:record.operator,
  now,
  codePrefix:'RECOVERY_APPROVAL',
 });
 return record;
}

// Sole raw-byte entry point: parse, validate and hash exactly these bytes.
export function validateRecoveryPredecessor(bytes,options={}){
 const recordBytes=Buffer.from(bytes), record=json(recordBytes,'RECOVERY_RECORD_JSON');
 validateRecord(record,options,{source:options.source,historicalSource:options.historicalSource??record.source,operator:options.operator,now:options.now});
 return {kind:'E4_COMMIT_RECOVERY',stage:'E4',sha256:digest(recordBytes),completedAt:record.completedAt,canAuthorizeE4Replay:false,authority:APPROVAL_PROVENANCE_TRUST_MODEL,record};
}

export function validateE4RecoveryRecord(record,options={}){
 need(Buffer.isBuffer(options.recordBytes),'RECOVERY_RECORD_BYTES_REQUIRED');
 need(canonical(json(options.recordBytes,'RECOVERY_RECORD_JSON'))===canonical(record),'RECOVERY_PARSED_RECORD_MISMATCH');
 return validateRecoveryPredecessor(options.recordBytes,options);
}

const REQUIRED_PACKAGE_KEYS=['record','originalResult','approval','manifest','artifact','packet','postcommit','recoveryAuthorization','sourceTransition','continuationAuthorization','freshAfterVerification'];
const OPTIONAL_PACKAGE_KEYS=['register','lifecycle'];

export async function loadProtectedRecoveryContext(spec,{root,read=protectedBytes}={}){
 need(spec&&typeof spec==='object'&&!Array.isArray(spec),'RECOVERY_PACKAGE_SPEC');
 fixedKeys(spec,[...REQUIRED_PACKAGE_KEYS,...OPTIONAL_PACKAGE_KEYS.filter(k=>Object.hasOwn(spec,k))]);
 const out={};
 for(const key of [...REQUIRED_PACKAGE_KEYS,...OPTIONAL_PACKAGE_KEYS]){
  const item=spec[key];
  if(!item)continue;
  fixedKeys(item,['path','sha256']);
  need(text(item.path)&&SHA64.test(item.sha256),`RECOVERY_${key.toUpperCase()}_SPEC`);
  const bytes=await read(item.path,root);
  need(digest(bytes)===item.sha256,`RECOVERY_${key.toUpperCase()}_PATH_DIGEST`);
  out[`${key}Bytes`]=bytes;
 }
 for(const key of REQUIRED_PACKAGE_KEYS)need(out[`${key}Bytes`],`RECOVERY_CONTEXT_${key.toUpperCase()}`);
 return out;
}

export function validateContinuationAuthorization(bytes,{recovery,fromSource,toSource,target,operator,now=Date.now()}={}){
 const auth=json(Buffer.from(bytes),'CONTINUATION_AUTH_JSON');
 fixedKeys(auth,['format','project','purpose','recoverySha256','historicalSource','continuationSource','target','operator','startsAt','expiresAt','allowedOperations','privateReviewerApproval','foundationOwnerApproval']);
 need(auth.format===continuationFormat&&auth.project===PROJECT&&auth.purpose==='POST_E4_CONTINUATION','CONTINUATION_SHAPE');
 need(auth.recoverySha256===recovery.sha256&&auth.historicalSource===fromSource&&auth.continuationSource===toSource&&auth.operator===operator,'CONTINUATION_BINDING');
 need(auth.target&&canonical(auth.target)===canonical(target)&&(auth.target.tlsAuthorized===true||auth.target.tlsPolicy==='verify-full'),'CONTINUATION_TARGET');
 need(Array.isArray(auth.allowedOperations)&&canonical(auth.allowedOperations)===canonical(ALLOWED_CONTINUATION_OPS),'CONTINUATION_OPERATIONS');
 need(instant(auth.startsAt)&&instant(auth.expiresAt)&&Date.parse(auth.startsAt)<=now&&now<Date.parse(auth.expiresAt),'CONTINUATION_WINDOW');
 const prEv=auth.privateReviewerApproval?.evidenceHashes;
 validateDualApprovals(auth,{
  expectedHistoricalSource:fromSource,
  expectedSource:toSource,
  expectedScope:ALLOWED_CONTINUATION_OPS,
  expectedEvidenceHashes:{
   recoverySha256:recovery.sha256,
   manifestSha256:recovery.record?.manifestSha256,
   packetSha256:recovery.record?.packetSha256,
   e5ArtifactSha256:prEv?.e5ArtifactSha256,
   e6ArtifactSha256:prEv?.e6ArtifactSha256,
   e7ArtifactSha256:prEv?.e7ArtifactSha256,
  },
  window:{startsAt:auth.startsAt,expiresAt:auth.expiresAt},
  operator,
  now,
  codePrefix:'CONTINUATION_APPROVAL',
 });
 return {...auth,authority:APPROVAL_PROVENANCE_TRUST_MODEL};
}

export function validateSourceTransition(bytes,{recovery,authorization,fromSource,toSource,stage=null,stageArtifactBytes=null}={}){
 const t=json(Buffer.from(bytes),'SOURCE_TRANSITION_JSON');
 fixedKeys(t,['format','recoverySha256','authorizationSha256','fromSource','toSource','artifacts']);
 need(Buffer.isBuffer(authorization),'SOURCE_TRANSITION_AUTH_BYTES');
 const auth=json(authorization,'SOURCE_TRANSITION_AUTH_JSON');
 need(t.format===sourceTransitionFormat&&t.recoverySha256===recovery.sha256&&t.authorizationSha256===digest(authorization)&&t.fromSource===fromSource&&t.toSource===toSource,'SOURCE_TRANSITION_BINDING');
 need(Array.isArray(t.artifacts)&&t.artifacts.length===3,'SOURCE_TRANSITION_ARTIFACTS');
 const stageKey={E5:'e5ArtifactSha256',E6:'e6ArtifactSha256',E7:'e7ArtifactSha256'};
 const prEv=auth.privateReviewerApproval?.evidenceHashes;
 const foEv=auth.foundationOwnerApproval?.evidenceHashes;
 const seen=new Set();
 for(const a of t.artifacts){
  fixedKeys(a,['stage','source','sha256']);
  need(['E5','E6','E7'].includes(a.stage)&&!seen.has(a.stage)&&a.source===toSource&&SHA64.test(a.sha256),'SOURCE_TRANSITION_ARTIFACTS');
  const key=stageKey[a.stage];
  need(prEv?.[key]===a.sha256&&foEv?.[key]===a.sha256,'SOURCE_TRANSITION_APPROVAL_ARTIFACT_MISMATCH');
  seen.add(a.stage);
 }
 if(stage){
  need(Buffer.isBuffer(stageArtifactBytes),'SOURCE_TRANSITION_STAGE_ARTIFACT');
  const entry=t.artifacts.find(a=>a.stage===stage);
  need(entry&&entry.sha256===digest(stageArtifactBytes),'SOURCE_TRANSITION_STAGE_DIGEST');
 }
 return t;
}

export function validateFreshAfterVerification(bytes,{record,authorizationBytes,manifest,packet,source,target,now=Date.now(),maxAgeMs=MAX_VERIFICATION_AGE_MS}={}){
 const v=json(Buffer.from(bytes),'FRESH_AFTER_JSON');
 fixedKeys(v,['format','status','mutations','source','recoverySha256','authorizationSha256','target','identity','observedAt','snapshot','catalogPolicy']);
 need(v.format===freshAfterFormat&&v.status==='PASS'&&v.mutations==='NONE','FRESH_AFTER_STATUS');
 need(Buffer.isBuffer(authorizationBytes),'FRESH_AFTER_AUTH_BYTES');
 need(v.recoverySha256===record.sha256&&v.authorizationSha256===digest(authorizationBytes)&&v.source===source,'FRESH_AFTER_BINDING');
 need(v.target&&canonical(v.target)===canonical(target)&&(v.target.tlsAuthorized===true||v.target.tlsPolicy==='verify-full'),'FRESH_AFTER_TARGET');
 need(v.identity&&v.identity.current_user==='postgres'&&v.identity.session_user==='postgres'&&v.identity.database==='postgres'&&v.identity.version_num==='170012'&&v.identity.read_only==='on'&&v.identity.recovery===false,'FRESH_AFTER_IDENTITY');
 need(instant(v.observedAt)&&Date.parse(v.observedAt)>=Date.parse(record.completedAt)&&Date.parse(v.observedAt)<=now&&now-Date.parse(v.observedAt)<=maxAgeMs,'FRESH_AFTER_TIME');
 const snap=normalizeSnapshot(v.snapshot);
 need(digest(canonical(snap))===record.record.afterSha256,'FRESH_AFTER_SNAPSHOT_MISMATCH');
 need(packet?.lifecycle?.e4After?.policy&&samePolicy(v.catalogPolicy,packet.lifecycle.e4After.policy),'FRESH_AFTER_POLICY_MISMATCH');
 const policyName=manifest?.policies?.h04==='B_LOCAL_CANDIDATE'?'B':'A';
 assertPolicy(v.catalogPolicy,policyName,{phase:'E5'});
 return v;
}

export function makeContinuationArtifacts({source,operator,bootstrapPlan,e6ReceiptSha256,e6SqlSha256,e6PostcleanupSha256}){
 const e5QuerySha=digest(Buffer.from(policyQueryText([]),'utf8'));
 const e67QuerySha=digest(Buffer.from(policyQueryText([bootstrapPlan.owner,bootstrapPlan.deployer]),'utf8'));
 return {
  E5:{format:'wms-phase-operation/v1',stage:'E5',project:PROJECT,source,actor:'postgres',operator,queryVersion:'catalog-policy/v1',querySha256:e5QuerySha},
  E6:{format:'wms-phase-operation/v1',stage:'E6',project:PROJECT,source,actor:'postgres',operator,queryVersion:'catalog-policy/v1',querySha256:e67QuerySha,receiptSha256:e6ReceiptSha256,sqlSha256:e6SqlSha256,postcleanupSha256:e6PostcleanupSha256},
  E7:{format:'wms-phase-operation/v1',stage:'E7',project:PROJECT,source,actor:'postgres',operator,queryVersion:'catalog-policy/v1',querySha256:e67QuerySha},
 };
}

// Single-owner E4 verify-after boundary. This is deliberately separate from
// the historical recovery package above: it never replays E4 or mutates SQL.
export const historicalE4Format='wms-e4-historical-status/v1';
export const singleOwnerFreshAfterFormat='wms-e4-fresh-after-verification/v1';
export const singleOwnerE4VerifyAfterArtifactFormat='wms-e4-verify-after-artifact/v1';
export const singleOwnerPredecessorChainFormat='wms-single-owner-predecessor-chain/v1';
export const singleOwnerPredecessorChainFiles=Object.freeze({
 completion:'single-owner-e4-completion.json',
 historical:'single-owner-historical-e4-status.json',
 freshAfter:'single-owner-e4-fresh-after.json',
 authorization:'single-owner-e4-authorization.json',
 artifact:'single-owner-e4-artifact.json',
 transition:'single-owner-e4-transition.json',
 e5Completion:'single-owner-e5-completion.json',
 e5Observation:'single-owner-e5-observation.json',
 chain:'single-owner-predecessor-chain.json',
});

function validateSingleOwnerIdentity(identity){
 fixedKeys(identity,['current_user','session_user','database','server_version','version_num','read_only','recovery']);
 need(identity.current_user==='postgres'&&identity.session_user==='postgres'&&identity.database==='postgres'&&text(identity.server_version)&&identity.version_num==='170012'&&identity.read_only==='on'&&identity.recovery===false,'FRESH_AFTER_IDENTITY');
}

export function validateHistoricalE4Record(bytes,{source,now=Date.now()}={}){
 const record=json(Buffer.from(bytes),'HISTORICAL_E4_JSON');
 fixedKeys(record,['format','version','stage','status','project','historicalSourceRevision','manifestSha256','afterSha256','originalCompletionReceiptAvailable','originalResultStatus','mutationReplayAllowed','approvalRequirements','observedAt','verificationReference']);
 need(record.format===historicalE4Format&&record.version===1&&record.stage==='E4'&&record.status==='COMMITTED_VERIFIED','HISTORICAL_E4_STATUS');
 need(record.project===PROJECT&&SHA40.test(record.historicalSourceRevision)&&(!source||record.historicalSourceRevision===source),'HISTORICAL_E4_SOURCE');
 need(SHA64.test(record.manifestSha256)&&SHA64.test(record.afterSha256),'HISTORICAL_E4_DIGESTS');
 need(record.originalCompletionReceiptAvailable===false&&record.originalResultStatus==='UNRECOVERABLE'&&record.mutationReplayAllowed===false,'HISTORICAL_E4_RECEIPT_RULE');
 fixedKeys(record.approvalRequirements,phaseRequirements.E4);
 for(const requirement of Object.values(record.approvalRequirements))need(text(requirement)&&!/(?:PENDING|SYNTHETIC|FIXTURE|FAKE|TODO|EXAMPLE|GENERATED|NOT[_ -]?APPROVAL)/iu.test(requirement),'HISTORICAL_E4_APPROVAL_REQUIREMENTS');
 need(instant(record.observedAt)&&Date.parse(record.observedAt)<=now&&text(record.verificationReference),'HISTORICAL_E4_TIME');
 return {record,recordSha256:digest(bytes)};
}

export function validateSingleOwnerFreshAfterVerification(bytes,{historicalRecordBytes,authorizationBytes,transitionBytes,source,manifestBytes,artifactBytes,target,now=Date.now()}={}){
 const verification=json(Buffer.from(bytes),'FRESH_AFTER_JSON');
 fixedKeys(verification,['format','version','stage','status','project','historicalRecordSha256','historicalSourceRevision','source','manifestSha256','artifactSha256','authorizationSha256','transitionSha256','afterSha256','target','identity','observedAt','windowStart','windowEnd','mutations','snapshot','catalogPolicy','publicExecute','explicitGrantsPreserved','functionUnchanged','eventBindingsUnchanged','dependenciesUnchanged','samePolicy','assertPolicyE5']);
 need(verification.format===singleOwnerFreshAfterFormat&&verification.version===1&&verification.stage==='E4'&&verification.status==='PASS'&&verification.project===PROJECT&&verification.mutations==='NONE','FRESH_AFTER_STATUS');
 const historical=validateHistoricalE4Record(Buffer.from(historicalRecordBytes),{now});
 need(verification.historicalRecordSha256===historical.recordSha256&&verification.historicalSourceRevision===historical.record.historicalSourceRevision,'FRESH_AFTER_HISTORICAL_BINDING');
 need(SHA64.test(verification.afterSha256)&&verification.afterSha256===historical.record.afterSha256,'FRESH_AFTER_AFTER_HASH');
 need(SHA40.test(verification.source)&&(!source||verification.source===source),'FRESH_AFTER_SOURCE');
 need(Buffer.isBuffer(authorizationBytes)&&Buffer.isBuffer(transitionBytes),'FRESH_AFTER_AUTH_REQUIRED');
 const authorization=parseStrictJson(authorizationBytes.toString('utf8'));
 need(authorization.format===singleOwnerAuthorizationFormat&&authorization.authorizationType==='RECOVERY'&&authorization.stage==='E4','FRESH_AFTER_RECOVERY_AUTH');
 validateSingleOwnerAuthorization(authorizationBytes,{stage:'E4',source:verification.source,manifestBytes,artifactBytes,transitionBytes,now});
 need(verification.manifestSha256===authorization.manifestSha256&&verification.artifactSha256===authorization.artifactSha256&&verification.authorizationSha256===digest(authorizationBytes),'FRESH_AFTER_AUTH_BINDING');
 const transition=assertActiveGovernanceTransition(transitionBytes,{source:verification.source,now});
 need(verification.transitionSha256===transition.transitionSha256,'FRESH_AFTER_TRANSITION_BINDING');
 need(verification.target?.project===PROJECT&&verification.target?.host==='aws-1-ap-northeast-2.pooler.supabase.com'&&verification.target?.port===5432&&verification.target?.tlsAuthorized===true&&verification.target?.tlsPolicy==='verify-full','FRESH_AFTER_TARGET');
 if(target)need(JSON.stringify(verification.target)===JSON.stringify(target),'FRESH_AFTER_TARGET_MISMATCH');
 validateSingleOwnerIdentity(verification.identity);
 need(instant(verification.observedAt)&&instant(verification.windowStart)&&instant(verification.windowEnd)&&verification.windowStart===authorization.startsAt&&verification.windowEnd===authorization.expiresAt,'FRESH_AFTER_WINDOW_BINDING');
 const observed=Date.parse(verification.observedAt),start=Date.parse(verification.windowStart),end=Date.parse(verification.windowEnd);
 need(start<=observed&&observed<end&&observed<=now,'FRESH_AFTER_WINDOW');
 need(digest(canonical(normalizeSnapshot(verification.snapshot)))===verification.afterSha256,'FRESH_AFTER_SNAPSHOT_HASH');
 for(const key of ['publicExecute','explicitGrantsPreserved','functionUnchanged','eventBindingsUnchanged','dependenciesUnchanged','samePolicy','assertPolicyE5'])need(verification[key]===(['publicExecute'].includes(key)?false:true),'FRESH_AFTER_POLICY');
 return {verification,verificationSha256:digest(bytes),historical,authorization,transition};
}

export function validateSingleOwnerE4VerifyAfterArtifact(bytes,{source,manifestBytes,snapshotQueryBytes,policyQueryBytes,operator}={}){
 const artifact=json(Buffer.from(bytes),'E4_VERIFY_AFTER_ARTIFACT_JSON');
 fixedKeys(artifact,['format','version','stage','operation','project','source','actor','operator','manifestSha256','snapshotQuerySha256','policyQuerySha256','mutations']);
 need(artifact.format===singleOwnerE4VerifyAfterArtifactFormat&&artifact.version===1&&artifact.stage==='E4'&&artifact.operation==='E4_VERIFY_AFTER_READ_ONLY'&&artifact.project===PROJECT&&artifact.actor==='postgres'&&artifact.mutations==='NONE','E4_VERIFY_AFTER_ARTIFACT_SHAPE');
 need(SHA40.test(artifact.source)&&artifact.source===source&&text(artifact.operator)&&(!operator||artifact.operator===operator),'E4_VERIFY_AFTER_ARTIFACT_IDENTITY');
 need(SHA64.test(artifact.manifestSha256)&&Buffer.isBuffer(manifestBytes)&&artifact.manifestSha256===digest(manifestBytes),'E4_VERIFY_AFTER_ARTIFACT_MANIFEST');
 need(SHA64.test(artifact.snapshotQuerySha256)&&Buffer.isBuffer(snapshotQueryBytes)&&artifact.snapshotQuerySha256===digest(snapshotQueryBytes),'E4_VERIFY_AFTER_ARTIFACT_SNAPSHOT_QUERY');
 need(SHA64.test(artifact.policyQuerySha256)&&Buffer.isBuffer(policyQueryBytes)&&artifact.policyQuerySha256===digest(policyQueryBytes),'E4_VERIFY_AFTER_ARTIFACT_POLICY_QUERY');
 return artifact;
}

// Produces an E4-shaped predecessor for the existing E5 executor. It is
// explicitly a verify-after record and cannot be used to invoke --e4-commit.
export function makeE4VerifyAfterCompletion({historicalRecordBytes,freshAfterBytes,authorizationBytes,transitionBytes,manifestBytes,artifactBytes,source,now=Date.now()}={}){
 const checked=validateSingleOwnerFreshAfterVerification(freshAfterBytes,{historicalRecordBytes,authorizationBytes,transitionBytes,source,manifestBytes,artifactBytes,now});
 const startedAt=checked.authorization.startsAt;
 const completedAt=checked.verification.observedAt;
 const completion={
  version:1,kind:'OPERATION_COMPLETION',stage:'E4',operationReference:`E4-VERIFY-AFTER-${checked.verificationSha256.slice(0,16)}`,
  approvalSha256:digest(Buffer.from(authorizationBytes)),manifestSha256:checked.authorization.manifestSha256,artifactSha256:checked.authorization.artifactSha256,
  source,project:PROJECT,actor:'postgres',operator:checked.authorization.operator,startedAt,completedAt,outcome:'SUCCEEDED',
  beforeSha256:checked.historical.record.afterSha256,afterSha256:checked.historical.record.afterSha256,
  historicalRecordSha256:checked.historical.recordSha256,freshAfterVerificationSha256:checked.verificationSha256,
  transitionSha256:checked.transition.transitionSha256,recoveryAuthorizationSha256:digest(Buffer.from(authorizationBytes)),
  verifyAfterArtifactSha256:checked.authorization.artifactSha256,rehearsalPassedRef:`E4_VERIFY_AFTER:${checked.verificationSha256}`,
 };
 const completionBytes=Buffer.from(JSON.stringify(completion,null,2)+'\n','utf8');
 return {completion,bytes:completionBytes,completionSha256:digest(completionBytes),canAuthorizeE4Replay:false,mode:'VERIFY_AFTER_ONLY'};
}

function validateSingleOwnerE4Completion(bytes,{historicalRecordBytes,freshAfterBytes,authorizationBytes,transitionBytes,manifestBytes,artifactBytes,source,target,now=Date.now()}={}){
 const completion=json(Buffer.from(bytes),'SINGLE_OWNER_E4_COMPLETION_JSON');
 fixedKeys(completion,['version','kind','stage','operationReference','approvalSha256','manifestSha256','artifactSha256','source','project','actor','operator','startedAt','completedAt','outcome','beforeSha256','afterSha256','historicalRecordSha256','freshAfterVerificationSha256','transitionSha256','recoveryAuthorizationSha256','verifyAfterArtifactSha256','rehearsalPassedRef']);
 const checked=validateSingleOwnerFreshAfterVerification(freshAfterBytes,{historicalRecordBytes,authorizationBytes,transitionBytes,source,manifestBytes,artifactBytes,target,now});
 need(completion.version===1&&completion.kind==='OPERATION_COMPLETION'&&completion.stage==='E4'&&completion.outcome==='SUCCEEDED'&&text(completion.operationReference),'SINGLE_OWNER_E4_COMPLETION_SHAPE');
 need(completion.approvalSha256===digest(authorizationBytes)&&completion.manifestSha256===digest(manifestBytes)&&completion.artifactSha256===digest(artifactBytes)&&completion.source===source&&completion.project===PROJECT&&completion.actor==='postgres'&&completion.operator===checked.authorization.operator,'SINGLE_OWNER_E4_COMPLETION_BINDING');
 need(instant(completion.startedAt)&&instant(completion.completedAt)&&completion.startedAt===checked.authorization.startsAt&&completion.completedAt===checked.verification.observedAt&&Date.parse(completion.startedAt)<=Date.parse(completion.completedAt),'SINGLE_OWNER_E4_COMPLETION_WINDOW');
 need(completion.beforeSha256===checked.historical.record.afterSha256&&completion.afterSha256===checked.historical.record.afterSha256,'SINGLE_OWNER_E4_COMPLETION_SNAPSHOT');
 need(completion.historicalRecordSha256===digest(historicalRecordBytes)&&completion.freshAfterVerificationSha256===checked.verificationSha256&&completion.transitionSha256===digest(transitionBytes)&&completion.recoveryAuthorizationSha256===digest(authorizationBytes)&&completion.verifyAfterArtifactSha256===digest(artifactBytes)&&completion.rehearsalPassedRef===`E4_VERIFY_AFTER:${checked.verificationSha256}`,'SINGLE_OWNER_E4_COMPLETION_CHAIN');
 return {completion,completionSha256:digest(bytes),checked};
}

export function makeSingleOwnerPredecessorChain({source,manifestBytes,transitionBytes,e4CompletionBytes,historicalRecordBytes,freshAfterBytes,authorizationBytes,artifactBytes,e5CompletionBytes,e5ObservationBytes}={}){
 for(const bytes of [manifestBytes,transitionBytes,e4CompletionBytes,historicalRecordBytes,freshAfterBytes,authorizationBytes,artifactBytes,e5CompletionBytes,e5ObservationBytes])need(Buffer.isBuffer(bytes),'SINGLE_OWNER_CHAIN_BYTES');
 const chain={format:singleOwnerPredecessorChainFormat,version:1,stage:'E5',source,project:PROJECT,manifestSha256:digest(manifestBytes),transitionSha256:digest(transitionBytes),e4CompletionSha256:digest(e4CompletionBytes),historicalRecordSha256:digest(historicalRecordBytes),freshAfterSha256:digest(freshAfterBytes),authorizationSha256:digest(authorizationBytes),artifactSha256:digest(artifactBytes),e4TransitionSha256:digest(transitionBytes),e5CompletionSha256:digest(e5CompletionBytes),e5ObservationSha256:digest(e5ObservationBytes)};
 return Buffer.from(JSON.stringify(chain,null,2)+'\n','utf8');
}

export function validateSingleOwnerPredecessorChain(chainBytes,{source,manifestBytes,transitionBytes,e4CompletionBytes,historicalRecordBytes,freshAfterBytes,authorizationBytes,artifactBytes,e5CompletionBytes,e5ObservationBytes,target,now=Date.now()}={}){
 const chain=json(Buffer.from(chainBytes),'SINGLE_OWNER_CHAIN_JSON');
 const chainKeys=['format','version','stage','source','project','manifestSha256','transitionSha256','e4CompletionSha256','historicalRecordSha256','freshAfterSha256','authorizationSha256','artifactSha256','e4TransitionSha256','e5CompletionSha256','e5ObservationSha256'];
 fixedKeys(chain,chainKeys);
 need(chain.format===singleOwnerPredecessorChainFormat&&chain.version===1&&chain.stage==='E5'&&chain.source===source&&chain.project===PROJECT,'SINGLE_OWNER_CHAIN_SHAPE');
 const expected={manifestSha256:manifestBytes,transitionSha256:transitionBytes,e4CompletionSha256:e4CompletionBytes,historicalRecordSha256:historicalRecordBytes,freshAfterSha256:freshAfterBytes,authorizationSha256:authorizationBytes,artifactSha256:artifactBytes,e4TransitionSha256:transitionBytes,e5CompletionSha256:e5CompletionBytes,e5ObservationSha256:e5ObservationBytes};
 for(const [key,bytes] of Object.entries(expected))need(Buffer.isBuffer(bytes)&&chain[key]===digest(bytes),`SINGLE_OWNER_CHAIN_${key.toUpperCase()}`);
 const artifact=validateSingleOwnerE4VerifyAfterArtifact(artifactBytes,{source,manifestBytes,snapshotQueryBytes:Buffer.from(snapshotSql,'utf8'),policyQueryBytes:Buffer.from(policyQueryText([]),'utf8')});
 const completion=validateSingleOwnerE4Completion(e4CompletionBytes,{historicalRecordBytes,freshAfterBytes,authorizationBytes,transitionBytes,manifestBytes,artifactBytes,source,target,now});
 return {chain,chainBytes:Buffer.from(chainBytes),artifact,completion:completion.completion,historicalRecordBytes,freshAfterBytes,authorizationBytes,artifactBytes,transitionBytes,e4CompletionBytes,e5CompletionBytes,e5ObservationBytes};
}

export function validateE4RecoveryPredecessor(bytes,options={}){
 const result=validateHistoricalE4Record(bytes,options);
 return {...result,canAuthorizeE4Replay:false,mode:'VERIFY_AFTER_ONLY'};
}

async function singleOwnerCli(args){
 try{
  if(args.length===0||args[0]==='--plan'){
   console.log(JSON.stringify({status:'PREPARED_NOT_AUTHORIZED',network:'NONE',execution:'NOT_RUN',usage:{verifyAfter:'node backend/tools/e4-recovery.mjs --verify-after <HISTORICAL_STATUS> <FRESH_AFTER> <RECOVERY_AUTH> <ACTIVE_TRANSITION> <MANIFEST> <ARTIFACT> <SOURCE_SHA> <OUTPUT_COMPLETION>'}},null,2));
   return 0;
  }
  if(args.length!==9||args[0]!=='--verify-after')throw Object.assign(Error('INVALID_ARGS'),{code:'INVALID_ARGS'});
  const [,historicalPath,freshPath,authorizationPath,transitionPath,manifestPath,artifactPath,source,outputPath]=args;
  const root=join(homedir(),'.config/wms-test');
  const [historicalBytes,freshBytes,authorizationBytes,transitionBytes,manifestBytes,artifactBytes]=await Promise.all([historicalPath,freshPath,authorizationPath,transitionPath,manifestPath,artifactPath].map(path=>readProtectedGovernanceRecord(path,{root})));
  const result=makeE4VerifyAfterCompletion({historicalRecordBytes:historicalBytes,freshAfterBytes:freshBytes,authorizationBytes,transitionBytes,manifestBytes,artifactBytes,source});
  const output=await writeProtectedGovernanceRecord(outputPath,result.bytes,{root});
  console.log(JSON.stringify({status:'E4_VERIFY_AFTER_ACCEPTED',path:output,completionSha256:result.completionSha256,canAuthorizeE4Replay:false},null,2));
  return 0;
 }catch(error){
  console.log(JSON.stringify({status:'BLOCKED_E4_RECOVERY',code:error.code??'E4_RECOVERY_BLOCKED'}));
  return 2;
 }
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1])process.exitCode=await singleOwnerCli(process.argv.slice(2));
