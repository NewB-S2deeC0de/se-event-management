import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {runHostedPhaseExecutor} from '../tools/hosted-phase-executor.mjs';
import {localEvidence} from './support/r2-evidence.mjs';
import {encodeEvidencePacket} from '../tools/manifest-evidence.mjs';
import {snapshotSql} from '../tools/h02-rehearsal.mjs';
import {contextSql,functionSnapshotSql,policyQueryText,targetSignatures} from '../tools/catalog-policy.mjs';
import {approvedRealtimeResidualAcceptance} from '../tools/realtime-deny.mjs';
import {fingerprint} from '../tools/strict-manifest.mjs';
import {digest} from '../tools/realtime-scope.mjs';
import {stages} from '../tools/test-operation-gates.mjs';
import {canonical} from '../tools/strict-json.mjs';

const fixture=JSON.parse(readFileSync(new URL('./fixtures/r2-local-policy.json',import.meta.url),'utf8'));
const SOURCE='e01c4e5499ab4555be48eb67645516eca8db05e8';
const PROJECT='mvvrejbrsiqihxkgwmtd';
const NOW=Date.parse('2026-12-24T12:00:00Z');
const STARTS='2026-12-24T11:00:00Z';
const EXPIRES='2026-12-24T14:00:00Z';
const ENV_BYTES=Buffer.from(`WMS_TEST_PROJECT_REF=${PROJECT}\nWMS_TEST_DB_URL=postgresql://postgres.${PROJECT}:fixture@aws-1-ap-northeast-2.pooler.supabase.com:5432/postgres\n`);
const CA_BYTES=Buffer.from('fixture-ca');
const HOSTED_PLAN={policy:'B',owner:'wms_test_owner',deployer:'wms_test_deployer',grantor:'supabase_admin',maintenanceBoundary:true,realtimeAcceptance:approvedRealtimeResidualAcceptance};
const jsonBuf=obj=>Buffer.from(JSON.stringify(obj,null,2)+'\n','utf8');

function buildHostedFixture(){
 const base=localEvidence(structuredClone(fixture.pre),structuredClone(fixture.post));
 const e1Observed=structuredClone(base.evidencePacket.lifecycle.e1.policy);
 const x=localEvidence(structuredClone(fixture.pre),structuredClone(fixture.post),{e1Observed,bootstrapPlan:HOSTED_PLAN,authorizedSourceRevision:SOURCE});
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
  load:async p=>{if(!files.has(p))throw Object.assign(Error('ENOENT'),{code:'ENOENT'});return files.get(p);},
  makeOutDir:async p=>p,
  writeFile:async(p,data)=>{written.set(p,Buffer.from(data));},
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
  assert.ok(out.usage.e4Commit&&out.usage.e5Observe&&out.usage.e6Install);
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
 const e1Fn=x.evidencePacket.lifecycle.e1.policy.functions.find(f=>f.identity==='public.rls_auto_enable()');
 const art=jsonBuf({version:1,operation:'H02_REVOKE_PUBLIC_EXECUTE_COMMIT',project:PROJECT,manifestCanonicalSha256:fingerprint(x.manifest),rehearsalPassedRef:'REHEARSAL_OK',before:makeSnap(x.manifest.h02.before,x.manifest.events,e1Fn),after:makeSnap(x.manifest.h02.after,x.manifest.events,e1Fn)});
 const badEnv=Buffer.from(`WMS_TEST_PROJECT_REF=${PROJECT}\nWMS_TEST_DB_URL=postgresql://postgres.${PROJECT}:pw@evil.example.com:5432/postgres\n`);
 const fs=makeMemoryFs(new Map([['a',makeApproval('E4',manifestBytes,art)],['m',manifestBytes],['p',packetBytes],['art',art],['env',badEnv],['ca',CA_BYTES]]));
 let out;
 const code=await runHostedPhaseExecutor(baseArgs,{...fs,nodeVersion:'24.24.0',env:{},nowFn:()=>NOW,localFixture:true,checkout:()=>({revision:SOURCE,dirty:''}),connect:()=>assert.fail('must not connect'),write:s=>out=JSON.parse(s)});
 assert.equal(code,2);
 assert.equal(out.code,'TARGET_MISMATCH');
});

