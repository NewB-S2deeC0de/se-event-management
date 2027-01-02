import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {
  BASE_SOURCE,EXECUTOR_STEPS,SOURCE_PATHS,assertPortableLeakageFree,executePortableRelease,executePortableReleaseForTests,
  makeGuardBinding,makeTransformationManifest,renderPortablePayloads,rejectOrdinaryRunnerInvocation,
  sha256,classifyState,validateReleasePackage,
} from '../tools/portable-foundation-release.mjs';
import {portableRolePayload} from '../tools/hosted-policy-candidate.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url));
async function sources(){return Object.fromEntries(await Promise.all(Object.entries(SOURCE_PATHS).map(async([phase,path])=>[phase,await readFile(join(root,path),'utf8')])));}
function packageFixture(payloads){
  const target={projectRef:'local-fixture',transport:'direct',tlsPolicy:'fixture-no-tls',database:'portable'};
  const checkHashes={bootstrap:sha256('pre'),'010':sha256('policy'),'020':sha256('realtime'),'030':sha256('030'),'040':sha256('040'),'post-010':sha256('post-010'),'post-020':sha256('post-020'),'post-030':sha256('post-030'),'post-040':sha256('post-040'),postcleanup:sha256('post'),final:sha256('final')};
  const guard=makeGuardBinding({preflightSha256:checkHashes.bootstrap,postcleanupSha256:checkHashes.postcleanup,policySha256:checkHashes['010'],realtimeSha256:checkHashes['020'],checkHashes,promotionSource:'c'.repeat(40),target});
  const protectedHashes={ '010':'2a6a10bc18596db177ebb409d05621fd415dfeab0dd671767937def0423f4886','020':'a92e91fcf746c28681ae9b6300685c3e2abe8083a93789b50e992d79e7f0e21d','030':'7b8fb9daf048d94af08cf8421077a761ec1b287b5ed9b7c1d91a2d27c7c6f9de','040':'5af9fb358ecb5d5caa98418dae18d499a25a07b01328c56304868061d84ad32f'};
  const baselines={ '010':'9527f9f7d770ffd524a004a0d2ca18a6ad59f370b5feb8c6a8d9a1470d1f050e','020':'738d1ec39f57523adfe43763044faed1c4b785418046cc04a855b48f9a59a1ee','030':'f4a165969ebc845fe88c21f0a6b85233460e2a6673d982c56909d283ed22b351','040':'ea4ff37cfbe2fe0a5760838bcb318b8866de82fab302e3b383258510b5d14ed1'};
  const transformations=Object.fromEntries(Object.keys(payloads).map(phase=>[phase,{phase,payloadSha256:sha256(payloads[phase]),sourceSha256:baselines[phase],originalProtectedE6Sha256:protectedHashes[phase]}]));
  const manifest={...makeTransformationManifest({source:BASE_SOURCE,payloads,transformations,guardBinding:guard,candidateIds:['20270101150000_roles_acl_candidate','20270101150001_shared_helpers_candidate','20270101150002_provisioning_candidate','20270101150003_issue3_routines_candidate']}),promotionSource:'c'.repeat(40)};
  return {manifest,payloads,guard,guardBinding:guard,target,authorization:{format:'wms-portable-qualification-authorization/v1',kind:'fixture-only',source:'c'.repeat(40),historicalSource:BASE_SOURCE,checkoutCommit:'c'.repeat(40),reference:'UNIT-AUTH',exclusive:true,scope:['PORTABLE_FOUNDATION_QUALIFICATION'],validUntil:new Date(Date.now()+60000).toISOString(),advisoryOnly:false}};
}

test('portable renderer strips only outer transaction anchors and retires the bridge structurally',async()=>{
  const all=await sources();const rendered=renderPortablePayloads(all);
  assert.deepEqual(Object.keys(rendered.payloads),['010','020','030','040']);
  for(const sql of Object.values(rendered.payloads)){assert.doesNotMatch(sql,/^\s*BEGIN;\s*$/m);assert.doesNotMatch(sql,/^\s*COMMIT;\s*$/m);}
  assert.match(rendered.payloads['030'],/DROP FUNCTION IF EXISTS wms\.backfill_profiles\(boolean\) RESTRICT/);
  assert.doesNotMatch(rendered.payloads['030'],/CREATE FUNCTION wms\.backfill_profiles/);
  assertPortableLeakageFree(rendered.payloads);
  assert.throws(()=>renderPortablePayloads({...all,'020':all['020']+'\n'}),/BASELINE_HASH_020/);
});

