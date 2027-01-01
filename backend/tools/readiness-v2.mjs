// Versioned provenance/readiness validator. Version 1 remains in readiness.mjs
// and is intentionally not broadened or reinterpreted by this module.
import {createHash} from 'node:crypto';
import {readFile,realpath} from 'node:fs/promises';
import {resolve,dirname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {REQUIRED_EVIDENCE,REQUIRED_ROUTINES} from './readiness.mjs';
import {reviewedTestTarget,matchesReviewedTarget} from '../test/support/targets.mjs';

export const READINESS_V2_FORMAT='wms-readiness/v2';
const fail=code=>{throw Object.assign(new Error(`Readiness v2 blocked: ${code}`),{code})};
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const hex=/^[a-f0-9]{64}$/u;
const commit=/^[a-f0-9]{40}$/u;
const allowedProvenance=new Set(['EXACT_CURRENT_SOURCE','IMMUTABLE_INHERITED','LOCAL_DISPOSABLE_QUALIFICATION','HOSTED_OBSERVATION','HISTORY_ONLY_RECONCILIATION']);
const allowedScopes=new Set(['LOCAL_ONLY','HOSTED_TEST','HISTORY_ONLY']);
const statuses=new Set(['PASS','PARTIAL','NOT_RUN','BLOCKED','OUT_OF_SCOPE']);
const relationships=new Set(['DIRECT_OBSERVER','INDEPENDENT_REVIEWER','OPERATOR_ATTESTED','LOCAL_QUALIFICATION']);

function validateProvenance(item){
 if(!allowedScopes.has(item.scope)||!allowedProvenance.has(item.provenance))fail('EVIDENCE_BINDING_INVALID');
 if(!item.reviewer||typeof item.reviewer.id!=='string'||!item.reviewer.id||typeof item.reviewer.role!=='string'||!relationships.has(item.reviewer.relationship)||!Number.isFinite(Date.parse(item.reviewer.reviewedAt)))fail('REVIEW_BINDING_REQUIRED');
 if(item.provenance==='EXACT_CURRENT_SOURCE'&&item.commit===undefined)fail('CURRENT_SOURCE_MISSING');
 if(item.provenance==='EXACT_CURRENT_SOURCE'&&item.scope==='HISTORY_ONLY')fail('CURRENT_SOURCE_SCOPE_MISMATCH');
 if(item.provenance==='LOCAL_DISPOSABLE_QUALIFICATION'&&item.scope!=='LOCAL_ONLY')fail('LOCAL_SCOPE_MISMATCH');
 if(item.provenance==='HOSTED_OBSERVATION'&&item.scope!=='HOSTED_TEST')fail('HOSTED_SCOPE_MISMATCH');
 if(item.provenance==='HISTORY_ONLY_RECONCILIATION'&&item.scope!=='HISTORY_ONLY')fail('HISTORY_SCOPE_MISMATCH');
 if(item.provenance==='IMMUTABLE_INHERITED'){
  if(item.scope!=='HISTORY_ONLY'||item.commit===item.originalCommit||!commit.test(item.originalCommit??'')||item.inheritanceRelation!=='EXPLICIT_REVIEWED_RELATION'||typeof item.effectRelation!=='string'||!item.effectRelation)fail('AUTOMATIC_INHERITANCE_REJECTED');
 }
}

async function validateBinding(item,{expectedCommit,target,base}){
 if(!item||!statuses.has(item.status)||!item.path||!hex.test(item.sha256??'')||item.evidenceReference!==item.path)fail('ARTIFACT_REFERENCE_REQUIRED');
 validateProvenance(item);
 if(item.commit!==undefined&&!commit.test(item.commit))fail('COMMIT_BINDING_INVALID');
 if(item.provenance==='EXACT_CURRENT_SOURCE'&&item.commit!==expectedCommit)fail('CURRENT_SOURCE_MISMATCH');
 if(!matchesReviewedTarget(item,target))fail('EVIDENCE_TARGET_MISMATCH');
 const artifact=resolve(base,item.path);if(!artifact.startsWith(base+sep))fail('ARTIFACT_PATH_INVALID');
 const actual=await realpath(artifact).catch(()=>fail('ARTIFACT_MISSING'));if(!actual.startsWith(base+sep))fail('ARTIFACT_PATH_INVALID');
 const bytes=await readFile(actual);if(sha(bytes)!==item.sha256)fail('ARTIFACT_DRIFT');
}

function requiredCriteria(criteria){
 if(!Array.isArray(criteria)||criteria.length!==REQUIRED_EVIDENCE.length)fail('FIXED_CRITERIA_REQUIRED');
 const byId=new Map(criteria.map(x=>[x.id,x]));
 if(byId.size!==REQUIRED_EVIDENCE.length||REQUIRED_EVIDENCE.some(id=>!byId.has(id)))fail('FIXED_CRITERIA_REQUIRED');
 return REQUIRED_EVIDENCE.map(id=>byId.get(id));
}

export async function inspectReadinessV2({file,expectedCommit,env=process.env}={}){
 if(!file||!commit.test(expectedCommit??''))fail('EVIDENCE_REQUIRED');
 let base,evidence;try{base=await realpath(dirname(resolve(file)));evidence=JSON.parse(await readFile(file,'utf8'));}catch{fail('EVIDENCE_INVALID');}
 if(evidence.format!==READINESS_V2_FORMAT||evidence.version!==2||evidence.environment!=='isolated-test'||evidence.commit!==expectedCommit)fail('APPROVAL_OR_REVISION_MISMATCH');
 if(!evidence.sourceBinding||evidence.sourceBinding.currentCommit!==expectedCommit||evidence.sourceBinding.relation!=='EXACT_CURRENT_SOURCE'||!hex.test(evidence.sourceBinding.candidatePackageSha256??'')||!evidence.sourceBinding.phaseSourceHashes||['010','020','030','040'].some(x=>!hex.test(evidence.sourceBinding.phaseSourceHashes[x]??'')))fail('SOURCE_BINDING_REQUIRED');
 if(!evidence.runtimeRole||evidence.runtimeRole!=='wms_app_runtime'||!Array.isArray(evidence.routines)||evidence.routines.length!==REQUIRED_ROUTINES.length||REQUIRED_ROUTINES.some(x=>!evidence.routines.includes(x)))fail('FROZEN_ROUTINE_INVENTORY_REQUIRED');
 if(!evidence.target||evidence.target.transport!=='direct'||evidence.target.tlsPolicy!=='verify-full')fail('TARGET_CONFIGURATION_REQUIRED');
 if(!env.WMS_TEST_RUNTIME_DB_URL||!env.WMS_TEST_PROJECT_REF||!env.WMS_TEST_SUPABASE_URL)fail('TARGET_CONFIGURATION_REQUIRED');
 const target=reviewedTestTarget({project:env.WMS_TEST_PROJECT_REF,databaseUrl:env.WMS_TEST_RUNTIME_DB_URL,authUrl:env.WMS_TEST_SUPABASE_URL});
 if(!matchesReviewedTarget(evidence.target,target))fail('EVIDENCE_TARGET_MISMATCH');
 if(!evidence.provenancePolicy||evidence.provenancePolicy.automaticInheritance===true||evidence.provenancePolicy.effectRelationRequired!==true||evidence.provenancePolicy.hostedCannotBeSatisfiedByLocal!==true||evidence.provenancePolicy.fixedCriteria!==true)fail('PROVENANCE_POLICY_REQUIRED');
 if(!evidence.inventory||evidence.inventory.migrations?.length<4||evidence.inventory.permissions===undefined||evidence.inventory.bucket===undefined||evidence.inventory.providerControls===undefined)fail('V1_INVENTORY_REQUIRED');
 const checks=evidence.checks;if(!checks||REQUIRED_EVIDENCE.some(name=>!checks[name]))fail('ALL_READINESS_GROUPS_REQUIRED');
 await Promise.all(REQUIRED_EVIDENCE.map(name=>validateBinding(checks[name],{expectedCommit,target,base})));
 const criteria=requiredCriteria(evidence.criteria);await Promise.all(criteria.map(item=>validateBinding(item,{expectedCommit,target,base})));
 const incomplete=criteria.filter(item=>item.requiredForRelease!==true||item.status!=='PASS').map(item=>item.id);
 const hostedMissing=criteria.filter(item=>item.requiredForRelease===true&&item.scope!=='HOSTED_TEST').map(item=>item.id);
 return {status:'READINESS_V2_INTEGRITY_PASS',version:2,currentSource:expectedCommit,evidenceGroups:REQUIRED_EVIDENCE.length,criteria:criteria.length,hostedEvidenceNotInferred:true,partialIntegrity:true,releaseEligible:incomplete.length===0&&hostedMissing.length===0,incompleteCriteria:incomplete,hostedMissingCriteria:hostedMissing,releaseApproval:evidence.releaseApproval??'NOT_GRANTED',targetAuthorization:evidence.targetAuthorization??'NOT_GRANTED'};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{console.log(JSON.stringify(await inspectReadinessV2({file:process.argv[2],expectedCommit:process.argv[3]})));}
 catch(error){console.log(JSON.stringify({status:'BLOCKED',code:error.code??'READINESS_V2_INVALID'}));process.exitCode=2;}
}
