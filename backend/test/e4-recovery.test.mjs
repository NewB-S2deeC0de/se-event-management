import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {
 continuationFormat,
 freshAfterFormat,
 makeContinuationArtifacts,
 recoveryAuthorizationFormat,
 recoveryFormat,
 sourceTransitionFormat,
 validateContinuationAuthorization,
 validateE4RecoveryRecord,
 validateFreshAfterVerification,
 validateRecoveryPredecessor,
 validateSourceTransition,
} from '../tools/e4-recovery.mjs';
import {localEvidence} from './support/r2-evidence.mjs';
import {encodeEvidencePacket,evidenceEligibility} from '../tools/manifest-evidence.mjs';
import {approvedRealtimeResidualAcceptance} from '../tools/realtime-deny.mjs';
import {fingerprint} from '../tools/strict-manifest.mjs';
import {canonical} from '../tools/strict-json.mjs';
import {normalizeSnapshot} from '../tools/h02-rehearsal.mjs';
import {checkOperationRecord,stages} from '../tools/test-operation-gates.mjs';
import {policyQueryText} from '../tools/catalog-policy.mjs';

const fixtureData=JSON.parse(readFileSync(new URL('./fixtures/r2-local-policy.json',import.meta.url),'utf8'));
const sha=b=>createHash('sha256').update(b).digest('hex');
const buf=x=>Buffer.from(JSON.stringify(x,null,2)+'\n','utf8');
const HIST_SOURCE='b'.repeat(40);
const NEXT_SOURCE='c'.repeat(40);
const PROJECT='mvvrejbrsiqihxkgwmtd';
const HOSTED_PLAN={policy:'B',owner:'wms_test_owner',deployer:'wms_test_deployer',grantor:'supabase_admin',maintenanceBoundary:true,realtimeAcceptance:approvedRealtimeResidualAcceptance};

function makeSnap(fn,events,contextFn){
 return {
  identity:fn.signature,owner:fn.owner,definition:fn.definition,config:fn.configuration,
  securityDefiner:fn.securityDefiner,returnType:fn.returnType,language:fn.language,
  kind:fn.kind,volatility:fn.volatility,parallel:fn.parallel,leakproof:fn.leakproof,
  strict:fn.strict,returnsSet:fn.returnsSet,cost:fn.cost,rows:fn.rows,support:fn.support,
  rawAcl:fn.rawAcl,acl:fn.acl,events,
  dependencies:contextFn.dependencies,sharedDependencies:contextFn.sharedDependencies,
 };
}

