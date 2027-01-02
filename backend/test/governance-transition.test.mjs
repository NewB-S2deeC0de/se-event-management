import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {
 makeProposedTransition,
 activateGovernanceTransition,
 activateStandingGovernanceTransition,
 validateGovernanceTransition,
 validateDelegationApproval,
 validateStandingDelegation,
 validateSuccessorLineage,
 validateSingleOwnerAuthorization,
 transitionPlanDigest,
 transitionScope,
 accountableOwner,
 phaseRequirements,
 singleOwnerAuthorizationFormat,
 standingDelegationFormat,
} from '../tools/governance-transition.mjs';
import {checkOperationRecord} from '../tools/test-operation-gates.mjs';
import {makeE4VerifyAfterCompletion,validateSingleOwnerFreshAfterVerification,historicalE4Format,singleOwnerFreshAfterFormat} from '../tools/e4-recovery.mjs';
import {canonical} from '../tools/strict-json.mjs';
import {normalizeFunction} from '../tools/strict-manifest.mjs';
import {normalizeSnapshot} from '../tools/h02-rehearsal.mjs';
import {fn} from './support/manifest-fixtures.mjs';

const sha=value=>createHash('sha256').update(value).digest('hex');
const bytes=value=>Buffer.from(JSON.stringify(value,null,2)+'\n');
const SOURCE='a'.repeat(40);
const NOW=Date.parse('2098-12-30T12:00:00Z');
const manifestBytes=bytes({status:'LOCAL_CANDIDATE_PENDING_REVIEW',review:{externalApprovalRequired:true,expiresAt:'2099-01-01T00:00:00Z'}});
const artifactBytes=bytes({format:'wms-phase-operation/v1',stage:'E5',source:SOURCE});
const normalizedFunction=normalizeFunction(fn());
const validSnapshot={identity:normalizedFunction.signature,owner:normalizedFunction.owner,definition:normalizedFunction.definition,config:normalizedFunction.configuration,securityDefiner:normalizedFunction.securityDefiner,returnType:normalizedFunction.returnType,language:normalizedFunction.language,kind:normalizedFunction.kind,volatility:normalizedFunction.volatility,parallel:normalizedFunction.parallel,leakproof:normalizedFunction.leakproof,strict:normalizedFunction.strict,returnsSet:normalizedFunction.returnsSet,cost:normalizedFunction.cost,rows:normalizedFunction.rows,support:normalizedFunction.support,rawAcl:normalizedFunction.rawAcl,acl:normalizedFunction.acl,events:[],dependencies:[],sharedDependencies:[]};
const validSnapshotSha=sha(canonical(normalizeSnapshot(validSnapshot)));

function delegation(authorityId,authorityRole,planSha){
 return bytes({
  format:'wms-delegation-approval/v1',version:1,authorityId,authorityRole,
  decision:'DELEGATE_SINGLE_OWNER',source:SOURCE,scope:transitionScope(),
  transitionPlanSha256:planSha,
  reference:{provider:'github',type:'github-comment',url:'https://github.com/NewB-S2deeC0de/se-event-management/pull/34#issuecomment-123456',externalId:`issuecomment-${authorityId}`},
  statementSha256:'b'.repeat(64),issuedAt:'2026-12-30T00:00:00Z',expiresAt:'2099-01-01T00:00:00Z',
 });
}

function activeTransition(){
 const proposed=makeProposedTransition({source:SOURCE});
 const proposedBytes=bytes(proposed);
 const planSha=transitionPlanDigest(proposed);
 const active=activateGovernanceTransition(proposedBytes,delegation('DatBui1826','Private Reviewer',planSha),delegation('chaengnchang','Foundation Owner',planSha),{now:NOW});
 return active;
}

