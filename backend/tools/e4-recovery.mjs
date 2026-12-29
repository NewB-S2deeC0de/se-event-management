// Offline E4 postcommit recovery validation and continuation package.
import {createHash} from 'node:crypto';
import {parseStrictJson,fixedKeys,canonical} from './strict-json.mjs';
import {protectedBytes} from './test-operation-gates.mjs';
const SHA64=/^[a-f0-9]{64}$/u, SHA40=/^[a-f0-9]{40}$/u, PROJECT='mvvrejbrsiqihxkgwmtd';
export const recoveryFormat='wms-e4-commit-recovery/v1';
export const continuationFormat='wms-e4-continuation-authorization/v1';
const text=s=>typeof s==='string'&&s.length>0&&!/[\x00-\x1f]/u.test(s);
const instant=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/u.test(s)&&Number.isFinite(Date.parse(s));
const digest=b=>createHash('sha256').update(b).digest('hex');
const need=(v,c)=>{if(!v)throw Error(c);};
const json=(b,c)=>{need(Buffer.isBuffer(b),c);try{return parseStrictJson(b.toString('utf8'));}catch{throw Error(c);}};
const verified=(b,key,expected)=>{const v=json(b,`RECOVERY_${key}_JSON`);need(digest(b)===expected,`RECOVERY_${key}_DIGEST`);return v;};

function validateRecord(record,files,{source,historicalSource=source,operator,now=Date.now()}={}){
 fixedKeys(record,['format','stage','status','source','project','actor','operator','approvalSha256','manifestSha256','artifactSha256','packetSha256','registerSha256','lifecycleSha256','originalResultSha256','reportedCompletionSha256','originalReceiptBytesAvailable','startedAt','completedAt','beforeSha256','afterSha256','rehearsalPassedRef','postcommitInspectionSha256','recoveryAuthorizationSha256','recoveryObservedAt','recoverySourceRevision']);
 need(record.format===recoveryFormat&&record.stage==='E4'&&record.status==='COMMITTED_RECEIPT_UNRECOVERABLE','RECOVERY_SHAPE');
 need(SHA40.test(record.source)&&record.source===historicalSource&&record.project===PROJECT&&record.actor==='postgres'&&record.operator===operator&&text(record.operator),'RECOVERY_IDENTITY');
 need(record.originalReceiptBytesAvailable===false&&SHA64.test(record.originalResultSha256)&&SHA64.test(record.reportedCompletionSha256),'RECOVERY_ORIGINAL_RECEIPT');
 need(instant(record.startedAt)&&instant(record.completedAt)&&Date.parse(record.startedAt)<=Date.parse(record.completedAt)&&Date.parse(record.completedAt)<=now,'RECOVERY_TIME');
 need(SHA64.test(record.beforeSha256)&&SHA64.test(record.afterSha256)&&text(record.rehearsalPassedRef)&&instant(record.recoveryObservedAt)&&Date.parse(record.recoveryObservedAt)<=now,'RECOVERY_STATE_BINDING');
 need(SHA40.test(record.recoverySourceRevision),'RECOVERY_SOURCE_TRANSITION');
 const result=json(files.originalResultBytes,'RECOVERY_RESULT_JSON');
 need(digest(files.originalResultBytes)===record.originalResultSha256&&result.status==='COMMITTED_RECEIPT_WRITE_FAILED'&&result.committed===true&&result.unknownOutcome===false&&result.receiptWritten===false,'RECOVERY_RESULT_SEMANTICS');
 need(result.completionSha256===record.reportedCompletionSha256&&result.startedAt===record.startedAt&&result.completedAt===record.completedAt&&result.beforeSha256===record.beforeSha256&&result.afterSha256===record.afterSha256,'RECOVERY_RESULT_BINDING');
 const approval=json(files.approvalBytes,'RECOVERY_APPROVAL_JSON');
 fixedKeys(approval,['version','stage','environment','project','source','manifestSha256','artifactSha256','actor','operator','approvedBy','approvalReference','startsAt','expiresAt','requirements']);
 need(approval.version===1&&approval.stage==='E4'&&approval.environment==='isolated-test'&&approval.project===PROJECT&&approval.source===historicalSource&&approval.actor===record.actor&&approval.operator===record.operator,'RECOVERY_APPROVAL_SEMANTICS');
 need(instant(approval.startsAt)&&instant(approval.expiresAt)&&Date.parse(approval.startsAt)<=Date.parse(record.startedAt)&&Date.parse(record.completedAt)<Date.parse(approval.expiresAt),'RECOVERY_HISTORICAL_AUTHORITY');
 need(digest(files.approvalBytes)===record.approvalSha256,'RECOVERY_APPROVAL_DIGEST');
 const manifest=verified(files.manifestBytes,'MANIFEST',record.manifestSha256),artifact=verified(files.artifactBytes,'ARTIFACT',record.artifactSha256),packet=verified(files.packetBytes,'PACKET',record.packetSha256),register=verified(files.registerBytes,'REGISTER',record.registerSha256),lifecycle=json(files.lifecycleBytes,'RECOVERY_LIFECYCLE_JSON'),inspection=verified(files.postcommitBytes,'POSTCOMMIT',record.postcommitInspectionSha256);
 need((manifest.target?.project===PROJECT||manifest.project===PROJECT)&&manifest.h02?.beforeSha256===record.beforeSha256&&manifest.h02?.afterSha256===record.afterSha256,'RECOVERY_MANIFEST_SEMANTICS');
 need(artifact.operation==='H02_REVOKE_PUBLIC_EXECUTE_COMMIT'&&artifact.project===PROJECT&&artifact.rehearsalPassedRef===record.rehearsalPassedRef&&artifact.before&&artifact.after,'RECOVERY_ARTIFACT_SEMANTICS');
 const capture=packet.captures?.find(c=>c.stage==='E1.7.4'),captureRaw=capture?.text?json(Buffer.from(capture.text),'RECOVERY_CAPTURE_JSON'):capture?.raw;
 need((packet.project===PROJECT||captureRaw?.target?.project===PROJECT)&&packet.lifecycle?.e4After?.policy,'RECOVERY_PACKET_SEMANTICS');
 need(register.manifestSha256===record.manifestSha256&&register.lifecycleSha256===record.lifecycleSha256&&(!lifecycle.planSha256||lifecycle.planSha256===record.lifecycleSha256)&&lifecycle.e4After?.policy,'RECOVERY_REGISTER_SEMANTICS');
 need(inspection.status==='OBSERVED_NOT_APPROVED'&&inspection.mutations==='NONE'&&inspection.target?.project===PROJECT,'RECOVERY_INSPECTION_SEMANTICS');
 return record;
}

