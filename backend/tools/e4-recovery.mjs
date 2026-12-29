// Strict recovery predecessor for a committed E4 whose completion bytes were lost.
import {createHash} from 'node:crypto';
import {fixedKeys,parseStrictJson} from './strict-json.mjs';
const SHA64=/^[a-f0-9]{64}$/u, SHA40=/^[a-f0-9]{40}$/u;
const instant=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/u.test(s)&&Number.isFinite(Date.parse(s));
const digest=b=>createHash('sha256').update(b).digest('hex');
const text=s=>typeof s==='string'&&s.length>0&&!/[\x00-\x1f]/u.test(s);
const need=(v,c)=>{if(!v)throw Error(c);};
export const recoveryFormat='wms-e4-commit-recovery/v1';
// Deliberately distinct from OPERATION_COMPLETION; never authorizes E4 replay.
export function validateE4RecoveryRecord(record,{recordBytes,originalResultBytes,approvalBytes,manifestBytes,artifactBytes,packetBytes,postcommitBytes,recoveryAuthorizationBytes,source,project='mvvrejbrsiqihxkgwmtd',actor='postgres',operator,now=Date.now()}={}){
 fixedKeys(record,['format','stage','status','source','project','actor','operator','approvalSha256','manifestSha256','artifactSha256','packetSha256','registerSha256','lifecycleSha256','originalResultSha256','reportedCompletionSha256','originalReceiptBytesAvailable','startedAt','completedAt','beforeSha256','afterSha256','rehearsalPassedRef','postcommitInspectionSha256','recoveryAuthorizationSha256','recoveryObservedAt','recoverySourceRevision']);
 need(record.format===recoveryFormat&&record.stage==='E4'&&record.status==='COMMITTED_RECEIPT_UNRECOVERABLE','RECOVERY_SHAPE');
 need(record.source===source&&SHA40.test(record.source)&&record.project===project&&record.actor===actor&&record.operator===operator&&text(record.operator),'RECOVERY_IDENTITY');
 need(record.originalReceiptBytesAvailable===false&&SHA64.test(record.originalResultSha256)&&SHA64.test(record.reportedCompletionSha256),'RECOVERY_ORIGINAL_RECEIPT');
 need(originalResultBytes&&digest(originalResultBytes)===record.originalResultSha256,'RECOVERY_RESULT_BINDING');
 for(const [key,bytes] of [['approvalSha256',approvalBytes],['manifestSha256',manifestBytes],['artifactSha256',artifactBytes],['packetSha256',packetBytes],['postcommitInspectionSha256',postcommitBytes],['recoveryAuthorizationSha256',recoveryAuthorizationBytes]])need(bytes&&SHA64.test(record[key])&&digest(bytes)===record[key],`RECOVERY_${key.toUpperCase()}`);
 need(SHA64.test(record.registerSha256)&&SHA64.test(record.lifecycleSha256),'RECOVERY_EVIDENCE_DIGESTS');
 need(instant(record.startedAt)&&instant(record.completedAt)&&Date.parse(record.startedAt)<=Date.parse(record.completedAt)&&Date.parse(record.completedAt)<=now,'RECOVERY_TIME');
 need(SHA64.test(record.beforeSha256)&&SHA64.test(record.afterSha256)&&text(record.rehearsalPassedRef)&&instant(record.recoveryObservedAt)&&Date.parse(record.recoveryObservedAt)<=now,'RECOVERY_STATE_BINDING');
 need(SHA40.test(record.recoverySourceRevision),'RECOVERY_SOURCE_TRANSITION');
 need(recordBytes&&digest(recordBytes)===digest(recordBytes),'RECOVERY_RECORD_BYTES_REQUIRED');
 return {kind:'E4_COMMIT_RECOVERY',stage:'E4',sha256:digest(recordBytes),completedAt:record.completedAt,canAuthorizeE4Replay:false};
}
export function validateRecoveryPredecessor(bytes,options={}){const recordBytes=Buffer.from(bytes);return validateE4RecoveryRecord(parseStrictJson(recordBytes.toString('utf8')),{...options,recordBytes});}
