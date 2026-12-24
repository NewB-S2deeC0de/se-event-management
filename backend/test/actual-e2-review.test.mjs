import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 runActualE2Review,
 validatePrivateReviewRecord,
 PENDING_PRIVATE_REVIEW_REF,
 HISTORICAL_REVIEWER_REF,
} from '../tools/actual-e2-review.mjs';
import {evidenceEligibility,encodeEvidencePacket,decodeEvidencePacket} from '../tools/manifest-evidence.mjs';
import {makeCoverage} from '../tools/semantic-coverage.mjs';
import {digest} from '../tools/realtime-scope.mjs';
import {fingerprint} from '../tools/strict-manifest.mjs';
import {canonicalSet} from '../tools/strict-json.mjs';
import {localEvidence} from './support/r2-evidence.mjs';

const fixture=JSON.parse(readFileSync(new URL('./fixtures/r2-local-policy.json',import.meta.url),'utf8'));
const AUTHORIZED_SHA='0065b811a3bc4f5f0898019afeb2ccb11e4897db';
const SCOPE_SHA='992bf0e99090ce058a22acab566544e41bfd4066bdcdf499d0d614ce399abc1f';
const E174_SHA='3403e6fa326ba190a3453f2f9206351508b99b24b0305910cc2119146664743c';
const DEF_SHA='d'.repeat(64);
const NOW=Date.parse('2026-12-24T10:00:00Z');
const OBSERVED_AT='2026-12-24T09:00:00.000Z';

function makeReviewRecord(overrides={}){
 return {
  format:'wms-private-review/v1',
  reviewer:'DatBui1826',
  reviewerRef:'PRIVATE_REVIEW_DATBUI_2026_12_24_01',
  reviewedAt:'2026-12-24T09:30:00Z',
  authorizedSourceRevision:AUTHORIZED_SHA,
  scopeRecordSha256:SCOPE_SHA,
  e174RawSha256:E174_SHA,
  realtimeDefinitionSha256:DEF_SHA,
  complete:true,
  releaseAuthorized:false,
  ...overrides,
 };
}

test('actual-e2-review removes hardcoded historical scope, capture, and reviewer approval',()=>{
 const src=readFileSync(new URL('../tools/actual-e2-review.mjs',import.meta.url),'utf8');
 assert.ok(!src.includes('r6-e1-scope/e17-scope.json'));
 assert.ok(!src.includes('e1-7-4-pA5R9T/realtime-candidate.raw.json'));
 assert.ok(!src.includes('complete:true,manifestSha256'));
});

test('no-arg and --help exit zero offline without reading protected files',async()=>{
 for(const args of [[],['--help']]){
  let out;
  const code=await runActualE2Review(args,{load:()=>assert.fail('must not load'),write:x=>out=JSON.parse(x)});
  assert.equal(code,0);
  assert.equal(out.status,'PREPARED_NOT_AUTHORIZED');
  assert.equal(out.network,'NONE');
  assert.equal(out.execution,'NOT_RUN');
  assert.match(out.usage.draft,/--scope/);
  assert.match(out.usage.finalize,/--private-review/);
 }
});

test('missing, duplicate, unknown, or malformed CLI args fail closed before loading files',async()=>{
 const cases=[
  ['--scope','a.json',SCOPE_SHA],
  ['--e174','b.json',E174_SHA],
  ['--scope','a.json','bad-sha','--e174','b.json',E174_SHA],
  ['--scope','a.json',SCOPE_SHA,'--scope','c.json',SCOPE_SHA,'--e174','b.json',E174_SHA],
  ['--scope','a.json',SCOPE_SHA,'--e174','b.json',E174_SHA,'--unknown','x',E174_SHA],
  ['--scope','a.json',SCOPE_SHA,'--e174','b.json',E174_SHA,'--private-review','r.json'],
 ];
 for(const args of cases){
  let out;
  const code=await runActualE2Review(args,{load:()=>assert.fail('must not load'),write:x=>out=JSON.parse(x)});
  assert.equal(code,2,args.join(' '));
  assert.equal(out.status,'ACTUAL_E2_DRAFT_BLOCKED');
  assert.equal(out.reason,'INVALID_ARGS');
 }
});

test('E16 pin mismatch blocks before writing any draft artifacts',async()=>{
 let out,wrote=false;
 const code=await runActualE2Review(
  ['--scope','fresh-scope.json',SCOPE_SHA,'--e174','fresh-e174.json',E174_SHA],
  {
   root:'/protected',
   load:async()=>Buffer.from('{}'),
   makeOutDir:async()=>{wrote=true;return '/protected/out';},
   writeFile:async()=>{wrote=true;},
   write:x=>out=JSON.parse(x),
   now:NOW,
  },
 );
 assert.equal(code,2);
 assert.equal(wrote,false);
 assert.equal(out.reason,'E16_PIN');
});