const STANDING_SOURCE='ddaf554fb0dd1bfd56caa5cf5a5de992b68cdc64';
function standing(authorityId,authorityRole,overrides={}){
 return bytes({
  format:standingDelegationFormat,version:1,authorityId,authorityRole,decision:'APPROVED',
  governance:'END_TO_END_STANDING_DELEGATION / SINGLE_PRE_MERGE_REVIEW',operator:accountableOwner.id,
  historicalSource:'f9703b251b4a8db8ac46be99207cd1043061f56b',promotionSource:STANDING_SOURCE,
  scope:transitionScope(),target:{environment:'isolated-test',project:'mvvrejbrsiqihxkgwmtd',database:'postgres',transport:'session-pooler',host:'aws-1-ap-northeast-2.pooler.supabase.com',port:5432,tlsPolicy:'verify-full'},
  sourceSuccession:{allowed:true,parent:'14fd70bc7068da62043f235db468f1dbe8823cf9',requirements:['recorded-parent','full-diff','exact-source-artifact-hashes','automated-validation','exact-head-ci']},
  startsAt:'2098-12-30T00:00:00Z',expiresAt:'2099-01-01T00:00:00Z',exclusive:true,
  nonDelegable:['FINAL_ACCEPTANCE','MERGE'],
  exclusions:['PRODUCTION','UNRELATED_ISSUES','E4_REPLAY','E6_REPLAY','BOOTSTRAP_ON_INSTALLED_C_STATE','RESET','DB_PUSH','MANUAL_HISTORY_DML','UNRESTRICTED_GRANTS','HISTORICAL_EVIDENCE_MODIFICATION'],
  reference:{provider:'github',type:'github-comment',url:'https://github.com/NewB-S2deeC0de/se-event-management/pull/36#issuecomment-8306954306',externalId:`issuecomment-standing-${authorityId}`},
  basisReference:{provider:'github',type:'github-comment',url:'https://github.com/NewB-S2deeC0de/se-event-management/pull/36#issuecomment-8306641346',externalId:'issuecomment-standing-request'},
  statementSha256:'b'.repeat(64),...overrides,
 });
}

function authorization(active,overrides={}){
 return bytes({
  format:singleOwnerAuthorizationFormat,version:1,authorizationType:'PHASE',stage:'E5',
  environment:'isolated-test',project:'mvvrejbrsiqihxkgwmtd',issue:'3',scope:transitionScope(),
  source:SOURCE,manifestSha256:sha(manifestBytes),artifactSha256:sha(artifactBytes),actor:'postgres',operator:accountableOwner.id,
  accountableOwner,transitionSha256:active.transitionSha256,authorizationReference:'SO-E5-20261230-01',
  startsAt:'2026-12-30T00:00:00Z',expiresAt:'2099-01-01T00:00:00Z',allowedOperations:['E5_OBSERVE'],
  requirements:Object.fromEntries(phaseRequirements.E5.map(key=>[key,`OWNER_VERIFIED_${key}`])),
  ...overrides,
 });
}

test('proposed transition is inactive and activation requires both exact delegation records',()=>{
 const proposed=makeProposedTransition({source:SOURCE}),proposedBytes=bytes(proposed);
 const planSha=transitionPlanDigest(proposed);
 assert.equal(validateGovernanceTransition(proposedBytes,{source:SOURCE,now:NOW}).active,false);
 assert.throws(()=>validateSingleOwnerAuthorization(authorization({transitionSha256:'0'.repeat(64)}),{stage:'E5',source:SOURCE,manifestBytes,artifactBytes,transitionBytes:proposedBytes,now:NOW}),/GOVERNANCE_TRANSITION_INACTIVE/);
 assert.throws(()=>activateGovernanceTransition(proposedBytes,delegation('DatBui1826','Private Reviewer',planSha),bytes({}),{now:NOW}),/unexpected or missing fields/);
 const active=activeTransition();
 assert.equal(validateGovernanceTransition(active.bytes,{source:SOURCE,now:NOW}).status,'ACTIVE');
});

test('delegation, owner, source and scope mismatches fail closed; legacy fields are not accepted',()=>{
 const proposed=makeProposedTransition({source:SOURCE}),planSha=transitionPlanDigest(proposed),proposedBytes=bytes(proposed);
 const privateBytes=delegation('DatBui1826','Private Reviewer',planSha);
 const foundationBytes=delegation('chaengnchang','Foundation Owner',planSha);
 const duplicateReference=JSON.parse(foundationBytes.toString());duplicateReference.reference.externalId='issuecomment-DatBui1826';
 assert.throws(()=>activateGovernanceTransition(proposedBytes,privateBytes,bytes(duplicateReference),{now:NOW}),/GOVERNANCE_DELEGATION_REFERENCES_NOT_DISTINCT/);
 assert.throws(()=>validateDelegationApproval(privateBytes,{authorityId:'chaengnchang',source:SOURCE,transitionPlanSha256:planSha,now:NOW}),/DELEGATION_AUTHORITY_INVALID/);
 const active=activeTransition();
 assert.equal(validateGovernanceTransition(active.bytes,{source:SOURCE,now:NOW,delegationRecordBytes:[privateBytes,foundationBytes]}).status,'ACTIVE');
 const tampered=Buffer.from(privateBytes);tampered[0]^=1;
 assert.throws(()=>validateGovernanceTransition(active.bytes,{source:SOURCE,now:NOW,delegationRecordBytes:[tampered,foundationBytes]}),/GOVERNANCE_DELEGATION_BYTES_MISMATCH/);
 for(const change of [
  {operator:'someone-else'},
  {source:'c'.repeat(40)},
  {project:'production'},
  {scope:{...transitionScope(),project:'other-project'}},
  {approvedBy:'DatBui1826,chaengnchang'},
 ]){
  const auth=authorization(active,change);
  assert.throws(()=>validateSingleOwnerAuthorization(auth,{stage:'E5',source:SOURCE,manifestBytes,artifactBytes,transitionBytes:active.bytes,now:NOW}));
 }
 assert.equal(Object.hasOwn(JSON.parse(authorization(active).toString()),'approvedBy'),false);
 assert.equal(privateBytes.length>0,true);
});

