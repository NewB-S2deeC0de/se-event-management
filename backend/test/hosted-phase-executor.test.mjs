import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {runHostedPhaseExecutor} from '../tools/hosted-phase-executor.mjs';
import {localEvidence} from './support/r2-evidence.mjs';
import {encodeEvidencePacket,evidenceEligibility,captureReceipts,loadProtectedPhaseContext,verifyProtectedPhaseObservations} from '../tools/manifest-evidence.mjs';
import {makeLifecycle,phaseNames,historicalSourceProvenance} from '../tools/evidence-phases.mjs';
import {historicalE4Format,singleOwnerE4VerifyAfterArtifactFormat,validateSingleOwnerFreshAfterVerification} from '../tools/e4-recovery.mjs';
import {snapshotSql,normalizeSnapshot} from '../tools/h02-rehearsal.mjs';
import {contextSql,functionSnapshotSql,policyQueryText,targetSignatures} from '../tools/catalog-policy.mjs';
import {approvedRealtimeResidualAcceptance} from '../tools/realtime-deny.mjs';
import {fingerprint} from '../tools/strict-manifest.mjs';
import {canonical} from '../tools/strict-json.mjs';
import {digest} from '../tools/realtime-scope.mjs';
import {stages,checkPhaseCompletion} from '../tools/test-operation-gates.mjs';
import {makeProposedTransition,activateGovernanceTransition,transitionPlanDigest,transitionScope,accountableOwner,phaseRequirements,singleOwnerAuthorizationFormat} from '../tools/governance-transition.mjs';

const fixture=JSON.parse(readFileSync(new URL('./fixtures/r2-local-policy.json',import.meta.url),'utf8'));
const SOURCE='e01c4e5499ab4555be48eb67645516eca8db05e8';
const HISTORICAL_SOURCE='73535dbd319d94ed5d94abf295ce7cad762adf2b';
const HISTORICAL_EXPIRES='2026-12-29T14:28:54Z';
const PROJECT='mvvrejbrsiqihxkgwmtd';
const NOW=Date.parse('2026-12-24T12:00:00Z');
const STARTS='2026-12-24T11:00:00Z';
const EXPIRES='2026-12-24T14:00:00Z';
const ENV_BYTES=Buffer.from(`WMS_TEST_PROJECT_REF=${PROJECT}\nWMS_TEST_DB_URL=postgresql://postgres.${PROJECT}:fixture@aws-1-ap-northeast-2.pooler.supabase.com:5432/postgres\n`);
const CA_BYTES=Buffer.from('fixture-ca');
const HOSTED_PLAN={policy:'B',owner:'wms_test_owner',deployer:'wms_test_deployer',grantor:'supabase_admin',maintenanceBoundary:true,realtimeAcceptance:approvedRealtimeResidualAcceptance};
const ID_ROW_RO={current_user:'postgres',session_user:'postgres',database:'postgres',server_version:'17.12',version_num:'170012',read_only:'on',recovery:false};
const ID_ROW_RW={...ID_ROW_RO,read_only:'off'};
const jsonBuf=obj=>Buffer.from(JSON.stringify(obj,null,2)+'\n','utf8');
const snapshotSha=s=>digest(canonical(normalizeSnapshot(s)));

function buildHostedFixture(authorizedSourceRevision=SOURCE){
 const base=localEvidence(structuredClone(fixture.pre),structuredClone(fixture.post));
 const e1Observed=structuredClone(base.evidencePacket.lifecycle.e1.policy);
 const x=localEvidence(structuredClone(fixture.pre),structuredClone(fixture.post),{e1Observed,bootstrapPlan:HOSTED_PLAN,authorizedSourceRevision});
 const manifestBytes=jsonBuf(x.manifest);
 const packetBytes=jsonBuf(encodeEvidencePacket(x.evidencePacket));
 return {x,manifestBytes,packetBytes};
}

function makeApproval(stage,manifestBytes,artifactBytes,overrides={}){
 return jsonBuf({
  version:1,stage,environment:'isolated-test',project:PROJECT,source:SOURCE,
  manifestSha256:digest(manifestBytes),artifactSha256:digest(artifactBytes),
  actor:'postgres',operator:'anhnguyen',approvedBy:'DatBui1826,chaengnchang',
  approvalReference:`TEST_APPROVAL_${stage}`,startsAt:STARTS,expiresAt:EXPIRES,
  requirements:Object.fromEntries(stages[stage].map(k=>[k,`VERIFIED_${k}`])),
  ...overrides,
 });
}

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

function makeMemoryFs(files){
 const written=new Map();
 return {
  written,
  load:async p=>{if(!files.has(p))throw Object.assign(Error('ENOENT:'+p),{code:'ENOENT'});return files.get(p);},
  makeOutDir:async p=>p,
  writeFile:async(p,data)=>{written.set(p,Buffer.from(data));},
 };
}

function buildChainArtifacts(x,manifestBytes){
 const {owner,deployer}=HOSTED_PLAN;
 const e1Fn=x.evidencePacket.lifecycle.e1.policy.functions.find(f=>f.identity==='public.rls_auto_enable()');
 const before=makeSnap(x.manifest.h02.before,x.manifest.events,e1Fn);
 const after=makeSnap(x.manifest.h02.after,x.manifest.events,e1Fn);
 const e4Art=jsonBuf({version:1,operation:'H02_REVOKE_PUBLIC_EXECUTE_COMMIT',project:PROJECT,manifestCanonicalSha256:fingerprint(x.manifest),rehearsalPassedRef:'REH_PASS_01',before,after});
 const e5QueryBytes=Buffer.from(policyQueryText([]),'utf8');
 const e5Art=jsonBuf({format:'wms-phase-operation/v1',stage:'E5',source:SOURCE,project:PROJECT,actor:'postgres',operator:'anhnguyen',querySha256:digest(e5QueryBytes),queryVersion:'catalog-policy/v1'});
 const e6QueryBytes=Buffer.from(policyQueryText([owner,deployer]),'utf8');
 const sqlFiles={'010':Buffer.from('-- 010\n'),'020':Buffer.from('-- 020\n'),'030':Buffer.from('-- 030\n'),'040':Buffer.from('-- 040\n')};
 const sqlPost=Buffer.from('-- postcleanup\n');
 const receiptBytes=jsonBuf({policy:'B',manifestSha256:fingerprint(x.manifest),registerSha256:x.evidencePacket.registerSha256,sqlSha256:Object.fromEntries(Object.entries(sqlFiles).map(([k,v])=>[k,digest(v)])),postcleanupSha256:digest(sqlPost)});
 const e6Art=jsonBuf({format:'wms-phase-operation/v1',stage:'E6',source:SOURCE,project:PROJECT,actor:'postgres',operator:'anhnguyen',querySha256:digest(e6QueryBytes),queryVersion:'catalog-policy/v1',receiptSha256:digest(receiptBytes),sqlSha256:Object.fromEntries(Object.entries(sqlFiles).map(([k,v])=>[k,digest(v)])),postcleanupSha256:digest(sqlPost)});
 const e7Art=jsonBuf({format:'wms-phase-operation/v1',stage:'E7',source:SOURCE,project:PROJECT,actor:'postgres',operator:'anhnguyen',querySha256:digest(e6QueryBytes),queryVersion:'catalog-policy/v1'});
 return {
  before,after,e4Art,e5QueryBytes,e5Art,e6QueryBytes,sqlFiles,sqlPost,receiptBytes,e6Art,e7Art,
  a4:makeApproval('E4',manifestBytes,e4Art),
  a5:makeApproval('E5',manifestBytes,e5Art),
  a6:makeApproval('E6',manifestBytes,e6Art),
  a7:makeApproval('E7',manifestBytes,e7Art),
 };
}