test('E4 commit succeeds on exact H02 delta, rejects rehearsal artifact, rolls back on drift, and flags unknown commit',async()=>{
 const {x,manifestBytes,packetBytes}=buildHostedFixture();
 const e1Fn=x.evidencePacket.lifecycle.e1.policy.functions.find(f=>f.identity==='public.rls_auto_enable()');
 const before=makeSnap(x.manifest.h02.before,x.manifest.events,e1Fn);
 const after=makeSnap(x.manifest.h02.after,x.manifest.events,e1Fn);

 // Reject rehearsal-only artifact before connecting.
 const rehArt=jsonBuf({version:1,operation:'H02_REVOKE_ROLLBACK_REHEARSAL_ONLY',project:PROJECT,manifestCanonicalSha256:fingerprint(x.manifest),rehearsalPassedRef:'REH_1',before,after});
 let out;
 let fs=makeMemoryFs(new Map([['a',makeApproval('E4',manifestBytes,rehArt)],['m',manifestBytes],['p',packetBytes],['art',rehArt],['env',ENV_BYTES],['ca',CA_BYTES]]));
 let code=await runHostedPhaseExecutor(['--e4-commit','a','m','p','art','env','ca',SOURCE,'out-e4'],{...fs,nodeVersion:'24.24.0',env:{},nowFn:()=>NOW,localFixture:true,checkout:()=>({revision:SOURCE,dirty:''}),connect:()=>assert.fail('must not connect'),write:s=>out=JSON.parse(s)});
 assert.equal(code,2);
 assert.equal(out.code,'E4_COMMIT_ARTIFACT_INVALID');

 // Reject missing rehearsalPassedRef before connecting.
 const noRefArt=jsonBuf({version:1,operation:'H02_REVOKE_PUBLIC_EXECUTE_COMMIT',project:PROJECT,manifestCanonicalSha256:fingerprint(x.manifest),rehearsalPassedRef:'',before,after});
 fs=makeMemoryFs(new Map([['a',makeApproval('E4',manifestBytes,noRefArt)],['m',manifestBytes],['p',packetBytes],['art',noRefArt],['env',ENV_BYTES],['ca',CA_BYTES]]));
 code=await runHostedPhaseExecutor(['--e4-commit','a','m','p','art','env','ca',SOURCE,'out-e4'],{...fs,nodeVersion:'24.24.0',env:{},nowFn:()=>NOW,localFixture:true,checkout:()=>({revision:SOURCE,dirty:''}),connect:()=>assert.fail('must not connect'),write:s=>out=JSON.parse(s)});
 assert.equal(code,2);
 assert.equal(out.code,'E4_COMMIT_ARTIFACT_INVALID');

 const goodArt=jsonBuf({version:1,operation:'H02_REVOKE_PUBLIC_EXECUTE_COMMIT',project:PROJECT,manifestCanonicalSha256:fingerprint(x.manifest),rehearsalPassedRef:'REH_PASS_01',before,after});
 const approval=makeApproval('E4',manifestBytes,goodArt);
 const runWithClient=async client=>{
  const mem=makeMemoryFs(new Map([['a',approval],['m',manifestBytes],['p',packetBytes],['art',goodArt],['env',ENV_BYTES],['ca',CA_BYTES]]));
  let res;
  const rc=await runHostedPhaseExecutor(['--e4-commit','a','m','p','art','env','ca',SOURCE,'out-e4'],{...mem,nodeVersion:'24.24.0',env:{},nowFn:()=>NOW,localFixture:true,checkout:()=>({revision:SOURCE,dirty:''}),connect:async()=>client,write:s=>res=JSON.parse(s)});
  return {rc,res,written:mem.written};
 };
 const makeClient=({liveBefore=before,liveAfter=after,commitError=null}={})=>{
  const queries=[];let snaps=0,closed=false;
  return {
   queries,get closed(){return closed;},
   connection:{stream:{encrypted:true,authorized:true}},
   end:async()=>{closed=true;},
   query:async sql=>{
    queries.push(sql);
    if(sql.startsWith('SELECT current_user'))return {rows:[{current_user:'postgres',session_user:'postgres',database:'postgres',version:'170012',read_only:'off'}]};
    if(sql===snapshotSql)return {rows:[{snapshot:++snaps===1?liveBefore:liveAfter}]};
    if(sql==='COMMIT'&&commitError)throw commitError;
    return {rows:[]};
   },
  };
 };

 // Happy path.
 const okClient=makeClient();
 const ok=await runWithClient(okClient);
 assert.equal(ok.rc,0);
 assert.equal(ok.res.status,'E4_COMMITTED');
 assert.equal(ok.res.committed,true);
 assert.equal(ok.res.unknownOutcome,false);
 assert.ok(okClient.queries.includes('REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC RESTRICT'));
 assert.ok(okClient.queries.includes('COMMIT'));
 assert.ok(okClient.closed);
 const comp=JSON.parse(ok.written.get(join('out-e4','e4-completion.json')).toString('utf8'));
 assert.equal(comp.stage,'E4');
 assert.equal(comp.outcome,'SUCCEEDED');
 assert.equal(comp.manifestSha256,digest(manifestBytes));

 // Before drift rolls back.
 const badBefore=structuredClone(before);badBefore.cost=999;
 const driftClient=makeClient({liveBefore:badBefore});
 const drift=await runWithClient(driftClient);
 assert.equal(drift.rc,2);
 assert.equal(drift.res.status,'BLOCKED_OR_ROLLED_BACK');
 assert.equal(drift.res.committed,false);
 assert.equal(drift.res.code,'H02_BEFORE_MISMATCH');
 assert.ok(driftClient.queries.includes('ROLLBACK'));
 assert.ok(!driftClient.queries.includes('COMMIT'));

 // After drift rolls back.
 const afterDriftClient=makeClient({liveAfter:before});
 const afterDrift=await runWithClient(afterDriftClient);
 assert.equal(afterDrift.rc,2);
 assert.equal(afterDrift.res.code,'H02_AFTER_MISMATCH');
 assert.ok(afterDriftClient.queries.includes('ROLLBACK'));

 // Transport error during COMMIT returns exit 3 and NEVER rolls back or claims committed=false.
 const unkClient=makeClient({commitError:Object.assign(Error('socket dropped'),{code:'ECONNRESET'})});
 const unk=await runWithClient(unkClient);
 assert.equal(unk.rc,3);
 assert.equal(unk.res.status,'UNKNOWN_COMMIT_OUTCOME_STOP');
 assert.equal(unk.res.committed,'UNKNOWN');
 assert.equal(unk.res.unknownOutcome,true);
 assert.ok(!unkClient.queries.includes('ROLLBACK'));
});

