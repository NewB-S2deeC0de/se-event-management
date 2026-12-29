// Mocked-DB executor integration tests for E4 postcommit recovery & E5-E7 continuation.
// Uses an in-memory mocked DB client and local fixtures; NOT live Hosted Supabase TEST verification.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {mkdtemp,readdir,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {atomicWriteFile,runHostedPhaseExecutor} from '../tools/hosted-phase-executor.mjs';
import {
 continuationFormat,
 makeContinuationArtifacts,
 recoveryAuthorizationFormat,
 recoveryFormat,
 sourceTransitionFormat,
} from '../tools/e4-recovery.mjs';
import {localEvidence} from './support/r2-evidence.mjs';
import {
 captureReceipts,
 encodeEvidencePacket,
 evidenceEligibility,
 loadProtectedPhaseContext,
 verifyProtectedPhaseObservations,
} from '../tools/manifest-evidence.mjs';
import {makeLifecycle,phaseNames} from '../tools/evidence-phases.mjs';
import {snapshotSql} from '../tools/h02-rehearsal.mjs';
import {contextSql,functionSnapshotSql,policyQueryText,targetSignatures} from '../tools/catalog-policy.mjs';
import {approvedRealtimeResidualAcceptance} from '../tools/realtime-deny.mjs';
import {fingerprint} from '../tools/strict-manifest.mjs';
import {digest} from '../tools/realtime-scope.mjs';
import {stages} from '../tools/test-operation-gates.mjs';

const fixture=JSON.parse(readFileSync(new URL('./fixtures/r2-local-policy.json',import.meta.url),'utf8'));
const HIST_SOURCE='73535dbd319d94ed5d94abf295ce7cad762adf2b';
const RECOVERY_SOURCE='c'.repeat(40);
const PROJECT='mvvrejbrsiqihxkgwmtd';
const HIST_NOW=Date.parse('2026-12-29T10:46:19Z');
const CONT_NOW=Date.parse('2026-12-30T04:00:00Z');
const ENV_BYTES=Buffer.from(`WMS_TEST_PROJECT_REF=${PROJECT}\nWMS_TEST_DB_URL=postgresql://postgres.${PROJECT}:fixture@aws-1-ap-northeast-2.pooler.supabase.com:5432/postgres\n`);
const CA_BYTES=Buffer.from('fixture-ca');
const HOSTED_PLAN={policy:'B',owner:'wms_test_owner',deployer:'wms_test_deployer',grantor:'supabase_admin',maintenanceBoundary:true,realtimeAcceptance:approvedRealtimeResidualAcceptance};
const ID_ROW_RO={current_user:'postgres',session_user:'postgres',database:'postgres',server_version:'17.12',version_num:'170012',read_only:'on',recovery:false};
const ID_ROW_RW={...ID_ROW_RO,read_only:'off'};
const jsonBuf=obj=>Buffer.from(JSON.stringify(obj,null,2)+'\n','utf8');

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

function makeCatalogResponder(policy,fnMap){
 return sql=>{
  if(sql==="SELECT pg_catalog.current_setting('search_path') AS path")return {rows:[{path:'pg_catalog'}]};
  if(sql===contextSql(policy.actors))return {rows:[{context:policy.context}]};
  for(const sig of targetSignatures){
   if(sql===functionSnapshotSql(sig)){
    const normSig=sig.startsWith('realtime.')?'realtime.apply_rls(wal jsonb, max_record_bytes integer)':sig;
    return {rows:[{snapshot:fnMap(normSig)}]};
   }
  }
  return undefined;
 };
}

function makeChainClient({before,after,e4After,e6Expected,postExpected,snapReturnsAfterOnly=false}={}){
 const queries=[];let snaps=0,txRo=false,capturePhase='e6';
 return {
  queries,
  connection:{stream:{encrypted:true,authorized:true}},
  end:async()=>{},
  query:async sql=>{
   queries.push(sql);
   if(sql==='BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY'){txRo=true;return {rows:[]};}
   if(sql==='BEGIN ISOLATION LEVEL REPEATABLE READ'||sql==='ROLLBACK'||sql==='COMMIT'){txRo=false;return {rows:[]};}
   if(sql.startsWith('SELECT current_user'))return {rows:[txRo?ID_ROW_RO:ID_ROW_RW]};
   if(sql===snapshotSql)return {rows:[{snapshot:snapReturnsAfterOnly?after:(++snaps===1?before:after)}]};
   if(sql.startsWith('SELECT rolname FROM pg_catalog.pg_roles'))return {rows:[]};
   if(sql.includes("has_table_privilege('postgres','auth.users','TRIGGER')"))return {rows:[{ok:true}]};
   if(sql.includes('-- postcleanup')){capturePhase='post';return {rows:[]};}
   for(const pol of [e4After,capturePhase==='e6'?e6Expected:postExpected].filter(Boolean)){
    const r=makeCatalogResponder(pol,s=>pol.functions.find(f=>f.identity===s))(sql);
    if(r)return r;
   }
   return {rows:[]};
  },
 };
}