function buildSingleOwnerTransition(){
 const proposed=makeProposedTransition({source:SOURCE}),proposedBytes=jsonBuf(proposed),planSha=transitionPlanDigest(proposed);
 const delegation=(authorityId,authorityRole)=>jsonBuf({format:'wms-delegation-approval/v1',version:1,authorityId,authorityRole,decision:'DELEGATE_SINGLE_OWNER',source:SOURCE,scope:transitionScope(),transitionPlanSha256:planSha,reference:{provider:'github',type:'github-comment',url:'https://github.com/NewB-S2deeC0de/se-event-management/pull/34#issuecomment-123456',externalId:`issuecomment-${authorityId}`},statementSha256:'b'.repeat(64),issuedAt:'2026-12-30T00:00:00Z',expiresAt:'2099-01-01T00:00:00Z'});
 return activateGovernanceTransition(proposedBytes,delegation('DatBui1826','Private Reviewer'),delegation('chaengnchang','Foundation Owner'),{now:Date.now()+2000});
}

function makeSingleOwnerApproval(stage,manifestBytes,artifactBytes,transitionSha256){
 const now=Date.now(),toUtc=ms=>new Date(ms).toISOString().replace(/\.\d{3}Z$/u,'Z');
 return jsonBuf({format:singleOwnerAuthorizationFormat,version:1,authorizationType:'PHASE',stage,environment:'isolated-test',project:PROJECT,issue:'3',scope:transitionScope(),source:SOURCE,manifestSha256:digest(manifestBytes),artifactSha256:digest(artifactBytes),actor:'postgres',operator:accountableOwner.id,accountableOwner,transitionSha256,authorizationReference:`SO-${stage}-${now}`,startsAt:toUtc(now-60000),expiresAt:toUtc(now+3600000),allowedOperations:[{E5:'E5_OBSERVE',E6:'E6_INSTALL',E7:'E7_OBSERVE'}[stage]],requirements:Object.fromEntries(phaseRequirements[stage].map((key,index)=>[key,`OWNER_GATE_REFERENCE_${index+1}`]))});
}

function makeChainClient({before,after,e4After,e6Expected,postExpected,hasAuthTrigger=true,failSql=null,idRo=ID_ROW_RO,commitError=null}={}){
 const queries=[];let snaps=0,closed=false,txRo=false,capturePhase='e6';
 return {
  queries,get closed(){return closed;},
  connection:{stream:{encrypted:true,authorized:true}},
  end:async()=>{closed=true;},
  query:async sql=>{
   queries.push(sql);
   if(sql==='BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY'){txRo=true;return {rows:[]};}
   if(sql==='BEGIN ISOLATION LEVEL REPEATABLE READ'||sql==='ROLLBACK'||sql==='COMMIT'){txRo=false;if(sql==='COMMIT'&&commitError)throw commitError;return {rows:[]};}
   if(sql.startsWith('SELECT current_user'))return {rows:[txRo?idRo:ID_ROW_RW]};
   if(sql===snapshotSql)return {rows:[{snapshot:++snaps===1?before:after}]};
   if(sql.startsWith('SELECT rolname FROM pg_catalog.pg_roles'))return {rows:[]};
   if(sql.includes("has_table_privilege('postgres','auth.users','TRIGGER')"))return {rows:[{ok:hasAuthTrigger}]};
   if(failSql&&sql===failSql)throw Object.assign(Error('injected failure'),{code:'P0099'});
   if(sql==='-- postcleanup\n'){capturePhase='post';return {rows:[]};}
   if(e4After){
    const r5=makeCatalogResponder(e4After,sig=>e4After.functions.find(f=>f.identity===sig))(sql);
    if(r5)return r5;
   }
   const pol=capturePhase==='e6'?e6Expected:postExpected;
   if(pol){
    const r=makeCatalogResponder(pol,sig=>pol.functions.find(f=>f.identity===sig))(sql);
    if(r)return r;
   }
   return {rows:[]};
  },
 };
}

test('offline --help, --plan, and no-arg exit zero without reading files or connecting',async()=>{
 for(const args of [[],['--help'],['--plan']]){
  let out;
  const code=await runHostedPhaseExecutor(args,{
   load:()=>assert.fail('must not load'),
   connect:()=>assert.fail('must not connect'),
   write:x=>out=JSON.parse(x),
  });
  assert.equal(code,0);
  assert.equal(out.status,'PREPARED_NOT_AUTHORIZED');
  assert.equal(out.network,'NONE');
  assert.equal(out.execution,'NOT_RUN');
  assert.ok(out.usage.e4Commit&&out.usage.e5Observe&&out.usage.e6Install&&out.usage.e7Observe);
 }
});

test('pre-connect guards reject wrong Node, dirty tree, source drift, unsafe env, and wrong DB target',async()=>{
 const baseArgs=['--e4-commit','a','m','p','art','env','ca',SOURCE,'out'];
 for(const [deps,expected] of [
  [{nodeVersion:'22.0.0'},'NODE_VERSION_MISMATCH'],
  [{env:{PGOPTIONS:'-c search_path=evil'}},'UNEXPECTED_PG_OR_TLS_ENV'],
  [{env:{NODE_TLS_REJECT_UNAUTHORIZED:'0'}},'UNEXPECTED_PG_OR_TLS_ENV'],
  [{checkout:()=>({revision:'a'.repeat(40),dirty:''})},'SOURCE_MISMATCH_OR_DIRTY'],
  [{checkout:()=>({revision:SOURCE,dirty:' M backend/foo'})},'SOURCE_MISMATCH_OR_DIRTY'],
 ]){
  let out;
  const code=await runHostedPhaseExecutor(baseArgs,{
   nodeVersion:'24.24.0',env:{},checkout:()=>({revision:SOURCE,dirty:''}),
   load:()=>assert.fail('must not load'),connect:()=>assert.fail('must not connect'),
   write:x=>out=JSON.parse(x),...deps,
  });
  assert.equal(code,2);
  assert.equal(out.code,expected);
 }
 const {x,manifestBytes,packetBytes}=buildHostedFixture();
 const c=buildChainArtifacts(x,manifestBytes);
 const badEnv=Buffer.from(`WMS_TEST_PROJECT_REF=${PROJECT}\nWMS_TEST_DB_URL=postgresql://postgres.${PROJECT}:pw@evil.example.com:5432/postgres\n`);
 const fs=makeMemoryFs(new Map([['a',c.a4],['m',manifestBytes],['p',packetBytes],['art',c.e4Art],['env',badEnv],['ca',CA_BYTES]]));
 let out;
 const code=await runHostedPhaseExecutor(baseArgs,{...fs,nodeVersion:'24.24.0',env:{},nowFn:()=>NOW,localFixture:true,checkout:()=>({revision:SOURCE,dirty:''}),connect:()=>assert.fail('must not connect'),write:s=>out=JSON.parse(s)});
 assert.equal(code,2);
 assert.equal(out.code,'TARGET_MISMATCH');
});

