// Issue #3 single-owner governance transition.
//
// This module is deliberately offline. It validates externally supplied
// delegation records and single-owner authorizations; it never creates a
// delegation approval for either existing authority and never connects to a
// hosted target.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {lstat,writeFile,readFile} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {resolve,dirname,relative,join} from 'node:path';
import {homedir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {parseStrictJson,fixedKeys,canonical} from './strict-json.mjs';

export const PROJECT='mvvrejbrsiqihxkgwmtd';
export const ISSUE='3';
export const transitionFormat='wms-governance-transition/v1';
export const delegationFormat='wms-delegation-approval/v1';
export const standingDelegationFormat='wms-standing-delegation/v1';
export const singleOwnerAuthorizationFormat='wms-single-owner-authorization/v1';
export const historicalE4Status='COMMITTED_VERIFIED';

export const accountableOwner=Object.freeze({
 id:'NewB-S2deeC0de',
 displayName:'Nguyễn Thế Anh',
});

export const delegationAuthorities=Object.freeze([
 Object.freeze({authorityId:'DatBui1826',authorityRole:'Private Reviewer'}),
 Object.freeze({authorityId:'chaengnchang',authorityRole:'Foundation Owner'}),
]);

// These are the technical gates, not human approvals. They remain required
// after the governance change and are bound into every phase authorization.
export const phaseRequirements=Object.freeze({
 E4:Object.freeze(['E2','H02_RESTORE','EXCLUSIVE_WINDOW','LATER_GATES_READY']),
 E5:Object.freeze(['E4','EXPECTED_ACL_DEPENDENCY_DELTA']),
 E6:Object.freeze(['E2','E5','BOOTSTRAP','GRANTOR','AUTH_TRIGGER_ROLLBACK','CREDENTIAL_RECOVERY','COMPENSATION']),
 E7:Object.freeze(['E6','FIXTURES','PROVIDER_RESTORE','STORAGE_CLEANUP','SESSION_DRAIN','RECOVERY']),
});

const SHA40=/^[a-f0-9]{40}$/u;
const SHA64=/^[a-f0-9]{64}$/u;
const text=value=>typeof value==='string'&&value.trim().length>0&&!/[\x00-\x1f]/u.test(value);
const instant=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/u.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().replace('.000','')===value;
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const fail=(code)=>{throw Object.assign(Error(code),{code});};
const need=(condition,code)=>{if(!condition)fail(code);};
const json=(bytes,code)=>{
 need(Buffer.isBuffer(bytes),code);
 try{return parseStrictJson(bytes.toString('utf8'));}catch{fail(code);}
};
const noPlaceholder=value=>text(value)&&!/(?:PENDING|SYNTHETIC|FIXTURE|FAKE|TODO|EXAMPLE|GENERATED|NOT[_ -]?APPROVAL)/iu.test(value);
const utcSecond=()=>new Date().toISOString().replace(/\.\d{3}Z$/u,'Z');

export function transitionScope(){
 return {
  environment:'isolated-test',
  project:PROJECT,
  issue:ISSUE,
  work:'remaining-issue3-isolated-test-execution',
  productionAllowed:false,
  unrelatedProjectsAllowed:false,
 };
}

function transitionConditions(){
 return {
  historicalE4Status,
  originalE4CompletionReceipt:'UNRECOVERABLE',
  e4ReplayAllowed:false,
  databaseResetAllowed:false,
  protectedHistoricalEvidenceMutable:false,
  hostedOperationsDuringImplementation:false,
  productionScopeIncluded:false,
  unrelatedProjectScopeIncluded:false,
 };
}

function delegationRequirements(){
 return delegationAuthorities.map(({authorityId,authorityRole})=>({
  authorityId,
  authorityRole,
  decision:'DELEGATE_SINGLE_OWNER',
  independentlyVerifiableReferenceRequired:true,
 }));
}

export function makeProposedTransition({source,transitionId='issue3-single-owner-governance-v1'}={}){
 need(SHA40.test(source),'GOVERNANCE_SOURCE_REQUIRED');
 return {
  format:transitionFormat,
  version:1,
  transitionId,
  status:'PROPOSED',
  accountableOwner,
  reviewedGovernanceSourceRevision:source,
  scope:transitionScope(),
  delegationRequirements:delegationRequirements(),
  conditions:transitionConditions(),
  delegationApprovals:[],
  delegationRecords:[],
 };
}

function planProjection(record){
 return {
  format:record.format,
  version:record.version,
  transitionId:record.transitionId,
  accountableOwner:record.accountableOwner,
  reviewedGovernanceSourceRevision:record.reviewedGovernanceSourceRevision,
  scope:record.scope,
  delegationRequirements:record.delegationRequirements,
  conditions:record.conditions,
 };
}

export function transitionPlanDigest(record){
 return digest(Buffer.from(canonical(planProjection(record)),'utf8'));
}

function validateScope(scope){
 fixedKeys(scope,['environment','project','issue','work','productionAllowed','unrelatedProjectsAllowed']);
 need(canonical(scope)===canonical(transitionScope()),'GOVERNANCE_SCOPE_MISMATCH');
}

function validateCommonTransition(record,{source}={}){
 fixedKeys(record,['format','version','transitionId','status','accountableOwner','reviewedGovernanceSourceRevision','scope','delegationRequirements','conditions','delegationApprovals','delegationRecords',...(record.status==='ACTIVE'?['activation',...(record.standingDelegations?['standingDelegations']:[])]:[])]);
 need(record.format===transitionFormat&&record.version===1&&noPlaceholder(record.transitionId),'GOVERNANCE_TRANSITION_SHAPE');
 need(record.status==='PROPOSED'||record.status==='ACTIVE','GOVERNANCE_TRANSITION_STATUS');
 need(record.accountableOwner?.id===accountableOwner.id&&record.accountableOwner?.displayName===accountableOwner.displayName,'GOVERNANCE_OWNER_MISMATCH');
 fixedKeys(record.accountableOwner,['id','displayName']);
 need(SHA40.test(record.reviewedGovernanceSourceRevision)&&(!source||record.reviewedGovernanceSourceRevision===source),'GOVERNANCE_SOURCE_MISMATCH');
 validateScope(record.scope);
 fixedKeys(record.conditions,['historicalE4Status','originalE4CompletionReceipt','e4ReplayAllowed','databaseResetAllowed','protectedHistoricalEvidenceMutable','hostedOperationsDuringImplementation','productionScopeIncluded','unrelatedProjectScopeIncluded']);
 need(canonical(record.conditions)===canonical(transitionConditions()),'GOVERNANCE_CONDITION_MISMATCH');
 need(Array.isArray(record.delegationRequirements)&&record.delegationRequirements.length===2,'GOVERNANCE_DELEGATION_REQUIREMENTS');
 for(const [index,requirement] of record.delegationRequirements.entries()){
  fixedKeys(requirement,['authorityId','authorityRole','decision','independentlyVerifiableReferenceRequired']);
  const expected=delegationAuthorities[index];
  need(requirement.authorityId===expected.authorityId&&requirement.authorityRole===expected.authorityRole&&requirement.decision==='DELEGATE_SINGLE_OWNER'&&requirement.independentlyVerifiableReferenceRequired===true,'GOVERNANCE_DELEGATION_REQUIREMENT');
 }
 need(Array.isArray(record.delegationApprovals),'GOVERNANCE_DELEGATION_RECORDS');
 need(Array.isArray(record.delegationRecords),'GOVERNANCE_DELEGATION_BYTES');
 return record;
}

function validateReference(reference){
 fixedKeys(reference,['provider','type','url','externalId']);
 need(reference.provider==='github'&&['github-comment','github-review'].includes(reference.type)&&/^https:\/\/github\.com\//u.test(reference.url)&&noPlaceholder(reference.externalId),'DELEGATION_REFERENCE_INVALID');
}

const standingTarget=Object.freeze({
 environment:'isolated-test',project:PROJECT,database:'postgres',transport:'session-pooler',
 host:'aws-1-ap-northeast-2.pooler.supabase.com',port:5432,tlsPolicy:'verify-full',
});
const standingGovernance='END_TO_END_STANDING_DELEGATION / SINGLE_PRE_MERGE_REVIEW';
const standingNonDelegable=Object.freeze(['FINAL_ACCEPTANCE','MERGE']);
const standingExclusions=Object.freeze(['PRODUCTION','UNRELATED_ISSUES','E4_REPLAY','E6_REPLAY','BOOTSTRAP_ON_INSTALLED_C_STATE','RESET','DB_PUSH','MANUAL_HISTORY_DML','UNRESTRICTED_GRANTS','HISTORICAL_EVIDENCE_MODIFICATION']);

// Standing approvals are materialized from independently retrieved reviewer
// comments. They authorize the execution model and source succession rule;
// they do not replace phase evidence, technical gates, or final review.
export function validateStandingDelegation(bytes,{authorityId,currentSource,now=Date.now()}={}){
 const approval=json(Buffer.from(bytes),'STANDING_DELEGATION_JSON');
 fixedKeys(approval,['format','version','authorityId','authorityRole','decision','governance','operator','historicalSource','promotionSource','scope','target','sourceSuccession','startsAt','expiresAt','exclusive','nonDelegable','exclusions','reference','basisReference','statementSha256']);
 const expected=delegationAuthorities.find(item=>item.authorityId===authorityId)??delegationAuthorities.find(item=>item.authorityId===approval.authorityId);
 need(expected&&approval.authorityId===expected.authorityId&&approval.authorityRole===expected.authorityRole,'STANDING_AUTHORITY_INVALID');
 need(approval.format===standingDelegationFormat&&approval.version===1&&approval.decision==='APPROVED'&&approval.governance===standingGovernance,'STANDING_DELEGATION_SHAPE');
 need(approval.operator===accountableOwner.id,'STANDING_OPERATOR_MISMATCH');
 need(approval.historicalSource==='f9703b251b4a8db8ac46be99207cd1043061f56b'&&approval.promotionSource===currentSource,'STANDING_SOURCE_MISMATCH');
 validateScope(approval.scope);
 fixedKeys(approval.target,['environment','project','database','transport','host','port','tlsPolicy']);
 need(canonical(approval.target)===canonical(standingTarget),'STANDING_TARGET_MISMATCH');
 fixedKeys(approval.sourceSuccession,['allowed','parent','requirements']);
 need(approval.sourceSuccession.allowed===true&&SHA40.test(approval.sourceSuccession.parent)&&approval.sourceSuccession.parent!==approval.promotionSource&&Array.isArray(approval.sourceSuccession.requirements)&&canonical(approval.sourceSuccession.requirements)===canonical(['recorded-parent','full-diff','exact-source-artifact-hashes','automated-validation','exact-head-ci']),'STANDING_SUCCESSOR_RULE');
 need(instant(approval.startsAt)&&instant(approval.expiresAt)&&Date.parse(approval.expiresAt)>Date.parse(approval.startsAt),'STANDING_WINDOW_SHAPE');
 need(Number.isFinite(now)&&Date.parse(approval.startsAt)<=now&&Date.parse(approval.expiresAt)>now,'STANDING_WINDOW_INACTIVE');
 need(approval.exclusive===true&&Array.isArray(approval.nonDelegable)&&canonical(approval.nonDelegable)===canonical(standingNonDelegable),'STANDING_NONDELEGABLE_GATES');
 need(Array.isArray(approval.exclusions)&&canonical(approval.exclusions)===canonical(standingExclusions),'STANDING_EXCLUSIONS');
 validateReference(approval.reference);validateReference(approval.basisReference);
 need(approval.reference.externalId!==approval.basisReference.externalId,'STANDING_REFERENCES_NOT_DISTINCT');
 need(SHA64.test(approval.statementSha256),'STANDING_STATEMENT_DIGEST');
 return {...approval,approvalSha256:digest(bytes)};
}

// Standing delegation authorizes the execution model, but it does not make a
// source revision trustworthy by declaration.  Each successor is checked from
// the repository's actual Git objects and an external, operation-bound record.
// The record is intentionally separate from historical delegation bytes.
export function validateSuccessorLineage({repositoryRoot,currentSource,parentSource,delegatedBaseline,recordedDiffSha256,approvedPaths,artifactHashes={},ciEvidence}={}){
 need(typeof repositoryRoot==='string'&&repositoryRoot.length>0,'SUCCESSOR_REPOSITORY_REQUIRED');
 for(const value of [currentSource,parentSource,delegatedBaseline])need(SHA40.test(value),'SUCCESSOR_COMMIT_REQUIRED');
 const git=(...args)=>{try{return execFileSync('git',args,{cwd:repositoryRoot,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();}catch(error){if(error?.status===0&&typeof error.stdout==='string')return error.stdout.trim();fail('SUCCESSOR_GIT_OBJECT_MISSING');}};
 need(git('rev-parse',currentSource)===currentSource,'SUCCESSOR_SOURCE_MISSING');
 need(git('rev-parse',`${currentSource}^1`)===parentSource,'SUCCESSOR_PARENT_MISMATCH');
 try{execFileSync('git',['merge-base','--is-ancestor',delegatedBaseline,currentSource],{cwd:repositoryRoot,stdio:'ignore'});}catch(error){if(error?.status!==0)fail('SUCCESSOR_BASELINE_NOT_ANCESTOR');}
 let diff;try{diff=execFileSync('git',['diff','--binary','--no-ext-diff',`${parentSource}`,currentSource],{cwd:repositoryRoot});}catch(error){if(error?.status===0&&error.stdout!==undefined)diff=Buffer.isBuffer(error.stdout)?error.stdout:Buffer.from(error.stdout);else fail('SUCCESSOR_GIT_OBJECT_MISSING');}
 need(SHA64.test(recordedDiffSha256)&&digest(diff)===recordedDiffSha256,'SUCCESSOR_DIFF_MISMATCH');
 const changed=git('diff','--name-only','--diff-filter=ACMRT',`${parentSource}`,currentSource).split('\n').filter(Boolean);
 need(Array.isArray(approvedPaths)&&approvedPaths.length>0&&canonical([...approvedPaths].sort())===canonical([...changed].sort()),'SUCCESSOR_SCOPE_MISMATCH');
 for(const [path,expected] of Object.entries(artifactHashes)){need(typeof path==='string'&&path&&!path.startsWith('/')&&SHA64.test(expected),'SUCCESSOR_ARTIFACT_BINDING');const bytes=readFileSync(resolve(repositoryRoot,path));need(digest(bytes)===expected,'SUCCESSOR_ARTIFACT_HASH_MISMATCH');}
 need(ciEvidence&&ciEvidence.source===currentSource&&ciEvidence.status==='PASS'&&Array.isArray(ciEvidence.workflows)&&ciEvidence.workflows.length>0&&ciEvidence.workflows.every(item=>item?.status==='PASS'&&item?.head===currentSource),'SUCCESSOR_CI_BINDING');
 return {status:'SUCCESSOR_LINEAGE_VERIFIED',currentSource,parentSource,delegatedBaseline,recordedDiffSha256,changedPaths:changed,artifactHashes:{...artifactHashes},ciEvidence};
}

export function validateDelegationApproval(bytes,{authorityId,source,transitionPlanSha256,now=Date.now()}={}){
 const approval=json(Buffer.from(bytes),'DELEGATION_JSON');
 fixedKeys(approval,['format','version','authorityId','authorityRole','decision','source','scope','transitionPlanSha256','reference','statementSha256','issuedAt','expiresAt']);
 const expected=delegationAuthorities.find(item=>item.authorityId===authorityId)??delegationAuthorities.find(item=>item.authorityId===approval.authorityId);
 need(expected&&approval.authorityId===expected.authorityId&&approval.authorityRole===expected.authorityRole,'DELEGATION_AUTHORITY_INVALID');
 need(approval.format===delegationFormat&&approval.version===1&&approval.decision==='DELEGATE_SINGLE_OWNER','DELEGATION_SHAPE');
 need(SHA40.test(approval.source)&&(!source||approval.source===source),'DELEGATION_SOURCE_MISMATCH');
 validateScope(approval.scope);
 need(SHA64.test(approval.transitionPlanSha256)&&(!transitionPlanSha256||approval.transitionPlanSha256===transitionPlanSha256),'DELEGATION_PLAN_MISMATCH');
 validateReference(approval.reference);
 need(SHA64.test(approval.statementSha256),'DELEGATION_STATEMENT_DIGEST');
 need(instant(approval.issuedAt)&&instant(approval.expiresAt)&&Date.parse(approval.expiresAt)>Date.parse(approval.issuedAt),'DELEGATION_TIME');
 need(Number.isFinite(now)&&Date.parse(approval.issuedAt)<=now&&Date.parse(approval.expiresAt)>now,'DELEGATION_EXPIRED');
 return {...approval,approvalSha256:digest(bytes)};
}

function delegationSummary(approval){
 return {
  authorityId:approval.authorityId,
  authorityRole:approval.authorityRole,
  approvalReference:approval.reference.externalId,
  approvalSha256:approval.approvalSha256,
  reference:approval.reference,
  source:approval.source,
  transitionPlanSha256:approval.transitionPlanSha256,
  issuedAt:approval.issuedAt,
  expiresAt:approval.expiresAt,
 };
}

function decodeExactBase64(value){
 need(text(value)&&Buffer.from(value,'base64').toString('base64')===value,'GOVERNANCE_DELEGATION_ENCODING');
 return Buffer.from(value,'base64');
}

function delegationRecordBinding(approval,bytes){
 return {
  authorityId:approval.authorityId,
  authorityRole:approval.authorityRole,
  recordSha256:digest(bytes),
  recordBytesBase64:Buffer.from(bytes).toString('base64'),
 };
}

function validateActiveDelegations(record,{now=Date.now(),delegationRecordBytes=null}={}){
 need(record.delegationApprovals.length===2,'GOVERNANCE_DELEGATIONS_INCOMPLETE');
 need(record.delegationRecords.length===2,'GOVERNANCE_DELEGATION_BYTES');
 if(delegationRecordBytes)need(Array.isArray(delegationRecordBytes)&&delegationRecordBytes.length===2,'GOVERNANCE_DELEGATION_BYTES');
 const seen=new Set(),references=new Set();
 if(record.standingDelegations){
  need(Array.isArray(record.standingDelegations)&&record.standingDelegations.length===2,'GOVERNANCE_STANDING_DELEGATIONS_INCOMPLETE');
  for(const [index,standing] of record.standingDelegations.entries()){
   fixedKeys(standing,['authorityId','authorityRole','approvalReference','basisReference','approvalSha256','statementSha256','source','transitionPlanSha256','issuedAt','expiresAt']);
   const expected=delegationAuthorities[index];
   need(standing.authorityId===expected.authorityId&&standing.authorityRole===expected.authorityRole&&!seen.has(standing.authorityId),'GOVERNANCE_STANDING_IDENTITY');
   seen.add(standing.authorityId);
   need(SHA64.test(standing.approvalSha256)&&SHA64.test(standing.statementSha256),'GOVERNANCE_STANDING_HASH');
   need(!references.has(standing.approvalReference)&&standing.approvalReference!==standing.basisReference,'GOVERNANCE_STANDING_REFERENCES_NOT_DISTINCT');
   references.add(standing.approvalReference);
   need(standing.source===record.reviewedGovernanceSourceRevision&&standing.transitionPlanSha256===transitionPlanDigest(record),'GOVERNANCE_STANDING_SOURCE_BINDING');
   const binding=record.delegationRecords[index];
   fixedKeys(binding,['authorityId','authorityRole','recordSha256','recordBytesBase64']);
   need(binding.authorityId===standing.authorityId&&binding.authorityRole===standing.authorityRole&&SHA64.test(binding.recordSha256),'GOVERNANCE_STANDING_BYTES');
   const raw=decodeExactBase64(binding.recordBytesBase64);
   need(digest(raw)===binding.recordSha256,'GOVERNANCE_STANDING_DIGEST');
   if(delegationRecordBytes)need(Buffer.isBuffer(delegationRecordBytes[index])&&Buffer.compare(raw,delegationRecordBytes[index])===0,'GOVERNANCE_STANDING_BYTES_MISMATCH');
   const original=validateStandingDelegation(raw,{authorityId:standing.authorityId,currentSource:record.reviewedGovernanceSourceRevision,now});
   need(original.approvalSha256===standing.approvalSha256&&original.reference.externalId===standing.approvalReference&&original.basisReference.externalId===standing.basisReference,'GOVERNANCE_STANDING_BINDING');
  }
  need(seen.size===2,'GOVERNANCE_STANDING_DELEGATIONS_INCOMPLETE');
 }
 else {
 for(const [index,approval] of record.delegationApprovals.entries()){
  fixedKeys(approval,['authorityId','authorityRole','approvalReference','approvalSha256','reference','source','transitionPlanSha256','issuedAt','expiresAt']);
  const expected=delegationAuthorities[index];
  need(approval.authorityId===expected.authorityId&&approval.authorityRole===expected.authorityRole&&!seen.has(approval.authorityId),'GOVERNANCE_DELEGATION_IDENTITY');
  seen.add(approval.authorityId);
  need(SHA64.test(approval.approvalSha256)&&noPlaceholder(approval.approvalReference),'GOVERNANCE_DELEGATION_HASH');
  validateReference(approval.reference);
  need(!references.has(approval.approvalReference),'GOVERNANCE_DELEGATION_REFERENCES_NOT_DISTINCT');
  references.add(approval.approvalReference);
  need(approval.approvalReference===approval.reference.externalId&&approval.source===record.reviewedGovernanceSourceRevision&&approval.transitionPlanSha256===transitionPlanDigest(record),'GOVERNANCE_DELEGATION_BINDING');
  const binding=record.delegationRecords[index];
  fixedKeys(binding,['authorityId','authorityRole','recordSha256','recordBytesBase64']);
  need(binding.authorityId===approval.authorityId&&binding.authorityRole===approval.authorityRole&&SHA64.test(binding.recordSha256),'GOVERNANCE_DELEGATION_BYTES');
  const raw=decodeExactBase64(binding.recordBytesBase64);
  need(digest(raw)===binding.recordSha256,'GOVERNANCE_DELEGATION_DIGEST');
  if(delegationRecordBytes){
   need(Buffer.isBuffer(delegationRecordBytes[index])&&Buffer.compare(raw,delegationRecordBytes[index])===0,'GOVERNANCE_DELEGATION_BYTES_MISMATCH');
  }
  const original=validateDelegationApproval(raw,{authorityId:approval.authorityId,source:record.reviewedGovernanceSourceRevision,transitionPlanSha256:transitionPlanDigest(record),now});
  need(canonical(delegationSummary(original))===canonical(approval),'GOVERNANCE_DELEGATION_BINDING');
 }
 need(seen.size===2,'GOVERNANCE_DELEGATIONS_INCOMPLETE');
 }
 fixedKeys(record.activation,['activatedAt','activatedBy','delegationCount',...(record.activation.governance?['governance']:[])]);
 if(record.standingDelegations)need(record.activation.governance===standingGovernance,'GOVERNANCE_STANDING_MODEL');
 need(instant(record.activation.activatedAt)&&noPlaceholder(record.activation.activatedBy)&&record.activation.delegationCount===2&&Date.parse(record.activation.activatedAt)<=now,'GOVERNANCE_ACTIVATION_INVALID');
}

export function validateGovernanceTransition(bytes,{source,now=Date.now(),allowProposed=true,delegationRecordBytes=null}={}){
 const record=json(Buffer.from(bytes),'GOVERNANCE_TRANSITION_JSON');
 validateCommonTransition(record,{source});
 if(record.status==='PROPOSED'){
  need(record.delegationApprovals.length===0,'PROPOSED_TRANSITION_HAS_APPROVALS');
  need(record.delegationRecords.length===0,'PROPOSED_TRANSITION_HAS_DELEGATION_BYTES');
  need(allowProposed===true,'GOVERNANCE_TRANSITION_INACTIVE');
  return {status:'INACTIVE_PENDING_DELEGATION',active:false,record,transitionSha256:digest(bytes),transitionPlanSha256:transitionPlanDigest(record)};
 }
 validateActiveDelegations(record,{now,delegationRecordBytes});
 return {status:'ACTIVE',active:true,record,transitionSha256:digest(bytes),transitionPlanSha256:transitionPlanDigest(record)};
}

export function assertActiveGovernanceTransition(bytes,options={}){
 const result=validateGovernanceTransition(bytes,{...options,allowProposed:false});
 need(result.active,'GOVERNANCE_TRANSITION_INACTIVE');
 return result;
}

// Activation combines two externally supplied records. It does not create or
// sign either delegation and does not write the resulting transition.
export function activateGovernanceTransition(proposedBytes,privateReviewerBytes,foundationOwnerBytes,{source,now=Date.now(),activatedBy=accountableOwner.id}={}){
 const proposed=json(Buffer.from(proposedBytes),'GOVERNANCE_TRANSITION_JSON');
 validateGovernanceTransition(Buffer.from(proposedBytes),{source,now,allowProposed:true});
 need(proposed.status==='PROPOSED','GOVERNANCE_ALREADY_ACTIVATED');
 const planSha256=transitionPlanDigest(proposed);
 const privateReviewer=validateDelegationApproval(Buffer.from(privateReviewerBytes),{authorityId:'DatBui1826',source:proposed.reviewedGovernanceSourceRevision,transitionPlanSha256:planSha256,now});
 const foundationOwner=validateDelegationApproval(Buffer.from(foundationOwnerBytes),{authorityId:'chaengnchang',source:proposed.reviewedGovernanceSourceRevision,transitionPlanSha256:planSha256,now});
 const record={...proposed,status:'ACTIVE',delegationApprovals:[delegationSummary(privateReviewer),delegationSummary(foundationOwner)],delegationRecords:[delegationRecordBinding(privateReviewer,Buffer.from(privateReviewerBytes)),delegationRecordBinding(foundationOwner,Buffer.from(foundationOwnerBytes))],activation:{activatedAt:utcSecond(),activatedBy,delegationCount:2}};
 const bytes=Buffer.from(JSON.stringify(record,null,2)+'\n','utf8');
 validateGovernanceTransition(bytes,{source:proposed.reviewedGovernanceSourceRevision,now,allowProposed:false,delegationRecordBytes:[Buffer.from(privateReviewerBytes),Buffer.from(foundationOwnerBytes)]});
 return {record,bytes,transitionSha256:digest(bytes),transitionPlanSha256:planSha256};
}

export function activateStandingGovernanceTransition(proposedBytes,privateStandingBytes,foundationStandingBytes,{source,now=Date.now(),activatedBy=accountableOwner.id,successorLineage}={}){
 const proposed=json(Buffer.from(proposedBytes),'GOVERNANCE_TRANSITION_JSON');
 validateGovernanceTransition(Buffer.from(proposedBytes),{source,now,allowProposed:true});
 need(proposed.status==='PROPOSED','GOVERNANCE_ALREADY_ACTIVATED');
 if(successorLineage)validateSuccessorLineage(successorLineage);
 const planSha256=transitionPlanDigest(proposed);
 const standingBytes=[Buffer.from(privateStandingBytes),Buffer.from(foundationStandingBytes)];
 const standing=standingBytes.map((bytes,index)=>validateStandingDelegation(bytes,{authorityId:delegationAuthorities[index].authorityId,currentSource:proposed.reviewedGovernanceSourceRevision,now}));
 const summaries=standing.map(item=>({authorityId:item.authorityId,authorityRole:item.authorityRole,approvalReference:item.reference.externalId,basisReference:item.basisReference.externalId,approvalSha256:item.approvalSha256,statementSha256:item.statementSha256,source:item.promotionSource,transitionPlanSha256:planSha256,issuedAt:item.startsAt,expiresAt:item.expiresAt}));
 const record={...proposed,status:'ACTIVE',delegationApprovals:summaries,delegationRecords:standing.map((item,index)=>({authorityId:item.authorityId,authorityRole:item.authorityRole,recordSha256:digest(standingBytes[index]),recordBytesBase64:standingBytes[index].toString('base64')})),standingDelegations:summaries,activation:{activatedAt:utcSecond(),activatedBy,delegationCount:2,governance:standingGovernance}};
 const bytes=Buffer.from(JSON.stringify(record,null,2)+'\n','utf8');
 validateGovernanceTransition(bytes,{source:proposed.reviewedGovernanceSourceRevision,now,allowProposed:false,delegationRecordBytes:standingBytes});
 return {record,bytes,transitionSha256:digest(bytes),transitionPlanSha256:planSha256};
}

const operationForStage=stage=>({E4:'E4_VERIFY_AFTER',E5:'E5_OBSERVE',E6:'E6_INSTALL',E7:'E7_OBSERVE'}[stage]??null);
const authorizationShape={
 RECOVERY:{stage:'E4',operations:['E4_VERIFY_AFTER']},
 CONTINUATION:{stage:'E5',operations:['E5_OBSERVE','E6_INSTALL','E7_OBSERVE','FINAL_VERIFY']},
};

export function authorizationReference(record){
 return record.authorizationReference??record.approvalReference;
}

export function validateSingleOwnerAuthorization(bytes,{stage,source,manifestBytes,artifactBytes,transitionBytes,now=Date.now()}={}){
 const auth=json(Buffer.from(bytes),'SINGLE_OWNER_AUTHORIZATION_JSON');
 fixedKeys(auth,['format','version','authorizationType','stage','environment','project','issue','scope','source','manifestSha256','artifactSha256','actor','operator','accountableOwner','transitionSha256','authorizationReference','startsAt','expiresAt','allowedOperations','requirements']);
 need(auth.format===singleOwnerAuthorizationFormat&&auth.version===1,'SINGLE_OWNER_AUTHORIZATION_SHAPE');
 need(['RECOVERY','CONTINUATION','PHASE','EXCLUSIVE_WINDOW','RUNTIME_ACCEPTANCE','FINAL_ACCEPTANCE'].includes(auth.authorizationType),'SINGLE_OWNER_AUTHORIZATION_TYPE');
 need(!stage||auth.stage===stage,'SINGLE_OWNER_STAGE_MISMATCH');
 need(auth.environment==='isolated-test'&&auth.project===PROJECT&&auth.issue===ISSUE,'SINGLE_OWNER_SCOPE_IDENTITY');
 validateScope(auth.scope);
 need(SHA40.test(auth.source)&&(!source||auth.source===source),'SINGLE_OWNER_SOURCE_MISMATCH');
 need(SHA64.test(auth.manifestSha256)&&Buffer.isBuffer(manifestBytes)&&auth.manifestSha256===digest(manifestBytes),'SINGLE_OWNER_MANIFEST_MISMATCH');
 need(SHA64.test(auth.artifactSha256)&&Buffer.isBuffer(artifactBytes)&&auth.artifactSha256===digest(artifactBytes),'SINGLE_OWNER_ARTIFACT_MISMATCH');
 need(auth.actor==='postgres'&&auth.operator===accountableOwner.id,'SINGLE_OWNER_IDENTITY');
 fixedKeys(auth.accountableOwner,['id','displayName']);
 need(auth.accountableOwner.id===accountableOwner.id&&auth.accountableOwner.displayName===accountableOwner.displayName,'SINGLE_OWNER_MISMATCH');
 need(Buffer.isBuffer(transitionBytes),'GOVERNANCE_TRANSITION_REQUIRED');
 const transition=assertActiveGovernanceTransition(transitionBytes,{source:auth.source,now});
 need(auth.transitionSha256===transition.transitionSha256,'SINGLE_OWNER_TRANSITION_MISMATCH');
 need(noPlaceholder(auth.authorizationReference),'SINGLE_OWNER_REFERENCE');
 need(instant(auth.startsAt)&&instant(auth.expiresAt)&&Date.parse(auth.startsAt)<=now&&Date.parse(auth.expiresAt)>now&&Date.parse(auth.expiresAt)>Date.parse(auth.startsAt),'SINGLE_OWNER_WINDOW');
 need(Array.isArray(auth.allowedOperations)&&auth.allowedOperations.length>0&&auth.allowedOperations.every(noPlaceholder),'SINGLE_OWNER_OPERATIONS');
 const operation=operationForStage(auth.stage);
 if(operation)need(auth.allowedOperations.includes(operation),'SINGLE_OWNER_OPERATION_NOT_ALLOWED');
 if(auth.authorizationType==='RECOVERY'||auth.authorizationType==='CONTINUATION'){
  const shape=authorizationShape[auth.authorizationType];
  need(auth.stage===shape.stage&&canonical(auth.allowedOperations)===canonical(shape.operations),'SINGLE_OWNER_AUTHORIZATION_OPERATIONS');
 }
 if(['E4','E5','E6','E7'].includes(auth.stage)){
  fixedKeys(auth.requirements,phaseRequirements[auth.stage]);
  for(const value of Object.values(auth.requirements))need(noPlaceholder(value),'SINGLE_OWNER_REQUIREMENTS');
 }
 else{
  need(auth.requirements&&typeof auth.requirements==='object'&&!Array.isArray(auth.requirements)&&Object.keys(auth.requirements).length>0,'SINGLE_OWNER_REQUIREMENTS');
  for(const value of Object.values(auth.requirements))need(noPlaceholder(value),'SINGLE_OWNER_REQUIREMENTS');
 }
 return {status:'SINGLE_OWNER_AUTHORIZED',authorization:auth,authorizationSha256:digest(bytes),transition};
}

export async function writeProtectedGovernanceRecord(path,bytes,{root=join(homedir(),'.config/wms-test')}={}){
 const absolute=resolve(path),boundary=resolve(root),rel=relative(boundary,absolute);
 need(rel&&!rel.startsWith('..')&&!rel.startsWith('/'),'GOVERNANCE_OUTPUT_OUTSIDE_PROTECTED_ROOT');
 for(let item=dirname(absolute);;item=dirname(item)){
  const meta=await lstat(item);
  need(!meta.isSymbolicLink()&&meta.uid===process.getuid()&&(meta.mode&0o077)===0&&meta.isDirectory(),'GOVERNANCE_OUTPUT_UNPROTECTED');
  if(item===boundary)break;
 }
 await writeFile(absolute,bytes,{mode:0o600,flag:'wx'});
 return absolute;
}

export async function readProtectedGovernanceRecord(path,{root=join(homedir(),'.config/wms-test')}={}){
 const absolute=resolve(path),boundary=resolve(root),rel=relative(boundary,absolute);
 need(rel&&!rel.startsWith('..')&&!rel.startsWith('/'),'GOVERNANCE_INPUT_OUTSIDE_PROTECTED_ROOT');
 for(let item=absolute;;item=dirname(item)){
  const meta=await lstat(item);
  need(!meta.isSymbolicLink()&&meta.uid===process.getuid()&&(meta.mode&0o077)===0&&(item===absolute?meta.isFile():meta.isDirectory()),'GOVERNANCE_INPUT_UNPROTECTED');
  if(item===boundary)break;
 }
 return readFile(absolute);
}

export function schemaSummary(){
 return {
  transition:transitionFormat,
  delegation:delegationFormat,
  standingDelegation:standingDelegationFormat,
  authorization:singleOwnerAuthorizationFormat,
  owner:accountableOwner,
  scope:transitionScope(),
  requiredDelegators:delegationAuthorities,
  activation:'INACTIVE until both independently verifiable delegation records validate',
 };
}

async function cli(args){
 try{
  if(args.length===2&&args[0]==='--plan'){
   const record=makeProposedTransition({source:args[1]});
   console.log(JSON.stringify({status:'PROPOSED_NOT_ACTIVE',transitionPlanSha256:transitionPlanDigest(record),record},null,2));
   return 0;
  }
  if(args.length===3&&args[0]==='--propose'){
   const record=makeProposedTransition({source:args[1]});
   const output=await writeProtectedGovernanceRecord(args[2],Buffer.from(JSON.stringify(record,null,2)+'\n','utf8'));
   console.log(JSON.stringify({status:'PROPOSED_NOT_ACTIVE',path:output,transitionPlanSha256:transitionPlanDigest(record)},null,2));
   return 0;
  }
  if(args.length===5&&args[0]==='--activate'){
   const [,proposedPath,privatePath,foundationPath,activePath]=args;
   const root=join(homedir(),'.config/wms-test');
   const [proposed,privateApproval,foundationApproval]=await Promise.all([proposedPath,privatePath,foundationPath].map(path=>readProtectedGovernanceRecord(path,{root})));
   const activated=activateGovernanceTransition(proposed,privateApproval,foundationApproval,{});
   const output=await writeProtectedGovernanceRecord(activePath,activated.bytes,{root});
   console.log(JSON.stringify({status:'ACTIVE',path:output,transitionSha256:activated.transitionSha256},null,2));
   return 0;
  }
  if((args.length===5||args.length===6)&&args[0]==='--activate-standing'){
   const [,proposedPath,privatePath,foundationPath,maybeLineageOrActive,maybeActivePath]=args;const lineagePath=maybeActivePath?maybeLineageOrActive:null;const activePath=maybeActivePath??maybeLineageOrActive;
   const root=join(homedir(),'.config/wms-test');
   const records=await Promise.all([proposedPath,privatePath,foundationPath].map(path=>readProtectedGovernanceRecord(path,{root})));const lineage=lineagePath?JSON.parse((await readProtectedGovernanceRecord(lineagePath,{root})).toString('utf8')):undefined;
   const activated=activateStandingGovernanceTransition(records[0],records[1],records[2],{successorLineage:lineage});
   const output=await writeProtectedGovernanceRecord(activePath,activated.bytes,{root});
   console.log(JSON.stringify({status:'ACTIVE',path:output,transitionSha256:activated.transitionSha256,transitionPlanSha256:activated.transitionPlanSha256},null,2));
   return 0;
  }
  console.log(JSON.stringify({status:'PREPARED_NOT_AUTHORIZED',schema:schemaSummary(),usage:{plan:'node backend/tools/governance-transition.mjs --plan <FINAL_CLEAN_SOURCE_SHA>',propose:'node backend/tools/governance-transition.mjs --propose <FINAL_CLEAN_SOURCE_SHA> <PROTECTED_PROPOSED_OUTPUT>',activate:'node backend/tools/governance-transition.mjs --activate <PROPOSED> <PRIVATE_DELEGATION> <FOUNDATION_DELEGATION> <ACTIVE_OUTPUT>',activateStanding:'node backend/tools/governance-transition.mjs --activate-standing <PROPOSED> <PRIVATE_STANDING_DELEGATION> <FOUNDATION_STANDING_DELEGATION> [SUCCESSOR_LINEAGE_JSON] <ACTIVE_OUTPUT>'}},null,2));
  return 0;
 }catch(error){
  console.log(JSON.stringify({status:'BLOCKED_GOVERNANCE_TRANSITION',code:error.code??'GOVERNANCE_TRANSITION_BLOCKED'}));
  return 2;
 }
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))process.exitCode=await cli(process.argv.slice(2));