test('validatePrivateReviewRecord accepts valid record and rejects drift, impersonation, and historical/placeholder refs',()=>{
 const ctx={scope:{reviewer:'DatBui1826'},rt:{observedAt:OBSERVED_AT,authorizedSourceRevision:AUTHORIZED_SHA,definitionSha256:DEF_SHA},scopeRecordSha256:SCOPE_SHA,e174RawSha256:E174_SHA,now:NOW};
 const okBytes=Buffer.from(JSON.stringify(makeReviewRecord()));
 assert.equal(validatePrivateReviewRecord(okBytes,{...ctx,expectedSha256:digest(okBytes)}).reviewerRef,'PRIVATE_REVIEW_DATBUI_2026_12_24_01');
 assert.throws(()=>validatePrivateReviewRecord(okBytes,{...ctx,expectedSha256:'0'.repeat(64)}),/PRIVATE_REVIEW_SHA_MISMATCH/);

 const badCases=[
  {format:'wms-private-review/v2'},
  {reviewer:'other-user'},
  {reviewerRef:HISTORICAL_REVIEWER_REF},
  {reviewerRef:PENDING_PRIVATE_REVIEW_REF},
  {reviewerRef:'unknown-ref'},
  {reviewerRef:''},
  {reviewedAt:'2026-12-24T08:59:59Z'},
  {reviewedAt:'2026-12-24T10:00:01Z'},
  {reviewedAt:'2026-02-30T09:30:00Z'},
  {reviewedAt:'2026-12-24T09:30:00+00:00'},
  {authorizedSourceRevision:'a'.repeat(40)},
  {scopeRecordSha256:'b'.repeat(64)},
  {e174RawSha256:'c'.repeat(64)},
  {realtimeDefinitionSha256:'e'.repeat(64)},
  {complete:false},
  {releaseAuthorized:true},
 ];
 for(const override of badCases){
  const bytes=Buffer.from(JSON.stringify(makeReviewRecord(override)));
  assert.throws(()=>validatePrivateReviewRecord(bytes,{...ctx,expectedSha256:digest(bytes)}),/PRIVATE_REVIEW_RECORD_INVALID/,JSON.stringify(override));
 }
 const dup=Buffer.from(okBytes.toString().replace('"complete":true','"complete":false,"complete":true'));
 assert.throws(()=>validatePrivateReviewRecord(dup,{...ctx,expectedSha256:digest(dup)}),/PRIVATE_REVIEW_RECORD_INVALID/);
});

test('evidenceEligibility blocks draft and tampered placeholder privateReview and accepts finalized actual review roundtrip',()=>{
 const rebindCoverage=(x,reviewerRef,complete)=>{
  const e1=x.evidencePacket.lifecycle.e1.policy;
  const context=makeCoverage(e1,reviewerRef);
  x.evidencePacket.context=context;
  x.manifest.evidenceBinding.contextSha256=fingerprint({coverage:context,policy:e1});
  x.evidencePacket.register.contextSha256=x.manifest.evidenceBinding.contextSha256;
  x.evidencePacket.register.coverage=Object.fromEntries(Object.entries(context).map(([k,s])=>[k,{querySha256:s.querySha256,captureStage:s.captureStage,rowsSha256:fingerprint(canonicalSet(s.rows))}]));
  x.evidencePacket.register.manifestSha256=fingerprint(x.manifest);
  x.evidencePacket.register.privateReview={complete,manifestSha256:fingerprint(x.manifest),reviewerRef};
  x.evidencePacket.registerSha256=fingerprint(x.evidencePacket.register);
 };

 // Draft: complete=false with pending placeholder blocks at PRIVATE_REVIEW.
 const draft=localEvidence(structuredClone(fixture.pre),structuredClone(fixture.post),{authorizedSourceRevision:AUTHORIZED_SHA});
 rebindCoverage(draft,PENDING_PRIVATE_REVIEW_REF,false);
 assert.deepEqual(evidenceEligibility(draft.manifest,draft.evidencePacket,{purpose:'REVIEW'}),{eligible:false,status:'INELIGIBLE',reason:'PRIVATE_REVIEW',releaseAuthorized:false});

 // Tampered: complete=true with pending placeholder still blocks at PRIVATE_REVIEW.
 const tampered=localEvidence(structuredClone(fixture.pre),structuredClone(fixture.post),{authorizedSourceRevision:AUTHORIZED_SHA});
 rebindCoverage(tampered,PENDING_PRIVATE_REVIEW_REF,true);
 assert.deepEqual(evidenceEligibility(tampered.manifest,tampered.evidencePacket,{purpose:'REVIEW'}),{eligible:false,status:'INELIGIBLE',reason:'PRIVATE_REVIEW',releaseAuthorized:false});

 // Finalized: real reviewerRef + complete=true passes REVIEW and MATERIALIZE after encode/decode roundtrip.
 const ready=localEvidence(structuredClone(fixture.pre),structuredClone(fixture.post),{authorizedSourceRevision:AUTHORIZED_SHA});
 rebindCoverage(ready,'PRIVATE_REVIEW_DATBUI_2026_12_24_01',true);
 const roundtripped=decodeEvidencePacket(JSON.parse(JSON.stringify(encodeEvidencePacket(ready.evidencePacket))));
 assert.deepEqual(evidenceEligibility(ready.manifest,roundtripped,{purpose:'REVIEW'}),{eligible:true,status:'ELIGIBLE_LOCAL_FIXTURE',releaseAuthorized:false});
 assert.deepEqual(evidenceEligibility(ready.manifest,roundtripped,{purpose:'MATERIALIZE'}),{eligible:true,status:'ELIGIBLE_LOCAL_FIXTURE',releaseAuthorized:false});
});
