import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {validateE4RecoveryRecord,validateRecoveryPredecessor} from '../tools/e4-recovery.mjs';

const bytes=Buffer.from('fixture');
const sha='a'.repeat(64);
const record={format:'wms-e4-commit-recovery/v1',stage:'E4',status:'COMMITTED_RECEIPT_UNRECOVERABLE',source:'b'.repeat(40),project:'mvvrejbrsiqihxkgwmtd',actor:'postgres',operator:'anhnguyen',approvalSha256:sha,manifestSha256:sha,artifactSha256:sha,packetSha256:sha,registerSha256:sha,lifecycleSha256:sha,originalResultSha256:'c'.repeat(64),reportedCompletionSha256:'d'.repeat(64),originalReceiptBytesAvailable:false,startedAt:'2026-12-29T10:46:19Z',completedAt:'2026-12-29T10:46:20Z',beforeSha256:sha,afterSha256:sha,rehearsalPassedRef:'ref',postcommitInspectionSha256:sha,recoveryAuthorizationSha256:sha,recoveryObservedAt:'2026-12-29T10:50:00Z',recoverySourceRevision:'e'.repeat(40)};
for(const k of ['originalResultSha256','approvalSha256','manifestSha256','artifactSha256','packetSha256','postcommitInspectionSha256','recoveryAuthorizationSha256','registerSha256','lifecycleSha256'])record[k]=createHash('sha256').update(bytes).digest('hex');
const recordBytes=Buffer.from(JSON.stringify(record,null,2)+'\n');
const opts={recordBytes,originalResultBytes:bytes,approvalBytes:bytes,manifestBytes:bytes,artifactBytes:bytes,packetBytes:bytes,postcommitBytes:bytes,recoveryAuthorizationBytes:bytes,source:record.source,operator:'anhnguyen',now:Date.parse('2026-12-29T11:00:00Z')};
test('valid recovery predecessor is distinct and cannot replay E4',()=>assert.deepEqual(validateE4RecoveryRecord(record,opts).canAuthorizeE4Replay,false));
test('raw bytes must be the parsed record',()=>assert.throws(()=>validateRecoveryPredecessor(Buffer.from(JSON.stringify({...record,operator:'other'},null,2)+'\n'),{...opts}),/RECOVERY_IDENTITY/));
test('ordinary completion shape is rejected as recovery',()=>assert.throws(()=>validateE4RecoveryRecord({...record,format:'wms-operation/v1'},opts),/RECOVERY_SHAPE/));
test('changed original result is rejected',()=>assert.throws(()=>validateE4RecoveryRecord(record,{...opts,originalResultBytes:Buffer.from('changed')}),/RECOVERY_RESULT_BINDING/));