test('E4 commit checks window before COMMIT, handles drift/unknown commit, and reports receipt write failure as committed',async()=>{
 const {x,manifestBytes,packetBytes}=buildHostedFixture();
 const c=buildChainArtifacts(x,manifestBytes);

 // Reject rehearsal-only artifact before connecting.
 const rehArt=jsonBuf({version:1,operation:'H02_REVOKE_ROLLBACK_REHEARSAL_ONLY',project:PROJECT,manifestCanonicalSha256:fingerprint(x.manifest),rehearsalPassedRef:'REH_1',before:c.before,after:c.after});
 let out;
 let fs=makeMemoryFs(new Map([['a',makeApproval('E4',manifestBytes,rehArt)],['m',manifestBytes],['p',packetBytes],['art',rehArt],['env',ENV_BYTES],['ca',CA_BYTES]]));
 let code=await runHostedPhaseExecutor(['--e4-commit','a','m','p','art','env','ca',SOURCE,'out-e4'],{...fs,nodeVersion:'24.24.0',env:{},nowFn:()=>NOW,localFixture:true,checkout:()=>({revision:SOURCE,dirty:''}),connect:()=>assert.fail('must not connect'),write:s=>out=JSON.parse(s)});
 assert.equal(code,2);
 assert.equal(out.code,'E4_COMMIT_ARTIFACT_INVALID');

 const baseFiles=()=>new Map([['a',c.a4],['m',manifestBytes],['p',packetBytes],['art',c.e4Art],['env',ENV_BYTES],['ca',CA_BYTES]]);
 const run=async(client,extra={})=>{
  const mem=makeMemoryFs(baseFiles());
  let res;
  const rc=await runHostedPhaseExecutor(['--e4-commit','a','m','p','art','env','ca',SOURCE,'out-e4'],{...mem,nodeVersion:'24.24.0',env:{},nowFn:()=>NOW,localFixture:true,checkout:()=>({revision:SOURCE,dirty:''}),connect:async()=>client,write:s=>res=JSON.parse(s),...extra});
  return {rc,res,written:mem.written};
 };

 // Clock advancing past approval.expiresAt right before COMMIT rolls back.
 let calls=0;
 const expClient=makeChainClient({before:c.before,after:c.after});
 const exp=await run(expClient,{nowFn:()=>++calls>=3?Date.parse(EXPIRES)+1000:NOW});
 assert.equal(exp.rc,2);
 assert.equal(exp.res.status,'BLOCKED_OR_ROLLED_BACK');
 assert.equal(exp.res.committed,false);
 assert.equal(exp.res.code,'WINDOW_EXPIRED_BEFORE_COMMIT');
 assert.ok(expClient.queries.includes('ROLLBACK'));
 assert.ok(!expClient.queries.includes('COMMIT'));

 // Receipt write failure after COMMIT reports exit 4 and committed=true, preserving operationReference from pre-commit intent.
 const rwClient=makeChainClient({before:c.before,after:c.after});
 const rw=await run(rwClient,{writeFile:async(p)=>{if(!p.endsWith('e4-intent.json'))throw Object.assign(Error('disk full'),{code:'ENOSPC'});}});
 assert.equal(rw.rc,4);
 assert.equal(rw.res.status,'COMMITTED_RECEIPT_WRITE_FAILED');
 assert.equal(rw.res.committed,true);
 assert.equal(rw.res.receiptWritten,false);
 assert.equal(rw.res.code,'RECEIPT_WRITE_FAILED');
 assert.match(rw.res.operationReference,/^E4-COMMIT-/);
 assert.ok(rwClient.queries.includes('COMMIT'));

 // Transport error during COMMIT returns exit 3 and UNKNOWN outcome.
 const unkClient=makeChainClient({before:c.before,after:c.after,commitError:Object.assign(Error('socket dropped'),{code:'ECONNRESET'})});
 const unk=await run(unkClient);
 assert.equal(unk.rc,3);
 assert.equal(unk.res.status,'UNKNOWN_COMMIT_OUTCOME_STOP');
 assert.equal(unk.res.committed,'UNKNOWN');
 assert.equal(unk.res.unknownOutcome,true);
 assert.ok(!unkClient.queries.includes('ROLLBACK'));
});

