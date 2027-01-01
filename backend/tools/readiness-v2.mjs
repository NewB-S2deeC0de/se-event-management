// Versioned provenance/readiness validator. Version 1 remains in readiness.mjs
// and is intentionally not broadened or reinterpreted by this module.
import {createHash} from 'node:crypto';
import {readFile,realpath} from 'node:fs/promises';
import {resolve,dirname,sep} from 'node:path';
import {REQUIRED_EVIDENCE,REQUIRED_ROUTINES} from './readiness.mjs';
import {reviewedTestTarget,matchesReviewedTarget} from '../test/support/targets.mjs';

export const READINESS_V2_FORMAT='wms-readiness/v2';
const fail=code=>{throw Object.assign(new Error(`Readiness v2 blocked: ${code}`),{code})};
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const allowedProvenance=new Set(['EXACT_CURRENT_SOURCE','IMMUTABLE_INHERITED','LOCAL_DISPOSABLE_QUALIFICATION','HOSTED_OBSERVATION','HISTORY_ONLY_RECONCILIATION']);
const statuses=new Set(['PASS','PARTIAL','NOT_RUN','BLOCKED','OUT_OF_SCOPE']);

function validateBinding(item,{expectedCommit,target,base}){
  if(!item||!statuses.has(item.status)||typeof item.scope!=='string'||typeof item.provenance!=='string'||!allowedProvenance.has(item.provenance))fail('EVIDENCE_BINDING_INVALID');
  if(item.provenance==='EXACT_CURRENT_SOURCE'&&item.commit!==expectedCommit)fail('CURRENT_SOURCE_MISMATCH');
  if(item.provenance==='IMMUTABLE_INHERITED'){
    if(item.commit===expectedCommit||typeof item.originalCommit!=='string'||!/^[a-f0-9]{40}$/.test(item.originalCommit)||item.inheritanceRelation!=='EXPLICIT_REVIEWED_RELATION')fail('AUTOMATIC_INHERITANCE_REJECTED');
  }
  if(!matchesReviewedTarget(item,target))fail('EVIDENCE_TARGET_MISMATCH');
  if(item.status==='PASS'&&item.scope==='SUPABASE_TEST'&&(!item.reviewedBy||!Number.isFinite(Date.parse(item.reviewedAt))))fail('REVIEW_BINDING_REQUIRED');
  if(item.path!==undefined){
    if(typeof item.path!=='string'||!/^[a-f0-9]{64}$/.test(item.sha256??''))fail('ARTIFACT_REFERENCE_REQUIRED');
    const artifact=resolve(base,item.path);if(!artifact.startsWith(base+sep))fail('ARTIFACT_PATH_INVALID');
    return realpath(artifact).then(actual=>{if(!actual.startsWith(base+sep))fail('ARTIFACT_PATH_INVALID');return readFile(actual)}).then(bytes=>{if(sha(bytes)!==item.sha256)fail('ARTIFACT_DRIFT');});
  }
  if(item.status==='PASS'&&!item.evidenceReference)fail('PASS_EVIDENCE_REFERENCE_REQUIRED');
}

export async function inspectReadinessV2({file,expectedCommit,env=process.env}={}){
  if(!file)fail('EVIDENCE_REQUIRED');
  let base,evidence;try{base=await realpath(dirname(resolve(file)));evidence=JSON.parse(await readFile(file,'utf8'));}catch{fail('EVIDENCE_INVALID');}
  if(evidence.format!==READINESS_V2_FORMAT||evidence.version!==2||evidence.environment!=='isolated-test'||evidence.commit!==expectedCommit||!/^[a-f0-9]{40}$/.test(expectedCommit??''))fail('APPROVAL_OR_REVISION_MISMATCH');
  if(!evidence.sourceBinding||evidence.sourceBinding.currentCommit!==expectedCommit||evidence.sourceBinding.relation!=='EXACT_CURRENT_SOURCE')fail('SOURCE_BINDING_REQUIRED');
  if(!evidence.runtimeRole||evidence.runtimeRole!=='wms_app_runtime'||!Array.isArray(evidence.routines)||evidence.routines.length!==REQUIRED_ROUTINES.length||REQUIRED_ROUTINES.some(x=>!evidence.routines.includes(x)))fail('FROZEN_ROUTINE_INVENTORY_REQUIRED');
  if(!evidence.target||evidence.target.transport!=='direct'||evidence.target.tlsPolicy!=='verify-full')fail('TARGET_CONFIGURATION_REQUIRED');
  if(!env.WMS_TEST_RUNTIME_DB_URL||!env.WMS_TEST_PROJECT_REF||!env.WMS_TEST_SUPABASE_URL)fail('TARGET_CONFIGURATION_REQUIRED');
  const target=reviewedTestTarget({project:env.WMS_TEST_PROJECT_REF,databaseUrl:env.WMS_TEST_RUNTIME_DB_URL,authUrl:env.WMS_TEST_SUPABASE_URL});
  if(!matchesReviewedTarget(evidence.target,target))fail('EVIDENCE_TARGET_MISMATCH');
  if(!evidence.provenancePolicy||evidence.provenancePolicy.automaticInheritance===true||evidence.provenancePolicy.effectRelationRequired!==true||evidence.provenancePolicy.hostedCannotBeSatisfiedByLocal===false)fail('PROVENANCE_POLICY_REQUIRED');
  const checks=evidence.checks;
  if(!checks||REQUIRED_EVIDENCE.some(name=>!checks[name]))fail('ALL_READINESS_GROUPS_REQUIRED');
  await Promise.all(REQUIRED_EVIDENCE.map(name=>validateBinding(checks[name],{expectedCommit,target,base})));
  const criteria=evidence.criteria;
  if(!Array.isArray(criteria)||criteria.length===0)fail('CRITERION_PROVENANCE_REQUIRED');
  for(const criterion of criteria){
    if(!criterion.id||!statuses.has(criterion.status)||!criterion.provenance||!allowedProvenance.has(criterion.provenance))fail('CRITERION_PROVENANCE_INVALID');
    if(criterion.status==='PASS'&&!criterion.evidenceReference)fail('CRITERION_EVIDENCE_REQUIRED');
    if(criterion.requiredForRelease===true&&criterion.status!=='PASS')fail('RELEASE_CRITERION_INCOMPLETE');
    await validateBinding(criterion,{expectedCommit,target,base});
  }
  return {
    status:'READINESS_V2_INTEGRITY_PASS',
    version:2,
    currentSource:expectedCommit,
    evidenceGroups:REQUIRED_EVIDENCE.length,
    criteria:criteria.length,
    hostedEvidenceNotInferred:true,
    releaseApproval:evidence.releaseApproval??'NOT_GRANTED',
    targetAuthorization:evidence.targetAuthorization??'NOT_GRANTED',
  };
}

if(process.argv[1]&&resolve(process.argv[1])===new URL(import.meta.url).pathname){
  try{console.log(JSON.stringify(await inspectReadinessV2({file:process.argv[2],expectedCommit:process.argv[3]})));}
  catch(error){console.log(JSON.stringify({status:'BLOCKED',code:error.code??'READINESS_V2_INVALID'}));process.exitCode=2;}
}