test('single-owner phase authorization passes without an independent second approver',()=>{
 const active=activeTransition(),authBytes=authorization(active),auth=JSON.parse(authBytes.toString());
 const checked=validateSingleOwnerAuthorization(authBytes,{stage:'E5',source:SOURCE,manifestBytes,artifactBytes,transitionBytes:active.bytes,now:NOW});
 assert.equal(checked.status,'SINGLE_OWNER_AUTHORIZED');
 assert.equal(checkOperationRecord(auth,{stage:'E5',source:SOURCE,manifestBytes,artifactBytes,recordBytes:authBytes,transitionBytes:active.bytes,now:NOW}).authority,'DELEGATED_SINGLE_OWNER');
});

test('standing delegation materializes only with exact scope, succession, target and non-delegable final gates',()=>{
 const proposed=makeProposedTransition({source:STANDING_SOURCE}),proposedBytes=bytes(proposed);
 const privateBytes=standing('DatBui1826','Private Reviewer');
 const foundationBytes=standing('chaengnchang','Foundation Owner',{reference:{provider:'github',type:'github-comment',url:'https://github.com/NewB-S2deeC0de/se-event-management/pull/36#issuecomment-8310532732',externalId:'issuecomment-standing-foundation'}});
 const active=activateStandingGovernanceTransition(proposedBytes,privateBytes,foundationBytes,{now:NOW});
 assert.equal(validateGovernanceTransition(active.bytes,{source:STANDING_SOURCE,now:NOW,delegationRecordBytes:[privateBytes,foundationBytes]}).status,'ACTIVE');
 assert.equal(JSON.parse(active.bytes.toString()).standingDelegations.length,2);
 for(const change of [
  {target:{environment:'isolated-test',project:'other',database:'postgres',transport:'session-pooler',host:'aws-1-ap-northeast-2.pooler.supabase.com',port:5432,tlsPolicy:'verify-full'}},
  {sourceSuccession:{allowed:true,parent:'14fd70bc7068da62043f235db468f1dbe8823cf9',requirements:['recorded-parent']}},
  {nonDelegable:['FINAL_ACCEPTANCE']},
 ]) assert.throws(()=>activateStandingGovernanceTransition(proposedBytes,standing('DatBui1826','Private Reviewer',change),foundationBytes,{now:NOW}),/STANDING_/);
});

test('successor lineage is derived from actual Git objects and rejects a substituted parent',()=>{
 const repositoryRoot=resolve(new URL('../..',import.meta.url).pathname);
 const current='fb3df3fc4c6d910f379d92decdb265acb70de675';
 const parent='ddaf554fb0dd1bfd56caa5cf5a5de992b68cdc64';
 const baseline='f9703b251b4a8db8ac46be99207cd1043061f56b';
 const paths=['backend/test/governance-transition.test.mjs','backend/tools/governance-transition.mjs','backend/tools/protected-release-adapter.mjs'];
 const result=validateSuccessorLineage({repositoryRoot,currentSource:current,parentSource:parent,delegatedBaseline:baseline,recordedDiffSha256:'ada22ad664c996b765932d7b867aa939c82e4cfc8df17c04e795335789ca5e0a',approvedPaths:paths,artifactHashes:{'backend/tools/protected-release-adapter.mjs':'c3a650d4306be8cb5176642bead038d67c02a416d02dda055f6c0981747e2cba'},ciEvidence:{source:current,status:'PASS',workflows:[{head:current,status:'PASS'}]}});
 assert.equal(result.status,'SUCCESSOR_LINEAGE_VERIFIED');
 assert.throws(()=>validateSuccessorLineage({repositoryRoot,currentSource:current,parentSource:baseline,delegatedBaseline:baseline,recordedDiffSha256:result.recordedDiffSha256,approvedPaths:paths,ciEvidence:{source:current,status:'PASS',workflows:[{head:current,status:'PASS'}]}}),/SUCCESSOR_PARENT_MISMATCH/);
});