test('E6 rejects invalid E5 completion/observation, handles temp-authority recovery, receipt failure, and identity mismatch',async()=>{
 const {x,manifestBytes,packetBytes}=buildHostedFixture();
 const c=buildChainArtifacts(x,manifestBytes);
 const e4After=x.evidencePacket.lifecycle.e4After.policy;
 const e6Expected=x.evidencePacket.lifecycle.e6Expected.policy;
 const postExpected=x.evidencePacket.lifecycle.postExpected.policy;
 const files=new Map([
  ['m',manifestBytes],['p',packetBytes],['env',ENV_BYTES],['ca',CA_BYTES],
  ['a4',c.a4],['art4',c.e4Art],['a5',c.a5],['art5',c.e5Art],['a6',c.a6],['art6',c.e6Art],
  [join('gen','receipt.json'),c.receiptBytes],
  [join('gen','010.sql'),c.sqlFiles['010']],
  [join('gen','020.sql'),c.sqlFiles['020']],
  [join('gen','030.sql'),c.sqlFiles['030']],
  [join('gen','040.sql'),c.sqlFiles['040']],
  [join('gen','postcleanup.sql'),c.sqlPost],
 ]);
 const mem=makeMemoryFs(files);
 const deps=client=>({
  nodeVersion:'24.24.0',env:{},nowFn:()=>NOW,localFixture:true,
  checkout:()=>({revision:SOURCE,dirty:''}),connect:async()=>client,
  load:mem.load,makeOutDir:mem.makeOutDir,writeFile:mem.writeFile,
 });
 let out;
 // Produce real E4 -> E5 first.
 assert.equal(await runHostedPhaseExecutor(['--e4-commit','a4','m','p','art4','env','ca',SOURCE,'out-e4'],{...deps(makeChainClient({before:c.before,after:c.after})),write:s=>out=JSON.parse(s)}),0);
 for(const [k,v] of mem.written)files.set(k,v);
 assert.equal(await runHostedPhaseExecutor(['--e5-observe','a5','m','p','art5',join('out-e4','e4-completion.json'),'env','ca',SOURCE,'out-e5'],{...deps(makeChainClient({e4After})),write:s=>out=JSON.parse(s)}),0);
 for(const [k,v] of mem.written)files.set(k,v);

 // Forged/incomplete E5 completion rejected before connecting.
 const badE5c=new Map(files);badE5c.set(join('out-e5','e5-completion.json'),jsonBuf({kind:'OPERATION_COMPLETION',stage:'E5',outcome:'SUCCEEDED',source:SOURCE,manifestSha256:digest(manifestBytes),completedAt:'2026-12-24T12:00:00Z'}));
 const badE5cMem=makeMemoryFs(badE5c);
 assert.equal(await runHostedPhaseExecutor(['--e6-install','a6','m','p','art6',join('out-e5','e5-completion.json'),join('out-e5','e5-observation.json'),'gen','env','ca',SOURCE,'out-e6-bad'],{...badE5cMem,nodeVersion:'24.24.0',env:{},nowFn:()=>NOW,localFixture:true,checkout:()=>({revision:SOURCE,dirty:''}),connect:()=>assert.fail('must not connect'),write:s=>out=JSON.parse(s)}),2);
 assert.equal(out.code,'PREDECESSOR_INVALID');

 // Tampered/unbound E5 observation rejected before connecting.
 const badObsObj=JSON.parse(files.get(join('out-e5','e5-observation.json')).toString('utf8'));
 badObsObj.operationRecordSha256='0'.repeat(64);
 const badE5o=new Map(files);badE5o.set(join('out-e5','e5-observation.json'),jsonBuf(badObsObj));
 const badE5oMem=makeMemoryFs(badE5o);
 assert.equal(await runHostedPhaseExecutor(['--e6-install','a6','m','p','art6',join('out-e5','e5-completion.json'),join('out-e5','e5-observation.json'),'gen','env','ca',SOURCE,'out-e6-bad'],{...badE5oMem,nodeVersion:'24.24.0',env:{},nowFn:()=>NOW,localFixture:true,checkout:()=>({revision:SOURCE,dirty:''}),connect:()=>assert.fail('must not connect'),write:s=>out=JSON.parse(s)}),2);
 assert.equal(out.code,'E5_OBSERVATION_INVALID');

 // Missing TRIGGER privilege on auth.users stops before creating any role.
 const noTrigClient=makeChainClient({e6Expected,postExpected,hasAuthTrigger:false});
 assert.equal(await runHostedPhaseExecutor(['--e6-install','a6','m','p','art6',join('out-e5','e5-completion.json'),join('out-e5','e5-observation.json'),'gen','env','ca',SOURCE,'out-e6-notrig'],{...deps(noTrigClient),write:s=>out=JSON.parse(s)}),2);
 assert.equal(out.code,'E6_MISSING_AUTH_TRIGGER_PRIVILEGE');
 assert.ok(!noTrigClient.queries.some(q=>q.startsWith('CREATE ROLE')));

 // Identity mismatch against rt.identity rejects read-only capture.
 const badIdClient=makeChainClient({e4After,idRo:{...ID_ROW_RO,server_version:'17.99'}});
 assert.equal(await runHostedPhaseExecutor(['--e5-observe','a5','m','p','art5',join('out-e4','e4-completion.json'),'env','ca',SOURCE,'out-e5-badid'],{...deps(badIdClient),write:s=>out=JSON.parse(s)}),2);
 assert.equal(out.code,'IDENTITY_OR_VERSION_MISMATCH');

 // Failure inside 020 after granting temp owner authority triggers ROLLBACK, full revocation (owners + deployer), and persists failure ledger.
 const failClient=makeChainClient({e6Expected,postExpected,failSql:'-- 020\n'});
 const failMem=makeMemoryFs(files);
 const rcFail=await runHostedPhaseExecutor(['--e6-install','a6','m','p','art6',join('out-e5','e5-completion.json'),join('out-e5','e5-observation.json'),'gen','env','ca',SOURCE,'out-e6-fail'],{...failMem,nodeVersion:'24.24.0',env:{},nowFn:()=>NOW,localFixture:true,checkout:()=>({revision:SOURCE,dirty:''}),connect:async()=>failClient,write:s=>out=JSON.parse(s)});
 assert.equal(rcFail,2);
 assert.equal(out.status,'E6_FAILED_PARTIAL_OR_BLOCKED');
 assert.equal(out.committed,true);
 assert.equal(out.recovery.attempted,true);
 assert.deepEqual(out.recovery.failed,[]);
 assert.equal(out.recovery.revoked.length,8);
 assert.deepEqual(out.residualAuthority,{tempOwnerAuthority:false,deployerTempGrant:false,deployerCreateRole:false});
 assert.ok(failClient.queries.includes('REVOKE "wms_read_owner" FROM postgres GRANTED BY postgres'));
 assert.ok(failClient.queries.includes('REVOKE CREATE ON SCHEMA wms FROM "wms_mutation_owner"'));
 assert.ok(failClient.queries.includes('REVOKE "wms_test_owner" FROM "wms_test_deployer"'));
 assert.ok(failClient.queries.includes('ALTER ROLE "wms_test_deployer" NOCREATEROLE'));
 const savedLedger=JSON.parse(failMem.written.get(join('out-e6-fail','e6-failure-ledger.json')).toString('utf8'));
 assert.equal(savedLedger.tempOwnerAuthorityGranted,false);
 assert.deepEqual(savedLedger.residualAuthority,{tempOwnerAuthority:false,deployerTempGrant:false,deployerCreateRole:false});
 assert.equal(savedLedger.recovery.revoked.length,8);

 // Post-commit receipt write failure in E6 reports exit 4 and committed=true.
 const rwMem=makeMemoryFs(files);
 const rcRw=await runHostedPhaseExecutor(['--e6-install','a6','m','p','art6',join('out-e5','e5-completion.json'),join('out-e5','e5-observation.json'),'gen','env','ca',SOURCE,'out-e6-rw'],{...rwMem,writeFile:async(p)=>{if(!p.endsWith('e6-intent.json'))throw Object.assign(Error('disk full'),{code:'ENOSPC'});},nodeVersion:'24.24.0',env:{},nowFn:()=>NOW,localFixture:true,checkout:()=>({revision:SOURCE,dirty:''}),connect:async()=>makeChainClient({e6Expected,postExpected}),write:s=>out=JSON.parse(s)});
 assert.equal(rcRw,4);
 assert.equal(out.status,'COMMITTED_RECEIPT_WRITE_FAILED');
 assert.equal(out.committed,true);
 assert.equal(out.receiptWritten,false);
});