test('E5 observe verifies E4 predecessor, captures read-only e4After, and rejects drift',async()=>{
 const {x,manifestBytes,packetBytes}=buildHostedFixture();
 const e4After=x.evidencePacket.lifecycle.e4After.policy;
 const queryBytes=Buffer.from(policyQueryText([]),'utf8');
 const e5Art=jsonBuf({format:'wms-phase-operation/v1',stage:'E5',source:SOURCE,project:PROJECT,actor:'postgres',operator:'anhnguyen',querySha256:digest(queryBytes),queryVersion:'catalog-policy/v1'});
 const e5Approval=makeApproval('E5',manifestBytes,e5Art);
 const e4Comp=jsonBuf({kind:'OPERATION_COMPLETION',stage:'E4',outcome:'SUCCEEDED',source:SOURCE,manifestSha256:digest(manifestBytes),completedAt:'2026-12-24T11:30:00Z'});
 const responder=makeCatalogResponder(e4After,sig=>e4After.functions.find(f=>f.identity===sig));
 const makeClient=(overridePolicy=e4After)=>({
  connection:{stream:{encrypted:true,authorized:true}},
  end:async()=>{},
  query:async sql=>{
   if(sql.startsWith('SELECT current_user'))return {rows:[{current_user:'postgres',session_user:'postgres',database:'postgres',version:'170012',read_only:'on'}]};
   const r=makeCatalogResponder(overridePolicy,sig=>overridePolicy.functions.find(f=>f.identity===sig))(sql);
   return r??{rows:[]};
  },
 });

 const mem=makeMemoryFs(new Map([['a',e5Approval],['m',manifestBytes],['p',packetBytes],['art',e5Art],['e4',e4Comp],['env',ENV_BYTES],['ca',CA_BYTES]]));
 let out;
 const rc=await runHostedPhaseExecutor(['--e5-observe','a','m','p','art','e4','env','ca',SOURCE,'out-e5'],{...mem,nodeVersion:'24.24.0',env:{},nowFn:()=>NOW,localFixture:true,checkout:()=>({revision:SOURCE,dirty:''}),connect:async()=>makeClient(),write:s=>out=JSON.parse(s)});
 assert.equal(rc,0);
 assert.equal(out.status,'E5_OBSERVED_OK');
 assert.ok(mem.written.has(join('out-e5','e5-query.sql')));
 assert.ok(mem.written.has(join('out-e5','e5-completion.json')));
 assert.ok(mem.written.has(join('out-e5','e5-observation.json')));

 // Wrong predecessor stage rejects before connecting.
 const badPred=jsonBuf({kind:'OPERATION_COMPLETION',stage:'E5',outcome:'SUCCEEDED',source:SOURCE,manifestSha256:digest(manifestBytes),completedAt:'2026-12-24T11:30:00Z'});
 const badMem=makeMemoryFs(new Map([['a',e5Approval],['m',manifestBytes],['p',packetBytes],['art',e5Art],['e4',badPred],['env',ENV_BYTES],['ca',CA_BYTES]]));
 const rcBad=await runHostedPhaseExecutor(['--e5-observe','a','m','p','art','e4','env','ca',SOURCE,'out-e5'],{...badMem,nodeVersion:'24.24.0',env:{},nowFn:()=>NOW,localFixture:true,checkout:()=>({revision:SOURCE,dirty:''}),connect:()=>assert.fail('must not connect'),write:s=>out=JSON.parse(s)});
 assert.equal(rcBad,2);
 assert.equal(out.code,'PREDECESSOR_INVALID');

 // Live drift from e4After rejects.
 const drifted=structuredClone(e4After);
 drifted.context.roles.push({name:'unexpected_role',login:false,super:false,bypass:false,createRole:false,createDb:false,inherit:false,replication:false,config:null});
 const driftMem=makeMemoryFs(new Map([['a',e5Approval],['m',manifestBytes],['p',packetBytes],['art',e5Art],['e4',e4Comp],['env',ENV_BYTES],['ca',CA_BYTES]]));
 const rcDrift=await runHostedPhaseExecutor(['--e5-observe','a','m','p','art','e4','env','ca',SOURCE,'out-e5'],{...driftMem,nodeVersion:'24.24.0',env:{},nowFn:()=>NOW,localFixture:true,checkout:()=>({revision:SOURCE,dirty:''}),connect:async()=>makeClient(drifted),write:s=>out=JSON.parse(s)});
 assert.equal(rcDrift,2);
 assert.equal(out.code,'E5_POLICY_MISMATCH');
 assert.equal(driftMem.written.size,0);
});