// Sole raw-byte entry point: parse, validate and hash exactly these bytes.
export function validateRecoveryPredecessor(bytes,options={}){
 const recordBytes=Buffer.from(bytes), record=json(recordBytes,'RECOVERY_RECORD_JSON');
 validateRecord(record,options,{source:options.source,historicalSource:options.historicalSource??record.source,operator:options.operator,now:options.now});
 return {kind:'E4_COMMIT_RECOVERY',stage:'E4',sha256:digest(recordBytes),completedAt:record.completedAt,canAuthorizeE4Replay:false,record};
}
export function validateE4RecoveryRecord(record,options={}){
 need(Buffer.isBuffer(options.recordBytes),'RECOVERY_RECORD_BYTES_REQUIRED');
 need(canonical(json(options.recordBytes,'RECOVERY_RECORD_JSON'))===canonical(record),'RECOVERY_PARSED_RECORD_MISMATCH');
 return validateRecoveryPredecessor(options.recordBytes,options);
}

export async function loadProtectedRecoveryContext(spec,{root,read=protectedBytes}={}){
 const out={};
 for(const key of ['record','originalResult','approval','manifest','artifact','packet','register','lifecycle','postcommit','recoveryAuthorization','sourceTransition','continuationAuthorization']){
  const item=spec[key];if(!item)continue;const bytes=await read(item.path,root);need(digest(bytes)===item.sha256,`RECOVERY_${key.toUpperCase()}_PATH_DIGEST`);out[`${key}Bytes`]=bytes;
 }
 for(const key of ['record','originalResult','approval','manifest','artifact','packet','register','lifecycle','postcommit','recoveryAuthorization','sourceTransition','continuationAuthorization'])need(out[`${key}Bytes`],`RECOVERY_CONTEXT_${key.toUpperCase()}`);
 return out;
}
export function validateContinuationAuthorization(bytes,{recovery,fromSource,toSource,target,operator,now=Date.now()}={}){
 const auth=json(Buffer.from(bytes),'CONTINUATION_AUTH_JSON');fixedKeys(auth,['format','project','purpose','recoverySha256','historicalSource','continuationSource','target','operator','startsAt','expiresAt','allowedOperations','reviewer','approvalReference']);
 need(auth.format===continuationFormat&&auth.project===PROJECT&&auth.purpose==='POST_E4_CONTINUATION','CONTINUATION_SHAPE');
 need(auth.recoverySha256===recovery.sha256&&auth.historicalSource===fromSource&&auth.continuationSource===toSource&&auth.operator===operator,'CONTINUATION_BINDING');
 need(auth.target?.project===target.project&&auth.target?.host===target.host&&auth.target?.tlsAuthorized===true,'CONTINUATION_TARGET');
 need(Array.isArray(auth.allowedOperations)&&canonical(auth.allowedOperations)===canonical(['E5_OBSERVE','E6_INSTALL','E7_OBSERVE','FINAL_VERIFY']),'CONTINUATION_OPERATIONS');
 need(instant(auth.startsAt)&&instant(auth.expiresAt)&&Date.parse(auth.startsAt)<=now&&now<Date.parse(auth.expiresAt),'CONTINUATION_WINDOW');need(text(auth.reviewer)&&text(auth.approvalReference),'CONTINUATION_REVIEW');return auth;
}
export function validateSourceTransition(bytes,{recovery,authorization,fromSource,toSource}={}){
 const t=json(Buffer.from(bytes),'SOURCE_TRANSITION_JSON');fixedKeys(t,['format','recoverySha256','authorizationSha256','fromSource','toSource','artifacts']);
 need(t.format==='wms-source-transition/v1'&&t.recoverySha256===recovery.sha256&&t.authorizationSha256===digest(authorization)&&t.fromSource===fromSource&&t.toSource===toSource,'SOURCE_TRANSITION_BINDING');need(Array.isArray(t.artifacts)&&t.artifacts.length===3&&t.artifacts.every(a=>a.source===toSource&&SHA64.test(a.sha256)),'SOURCE_TRANSITION_ARTIFACTS');return t;
}
export function validateFreshAfterVerification(bytes,{record,continuation,source,target,now=Date.now()}={}){
 const v=json(Buffer.from(bytes),'FRESH_AFTER_JSON');need(v.format==='wms-e4-after-verification/v1'&&v.status==='PASS'&&v.mutations==='NONE','FRESH_AFTER_STATUS');need(v.recoverySha256===record.sha256&&v.authorizationSha256===digest(Buffer.from(JSON.stringify(continuation)))&&v.source===source,'FRESH_AFTER_BINDING');need(v.target?.project===target.project&&v.target?.tlsAuthorized===true&&v.target?.host===target.host,'FRESH_AFTER_TARGET');need(v.publicExecute===false&&v.explicitGrantsPreserved===true&&v.functionUnchanged===true&&v.eventBindingsUnchanged===true&&v.dependenciesUnchanged===true&&v.samePolicy===true&&v.assertPolicyE5===true,'FRESH_AFTER_POLICY');need(instant(v.observedAt)&&Date.parse(v.observedAt)<=now,'FRESH_AFTER_TIME');return v;
}
export function makeContinuationArtifacts({source,operator,authorizationSha256,recoverySha256,querySha256}){return ['E5','E6','E7'].map(stage=>({format:'wms-phase-operation/v1',stage,project:PROJECT,source,actor:'postgres',operator,queryVersion:'catalog-policy/v1',querySha256,authorizationSha256,recoverySha256}));}