test('full E4 -> E5 -> E6 -> E7 chain aligns identity, unifies POSTCLEANUP_OBSERVED, and passes evidenceEligibility POSTCLEANUP',async()=>{
 const {x,manifestBytes,packetBytes}=buildHostedFixture();
 const c=buildChainArtifacts(x,manifestBytes);
 const e4After=x.evidencePacket.lifecycle.e4After.policy;
 const e6Expected=x.evidencePacket.lifecycle.e6Expected.policy;
 const postExpected=x.evidencePacket.lifecycle.postExpected.policy;
 const files=new Map([
  ['m',manifestBytes],['p',packetBytes],['env',ENV_BYTES],['ca',CA_BYTES],
  ['a4',c.a4],['art4',c.e4Art],['a5',c.a5],['art5',c.e5Art],['a6',c.a6],['art6',c.e6Art],['a7',c.a7],['art7',c.e7Art],
  [join('gen','receipt.json'),c.receiptBytes],
  [join('gen','010.sql'),c.sqlFiles['010']],
  [join('gen','020.sql'),c.sqlFiles['020']],
  [join('gen','030.sql'),c.sqlFiles['030']],
  [join('gen','040.sql'),c.sqlFiles['040']],
  [join('gen','postcleanup.sql'),c.sqlPost],
 ]);
 const mem=makeMemoryFs(files);
 const run=(args,client)=>{
  let out;
  return runHostedPhaseExecutor(args,{
   load:mem.load,makeOutDir:mem.makeOutDir,writeFile:mem.writeFile,
   nodeVersion:'24.24.0',env:{},nowFn:()=>NOW,localFixture:true,
   checkout:()=>({revision:SOURCE,dirty:''}),connect:async()=>client,write:s=>out=JSON.parse(s),
  }).then(rc=>{for(const [k,v] of mem.written)files.set(k,v);return {rc,out};});
 };
 const r4=await run(['--e4-commit','a4','m','p','art4','env','ca',SOURCE,'out-e4'],makeChainClient({before:c.before,after:c.after}));
 assert.equal(r4.rc,0);
 const r5=await run(['--e5-observe','a5','m','p','art5',join('out-e4','e4-completion.json'),'env','ca',SOURCE,'out-e5'],makeChainClient({e4After}));
 assert.equal(r5.rc,0);
 const e6Client=makeChainClient({e6Expected,postExpected});
 const r6=await run(['--e6-install','a6','m','p','art6',join('out-e5','e5-completion.json'),join('out-e5','e5-observation.json'),'gen','env','ca',SOURCE,'out-e6'],e6Client);
 assert.equal(r6.rc,0);
 assert.equal(r6.out.status,'E6_INSTALLED_AND_VERIFIED');
 assert.equal(r6.out.postcleanupVerified,true);
 assert.ok(!mem.written.has(join('out-e6','postcleanup-observation.json')),'E6 must not emit E7 POSTCLEANUP_OBSERVED');
 assert.ok(e6Client.queries.includes('GRANT "wms_read_owner" TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET TRUE'));

 const r7=await run(['--e7-observe','a7','m','p','art7',join('out-e6','e6-completion.json'),join('out-e6','e6-observation.json'),'env','ca',SOURCE,'out-e7'],makeChainClient({e6Expected:postExpected,postExpected}));
 assert.equal(r7.rc,0);
 assert.equal(r7.out.status,'E7_POSTCLEANUP_OBSERVED_OK');
 assert.ok(mem.written.has(join('out-e7','postcleanup-observation.json')));

 // Verify exact 7-key identity and checkPhaseCompletion for E5/E6/E7.
 const e4CompBytes=mem.written.get(join('out-e4','e4-completion.json'));
 const e5CompBytes=mem.written.get(join('out-e5','e5-completion.json'));
 const e6CompBytes=mem.written.get(join('out-e6','e6-completion.json'));
 const e7CompBytes=mem.written.get(join('out-e7','e7-completion.json'));
 const e5ObsBytes=mem.written.get(join('out-e5','e5-observation.json'));
 const e6ObsBytes=mem.written.get(join('out-e6','e6-observation.json'));
 const postObsBytes=mem.written.get(join('out-e7','postcleanup-observation.json'));
 const e5Obs=JSON.parse(e5ObsBytes.toString('utf8'));
 const e6Obs=JSON.parse(e6ObsBytes.toString('utf8'));
 const postObs=JSON.parse(postObsBytes.toString('utf8'));
 for(const obs of [e5Obs,e6Obs,postObs])assert.deepEqual(obs.identity,ID_ROW_RO);
 assert.equal(postObs.phase,'POSTCLEANUP_OBSERVED');
 assert.equal(postObs.sequence,3);
 assert.equal(postObs.previousReceiptSha256,digest(e6ObsBytes));

 const e4Comp=JSON.parse(e4CompBytes.toString('utf8'));
 const e5Done=checkPhaseCompletion(e5Obs,{approvalBytes:c.a5,completionBytes:e5CompBytes,manifestBytes,artifactBytes:c.e5Art,queryBytes:c.e5QueryBytes,source:SOURCE,stage:'E5',actor:'postgres',operator:'anhnguyen',previousCompletionSha256:digest(e4CompBytes),previousCompletedAt:e4Comp.completedAt,now:NOW});
 const e6Done=checkPhaseCompletion(e6Obs,{approvalBytes:c.a6,completionBytes:e6CompBytes,manifestBytes,artifactBytes:c.e6Art,queryBytes:c.e6QueryBytes,source:SOURCE,stage:'E6',actor:'postgres',operator:'anhnguyen',previousCompletionSha256:e5Done.completionSha256,previousCompletedAt:e5Done.completedAt,now:NOW});
 checkPhaseCompletion(postObs,{approvalBytes:c.a7,completionBytes:e7CompBytes,manifestBytes,artifactBytes:c.e7Art,queryBytes:c.e6QueryBytes,source:SOURCE,stage:'E7',actor:'postgres',operator:'anhnguyen',previousCompletionSha256:e6Done.completionSha256,previousCompletedAt:e6Done.completedAt,now:NOW});

 // Verify evidenceEligibility({purpose:'POSTCLEANUP'}) accepts the full chain.
 // Note: real executor emits digest(policyQueryText(...)) matching AUTHORIZED_CAPTURE;
 // SYNTHETIC_LOCAL provenance in manifest-evidence.mjs checks the synthetic query sentinel.
 assert.equal(e5Obs.querySha256,digest(c.e5QueryBytes));
 assert.equal(e6Obs.querySha256,digest(c.e6QueryBytes));
 assert.equal(postObs.querySha256,digest(c.e6QueryBytes));
 const pkt=structuredClone(x.evidencePacket);
 const rtRaw=JSON.parse(pkt.captures.find(k=>k.stage==='E1.7.4').text);
 let prevSyn='GENESIS';
 pkt.phaseCaptures=[[phaseNames.e5,e5Obs],[phaseNames.e6,e6Obs],[phaseNames.post,postObs]].map(([phase,obs])=>{
  const text=JSON.stringify({...obs,querySha256:digest('wms-phase-capture/v1:'+phase),previousReceiptSha256:prevSyn});
  prevSyn=digest(text);
  return {stage:phase,text};
 });
 pkt.lifecycle=makeLifecycle(rtRaw.catalogPolicy,digest(pkt.captures.find(k=>k.stage==='E1.7.4').text),{bootstrapPlan:HOSTED_PLAN,observations:captureReceipts(pkt.phaseCaptures)});
 pkt.register.lifecycleSha256=pkt.lifecycle.planSha256;
 pkt.register.phaseCaptures=captureReceipts(pkt.phaseCaptures).map(({raw,...r})=>r);
 const m=structuredClone(x.manifest);
 m.evidenceBinding.lifecycleSha256=pkt.lifecycle.planSha256;
 pkt.register.manifestSha256=fingerprint(m);
 pkt.registerSha256=fingerprint(pkt.register);
 const postElig=evidenceEligibility(m,pkt,{purpose:'POSTCLEANUP',now:NOW});
 assert.equal(postElig.eligible,true,JSON.stringify(postElig));
});