test('E6 install verifies all 5 SQL hashes, enforces E6 bootstrap observation before 010, and writes receipts',async()=>{
 const {x,manifestBytes,packetBytes}=buildHostedFixture();
 const {owner,deployer}=HOSTED_PLAN;
 const e4After=x.evidencePacket.lifecycle.e4After.policy;
 const e6Expected=x.evidencePacket.lifecycle.e6Expected.policy;
 const postExpected=x.evidencePacket.lifecycle.postExpected.policy;
 const queryBytes=Buffer.from(policyQueryText([owner,deployer]),'utf8');
 const sqlFiles={'010':Buffer.from('-- 010\n'),'020':Buffer.from('-- 020\n'),'030':Buffer.from('-- 030\n'),'040':Buffer.from('-- 040\n')};
 const sqlPost=Buffer.from('-- postcleanup\n');
 const receiptBytes=jsonBuf({policy:'B',manifestSha256:fingerprint(x.manifest),registerSha256:x.evidencePacket.registerSha256,sqlSha256:Object.fromEntries(Object.entries(sqlFiles).map(([k,v])=>[k,digest(v)])),postcleanupSha256:digest(sqlPost)});
 const e6Art=jsonBuf({format:'wms-phase-operation/v1',stage:'E6',source:SOURCE,project:PROJECT,actor:'postgres',operator:'anhnguyen',querySha256:digest(queryBytes),queryVersion:'catalog-policy/v1',receiptSha256:digest(receiptBytes),sqlSha256:Object.fromEntries(Object.entries(sqlFiles).map(([k,v])=>[k,digest(v)])),postcleanupSha256:digest(sqlPost)});
 const e6Approval=makeApproval('E6',manifestBytes,e6Art);
 const e5Comp=jsonBuf({kind:'OPERATION_COMPLETION',stage:'E5',outcome:'SUCCEEDED',source:SOURCE,manifestSha256:digest(manifestBytes),completedAt:'2026-12-24T11:45:00Z'});
 const e5Obs=jsonBuf({phase:'E5_OBSERVED_AFTER',catalogPolicy:e4After});
 const baseFiles=()=>new Map([
  ['a',e6Approval],['m',manifestBytes],['p',packetBytes],['art',e6Art],['e5c',e5Comp],['e5o',e5Obs],['env',ENV_BYTES],['ca',CA_BYTES],
  [join('gen','receipt.json'),receiptBytes],
  [join('gen','010.sql'),sqlFiles['010']],
  [join('gen','020.sql'),sqlFiles['020']],
  [join('gen','030.sql'),sqlFiles['030']],
  [join('gen','040.sql'),sqlFiles['040']],
  [join('gen','postcleanup.sql'),sqlPost],
 ]);
 const makeClient=(e6LivePolicy=e6Expected,hasAuthTrigger=true)=>{
  const queries=[];let capturePhase='e6';
  return {
   queries,
   connection:{stream:{encrypted:true,authorized:true}},
   end:async()=>{},
   query:async sql=>{
    queries.push(sql);
    if(sql.startsWith('SELECT current_user'))return {rows:[{current_user:'postgres',session_user:'postgres',database:'postgres',version:'170012',read_only:'off'}]};
    if(sql.startsWith('SELECT rolname FROM pg_catalog.pg_roles'))return {rows:[]};
    if(sql.includes("has_table_privilege('postgres','auth.users','TRIGGER')"))return {rows:[{ok:hasAuthTrigger}]};
    if(sql===sqlPost.toString('utf8')){capturePhase='post';return {rows:[]};}
    const pol=capturePhase==='e6'?e6LivePolicy:postExpected;
    const r=makeCatalogResponder(pol,sig=>pol.functions.find(f=>f.identity===sig))(sql);
    return r??{rows:[]};
   },
  };
 };

 // Happy path.
 const okClient=makeClient();
 const mem=makeMemoryFs(baseFiles());
 let out;
 const rc=await runHostedPhaseExecutor(['--e6-install','a','m','p','art','e5c','e5o','gen','env','ca',SOURCE,'out-e6'],{...mem,nodeVersion:'24.24.0',env:{},nowFn:()=>NOW,localFixture:true,checkout:()=>({revision:SOURCE,dirty:''}),connect:async()=>okClient,write:s=>out=JSON.parse(s)});
 assert.equal(rc,0);
 assert.equal(out.status,'E6_INSTALLED_AND_VERIFIED');
 assert.deepEqual(out.phaseLedger,['bootstrap-roles','e6-observed-bootstrap','010','grant-temp-owner-authority','020','030','040','revoke-temp-authority','postcleanup','postcleanup-observed']);
 for(const name of ['e6-query.sql','e6-completion.json','e6-observation.json','postcleanup-observation.json','e6-phase-ledger.json']){
  assert.ok(mem.written.has(join('out-e6',name)),name);
 }
 assert.ok(okClient.queries.indexOf(sqlFiles['010'].toString('utf8'))<okClient.queries.indexOf(sqlFiles['020'].toString('utf8')));
 assert.ok(okClient.queries.indexOf(sqlFiles['040'].toString('utf8'))<okClient.queries.indexOf(sqlPost.toString('utf8')));
 assert.ok(okClient.queries.includes('GRANT "wms_read_owner" TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET TRUE'));

 // Missing TRIGGER privilege on auth.users stops before creating any role.
 const noTrigClient=makeClient(e6Expected,false);
 const noTrigMem=makeMemoryFs(baseFiles());
 const rcNoTrig=await runHostedPhaseExecutor(['--e6-install','a','m','p','art','e5c','e5o','gen','env','ca',SOURCE,'out-e6'],{...noTrigMem,nodeVersion:'24.24.0',env:{},nowFn:()=>NOW,localFixture:true,checkout:()=>({revision:SOURCE,dirty:''}),connect:async()=>noTrigClient,write:s=>out=JSON.parse(s)});
 assert.equal(rcNoTrig,2);
 assert.equal(out.code,'E6_MISSING_AUTH_TRIGGER_PRIVILEGE');
 assert.deepEqual(out.phaseLedger,[]);
 assert.ok(!noTrigClient.queries.some(q=>q.startsWith('CREATE ROLE')));

 // Tampered 010.sql hash stops before connecting.
 const tamperedFiles=baseFiles();tamperedFiles.set(join('gen','010.sql'),Buffer.from('-- tampered\n'));
 const badMem=makeMemoryFs(tamperedFiles);
 const rcHash=await runHostedPhaseExecutor(['--e6-install','a','m','p','art','e5c','e5o','gen','env','ca',SOURCE,'out-e6'],{...badMem,nodeVersion:'24.24.0',env:{},nowFn:()=>NOW,localFixture:true,checkout:()=>({revision:SOURCE,dirty:''}),connect:()=>assert.fail('must not connect'),write:s=>out=JSON.parse(s)});
 assert.equal(rcHash,2);
 assert.equal(out.code,'E6_SQL_HASH_MISMATCH');

 // Bootstrap observation mismatch stops before running 010.sql.
 const badE6=structuredClone(e6Expected);
 badE6.context.memberships.find(e=>e.role===owner&&e.member===deployer).grantor='supabase_admin';
 const stopClient=makeClient(badE6);
 const stopMem=makeMemoryFs(baseFiles());
 const rcStop=await runHostedPhaseExecutor(['--e6-install','a','m','p','art','e5c','e5o','gen','env','ca',SOURCE,'out-e6'],{...stopMem,nodeVersion:'24.24.0',env:{},nowFn:()=>NOW,localFixture:true,checkout:()=>({revision:SOURCE,dirty:''}),connect:async()=>stopClient,write:s=>out=JSON.parse(s)});
 assert.equal(rcStop,2);
 assert.equal(out.status,'E6_FAILED_PARTIAL_OR_BLOCKED');
 assert.equal(out.code,'E6_BOOTSTRAP_MISMATCH');
 assert.deepEqual(out.phaseLedger,['bootstrap-roles']);
 assert.ok(!stopClient.queries.includes(sqlFiles['010'].toString('utf8')));
});