function realisticFixture(){
 const base=localEvidence(structuredClone(fixtureData.pre),structuredClone(fixtureData.post));
 const e1Observed=structuredClone(base.evidencePacket.lifecycle.e1.policy);
 const x=localEvidence(structuredClone(fixtureData.pre),structuredClone(fixtureData.post),{e1Observed,bootstrapPlan:HOSTED_PLAN,authorizedSourceRevision:HIST_SOURCE});
 const manifestBytes=buf(x.manifest);
 const packetBytes=buf(encodeEvidencePacket(x.evidencePacket));
 const e1Fn=x.evidencePacket.lifecycle.e1.policy.functions.find(f=>f.identity==='public.rls_auto_enable()');
 const before=makeSnap(x.manifest.h02.before,x.manifest.events,e1Fn);
 const after=makeSnap(x.manifest.h02.after,x.manifest.events,e1Fn);
 const beforeSha=sha(Buffer.from(canonical(normalizeSnapshot(before))));
 const afterSha=sha(Buffer.from(canonical(normalizeSnapshot(after))));
 // Confirm normalized snapshot hashes are distinct from manifest function fingerprints (real-world shape).
 assert.notEqual(beforeSha,x.manifest.h02.beforeSha256);
 assert.notEqual(afterSha,x.manifest.h02.afterSha256);

 const artifactBytes=buf({version:1,operation:'H02_REVOKE_PUBLIC_EXECUTE_COMMIT',project:PROJECT,manifestCanonicalSha256:fingerprint(x.manifest),rehearsalPassedRef:'REH_PASS_01',before,after});
 const approvalBytes=buf({
  version:1,stage:'E4',environment:'isolated-test',project:PROJECT,source:HIST_SOURCE,
  manifestSha256:sha(manifestBytes),artifactSha256:sha(artifactBytes),
  actor:'postgres',operator:'anhnguyen',approvedBy:'DatBui1826; chaengnchang',
  approvalReference:'PR32-E4-AUTH',startsAt:'2026-12-29T02:00:00Z',expiresAt:'2026-12-29T13:00:00Z',
  requirements:Object.fromEntries(stages.E4.map(k=>[k,`VERIFIED_${k}`])),
 });
 const originalResultBytes=buf({
  status:'COMMITTED_RECEIPT_WRITE_FAILED',stage:'E4',committed:true,unknownOutcome:false,receiptWritten:false,
  code:'RECEIPT_WRITE_FAILED',completionSha256:'3'.repeat(64),
  startedAt:'2026-12-29T10:46:19Z',completedAt:'2026-12-29T10:46:20Z',
  beforeSha256:beforeSha,afterSha256:afterSha,
 });
 const rt=JSON.parse(x.evidencePacket.captures.find(c=>c.stage==='E1.7.4').text);
 const postcommitBytes=buf({status:'OBSERVED_NOT_APPROVED',mutations:'NONE',target:rt.target,afterSha256:afterSha});
 const recoveryAuthorizationBytes=buf({
  format:recoveryAuthorizationFormat,project:PROJECT,historicalSource:HIST_SOURCE,recoverySourceRevision:NEXT_SOURCE,
  originalResultSha256:sha(originalResultBytes),reportedCompletionSha256:'3'.repeat(64),
  approvedBy:'DatBui1826; chaengnchang',approvalReference:'PR34-RECOVERY-AUTH',
 });
 const record={
  format:recoveryFormat,stage:'E4',status:'COMMITTED_RECEIPT_UNRECOVERABLE',
  source:HIST_SOURCE,project:PROJECT,actor:'postgres',operator:'anhnguyen',
  approvalSha256:sha(approvalBytes),manifestSha256:sha(manifestBytes),artifactSha256:sha(artifactBytes),
  packetSha256:sha(packetBytes),registerSha256:x.evidencePacket.registerSha256,lifecycleSha256:x.evidencePacket.lifecycle.planSha256,
  originalResultSha256:sha(originalResultBytes),reportedCompletionSha256:'3'.repeat(64),
  originalReceiptBytesAvailable:false,startedAt:'2026-12-29T10:46:19Z',completedAt:'2026-12-29T10:46:20Z',
  beforeSha256:beforeSha,afterSha256:afterSha,rehearsalPassedRef:'REH_PASS_01',
  postcommitInspectionSha256:sha(postcommitBytes),recoveryAuthorizationSha256:sha(recoveryAuthorizationBytes),
  recoveryObservedAt:'2026-12-29T10:50:00Z',recoverySourceRevision:NEXT_SOURCE,
 };
 const recordBytes=buf(record);
 const files={
  recordBytes,originalResultBytes,approvalBytes,manifestBytes,artifactBytes,packetBytes,
  postcommitBytes,recoveryAuthorizationBytes,
 };
 return {x,rt,before,after,record,files};
}

test('raw validator proves realistic H02 snapshot chain and never authorizes E4 replay',()=>{
 const f=realisticFixture();
 const now=Date.parse('2026-12-29T12:00:00Z');
 const res=validateRecoveryPredecessor(f.files.recordBytes,{...f.files,source:NEXT_SOURCE,historicalSource:HIST_SOURCE,operator:'anhnguyen',now});
 assert.equal(res.canAuthorizeE4Replay,false);
 assert.equal(res.sha256,sha(f.files.recordBytes));
 assert.equal(res.completedAt,'2026-12-29T10:46:20Z');

 // Parsed record vs raw bytes mismatch fails closed.
 assert.throws(()=>validateE4RecoveryRecord({...f.record,rehearsalPassedRef:'forged'},{...f.files,source:NEXT_SOURCE,historicalSource:HIST_SOURCE,operator:'anhnguyen',now}),/RECOVERY_PARSED_RECORD_MISMATCH/);

 // Tampered recovery authorization fails closed.
 const badAuth=buf({...JSON.parse(f.files.recoveryAuthorizationBytes.toString('utf8')),approvedBy:'forged'});
 assert.throws(()=>validateRecoveryPredecessor(f.files.recordBytes,{...f.files,recoveryAuthorizationBytes:badAuth,source:NEXT_SOURCE,historicalSource:HIST_SOURCE,operator:'anhnguyen',now}),/RECOVERY_AUTHORIZATION_DIGEST/);
});