test('010 is executor-created, H04-B aware, and effective-deny guarded',async()=>{
  const all=await sources();const payload=portableRolePayload(all['010'],{policy:'B'});
  assert.doesNotMatch(payload,/CREATE ROLE wms_(?:app_runtime|read_owner|mutation_owner|provision_owner)/u);
  assert.match(payload,/grantor_role\.rolname='supabase_admin'/u);
  assert.match(payload,/4<>/u);
  assert.match(renderPortablePayloads(all).payloads['010'],/Candidate effective EXECUTE drift/u);
});

test('ordinary migration runners and executor transaction escapes fail closed',()=>{
  assert.throws(()=>rejectOrdinaryRunnerInvocation({mode:'ordinary',command:'supabase db push'}),e=>e.code==='MANDATORY_EXECUTOR_REQUIRED');
  assert.throws(()=>rejectOrdinaryRunnerInvocation({mode:'mandatory-executor',command:'psql target.sql'}),e=>e.code==='MANDATORY_EXECUTOR_REQUIRED');
  assert.equal(classifyState({installed:true}),'C_ALREADY_INSTALLED_RECONCILIATION_ONLY');
  assert.equal(classifyState({partial:true}),'D_UNKNOWN_OR_PARTIAL_FAIL_CLOSED');
});

test('mandatory executor records every phase and owns payload transactions',async()=>{
  const rendered=renderPortablePayloads(await sources());const fixture=packageFixture(rendered.payloads);const calls=[];const records=[];
  const client={
    begin:async phase=>calls.push(`begin:${phase}`),commit:async phase=>calls.push(`commit:${phase}`),rollback:async phase=>calls.push(`rollback:${phase}`),
    guardBefore:async phase=>calls.push(`guard:${phase}`),bootstrapRoles:async()=>calls.push('bootstrap'),captureBootstrapPolicy:async()=>calls.push('bootstrap-policy'),bootstrapH04B:async()=>calls.push('bootstrap-h04b'),
    grantTemporaryAuthority:async()=>calls.push('grant-temp'),applyPayload:async(phase,payload)=>{calls.push(`payload:${phase}`);assert.doesNotMatch(payload,/^\s*BEGIN;\s*$/m);},
    assertRealtimeDeny:async phase=>calls.push(`realtime:${phase}`),assertWmsPostconditions:async phase=>calls.push(`post:${phase}`),
    revokeTemporaryAuthority:async()=>calls.push('revoke-temp'),postcleanup:async()=>calls.push('postcleanup'),finalObservation:async()=>calls.push('final-observation'),
  };
  const receipt=await executePortableReleaseForTests({...fixture,client,durable:{write:async record=>records.push(record)},operationId:'UNIT-EXECUTOR'});
  assert.equal(receipt.status,'QUALIFIED_LOCAL_ONLY');assert.equal(receipt.completedPhases.length,EXECUTOR_STEPS.length);
  assert.deepEqual(calls.filter(x=>x.startsWith('begin:')).map(x=>x.slice(6)),EXECUTOR_STEPS.filter(x=>x.transaction).map(x=>x.name));
  assert.equal(records[0].status,'STARTED');assert.equal(records.at(-1).status,'QUALIFIED_LOCAL_ONLY');
});

test('executor persists a failure ledger and does not continue after a phase failure',async()=>{
  const rendered=renderPortablePayloads(await sources());const fixture=packageFixture(rendered.payloads);const records=[];let phase;
  const client={begin:async p=>{phase=p;},commit:async()=>{},rollback:async()=>{},guardBefore:async()=>{},bootstrapRoles:async()=>{},captureBootstrapPolicy:async()=>{},bootstrapH04B:async()=>{},grantTemporaryAuthority:async()=>{},applyPayload:async current=>{if(current==='020')throw Object.assign(new Error('fixture phase failure'),{code:'FIXTURE_PHASE_FAILURE'});},assertRealtimeDeny:async()=>{},assertWmsPostconditions:async()=>{},revokeTemporaryAuthority:async()=>{},postcleanup:async()=>{},finalObservation:async()=>{}};
  await assert.rejects(executePortableReleaseForTests({...fixture,client,durable:{write:async record=>records.push(record)},operationId:'UNIT-FAIL'}),e=>e.code==='FIXTURE_PHASE_FAILURE');
  assert.equal(phase,'020');assert.equal(records.at(-1).status,'FAILED_CLOSED');assert.deepEqual(records.at(-1).completedPhases,['bootstrap-roles','bootstrap-policy','bootstrap-h04b','010','grant-temp-owner-authority']);
});