test('E6 edge cases: partial CREATE ROLE tracking, post-commit expiry ledger, deployer residual recovery, and expiry boundary parity',async()=>{
 const {x,manifestBytes,packetBytes}=buildHostedFixture();
 const c=buildChainArtifacts(x,manifestBytes);
 const e4After=x.evidencePacket.lifecycle.e4After.policy;
 const e6Expected=x.evidencePacket.lifecycle.e6Expected.policy;
 const postExpected=x.evidencePacket.lifecycle.postExpected.policy;
 const files=new Map([
  ['m',manifestBytes],['p',packetBytes],['env',ENV_BYTES],['ca',CA_BYTES],
  ['a4',c.a4],['art4',c.e4Art],['a5',c.a5],['art5',c.e5Art],['a6',c.a6],['art6',c.e6Art],
  [join('gen','receipt.json'),c.receiptBytes],
  [join('gen','010.sql'),c.sqlFiles['010']],
  [join('gen','020.sql'),c.sqlFiles['020']],
  [join('gen','030.sql'),c.sqlFiles['030']],
  [join('gen','040.sql'),c.sqlFiles['040']],
  [join('gen','postcleanup.sql'),c.sqlPost],
 ]);
 const mem=makeMemoryFs(files);
 let out;
 assert.equal(await runHostedPhaseExecutor(['--e4-commit','a4','m','p','art4','env','ca',SOURCE,'out-e4'],{...mem,nodeVersion:'24.24.0',env:{},nowFn:()=>NOW,localFixture:true,checkout:()=>({revision:SOURCE,dirty:''}),connect:async()=>makeChainClient({before:c.before,after:c.after}),write:s=>out=JSON.parse(s)}),0);
 for(const [k,v] of mem.written)files.set(k,v);
 assert.equal(await runHostedPhaseExecutor(['--e5-observe','a5','m','p','art5',join('out-e4','e4-completion.json'),'env','ca',SOURCE,'out-e5'],{...mem,nodeVersion:'24.24.0',env:{},nowFn:()=>NOW,localFixture:true,checkout:()=>({revision:SOURCE,dirty:''}),connect:async()=>makeChainClient({e4After}),write:s=>out=JSON.parse(s)}),0);
 for(const [k,v] of mem.written)files.set(k,v);

 // 1. Second CREATE ROLE fails -> committed=true, createdRoles=['wms_test_owner'], phaseLedger=[].
 const partialMem=makeMemoryFs(files);
 const rcPartial=await runHostedPhaseExecutor(['--e6-install','a6','m','p','art6',join('out-e5','e5-completion.json'),join('out-e5','e5-observation.json'),'gen','env','ca',SOURCE,'out-e6-partial'],{
  ...partialMem,nodeVersion:'24.24.0',env:{},nowFn:()=>NOW,localFixture:true,checkout:()=>({revision:SOURCE,dirty:''}),
  connect:async()=>makeChainClient({e6Expected,postExpected,failSql:'CREATE ROLE "wms_test_deployer" LOGIN NOSUPERUSER NOCREATEDB CREATEROLE NOINHERIT NOBYPASSRLS'}),
  write:s=>out=JSON.parse(s),
 });
 assert.equal(rcPartial,2);
 assert.equal(out.committed,true);
 assert.deepEqual(out.createdRoles,['wms_test_owner']);
 assert.deepEqual(out.phaseLedger,[]);
 assert.equal(out.recovery.attempted,false);
 const partialLedger=JSON.parse(partialMem.written.get(join('out-e6-partial','e6-failure-ledger.json')).toString('utf8'));
 assert.equal(partialLedger.committed,true);
 assert.deepEqual(partialLedger.createdRoles,['wms_test_owner']);

 // 2. Approval expires during final E6 checkPhaseCompletion (after DB mutations & postcleanup verified) -> exit 4, committed=true, ledger saved.
 let tick=0;
 const expE6Mem=makeMemoryFs(files);
 const rcExpE6=await runHostedPhaseExecutor(['--e6-install','a6','m','p','art6',join('out-e5','e5-completion.json'),join('out-e5','e5-observation.json'),'gen','env','ca',SOURCE,'out-e6-exp'],{
  ...expE6Mem,nodeVersion:'24.24.0',env:{},nowFn:()=>++tick>=4?Date.parse(EXPIRES):NOW,localFixture:true,checkout:()=>({revision:SOURCE,dirty:''}),
  connect:async()=>makeChainClient({e6Expected,postExpected}),
  write:s=>out=JSON.parse(s),
 });
 assert.equal(rcExpE6,4);
 assert.equal(out.status,'COMMITTED_POSTCOMMIT_GATE_FAILED');
 assert.equal(out.committed,true);
 assert.equal(out.postcleanupVerified,true);
 assert.equal(out.receiptWritten,false);
 assert.equal(out.code,'OPERATION_GATE_BLOCKED');
 const expLedger=JSON.parse(expE6Mem.written.get(join('out-e6-exp','e6-failure-ledger.json')).toString('utf8'));
 assert.equal(expLedger.status,'COMMITTED_POSTCOMMIT_GATE_FAILED');
 assert.equal(expLedger.committed,true);

 // 3. Failure during 010 where deployer revoke fails -> residualAuthority clearly flags deployerCreateRole & tempGrant.
 const baseResClient=makeChainClient({e6Expected,postExpected,failSql:'-- 010\n'});
 const origQuery=baseResClient.query;
 baseResClient.query=async sql=>{
  if(sql==='REVOKE "wms_test_owner" FROM "wms_test_deployer"'||sql==='ALTER ROLE "wms_test_deployer" NOCREATEROLE'){
   throw Object.assign(Error('revoke denied'),{code:'42501'});
  }
  return origQuery(sql);
 };
 const resMem=makeMemoryFs(files);
 const rcRes=await runHostedPhaseExecutor(['--e6-install','a6','m','p','art6',join('out-e5','e5-completion.json'),join('out-e5','e5-observation.json'),'gen','env','ca',SOURCE,'out-e6-res'],{
  ...resMem,nodeVersion:'24.24.0',env:{},nowFn:()=>NOW,localFixture:true,checkout:()=>({revision:SOURCE,dirty:''}),
  connect:async()=>baseResClient,
  write:s=>out=JSON.parse(s),
 });
 assert.equal(rcRes,2);
 assert.equal(out.committed,true);
 assert.equal(out.recovery.attempted,true);
 assert.equal(out.recovery.failed.length,2);
 assert.deepEqual(out.residualAuthority,{tempOwnerAuthority:false,deployerTempGrant:true,deployerCreateRole:true});
 const resLedger=JSON.parse(resMem.written.get(join('out-e6-res','e6-failure-ledger.json')).toString('utf8'));
 assert.deepEqual(resLedger.residualAuthority,{tempOwnerAuthority:false,deployerTempGrant:true,deployerCreateRole:true});

 // 4. Expiry boundary parity: completedAt === windowEnd and observedAt === windowEnd must be rejected before connecting.
 for(const mutate of [
  (comp,obs)=>{comp.completedAt=EXPIRES;obs.observedAt=EXPIRES;},
  (comp,obs)=>{obs.observedAt=EXPIRES;},
 ]){
  const e5c=JSON.parse(files.get(join('out-e5','e5-completion.json')).toString('utf8'));
  const e5o=JSON.parse(files.get(join('out-e5','e5-observation.json')).toString('utf8'));
  mutate(e5c,e5o);
  const compBuf=jsonBuf(e5c);
  e5o.operationRecordSha256=digest(compBuf);
  const bFiles=new Map(files);
  bFiles.set(join('out-e5','e5-completion.json'),compBuf);
  bFiles.set(join('out-e5','e5-observation.json'),jsonBuf(e5o));
  const bMem=makeMemoryFs(bFiles);
  const rcBoundary=await runHostedPhaseExecutor(['--e6-install','a6','m','p','art6',join('out-e5','e5-completion.json'),join('out-e5','e5-observation.json'),'gen','env','ca',SOURCE,'out-e6-bnd'],{
   ...bMem,nodeVersion:'24.24.0',env:{},nowFn:()=>Date.parse(EXPIRES)+1000,localFixture:true,checkout:()=>({revision:SOURCE,dirty:''}),
   connect:()=>assert.fail('must not connect'),
   write:s=>out=JSON.parse(s),
  });
  assert.equal(rcBoundary,2);
  assert.ok(['E5_OBSERVATION_INVALID','OPERATION_GATE_BLOCKED'].includes(out.code),out.code);
  // Check with non-expired E6 approval window so validatePriorObservation itself fires.
  const a6Fresh=makeApproval('E6',manifestBytes,c.e6Art,{expiresAt:'2026-12-24T16:00:00Z'});
  bFiles.set('a6',a6Fresh);
  const bMem2=makeMemoryFs(bFiles);
  const rcBoundary2=await runHostedPhaseExecutor(['--e6-install','a6','m','p','art6',join('out-e5','e5-completion.json'),join('out-e5','e5-observation.json'),'gen','env','ca',SOURCE,'out-e6-bnd2'],{
   ...bMem2,nodeVersion:'24.24.0',env:{},nowFn:()=>Date.parse(EXPIRES)+1000,localFixture:true,checkout:()=>({revision:SOURCE,dirty:''}),
   connect:()=>assert.fail('must not connect'),
   write:s=>out=JSON.parse(s),
  });
  assert.equal(rcBoundary2,2);
  assert.equal(out.code,'E5_OBSERVATION_INVALID');
 }
});