test('continuation authorization enforces active window across gates and evidenceEligibility',()=>{
 const f=realisticFixture();
 const now=Date.parse('2026-12-30T04:00:00Z');
 const rec=validateRecoveryPredecessor(f.files.recordBytes,{...f.files,source:NEXT_SOURCE,historicalSource:HIST_SOURCE,operator:'anhnguyen',now});
 const contAuthObj={
  format:continuationFormat,project:PROJECT,purpose:'POST_E4_CONTINUATION',
  recoverySha256:rec.sha256,historicalSource:HIST_SOURCE,continuationSource:NEXT_SOURCE,
  target:f.rt.target,operator:'anhnguyen',startsAt:'2026-12-30T02:00:00Z',expiresAt:'2026-12-30T13:00:00Z',
  allowedOperations:['E5_OBSERVE','E6_INSTALL','E7_OBSERVE','FINAL_VERIFY'],
  reviewer:'DatBui1826; chaengnchang',approvalReference:'PR34-CONT-AUTH',
 };
 const contAuthBytes=buf(contAuthObj);
 const activeAuth=validateContinuationAuthorization(contAuthBytes,{recovery:rec,fromSource:HIST_SOURCE,toSource:NEXT_SOURCE,target:f.rt.target,operator:'anhnguyen',now});
 assert.equal(activeAuth.purpose,'POST_E4_CONTINUATION');

 // Expired continuation authorization is rejected both directly and inside checkOperationRecord/evidenceEligibility.
 assert.throws(()=>validateContinuationAuthorization(contAuthBytes,{recovery:rec,fromSource:HIST_SOURCE,toSource:NEXT_SOURCE,target:f.rt.target,operator:'anhnguyen',now:Date.parse('2026-12-30T13:00:00Z')}),/CONTINUATION_WINDOW/);

 const expiredManifest=structuredClone(f.x.manifest);
 expiredManifest.review.expiresAt='2026-12-29T14:28:54Z';
 const expiredManifestBytes=buf(expiredManifest);
 const expiredPacket=structuredClone(f.x.evidencePacket);
 expiredPacket.register.expiresAt='2026-12-29T14:28:54Z';
 expiredPacket.register.manifestSha256=fingerprint(expiredManifest);
 expiredPacket.register.privateReview.manifestSha256=fingerprint(expiredManifest);
 expiredPacket.registerSha256=fingerprint(expiredPacket.register);

 const e5Art=buf(makeContinuationArtifacts({source:NEXT_SOURCE,operator:'anhnguyen',bootstrapPlan:HOSTED_PLAN,e6ReceiptSha256:'a'.repeat(64),e6SqlSha256:{'010':'a'.repeat(64),'020':'a'.repeat(64),'030':'a'.repeat(64),'040':'a'.repeat(64)},e6PostcleanupSha256:'a'.repeat(64)}).E5);
 const e5Approval=JSON.parse(buf({
  version:1,stage:'E5',environment:'isolated-test',project:PROJECT,source:NEXT_SOURCE,
  manifestSha256:sha(expiredManifestBytes),artifactSha256:sha(e5Art),
  actor:'postgres',operator:'anhnguyen',approvedBy:'DatBui1826; chaengnchang',
  approvalReference:'PR34-E5-AUTH',startsAt:'2026-12-30T02:00:00Z',expiresAt:'2026-12-30T13:00:00Z',
  requirements:Object.fromEntries(stages.E5.map(k=>[k,`VERIFIED_${k}`])),
 }).toString('utf8'));

 // Active continuation allows E5 over expired historical manifest; expired continuation rejects it.
 assert.equal(checkOperationRecord(e5Approval,{stage:'E5',source:NEXT_SOURCE,manifestBytes:expiredManifestBytes,artifactBytes:e5Art,now,continuationAuthorization:activeAuth}).status,'EXTERNAL_RECORDS_MATCH_ONLY');
 assert.throws(()=>checkOperationRecord(e5Approval,{stage:'E5',source:NEXT_SOURCE,manifestBytes:expiredManifestBytes,artifactBytes:e5Art,now:Date.parse('2026-12-30T13:00:00Z'),continuationAuthorization:activeAuth}),/Operation gate not satisfied/);
 assert.equal(evidenceEligibility(expiredManifest,expiredPacket,{purpose:'E4',now,continuationAuthorization:activeAuth}).eligible,true);
 assert.equal(evidenceEligibility(expiredManifest,expiredPacket,{purpose:'E4',now:Date.parse('2026-12-30T13:00:00Z'),continuationAuthorization:activeAuth}).eligible,false);
});