test('commit transport failure is recorded as unknown and is not followed by rollback',async()=>{
  const rendered=renderPortablePayloads(await sources());const fixture=packageFixture(rendered.payloads);const records=[];const calls=[];
  const client={begin:async phase=>calls.push(`begin:${phase}`),commit:async phase=>{calls.push(`commit:${phase}`);throw Object.assign(new Error('socket closed after commit request'),{code:'EPIPE'});},rollback:async phase=>calls.push(`rollback:${phase}`),guardBefore:async()=>{},bootstrapRoles:async()=>{},captureBootstrapPolicy:async()=>{},bootstrapH04B:async()=>{},grantTemporaryAuthority:async()=>{},applyPayload:async()=>{},assertRealtimeDeny:async()=>{},assertWmsPostconditions:async()=>{},revokeTemporaryAuthority:async()=>{},postcleanup:async()=>{},finalObservation:async()=>{}};
  await assert.rejects(executePortableReleaseForTests({...fixture,client,durable:{write:async record=>records.push(record)},operationId:'UNIT-UNKNOWN'}),e=>e.code==='EPIPE'&&e.unknownCommitOutcome===true);
  assert.equal(calls.some(x=>x.startsWith('rollback:')),false);assert.equal(records.at(-1).status,'FAILED_CLOSED');assert.equal(records.at(-1).errorCode,'EPIPE');
});

test('production executor rejects callback-only adapters',async()=>{
  const rendered=renderPortablePayloads(await sources());const fixture=packageFixture(rendered.payloads);
  await assert.rejects(executePortableRelease({...fixture,client:{begin:async()=>{}},durable:{write:async()=>{}}}),e=>e.code==='PROTECTED_ADAPTER_REQUIRED');
});

test('inactive package cannot be activated by release-package validation',async()=>{
  const rendered=renderPortablePayloads(await sources());const fixture=packageFixture(rendered.payloads);const valid=validateReleasePackage({...fixture,currentCheckoutCommit:'c'.repeat(40)});assert.equal(valid.status,'PACKAGE_VALID_INACTIVE');
  assert.throws(()=>validateReleasePackage({...fixture,currentCheckoutCommit:'c'.repeat(40),manifest:{...fixture.manifest,releaseAuthorized:true}}),e=>e.code==='PACKAGE_ACTIVE_OR_AUTHORIZED');
  assert.throws(()=>validateReleasePackage({...fixture,currentCheckoutCommit:'c'.repeat(40),source:'a'.repeat(40)}),e=>e.code==='PACKAGE_SOURCE_MISMATCH');
});

test('real execution rejects qualification-only authorization and unapproved guard before preflight',async()=>{
 const rendered=renderPortablePayloads(await sources());const fixture=packageFixture(rendered.payloads);let preflight=false;
 const guardPackage={manifest:{approvalStatus:'UNAPPROVED',releaseAuthorized:false},trust:{approvalStatus:'UNAPPROVED',releaseAuthorized:false},manifestSha256:'a'.repeat(64)};
 await assert.rejects(executePortableRelease({...fixture,guardPackage,currentCheckoutCommit:'c'.repeat(40),client:{kind:'protected-pg-adapter',preflight:async()=>{preflight=true;},inspectState:async()=>({state:'A'})},durable:{write:async()=>{}}}),e=>e.code==='RELEASE_AUTHORIZATION_REQUIRED');
 const releaseAuthorization={...fixture.authorization,format:'wms-single-owner-authorization/v1',scope:['PORTABLE_FOUNDATION_RELEASE'],guardManifestSha256:guardPackage.manifestSha256,guardBindingSha256:sha256(JSON.stringify(fixture.guardBinding)),payloadSha256:fixture.manifest.payloadSha256};
 await assert.rejects(executePortableRelease({...fixture,authorization:releaseAuthorization,guardPackage,currentCheckoutCommit:'c'.repeat(40),client:{kind:'protected-pg-adapter',preflight:async()=>{preflight=true;},inspectState:async()=>({state:'A'})},durable:{write:async()=>{}}}),e=>e.code==='PROTECTED_GUARD_APPROVAL_REQUIRED');
 assert.equal(preflight,false);
});