test('full E5 -> E6 -> E7 chain accepts explicit single-owner phase authorizations after an E4 verify-after predecessor',async()=>{
 const {x}=buildHostedFixture(HISTORICAL_SOURCE);
 x.manifest.review.expiresAt=HISTORICAL_EXPIRES;
 const packet=structuredClone(x.evidencePacket);
 const rt=JSON.parse(packet.captures.find(capture=>capture.stage==='E1.7.4').text);
 const historicalTransitionSources=Object.fromEntries(Object.entries(historicalSourceProvenance).map(([name,entry])=>[name,entry.sha256]));
 packet.lifecycle=makeLifecycle(packet.lifecycle.e1.policy,packet.lifecycle.e1.observationSha256,{bootstrapPlan:packet.lifecycle.plan.bootstrapPlan,observations:captureReceipts(packet.phaseCaptures),transitionSources:historicalTransitionSources});
 x.manifest.evidenceBinding.lifecycleSha256=packet.lifecycle.planSha256;
 const manifestBytes=jsonBuf(x.manifest);
 packet.register.expiresAt=HISTORICAL_EXPIRES;
 packet.register.manifestSha256=fingerprint(x.manifest);
 packet.register.privateReview.manifestSha256=fingerprint(x.manifest);
 packet.register.lifecycleSha256=packet.lifecycle.planSha256;
 packet.registerSha256=fingerprint(packet.register);
 x.evidencePacket=packet;
 const packetBytes=jsonBuf(encodeEvidencePacket(packet));
 const c=buildChainArtifacts(x,manifestBytes),transition=buildSingleOwnerTransition();
 const e4After=x.evidencePacket.lifecycle.e4After.policy,e6Expected=x.evidencePacket.lifecycle.e6Expected.policy,postExpected=x.evidencePacket.lifecycle.postExpected.policy;
 const e5Art=jsonBuf({...JSON.parse(c.e5Art.toString()),operator:accountableOwner.id}),e6Art=jsonBuf({...JSON.parse(c.e6Art.toString()),operator:accountableOwner.id}),e7Art=jsonBuf({...JSON.parse(c.e7Art.toString()),operator:accountableOwner.id});
 const a5=makeSingleOwnerApproval('E5',manifestBytes,e5Art,transition.transitionSha256),a6=makeSingleOwnerApproval('E6',manifestBytes,e6Art,transition.transitionSha256),a7=makeSingleOwnerApproval('E7',manifestBytes,e7Art,transition.transitionSha256);
 const now=Date.now(),toUtc=ms=>new Date(ms).toISOString().replace(/\.\d{3}Z$/u,'Z'),started=toUtc(now-30000);
 const e4Artifact=jsonBuf({format:singleOwnerE4VerifyAfterArtifactFormat,version:1,stage:'E4',operation:'E4_VERIFY_AFTER_READ_ONLY',project:PROJECT,source:SOURCE,actor:'postgres',operator:accountableOwner.id,manifestSha256:digest(manifestBytes),snapshotQuerySha256:digest(Buffer.from(snapshotSql,'utf8')),policyQuerySha256:digest(Buffer.from(policyQueryText([]),'utf8')),mutations:'NONE'});
 const e4Authorization=jsonBuf({format:singleOwnerAuthorizationFormat,version:1,authorizationType:'RECOVERY',stage:'E4',environment:'isolated-test',project:PROJECT,issue:'3',scope:transitionScope(),source:SOURCE,manifestSha256:digest(manifestBytes),artifactSha256:digest(e4Artifact),actor:'postgres',operator:accountableOwner.id,accountableOwner,transitionSha256:transition.transitionSha256,authorizationReference:`SO-E4-${now}`,startsAt:toUtc(now-60000),expiresAt:toUtc(now+3600000),allowedOperations:['E4_VERIFY_AFTER'],requirements:Object.fromEntries(phaseRequirements.E4.map(key=>[key,`OWNER_GATE_REFERENCE_${key}`]))});
 const historical=jsonBuf({format:historicalE4Format,version:1,stage:'E4',status:'COMMITTED_VERIFIED',project:PROJECT,historicalSourceRevision:HISTORICAL_SOURCE,manifestSha256:digest(manifestBytes),afterSha256:snapshotSha(c.after),originalCompletionReceiptAvailable:false,originalResultStatus:'UNRECOVERABLE',mutationReplayAllowed:false,approvalRequirements:Object.fromEntries(phaseRequirements.E4.map(key=>[key,`HISTORICAL_APPROVAL_${key}`])),observedAt:'2026-12-29T12:00:00Z',verificationReference:'CdYRNA-HISTORICAL-SINGLE-OWNER'});
 const files=new Map([
  ['m',manifestBytes],['p',packetBytes],['env',ENV_BYTES],['ca',CA_BYTES],['a5',a5],['art5',e5Art],['a6',a6],['art6',e6Art],['a7',a7],['art7',e7Art],['hist',historical],['e4auth',e4Authorization],['e4art',e4Artifact],
  [join('gen','receipt.json'),c.receiptBytes],[join('gen','010.sql'),c.sqlFiles['010']],[join('gen','020.sql'),c.sqlFiles['020']],[join('gen','030.sql'),c.sqlFiles['030']],[join('gen','040.sql'),c.sqlFiles['040']],[join('gen','postcleanup.sql'),c.sqlPost],
 ]);
  files.set('transition',transition.bytes);
  const mem=makeMemoryFs(files);let output;
 const run=(args,client)=>runHostedPhaseExecutor(args,{load:mem.load,makeOutDir:mem.makeOutDir,writeFile:mem.writeFile,nodeVersion:'24.24.0',env:{},nowFn:()=>Date.now(),localFixture:true,checkout:()=>({revision:SOURCE,dirty:''}),connect:async()=>client,governanceTransitionBytes:transition.bytes,write:value=>output=JSON.parse(value)}).then(rc=>{for(const [key,value] of mem.written)files.set(key,value);return {rc,out:output};});
 const r4=await run(['--e4-verify-after','m','p','hist','e4auth','e4art','env','ca',SOURCE,'out4'],makeChainClient({before:c.after,after:c.after,e4After}));
 assert.equal(r4.rc,0,r4.out&&JSON.stringify(r4.out));
 assert.equal(r4.out.status,'E4_VERIFY_AFTER_SINGLE_OWNER_OK');
 assert.equal(r4.out.mutations,'NONE');
 assert.ok(files.has('out4/e4-verify-after-completion.json'));
 assert.ok(files.has('out4/historical-e4-status.json'));
 assert.ok(files.has('out4/e4-fresh-after-verification.json'));
 assert.ok(files.has('out4/e4-recovery-authorization.json'));
 assert.ok(files.has('out4/e4-verify-after-artifact.json'));
 assert.ok(files.has('out4/issue3-governance-active.json'));
 const alteredFresh=JSON.parse(files.get('out4/e4-fresh-after-verification.json').toString('utf8'));
 alteredFresh.snapshot={...alteredFresh.snapshot,definition:`${alteredFresh.snapshot.definition}\n`};
 assert.throws(()=>validateSingleOwnerFreshAfterVerification(jsonBuf(alteredFresh),{
  historicalRecordBytes:files.get('out4/historical-e4-status.json'),
  authorizationBytes:files.get('out4/e4-recovery-authorization.json'),
  transitionBytes:files.get('out4/issue3-governance-active.json'),
  manifestBytes:manifestBytes,
  artifactBytes:files.get('out4/e4-verify-after-artifact.json'),
  source:SOURCE,
  target:{...rt.target,tlsAuthorized:true},
  now:Date.now(),
 }),/FRESH_AFTER_SNAPSHOT_HASH/);
 const wrongHistorical=JSON.parse(historical.toString('utf8'));wrongHistorical.afterSha256='0'.repeat(64);
 const wrongFiles=new Map(files);wrongFiles.set('wrong-historical',jsonBuf(wrongHistorical));
 const wrongMem=makeMemoryFs(wrongFiles);
 let wrongOutput;
 const wrongRc=await runHostedPhaseExecutor(['--e4-verify-after','m','p','wrong-historical','e4auth','e4art','env','ca',SOURCE,'wrong-out'],{...wrongMem,nodeVersion:'24.24.0',env:{},nowFn:()=>Date.now(),localFixture:true,checkout:()=>({revision:SOURCE,dirty:''}),connect:async()=>makeChainClient({before:c.after,after:c.after,e4After}),governanceTransitionBytes:transition.bytes,write:value=>wrongOutput=JSON.parse(value)});
 assert.equal(wrongRc,2);
 assert.equal(wrongOutput.code,'E4_AFTER_SNAPSHOT_MISMATCH');
 const expiredAuthorization=JSON.parse(e4Authorization.toString());expiredAuthorization.startsAt='2026-12-29T00:00:00Z';expiredAuthorization.expiresAt='2026-12-29T13:00:00Z';
 const expiredFiles=new Map(files);expiredFiles.set('expired-e4auth',jsonBuf(expiredAuthorization));
 const expiredMem=makeMemoryFs(expiredFiles);
 let expiredOutput;
 const expiredRc=await runHostedPhaseExecutor(['--e4-verify-after','m','p','hist','expired-e4auth','e4art','env','ca',SOURCE,'expired-out'],{...expiredMem,nodeVersion:'24.24.0',env:{},nowFn:()=>Date.now(),localFixture:true,checkout:()=>({revision:SOURCE,dirty:''}),connect:()=>assert.fail('expired authorization must fail before connecting'),governanceTransitionBytes:transition.bytes,write:value=>expiredOutput=JSON.parse(value)});
 assert.equal(expiredRc,2);
 assert.equal(expiredOutput.code,'SINGLE_OWNER_WINDOW');
 const missingMem=makeMemoryFs(new Map(files));
 let missingOutput;
 const missingRc=await runHostedPhaseExecutor(['--e4-verify-after','m','p','hist','missing-e4auth','e4art','env','ca',SOURCE,'missing-out'],{...missingMem,nodeVersion:'24.24.0',env:{},nowFn:()=>Date.now(),localFixture:true,checkout:()=>({revision:SOURCE,dirty:''}),connect:()=>assert.fail('missing authorization must fail before connecting'),governanceTransitionBytes:transition.bytes,write:value=>missingOutput=JSON.parse(value)});
 assert.equal(missingRc,2);
 assert.equal(missingOutput.code,'ENOENT');
 const r5=await run(['--e5-observe','a5','m','p','art5','out4/e4-verify-after-completion.json','env','ca',SOURCE,'out5'],makeChainClient({e4After}));
 assert.equal(r5.rc,0,r5.out&&JSON.stringify(r5.out));
 const substitutedCompletion=JSON.parse(files.get('out4/e4-verify-after-completion.json').toString('utf8'));substitutedCompletion.freshAfterVerificationSha256='0'.repeat(64);
 const substitutedFiles=new Map(files);
 for(const name of ['historical-e4-status.json','e4-fresh-after-verification.json','e4-recovery-authorization.json','e4-verify-after-artifact.json','issue3-governance-active.json'])substitutedFiles.set(join('substituted-out4',name),files.get(join('out4',name)));
 substitutedFiles.set('substituted-out4/e4-verify-after-completion.json',jsonBuf(substitutedCompletion));
 const substitutedMem=makeMemoryFs(substitutedFiles);
 let substitutedOutput;
 const substitutedRc=await runHostedPhaseExecutor(['--e5-observe','a5','m','p','art5','substituted-out4/e4-verify-after-completion.json','env','ca',SOURCE,'substituted-out5'],{...substitutedMem,nodeVersion:'24.24.0',env:{},nowFn:()=>Date.now(),localFixture:true,checkout:()=>({revision:SOURCE,dirty:''}),connect:()=>assert.fail('substituted predecessor must fail before connecting'),governanceTransitionBytes:transition.bytes,write:value=>substitutedOutput=JSON.parse(value)});
 assert.equal(substitutedRc,2);
 assert.equal(substitutedOutput.code,'VERIFY_AFTER_PREDECESSOR_BINDING');
 const r6=await run(['--e6-install','a6','m','p','art6','out5/e5-completion.json','out5/e5-observation.json','gen','env','ca',SOURCE,'out6'],makeChainClient({e6Expected,postExpected}));
 assert.equal(r6.rc,0,r6.out&&JSON.stringify(r6.out));
 const r7=await run(['--e7-observe','a7','m','p','art7','out6/e6-completion.json','out6/e6-observation.json','env','ca',SOURCE,'out7'],makeChainClient({e6Expected:postExpected,postExpected}));
 assert.equal(r7.rc,0,r7.out&&JSON.stringify(r7.out));
 assert.equal(r7.out.status,'E7_POSTCLEANUP_OBSERVED_OK');
 const phasePacket={...x.evidencePacket,phaseCaptures:[
  {stage:'E5_OBSERVED_AFTER',text:files.get('out5/e5-observation.json').toString('utf8')},
  {stage:'E6_OBSERVED_BOOTSTRAP',text:files.get('out6/e6-observation.json').toString('utf8')},
  {stage:'POSTCLEANUP_OBSERVED',text:files.get('out7/postcleanup-observation.json').toString('utf8')},
 ]};
 const shaOf=path=>digest(files.get(path));
 const phaseIndex={
  E5_OBSERVED_AFTER:{source:SOURCE,actor:'postgres',operator:accountableOwner.id,approvalPath:'a5',approvalSha256:shaOf('a5'),completionPath:'out5/e5-completion.json',completionSha256:shaOf('out5/e5-completion.json'),manifestPath:'m',manifestSha256:shaOf('m'),artifactPath:'art5',artifactSha256:shaOf('art5'),queryPath:'out5/e5-query.sql',querySha256:shaOf('out5/e5-query.sql'),predecessorPath:'out4/e4-verify-after-completion.json',predecessorSha256:shaOf('out4/e4-verify-after-completion.json'),governanceTransitionPath:'transition',governanceTransitionSha256:shaOf('transition'),verifyAfterHistoricalPath:'out4/historical-e4-status.json',verifyAfterHistoricalSha256:shaOf('out4/historical-e4-status.json'),verifyAfterFreshAfterPath:'out4/e4-fresh-after-verification.json',verifyAfterFreshAfterSha256:shaOf('out4/e4-fresh-after-verification.json'),verifyAfterAuthorizationPath:'out4/e4-recovery-authorization.json',verifyAfterAuthorizationSha256:shaOf('out4/e4-recovery-authorization.json'),verifyAfterArtifactPath:'out4/e4-verify-after-artifact.json',verifyAfterArtifactSha256:shaOf('out4/e4-verify-after-artifact.json'),verifyAfterTransitionPath:'out4/issue3-governance-active.json',verifyAfterTransitionSha256:shaOf('out4/issue3-governance-active.json')},
  E6_OBSERVED_BOOTSTRAP:{source:SOURCE,actor:'postgres',operator:accountableOwner.id,approvalPath:'a6',approvalSha256:shaOf('a6'),completionPath:'out6/e6-completion.json',completionSha256:shaOf('out6/e6-completion.json'),manifestPath:'m',manifestSha256:shaOf('m'),artifactPath:'art6',artifactSha256:shaOf('art6'),queryPath:'out6/e6-query.sql',querySha256:shaOf('out6/e6-query.sql'),predecessorPath:'out5/e5-completion.json',predecessorSha256:shaOf('out5/e5-completion.json'),governanceTransitionPath:'transition',governanceTransitionSha256:shaOf('transition')},
  POSTCLEANUP_OBSERVED:{source:SOURCE,actor:'postgres',operator:accountableOwner.id,approvalPath:'a7',approvalSha256:shaOf('a7'),completionPath:'out7/e7-completion.json',completionSha256:shaOf('out7/e7-completion.json'),manifestPath:'m',manifestSha256:shaOf('m'),artifactPath:'art7',artifactSha256:shaOf('art7'),queryPath:'out7/e7-query.sql',querySha256:shaOf('out7/e7-query.sql'),predecessorPath:'out6/e6-completion.json',predecessorSha256:shaOf('out6/e6-completion.json'),governanceTransitionPath:'transition',governanceTransitionSha256:shaOf('transition')},
 };
 files.set('phase-index',jsonBuf(phaseIndex));
 await loadProtectedPhaseContext(phasePacket,'phase-index',{root:'root',read:mem.load});
 assert.equal(verifyProtectedPhaseObservations(x.manifest,phasePacket).status,'PROTECTED_RECORDS_VERIFIED');
});