test('source transition and catalog-backed fresh E4-after verification reject tampered artifacts/snapshots/policies',()=>{
 const f=realisticFixture();
 const now=Date.parse('2026-12-30T04:00:00Z');
 const rec=validateRecoveryPredecessor(f.files.recordBytes,{...f.files,source:NEXT_SOURCE,historicalSource:HIST_SOURCE,operator:'anhnguyen',now});
 const contAuthBytes=buf({
  format:continuationFormat,project:PROJECT,purpose:'POST_E4_CONTINUATION',
  recoverySha256:rec.sha256,historicalSource:HIST_SOURCE,continuationSource:NEXT_SOURCE,
  target:f.rt.target,operator:'anhnguyen',startsAt:'2026-12-30T02:00:00Z',expiresAt:'2026-12-30T13:00:00Z',
  allowedOperations:['E5_OBSERVE','E6_INSTALL','E7_OBSERVE','FINAL_VERIFY'],
  reviewer:'DatBui1826; chaengnchang',approvalReference:'PR34-CONT-AUTH',
 });
 const contArts=makeContinuationArtifacts({
  source:NEXT_SOURCE,operator:'anhnguyen',bootstrapPlan:HOSTED_PLAN,
  e6ReceiptSha256:'4'.repeat(64),
  e6SqlSha256:{'010':'1'.repeat(64),'020':'2'.repeat(64),'030':'3'.repeat(64),'040':'4'.repeat(64)},
  e6PostcleanupSha256:'5'.repeat(64),
 });
 assert.equal(contArts.E5.querySha256,sha(Buffer.from(policyQueryText([]),'utf8')));
 assert.equal(contArts.E6.querySha256,sha(Buffer.from(policyQueryText([HOSTED_PLAN.owner,HOSTED_PLAN.deployer]),'utf8')));
 assert.equal(contArts.E7.querySha256,contArts.E6.querySha256);

 const e5Bytes=buf(contArts.E5),e6Bytes=buf(contArts.E6),e7Bytes=buf(contArts.E7);
 const transitionBytes=buf({
  format:sourceTransitionFormat,recoverySha256:rec.sha256,authorizationSha256:sha(contAuthBytes),
  fromSource:HIST_SOURCE,toSource:NEXT_SOURCE,
  artifacts:[
   {stage:'E5',source:NEXT_SOURCE,sha256:sha(e5Bytes)},
   {stage:'E6',source:NEXT_SOURCE,sha256:sha(e6Bytes)},
   {stage:'E7',source:NEXT_SOURCE,sha256:sha(e7Bytes)},
  ],
 });
 validateSourceTransition(transitionBytes,{recovery:rec,authorization:contAuthBytes,fromSource:HIST_SOURCE,toSource:NEXT_SOURCE,stage:'E5',stageArtifactBytes:e5Bytes});
 assert.throws(()=>validateSourceTransition(transitionBytes,{recovery:rec,authorization:contAuthBytes,fromSource:HIST_SOURCE,toSource:NEXT_SOURCE,stage:'E5',stageArtifactBytes:e6Bytes}),/SOURCE_TRANSITION_STAGE_DIGEST/);

 const goodFresh=buf({
  format:freshAfterFormat,status:'PASS',mutations:'NONE',source:NEXT_SOURCE,
  recoverySha256:rec.sha256,authorizationSha256:sha(contAuthBytes),target:f.rt.target,
  identity:{current_user:'postgres',session_user:'postgres',database:'postgres',server_version:'17.12',version_num:'170012',read_only:'on',recovery:false},
  observedAt:'2026-12-30T03:30:00Z',snapshot:f.after,catalogPolicy:f.x.evidencePacket.lifecycle.e4After.policy,
 });
 validateFreshAfterVerification(goodFresh,{record:rec,authorizationBytes:contAuthBytes,manifest:f.x.manifest,packet:f.x.evidencePacket,source:NEXT_SOURCE,target:f.rt.target,now});

 // Snapshot still having PUBLIC EXECUTE (before-state) fails closed!
 const badSnap=buf({...JSON.parse(goodFresh.toString('utf8')),snapshot:f.before});
 assert.throws(()=>validateFreshAfterVerification(badSnap,{record:rec,authorizationBytes:contAuthBytes,manifest:f.x.manifest,packet:f.x.evidencePacket,source:NEXT_SOURCE,target:f.rt.target,now}),/FRESH_AFTER_SNAPSHOT_MISMATCH/);

 // Catalog policy still at E1 (not E4-after) fails closed!
 const badPolicy=buf({...JSON.parse(goodFresh.toString('utf8')),catalogPolicy:f.x.evidencePacket.lifecycle.e1.policy});
 assert.throws(()=>validateFreshAfterVerification(badPolicy,{record:rec,authorizationBytes:contAuthBytes,manifest:f.x.manifest,packet:f.x.evidencePacket,source:NEXT_SOURCE,target:f.rt.target,now}),/FRESH_AFTER_POLICY_MISMATCH/);
});