function makeMemoryFs(files){
 const written=new Map();
 const dirs=new Set();
 return {
  written,dirs,
  load:async p=>{if(!files.has(p))throw Object.assign(Error('ENOENT:'+p),{code:'ENOENT'});return files.get(p);},
  makeOutDir:async p=>{
   if(dirs.has(p))throw Object.assign(Error('OUTPUT_ALREADY_EXISTS'),{code:'OUTPUT_ALREADY_EXISTS'});
   dirs.add(p);return p;
  },
  writeFile:async(p,data)=>{written.set(p,Buffer.from(data));files.set(p,Buffer.from(data));},
 };
}

function makeApproval(stage,source,manifestBytes,artifactBytes,startsAt,expiresAt){
 return jsonBuf({
  version:1,stage,environment:'isolated-test',project:PROJECT,source,
  manifestSha256:digest(manifestBytes),artifactSha256:digest(artifactBytes),
  actor:'postgres',operator:'anhnguyen',approvedBy:'DatBui1826; chaengnchang',
  approvalReference:`AUTH_${stage}`,startsAt,expiresAt,
  requirements:Object.fromEntries(stages[stage].map(k=>[k,`VERIFIED_${k}`])),
 });
}

test('E5 recovery CLI rejects a predecessor without a protected package before connecting',async()=>{
 const source='c'.repeat(40), recovery=Buffer.from('{"format":"wms-e4-commit-recovery/v1"}'), files=new Map([['a',Buffer.from('{}')],['m',Buffer.from('{}')],['p',Buffer.from('{}')],['art',Buffer.from('{}')],['e4',recovery],['env',Buffer.from('')],['ca',Buffer.from('')]]);
 let connected=false,out;
 const code=await runHostedPhaseExecutor(['--e5-observe','a','m','p','art','e4','env','ca',source,'out'],{
  load:async p=>files.get(p),nodeVersion:'24.24.0',env:{},checkout:()=>({revision:source,dirty:''}),connect:()=>{connected=true;},write:s=>{out=JSON.parse(s);},nowFn:()=>CONT_NOW,localFixture:true,
 });
 assert.equal(code,2);assert.equal(out.code,'RECOVERY_CONTEXT_REQUIRED');assert.equal(connected,false);
});

test('R-07 preflight output reservation and pre-commit durable intent protect against EEXIST and disk failure before COMMIT',async()=>{
 const base=localEvidence(structuredClone(fixture.pre),structuredClone(fixture.post));
 const e1Observed=structuredClone(base.evidencePacket.lifecycle.e1.policy);
 const x=localEvidence(structuredClone(fixture.pre),structuredClone(fixture.post),{e1Observed,bootstrapPlan:HOSTED_PLAN,authorizedSourceRevision:HIST_SOURCE});
 x.manifest.review.expiresAt='2026-12-29T14:28:54Z';
 x.evidencePacket.register.manifestSha256=fingerprint(x.manifest);
 x.evidencePacket.register.privateReview.manifestSha256=fingerprint(x.manifest);
 x.evidencePacket.register.expiresAt='2026-12-29T14:28:54Z';
 x.evidencePacket.registerSha256=fingerprint(x.evidencePacket.register);
 const manifestBytes=jsonBuf(x.manifest),packetBytes=jsonBuf(encodeEvidencePacket(x.evidencePacket));
 const e1Fn=x.evidencePacket.lifecycle.e1.policy.functions.find(f=>f.identity==='public.rls_auto_enable()');
 const before=makeSnap(x.manifest.h02.before,x.manifest.events,e1Fn),after=makeSnap(x.manifest.h02.after,x.manifest.events,e1Fn);
 const e4Art=jsonBuf({version:1,operation:'H02_REVOKE_PUBLIC_EXECUTE_COMMIT',project:PROJECT,manifestCanonicalSha256:fingerprint(x.manifest),rehearsalPassedRef:'REH_PASS_01',before,after});
 const a4=makeApproval('E4',HIST_SOURCE,manifestBytes,e4Art,'2026-12-29T02:00:00Z','2026-12-29T13:00:00Z');

 // 1. Pre-existing output directory fails closed BEFORE connecting or mutating.
 const mem1=makeMemoryFs(new Map([['a4',a4],['m',manifestBytes],['p',packetBytes],['art4',e4Art],['env',ENV_BYTES],['ca',CA_BYTES]]));
 mem1.dirs.add('existing-out');
 let out,connected=false;
 const rc1=await runHostedPhaseExecutor(['--e4-commit','a4','m','p','art4','env','ca',HIST_SOURCE,'existing-out'],{
  ...mem1,nodeVersion:'24.24.0',env:{},nowFn:()=>HIST_NOW,localFixture:true,
  checkout:()=>({revision:HIST_SOURCE,dirty:''}),connect:()=>{connected=true;},write:s=>out=JSON.parse(s),
 });
 assert.equal(rc1,2);assert.equal(out.code,'OUTPUT_ALREADY_EXISTS');assert.equal(connected,false);

 // 2. Pre-commit durable intent write failure aborts BEFORE BEGIN/COMMIT.
 const mem2=makeMemoryFs(new Map([['a4',a4],['m',manifestBytes],['p',packetBytes],['art4',e4Art],['env',ENV_BYTES],['ca',CA_BYTES]]));
 const client2=makeChainClient({before,after});
 const rc2=await runHostedPhaseExecutor(['--e4-commit','a4','m','p','art4','env','ca',HIST_SOURCE,'out-e4-intent-fail'],{
  ...mem2,writeFile:async()=>{throw Object.assign(Error('ENOSPC'),{code:'ENOSPC'});},
  nodeVersion:'24.24.0',env:{},nowFn:()=>HIST_NOW,localFixture:true,
  checkout:()=>({revision:HIST_SOURCE,dirty:''}),connect:async()=>client2,write:s=>out=JSON.parse(s),
 });
 assert.equal(rc2,2);assert.equal(out.committed,false);assert.ok(!client2.queries.includes('COMMIT'));
});