test('historical E4 remains committed-verified and fresh-after is bound to the single-owner window',()=>{
 const active=activeTransition();
 const recoveryArtifact=bytes({operation:'E4_VERIFY_AFTER_ONLY'});
 const recoveryAuth=bytes({
  format:singleOwnerAuthorizationFormat,version:1,authorizationType:'RECOVERY',stage:'E4',environment:'isolated-test',project:'mvvrejbrsiqihxkgwmtd',issue:'3',scope:transitionScope(),source:SOURCE,
  manifestSha256:sha(manifestBytes),artifactSha256:sha(recoveryArtifact),actor:'postgres',operator:accountableOwner.id,accountableOwner,transitionSha256:active.transitionSha256,authorizationReference:'SO-E4-VERIFY-AFTER-20261230-01',startsAt:'2026-12-30T00:00:00Z',expiresAt:'2099-01-01T00:00:00Z',allowedOperations:['E4_VERIFY_AFTER'],requirements:Object.fromEntries(phaseRequirements.E4.map(key=>[key,`OWNER_VERIFIED_${key}`])),
 });
 const historicalBytes=bytes({format:historicalE4Format,version:1,stage:'E4',status:'COMMITTED_VERIFIED',project:'mvvrejbrsiqihxkgwmtd',historicalSourceRevision:'d'.repeat(40),manifestSha256:'e'.repeat(64),afterSha256:validSnapshotSha,originalCompletionReceiptAvailable:false,originalResultStatus:'UNRECOVERABLE',mutationReplayAllowed:false,approvalRequirements:Object.fromEntries(phaseRequirements.E4.map(key=>[key,`HISTORICAL_APPROVAL_${key}`])),observedAt:'2026-12-29T12:00:00Z',verificationReference:'CdYRNA-HISTORICAL-VERIFICATION'});
 const freshBytes=bytes({format:singleOwnerFreshAfterFormat,version:1,stage:'E4',status:'PASS',project:'mvvrejbrsiqihxkgwmtd',historicalRecordSha256:sha(historicalBytes),historicalSourceRevision:'d'.repeat(40),source:SOURCE,manifestSha256:sha(manifestBytes),artifactSha256:sha(recoveryArtifact),authorizationSha256:sha(recoveryAuth),transitionSha256:active.transitionSha256,afterSha256:validSnapshotSha,target:{project:'mvvrejbrsiqihxkgwmtd',host:'aws-1-ap-northeast-2.pooler.supabase.com',port:5432,tlsAuthorized:true,tlsPolicy:'verify-full'},identity:{current_user:'postgres',session_user:'postgres',database:'postgres',server_version:'17.12',version_num:'170012',read_only:'on',recovery:false},observedAt:'2026-12-30T01:00:00Z',windowStart:'2026-12-30T00:00:00Z',windowEnd:'2099-01-01T00:00:00Z',mutations:'NONE',snapshot:validSnapshot,catalogPolicy:{},publicExecute:false,explicitGrantsPreserved:true,functionUnchanged:true,eventBindingsUnchanged:true,dependenciesUnchanged:true,samePolicy:true,assertPolicyE5:true});
 const checked=validateSingleOwnerFreshAfterVerification(freshBytes,{historicalRecordBytes:historicalBytes,authorizationBytes:recoveryAuth,transitionBytes:active.bytes,source:SOURCE,manifestBytes,artifactBytes:recoveryArtifact,now:NOW});
 assert.equal(checked.verification.status,'PASS');
 const predecessor=makeE4VerifyAfterCompletion({historicalRecordBytes:historicalBytes,freshAfterBytes:freshBytes,authorizationBytes:recoveryAuth,transitionBytes:active.bytes,manifestBytes,artifactBytes:recoveryArtifact,source:SOURCE,now:NOW});
 assert.equal(predecessor.canAuthorizeE4Replay,false);
 assert.match(predecessor.completion.rehearsalPassedRef,/E4_VERIFY_AFTER/);
 const outOfWindow=JSON.parse(freshBytes.toString());outOfWindow.windowEnd='2026-12-30T00:30:00Z';
 assert.throws(()=>validateSingleOwnerFreshAfterVerification(bytes(outOfWindow),{historicalRecordBytes:historicalBytes,authorizationBytes:recoveryAuth,transitionBytes:active.bytes,source:SOURCE,manifestBytes,artifactBytes:recoveryArtifact,now:NOW}),/FRESH_AFTER_WINDOW_BINDING/);
});