test('full positive E4 recovery -> E4 verify-after -> E5 -> E6 -> E7 -> protected chain verification over expired historical manifest',async()=>{
 const base=localEvidence(structuredClone(fixture.pre),structuredClone(fixture.post));
 const e1Observed=structuredClone(base.evidencePacket.lifecycle.e1.policy);
 const x=localEvidence(structuredClone(fixture.pre),structuredClone(fixture.post),{e1Observed,bootstrapPlan:HOSTED_PLAN,authorizedSourceRevision:HIST_SOURCE});
 x.manifest.review.requestedAt='2026-12-28T14:28:54Z';
 x.manifest.review.expiresAt='2026-12-29T14:28:54Z';
 x.evidencePacket.register.manifestSha256=fingerprint(x.manifest);
 x.evidencePacket.register.privateReview.manifestSha256=fingerprint(x.manifest);
 x.evidencePacket.register.expiresAt='2026-12-29T14:28:54Z';
 x.evidencePacket.registerSha256=fingerprint(x.evidencePacket.register);

 const manifestBytes=jsonBuf(x.manifest);
 const packetBytes=jsonBuf(encodeEvidencePacket(x.evidencePacket));
 const rt=JSON.parse(x.evidencePacket.captures.find(c=>c.stage==='E1.7.4').text);
 const e1Fn=x.evidencePacket.lifecycle.e1.policy.functions.find(f=>f.identity==='public.rls_auto_enable()');
 const before=makeSnap(x.manifest.h02.before,x.manifest.events,e1Fn);
 const after=makeSnap(x.manifest.h02.after,x.manifest.events,e1Fn);
 const e4After=x.evidencePacket.lifecycle.e4After.policy;
 const e6Expected=x.evidencePacket.lifecycle.e6Expected.policy;
 const postExpected=x.evidencePacket.lifecycle.postExpected.policy;

 const e4Art=jsonBuf({version:1,operation:'H02_REVOKE_PUBLIC_EXECUTE_COMMIT',project:PROJECT,manifestCanonicalSha256:fingerprint(x.manifest),rehearsalPassedRef:'REH_KLAXO5',before,after});
 const a4=makeApproval('E4',HIST_SOURCE,manifestBytes,e4Art,'2026-12-29T02:00:00Z','2026-12-29T13:00:00Z');
 const sqlFiles={'010':Buffer.from('-- 010\n'),'020':Buffer.from('-- 020\n'),'030':Buffer.from('-- 030\n'),'040':Buffer.from('-- 040\n')};
 const sqlPost=Buffer.from('-- postcleanup\n');
 const receiptBytes=jsonBuf({
  policy:'B',manifestSha256:fingerprint(x.manifest),registerSha256:x.evidencePacket.registerSha256,
  sqlSha256:Object.fromEntries(Object.entries(sqlFiles).map(([k,v])=>[k,digest(v)])),
  postcleanupSha256:digest(sqlPost),
 });

 const files=new Map([
  ['m',manifestBytes],['p',packetBytes],['env',ENV_BYTES],['ca',CA_BYTES],
  ['a4',a4],['art4',e4Art],
  [join('gen','receipt.json'),receiptBytes],
  [join('gen','010.sql'),sqlFiles['010']],
  [join('gen','020.sql'),sqlFiles['020']],
  [join('gen','030.sql'),sqlFiles['030']],
  [join('gen','040.sql'),sqlFiles['040']],
  [join('gen','postcleanup.sql'),sqlPost],
 ]);
 const mem=makeMemoryFs(files);

 // 1. Historical E4 COMMIT succeeds in DB, fails receipt write (exit 4), persists pre-commit e4-intent.json.
 let e4OutRaw='';
 const e4Client=makeChainClient({before,after});
 const rcE4=await runHostedPhaseExecutor(['--e4-commit','a4','m','p','art4','env','ca',HIST_SOURCE,'out-e4'],{
  ...mem,
  writeFile:async(p,d)=>{if(p.endsWith('e4-completion.json'))throw Object.assign(Error('EEXIST'),{code:'EEXIST'});await mem.writeFile(p,d);},
  nodeVersion:'24.24.0',env:{},nowFn:()=>HIST_NOW,localFixture:true,
  checkout:()=>({revision:HIST_SOURCE,dirty:''}),connect:async()=>e4Client,write:s=>{e4OutRaw=s;},
 });
 assert.equal(rcE4,4,e4OutRaw);
 assert.ok(e4Client.queries.includes('COMMIT'));
 assert.ok(files.has(join('out-e4','e4-intent.json')));
 const e4ResultBytes=Buffer.from(e4OutRaw+'\n','utf8');
 const e4Result=JSON.parse(e4OutRaw);
 assert.equal(e4Result.status,'COMMITTED_RECEIPT_WRITE_FAILED');
 files.set('rec/e4-result.json',e4ResultBytes);

 // 2. Prepare regenerated E5-E7 continuation artifacts offline, then bind exact E5/E6/E7 artifact SHA-256s in dual-approval Continuation Authorization!
 const contArts=makeContinuationArtifacts({
  source:RECOVERY_SOURCE,operator:'anhnguyen',bootstrapPlan:HOSTED_PLAN,
  e6ReceiptSha256:digest(receiptBytes),
  e6SqlSha256:Object.fromEntries(Object.entries(sqlFiles).map(([k,v])=>[k,digest(v)])),
  e6PostcleanupSha256:digest(sqlPost),
 });
 const art5=jsonBuf(contArts.E5),art6=jsonBuf(contArts.E6),art7=jsonBuf(contArts.E7);
 const postcommitBytes=jsonBuf({status:'OBSERVED_NOT_APPROVED',mutations:'NONE',target:rt.target,afterSha256:e4Result.afterSha256});
 const recScope=['E4_POSTCOMMIT_EVIDENCE_RECOVERY'];
 const contScope=['E5_OBSERVE','E6_INSTALL','E7_OBSERVE','FINAL_VERIFY'];
 const recWindow={startsAt:'2026-12-29T11:00:00Z',expiresAt:'2026-12-30T13:00:00Z'};
 const contWindow={startsAt:'2026-12-30T02:00:00Z',expiresAt:'2026-12-30T13:00:00Z'};
 const recEvidenceHashes={
  manifestSha256:digest(manifestBytes),
  packetSha256:digest(packetBytes),
  originalResultSha256:digest(e4ResultBytes),
  reportedCompletionSha256:e4Result.completionSha256,
  postcommitInspectionSha256:digest(postcommitBytes),
 };
 const recAuthBytes=jsonBuf({
  format:recoveryAuthorizationFormat,project:PROJECT,historicalSource:HIST_SOURCE,recoverySourceRevision:RECOVERY_SOURCE,
  originalResultSha256:digest(e4ResultBytes),reportedCompletionSha256:e4Result.completionSha256,
  allowedScope:recScope,...recWindow,
  privateReviewerApproval:{role:'PRIVATE_REVIEWER',approver:'DatBui1826',approvalReference:'PR34-REC-PR-1',historicalSource:HIST_SOURCE,sourceRevision:RECOVERY_SOURCE,allowedScope:recScope,evidenceHashes:recEvidenceHashes,...recWindow},
  foundationOwnerApproval:{role:'FOUNDATION_OWNER',approver:'chaengnchang',approvalReference:'PR34-REC-FO-2',historicalSource:HIST_SOURCE,sourceRevision:RECOVERY_SOURCE,allowedScope:recScope,evidenceHashes:recEvidenceHashes,...recWindow},
 });
 const recRecordBytes=jsonBuf({
  format:recoveryFormat,stage:'E4',status:'COMMITTED_RECEIPT_UNRECOVERABLE',
  source:HIST_SOURCE,project:PROJECT,actor:'postgres',operator:'anhnguyen',
  approvalSha256:digest(a4),manifestSha256:digest(manifestBytes),artifactSha256:digest(e4Art),
  packetSha256:digest(packetBytes),registerSha256:x.evidencePacket.registerSha256,lifecycleSha256:x.evidencePacket.lifecycle.planSha256,
  originalResultSha256:digest(e4ResultBytes),reportedCompletionSha256:e4Result.completionSha256,
  originalReceiptBytesAvailable:false,startedAt:e4Result.startedAt,completedAt:e4Result.completedAt,
  beforeSha256:e4Result.beforeSha256,afterSha256:e4Result.afterSha256,rehearsalPassedRef:'REH_KLAXO5',
  postcommitInspectionSha256:digest(postcommitBytes),recoveryAuthorizationSha256:digest(recAuthBytes),
  recoveryObservedAt:'2026-12-29T10:55:00Z',recoverySourceRevision:RECOVERY_SOURCE,
 });
 const contEvidenceHashes={
  recoverySha256:digest(recRecordBytes),manifestSha256:digest(manifestBytes),packetSha256:digest(packetBytes),
  e5ArtifactSha256:digest(art5),e6ArtifactSha256:digest(art6),e7ArtifactSha256:digest(art7),
 };
 const contAuthObj={
  format:continuationFormat,project:PROJECT,purpose:'POST_E4_CONTINUATION',
  recoverySha256:digest(recRecordBytes),historicalSource:HIST_SOURCE,continuationSource:RECOVERY_SOURCE,
  target:rt.target,operator:'anhnguyen',...contWindow,
  allowedOperations:contScope,
  privateReviewerApproval:{role:'PRIVATE_REVIEWER',approver:'DatBui1826',approvalReference:'PR34-CONT-PR-1',historicalSource:HIST_SOURCE,sourceRevision:RECOVERY_SOURCE,allowedScope:contScope,evidenceHashes:contEvidenceHashes,...contWindow},
  foundationOwnerApproval:{role:'FOUNDATION_OWNER',approver:'chaengnchang',approvalReference:'PR34-CONT-FO-2',historicalSource:HIST_SOURCE,sourceRevision:RECOVERY_SOURCE,allowedScope:contScope,evidenceHashes:contEvidenceHashes,...contWindow},
 };
 const contAuthBytes=jsonBuf(contAuthObj);
 files.set('rec/postcommit.json',postcommitBytes);
 files.set('rec/recovery-auth.json',recAuthBytes);
 files.set('rec/e4-recovery.json',recRecordBytes);
 files.set('rec/continuation-auth.json',contAuthBytes);

 // Negative check: --e4-verify-after rejects single-approver continuation auth and substituted packet BEFORE connecting.
 const badContAuth=jsonBuf({...contAuthObj,foundationOwnerApproval:{...contAuthObj.foundationOwnerApproval,approver:'DatBui1826'}});
 files.set('rec/continuation-auth-bad.json',badContAuth);
 const altPacketBytes=Buffer.from(packetBytes.toString('utf8')+'\n','utf8');
 files.set('p-alt',altPacketBytes);
 let verifyBadConnected=false;
 const rcVerifyBad=await runHostedPhaseExecutor(['--e4-verify-after','m','p','rec/e4-recovery.json','rec/continuation-auth-bad.json','env','ca',RECOVERY_SOURCE,'out-verify-bad'],{
  ...mem,nodeVersion:'24.24.0',env:{},nowFn:()=>CONT_NOW,localFixture:true,
  checkout:()=>({revision:RECOVERY_SOURCE,dirty:''}),connect:()=>{verifyBadConnected=true;},write:()=>{},
 });
 assert.equal(rcVerifyBad,2);
 assert.equal(verifyBadConnected,false);
 let verifyPktOut;
 const rcVerifyBadPkt=await runHostedPhaseExecutor(['--e4-verify-after','m','p-alt','rec/e4-recovery.json','rec/continuation-auth.json','env','ca',RECOVERY_SOURCE,'out-verify-bad-pkt'],{
  ...mem,nodeVersion:'24.24.0',env:{},nowFn:()=>CONT_NOW,localFixture:true,
  checkout:()=>({revision:RECOVERY_SOURCE,dirty:''}),connect:()=>{verifyBadConnected=true;},write:s=>verifyPktOut=JSON.parse(s),
 });
 assert.equal(rcVerifyBadPkt,2);
 assert.equal(verifyPktOut.code,'RECOVERY_PACKET_MISMATCH');
 assert.equal(verifyBadConnected,false);

 // 3. Run read-only --e4-verify-after to capture catalog-backed fresh verification!
 let verifyOut;
 const rcVerify=await runHostedPhaseExecutor(['--e4-verify-after','m','p','rec/e4-recovery.json','rec/continuation-auth.json','env','ca',RECOVERY_SOURCE,'out-verify'],{
  ...mem,nodeVersion:'24.24.0',env:{},nowFn:()=>CONT_NOW,localFixture:true,
  checkout:()=>({revision:RECOVERY_SOURCE,dirty:''}),
  connect:async()=>makeChainClient({after,e4After,snapReturnsAfterOnly:true}),
  write:s=>verifyOut=JSON.parse(s),
 });
 assert.equal(rcVerify,0,JSON.stringify(verifyOut));
 assert.equal(verifyOut.status,'E4_AFTER_VERIFIED_READ_ONLY');
 assert.equal(verifyOut.mutations,'NONE');
 const freshAfterPath=verifyOut.verificationPath;
 const freshAfterBytes=files.get(freshAfterPath);

 // 4. Build continuation approvals, sourceTransition, and protected recovery package!
 const a5=makeApproval('E5',RECOVERY_SOURCE,manifestBytes,art5,'2026-12-30T02:00:00Z','2026-12-30T13:00:00Z');
 const a6=makeApproval('E6',RECOVERY_SOURCE,manifestBytes,art6,'2026-12-30T02:00:00Z','2026-12-30T13:00:00Z');
 const a7=makeApproval('E7',RECOVERY_SOURCE,manifestBytes,art7,'2026-12-30T02:00:00Z','2026-12-30T13:00:00Z');
 const sourceTransitionBytes=jsonBuf({
  format:sourceTransitionFormat,recoverySha256:digest(recRecordBytes),authorizationSha256:digest(contAuthBytes),
  fromSource:HIST_SOURCE,toSource:RECOVERY_SOURCE,
  artifacts:[
   {stage:'E5',source:RECOVERY_SOURCE,sha256:digest(art5)},
   {stage:'E6',source:RECOVERY_SOURCE,sha256:digest(art6)},
   {stage:'E7',source:RECOVERY_SOURCE,sha256:digest(art7)},
  ],
 });
 files.set('art5',art5);files.set('art6',art6);files.set('art7',art7);
 files.set('a5',a5);files.set('a6',a6);files.set('a7',a7);
 files.set('rec/source-transition.json',sourceTransitionBytes);

 const recoveryPkgBytes=jsonBuf({
  record:{path:'rec/e4-recovery.json',sha256:digest(recRecordBytes)},
  originalResult:{path:'rec/e4-result.json',sha256:digest(e4ResultBytes)},
  approval:{path:'a4',sha256:digest(a4)},
  manifest:{path:'m',sha256:digest(manifestBytes)},
  artifact:{path:'art4',sha256:digest(e4Art)},
  packet:{path:'p',sha256:digest(packetBytes)},
  postcommit:{path:'rec/postcommit.json',sha256:digest(postcommitBytes)},
  recoveryAuthorization:{path:'rec/recovery-auth.json',sha256:digest(recAuthBytes)},
  sourceTransition:{path:'rec/source-transition.json',sha256:digest(sourceTransitionBytes)},
  continuationAuthorization:{path:'rec/continuation-auth.json',sha256:digest(contAuthBytes)},
  freshAfterVerification:{path:freshAfterPath,sha256:digest(freshAfterBytes)},
 });
 files.set('rec/package.json',recoveryPkgBytes);

 const runRecovery=(args,client,now=CONT_NOW)=>{
  let res;
  return runHostedPhaseExecutor(args,{
   ...mem,nodeVersion:'24.24.0',env:{},nowFn:()=>now,localFixture:true,
   checkout:()=>({revision:RECOVERY_SOURCE,dirty:''}),connect:async()=>client,
   write:s=>res=JSON.parse(s),
  }).then(rc=>({rc,res}));
 };

 // 5. Execute E5 -> E6 -> E7 through runHostedPhaseExecutor with [RECOVERY_PACKAGE] over EXPIRED historical manifest!
 const r5=await runRecovery(['--e5-observe','a5','m','p','art5','rec/e4-recovery.json','env','ca',RECOVERY_SOURCE,'out-e5','rec/package.json'],makeChainClient({e4After}));
 assert.equal(r5.rc,0,JSON.stringify(r5.res));assert.equal(r5.res.status,'E5_OBSERVED_OK');

 const r6=await runRecovery(['--e6-install','a6','m','p','art6',r5.res.completionPath,r5.res.observationPath,'gen','env','ca',RECOVERY_SOURCE,'out-e6','rec/package.json'],makeChainClient({e6Expected,postExpected}),CONT_NOW+10000);
 assert.equal(r6.rc,0,JSON.stringify(r6.res));assert.equal(r6.res.status,'E6_INSTALLED_AND_VERIFIED');
 assert.ok(files.has(join('out-e6','e6-intent.json')));

 const r7=await runRecovery(['--e7-observe','a7','m','p','art7',r6.res.completionPath,r6.res.e6ObsPath,'env','ca',RECOVERY_SOURCE,'out-e7','rec/package.json'],makeChainClient({e6Expected:postExpected}),CONT_NOW+20000);
 assert.equal(r7.rc,0,JSON.stringify(r7.res));assert.equal(r7.res.status,'E7_POSTCLEANUP_OBSERVED_OK');

 // 6. Final protected recovery-chain verification via loadProtectedPhaseContext + verifyProtectedPhaseObservations!
 const phaseCaptures=[
  {stage:phaseNames.e5,text:files.get(r5.res.observationPath).toString('utf8')},
  {stage:phaseNames.e6,text:files.get(r6.res.e6ObsPath).toString('utf8')},
  {stage:phaseNames.post,text:files.get(r7.res.postObsPath).toString('utf8')},
 ];
 const finalPacket=structuredClone(x.evidencePacket);
 finalPacket.phaseCaptures=phaseCaptures;
 const phaseReceipts=captureReceipts(phaseCaptures);
 finalPacket.lifecycle=makeLifecycle(e1Observed,finalPacket.captures.find(c=>c.stage==='E1.7.4').rawSha256??digest(finalPacket.captures.find(c=>c.stage==='E1.7.4').text),{bootstrapPlan:HOSTED_PLAN,observations:phaseReceipts});
 finalPacket.register.phaseCaptures=phaseReceipts.map(({raw,...r})=>r);
 finalPacket.registerSha256=fingerprint(finalPacket.register);

 const phaseIndexBytes=jsonBuf({
  [phaseNames.e5]:{
   source:RECOVERY_SOURCE,actor:'postgres',operator:'anhnguyen',
   approvalPath:'a5',approvalSha256:digest(a5),
   completionPath:r5.res.completionPath,completionSha256:r5.res.completionSha256,
   manifestPath:'m',manifestSha256:digest(manifestBytes),
   artifactPath:'art5',artifactSha256:digest(art5),
   queryPath:r5.res.queryPath,querySha256:r5.res.querySha256,
   predecessorPath:'rec/e4-recovery.json',predecessorSha256:digest(recRecordBytes),
   recoveryPackagePath:'rec/package.json',recoveryPackageSha256:digest(recoveryPkgBytes),
  },
  [phaseNames.e6]:{
   source:RECOVERY_SOURCE,actor:'postgres',operator:'anhnguyen',
   approvalPath:'a6',approvalSha256:digest(a6),
   completionPath:r6.res.completionPath,completionSha256:r6.res.completionSha256,
   manifestPath:'m',manifestSha256:digest(manifestBytes),
   artifactPath:'art6',artifactSha256:digest(art6),
   queryPath:r6.res.queryPath,querySha256:r6.res.querySha256,
  },
  [phaseNames.post]:{
   source:RECOVERY_SOURCE,actor:'postgres',operator:'anhnguyen',
   approvalPath:'a7',approvalSha256:digest(a7),
   completionPath:r7.res.completionPath,completionSha256:r7.res.completionSha256,
   manifestPath:'m',manifestSha256:digest(manifestBytes),
   artifactPath:'art7',artifactSha256:digest(art7),
   queryPath:r7.res.queryPath,querySha256:r7.res.querySha256,
  },
 });
 files.set('rec/phase-index.json',phaseIndexBytes);

 await loadProtectedPhaseContext(finalPacket,'rec/phase-index.json',{root:'/fake',read:mem.load});
 const verified=verifyProtectedPhaseObservations(x.manifest,finalPacket,phaseReceipts,{now:CONT_NOW+30000});
 assert.equal(verified.status,'PROTECTED_RECORDS_VERIFIED');
 assert.equal(verified.recoveryMode,true);
 assert.equal(verified.releaseAuthorized,false);

 // Negative checks:
 // (a) E6 rejects a tampered E6 artifact not matching sourceTransition before connecting.
 const badArt6=jsonBuf({...contArts.E6,operator:'other'});
 files.set('art6-bad',badArt6);
 const badA6=makeApproval('E6',RECOVERY_SOURCE,manifestBytes,badArt6,'2026-12-30T02:00:00Z','2026-12-30T13:00:00Z');
 files.set('a6-bad',badA6);
 let badConnected=false;
 const badE6=await runHostedPhaseExecutor(['--e6-install','a6-bad','m','p','art6-bad',r5.res.completionPath,r5.res.observationPath,'gen','env','ca',RECOVERY_SOURCE,'out-e6-bad','rec/package.json'],{
  ...mem,nodeVersion:'24.24.0',env:{},nowFn:()=>CONT_NOW+15000,localFixture:true,
  checkout:()=>({revision:RECOVERY_SOURCE,dirty:''}),connect:()=>{badConnected=true;},write:()=>{},
 });
 assert.equal(badE6,2);
 assert.equal(badConnected,false);

 // (b) E6 rejects an E5 completion whose previousCompletionSha256 does NOT match the recovered E4 predecessor BEFORE connecting.
 const forgedE5Comp=jsonBuf({...JSON.parse(files.get(r5.res.completionPath).toString('utf8')),previousCompletionSha256:'9'.repeat(64)});
 const forgedE5Obs=jsonBuf({...JSON.parse(files.get(r5.res.observationPath).toString('utf8')),operationRecordSha256:digest(forgedE5Comp)});
 files.set('e5-comp-forged',forgedE5Comp);
 files.set('e5-obs-forged',forgedE5Obs);
 let badPredecessorOut;
 const badE6Pred=await runHostedPhaseExecutor(['--e6-install','a6','m','p','art6','e5-comp-forged','e5-obs-forged','gen','env','ca',RECOVERY_SOURCE,'out-e6-bad-pred','rec/package.json'],{
  ...mem,nodeVersion:'24.24.0',env:{},nowFn:()=>CONT_NOW+15000,localFixture:true,
  checkout:()=>({revision:RECOVERY_SOURCE,dirty:''}),connect:()=>{badConnected=true;},write:s=>badPredecessorOut=JSON.parse(s),
 });
 assert.equal(badE6Pred,2);
 assert.equal(badPredecessorOut.code,'E6_RECOVERY_PREDECESSOR_MISMATCH');
 assert.equal(badConnected,false);

 // (c) E5 rejects a substituted CLI packet file that differs from the historical packet bound in the recovery package BEFORE connecting.
 let badPktOut;
 const badE5Pkt=await runHostedPhaseExecutor(['--e5-observe','a5','m','p-alt','art5','rec/e4-recovery.json','env','ca',RECOVERY_SOURCE,'out-e5-bad-pkt','rec/package.json'],{
  ...mem,nodeVersion:'24.24.0',env:{},nowFn:()=>CONT_NOW+15000,localFixture:true,
  checkout:()=>({revision:RECOVERY_SOURCE,dirty:''}),connect:()=>{badConnected=true;},write:s=>badPktOut=JSON.parse(s),
 });
 assert.equal(badE5Pkt,2);
 assert.equal(badPktOut.code,'RECOVERY_PACKET_MISMATCH');
 assert.equal(badConnected,false);

 // (d) Final protected recovery verification rejects a final packet whose historical register/captures diverge from the recovery package.
 const tamperedFinalPacket=structuredClone(finalPacket);
 tamperedFinalPacket.scopeRecordSha256='0'.repeat(64);
 await loadProtectedPhaseContext(tamperedFinalPacket,'rec/phase-index.json',{root:'/fake',read:mem.load});
 assert.throws(()=>verifyProtectedPhaseObservations(x.manifest,tamperedFinalPacket,phaseReceipts,{now:CONT_NOW+30000}),/PROTECTED_RECOVERY_PACKET_MISMATCH/);
});

test('atomicWriteFile writes durably without leftover tmp files, refuses overwrite, and stays atomic under concurrent race',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'wms-atomic-test-'));
 try{
  const target=join(dir,'e4-completion.json');
  await atomicWriteFile(target,Buffer.from('{"ok":true}\n','utf8'));
  assert.equal((await readFile(target,'utf8')),'{"ok":true}\n');
  assert.deepEqual(await readdir(dir),['e4-completion.json']);
  await assert.rejects(()=>atomicWriteFile(target,Buffer.from('{"overwritten":true}\n','utf8')),e=>e?.code==='EEXIST');
  assert.equal((await readFile(target,'utf8')),'{"ok":true}\n');
  assert.deepEqual(await readdir(dir),['e4-completion.json']);

  // Concurrent race: multiple simultaneous writers target the same new file; exactly one wins and all others fail EEXIST without clobbering.
  for(let round=0;round<12;round++){
   const raceDir=await mkdtemp(join(dir,`race-${round}-`));
   const raceTarget=join(raceDir,'receipt.json');
   const payloads=Array.from({length:4},(_,i)=>JSON.stringify({round,winner:i,pad:'x'.repeat(256)})+'\n');
   const results=await Promise.allSettled(payloads.map(p=>atomicWriteFile(raceTarget,Buffer.from(p,'utf8'))));
   const winners=results.map((r,i)=>({r,i})).filter(({r})=>r.status==='fulfilled');
   const losers=results.filter(r=>r.status==='rejected');
   assert.equal(winners.length,1,`round ${round}: expected exactly 1 winner, got ${winners.length}`);
   assert.equal(losers.length,payloads.length-1);
   for(const l of losers)assert.equal(l.reason?.code,'EEXIST');
   assert.equal(await readFile(raceTarget,'utf8'),payloads[winners[0].i]);
   assert.deepEqual(await readdir(raceDir),['receipt.json']);
  }
 }finally{
  await rm(dir,{recursive:true,force:true});
 }
});
