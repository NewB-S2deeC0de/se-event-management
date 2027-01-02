// Strict provenance/readiness v2. Version 1 remains in readiness.mjs and is
// intentionally not broadened or reinterpreted here.
import {createHash} from 'node:crypto';
import {lstat,readFile,realpath} from 'node:fs/promises';
import {resolve,dirname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {REQUIRED_EVIDENCE,REQUIRED_ROUTINES} from './readiness.mjs';
import {BASE_SOURCE,BASELINE_HASHES} from './portable-foundation-release.mjs';
import {reviewedTestTarget,matchesReviewedTarget} from '../test/support/targets.mjs';

export const READINESS_V2_FORMAT='wms-readiness/v2';
const fail=code=>{throw Object.assign(new Error(`Readiness v2 blocked: ${code}`),{code})};
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const hex=/^[a-f0-9]{64}$/u;
const commit=/^[a-f0-9]{40}$/u;
const statuses=new Set(['PASS','PARTIAL','NOT_RUN','BLOCKED','OUT_OF_SCOPE']);
const provenance=new Set(['EXACT_CURRENT_SOURCE','IMMUTABLE_INHERITED','LOCAL_DISPOSABLE_QUALIFICATION','HOSTED_OBSERVATION','HISTORY_ONLY_RECONCILIATION']);
const scopes=new Set(['LOCAL_ONLY','HOSTED_TEST','HISTORY_ONLY']);
const relationships=new Set(['DIRECT_OBSERVER','INDEPENDENT_REVIEWER','OPERATOR_ATTESTED','LOCAL_QUALIFICATION']);

// Fixed in code: a readiness file cannot choose mandatory IDs or relabel a
// local qualification as Hosted evidence.
const CRITERION_POLICY=Object.freeze(Object.fromEntries(REQUIRED_EVIDENCE.map(id=>[id,{
 evidenceGroup:id,requiredForRelease:true,hostedRequired:!['foundation-clean','foundation-upgrade'].includes(id),
 allowedScopes:['foundation-clean','foundation-upgrade'].includes(id)?['LOCAL_ONLY']:['LOCAL_ONLY','HOSTED_TEST','HISTORY_ONLY'],
 artifactFormat:['foundation-clean','foundation-upgrade'].includes(id)?'wms-portable-qualification/v1':'wms-criterion-evidence/v1',
}])));

function checkHex(value){return typeof value==='string'&&hex.test(value);}
function trustedRelative(base,relative){
 if(typeof relative!=='string'||!relative||relative.startsWith('/')||relative.split('/').includes('..'))fail('ARTIFACT_PATH_INVALID');
 const candidate=resolve(base,relative);if(!candidate.startsWith(`${base}${sep}`))fail('ARTIFACT_PATH_INVALID');return candidate;
}

async function trustedFile(path,code){
 const stat=await lstat(path).catch(()=>fail(code));
 if(stat.isSymbolicLink()||!stat.isFile()||(stat.mode&0o022)!==0||(process.getuid&&stat.uid!==process.getuid()))fail(code);
 const actual=await realpath(path).catch(()=>fail(code));
 const bytes=await readFile(actual);return {actual,bytes};
}

async function readArtifact(base,item,{expectedCommit,target,group,format}={}){
 if(!item||typeof item.path!=='string'||item.evidenceReference!==item.path||!checkHex(item.sha256))fail('ARTIFACT_REFERENCE_REQUIRED');
 const artifactPath=trustedRelative(base,item.path);const {actual,bytes}=await trustedFile(artifactPath,'ARTIFACT_MISSING');if(!actual.startsWith(`${base}${sep}`))fail('ARTIFACT_PATH_INVALID');
 if(sha(bytes)!==item.sha256)fail('ARTIFACT_DRIFT');
 if(!item.artifact||item.artifact.path!==item.path||item.artifact.sha256!==item.sha256||item.artifact.format!==format||item.artifact.evidenceGroup!==group)fail('ARTIFACT_DESCRIPTOR_MISMATCH');
 let content;try{content=JSON.parse(bytes.toString('utf8'));}catch{fail('ARTIFACT_CONTENT_INVALID');}
 if(content.format!==format||content.evidenceGroup!==group||!['PASS','PASS_LOCAL_ONLY'].includes(content.status)||!Array.isArray(content.observedAssertions)||content.observedAssertions.length===0)fail('ARTIFACT_CONTENT_BINDING');
 if(content.commit!==expectedCommit||!matchesReviewedTarget(content.target,target))fail('ARTIFACT_SOURCE_TARGET_MISMATCH');
 return {actual,bytes,content};
}

async function validateReviewer(base,item,{expectedCommit,target}={}){
 const reviewer=item.reviewer;if(!reviewer||typeof reviewer.id!=='string'||!reviewer.id||typeof reviewer.role!=='string'||!relationships.has(reviewer.relationship)||!Number.isFinite(Date.parse(reviewer.reviewedAt)))fail('REVIEW_BINDING_REQUIRED');
 if(typeof reviewer.recordPath!=='string'||!checkHex(reviewer.recordSha256))fail('REVIEW_RECORD_REQUIRED');
 const path=trustedRelative(base,reviewer.recordPath);const {actual,bytes}=await trustedFile(path,'REVIEW_RECORD_MISSING');if(!actual.startsWith(`${base}${sep}`))fail('REVIEW_RECORD_PATH_INVALID');
 if(sha(bytes)!==reviewer.recordSha256)fail('REVIEW_RECORD_DRIFT');
 let record;try{record=JSON.parse(bytes.toString('utf8'));}catch{fail('REVIEW_RECORD_INVALID');}
 if(record.format!=='wms-review-record/v1'||record.id!==reviewer.id||record.role!==reviewer.role||record.relationship!==reviewer.relationship||record.reviewedAt!==reviewer.reviewedAt||record.commit!==expectedCommit||!matchesReviewedTarget(record.target,target)||record.decision!=='REVIEWED')fail('REVIEW_RECORD_BINDING');
}

async function validateEffectMapping(base,item,{expectedCommit,target,group}={}){
 const mapping=item.effectMapping;if(!mapping||typeof mapping.path!=='string'||!checkHex(mapping.sha256))fail('EFFECT_MAPPING_REQUIRED');
 const path=trustedRelative(base,mapping.path);const {actual,bytes}=await trustedFile(path,'EFFECT_MAPPING_MISSING');if(!actual.startsWith(`${base}${sep}`))fail('EFFECT_MAPPING_PATH_INVALID');
 if(sha(bytes)!==mapping.sha256)fail('EFFECT_MAPPING_DRIFT');
 let content;try{content=JSON.parse(bytes.toString('utf8'));}catch{fail('EFFECT_MAPPING_INVALID');}
 if(content.format!=='wms-effect-mapping/v1'||content.criterionId!==group||content.currentSource!==expectedCommit||content.target===undefined||!matchesReviewedTarget(content.target,target)||content.relation!==item.sourceBinding.relation||content.effectRelation!==item.effectRelation||!Array.isArray(content.statementGroups)||content.statementGroups.length===0||typeof content.assertionDigest!=='string'||!checkHex(content.assertionDigest))fail('EFFECT_MAPPING_BINDING');
 if(content.relation==='EXACT_CURRENT_SOURCE'&&content.originalSource!==expectedCommit)fail('EFFECT_MAPPING_SOURCE_MISMATCH');
 if(content.relation==='REVIEWED_INHERITED_EFFECT_EQUIVALENCE'&&(!commit.test(content.originalSource??'')||content.originalSource===expectedCommit))fail('EFFECT_MAPPING_SOURCE_MISMATCH');
 return content;
}

function validateProvenance(item,{expectedCommit}={}){
 if(!statuses.has(item.status)||!scopes.has(item.scope)||!provenance.has(item.provenance))fail('EVIDENCE_BINDING_INVALID');
 if(!item.sourceBinding||item.sourceBinding.currentCommit!==expectedCommit||!['EXACT_CURRENT_SOURCE','REVIEWED_INHERITED_EFFECT_EQUIVALENCE'].includes(item.sourceBinding.relation)||typeof item.effectRelation!=='string'||!item.effectRelation)fail('SOURCE_EFFECT_BINDING_REQUIRED');
 if(item.provenance==='EXACT_CURRENT_SOURCE'&& (item.scope==='HISTORY_ONLY'||item.commit!==expectedCommit||item.sourceBinding.relation!=='EXACT_CURRENT_SOURCE'))fail('CURRENT_SOURCE_SCOPE_MISMATCH');
 if(item.provenance==='LOCAL_DISPOSABLE_QUALIFICATION'&&item.scope!=='LOCAL_ONLY')fail('LOCAL_SCOPE_MISMATCH');
 if(item.provenance==='HOSTED_OBSERVATION'&&item.scope!=='HOSTED_TEST')fail('HOSTED_SCOPE_MISMATCH');
 if(item.provenance==='HISTORY_ONLY_RECONCILIATION'&&item.scope!=='HISTORY_ONLY')fail('HISTORY_SCOPE_MISMATCH');
 if(item.provenance==='IMMUTABLE_INHERITED'&& (item.scope!=='HISTORY_ONLY'||!commit.test(item.originalCommit??'')||item.originalCommit===expectedCommit||item.sourceBinding.relation!=='REVIEWED_INHERITED_EFFECT_EQUIVALENCE'||typeof item.mappingRecordPath!=='string'||!checkHex(item.mappingRecordSha256)))fail('AUTOMATIC_INHERITANCE_REJECTED');
}

async function validateBinding(item,{expectedCommit,target,base,group,format}={}){
 validateProvenance(item,{expectedCommit});if(!matchesReviewedTarget(item,target))fail('EVIDENCE_TARGET_MISMATCH');
 if(item.commit!==undefined&&!commit.test(item.commit))fail('COMMIT_BINDING_INVALID');await validateReviewer(base,item,{expectedCommit,target});
 return readArtifact(base,item,{expectedCommit,target,group,format});
}

function requiredCriteria(criteria){
 if(!Array.isArray(criteria)||criteria.length!==REQUIRED_EVIDENCE.length)fail('FIXED_CRITERIA_REQUIRED');
 const byId=new Map(criteria.map(x=>[x.id,x]));if(byId.size!==REQUIRED_EVIDENCE.length||REQUIRED_EVIDENCE.some(id=>!byId.has(id)))fail('FIXED_CRITERIA_REQUIRED');
 return REQUIRED_EVIDENCE.map(id=>byId.get(id));
}

function validateInventory(inventory,env){
 if(!inventory||!Array.isArray(inventory.migrations)||inventory.migrations.length<4||inventory.migrations.some((id,index)=>typeof id!=='string'||!/^[0-9]{14}_[a-z0-9_]+$/u.test(id)||(index>0&&id.slice(0,14)<=inventory.migrations[index-1].slice(0,14))))fail('MIGRATION_INVENTORY_REQUIRED');
 const p=inventory.permissions;if(!p||p.runtimeDirectAccess!==false||p.browserBusinessWrite!==false||p.ownerMembership!==false||p.scopedRpcExecute!==true||JSON.stringify([...p.rpcScope??[]].sort())!==JSON.stringify([...REQUIRED_ROUTINES].sort())||typeof p.reviewedBy!=='string'||!p.reviewedBy)fail('PERMISSION_INVENTORY_REQUIRED');
 const b=inventory.bucket;if(!b||b.name!==env.WMS_TEST_BANNER_BUCKET||b.publicRead!==true||b.serverOnlyWrite!==true||typeof b.reviewedBy!=='string'||!b.reviewedBy)fail('BUCKET_INVENTORY_REQUIRED');
 const c=inventory.providerControls;if(!c||c.publicSignupIsolated!==true||c.manualLinking!==false||c.anonymousSignIns!==false||typeof c.reviewedBy!=='string'||!c.reviewedBy)fail('PROVIDER_CONTROL_INVENTORY_REQUIRED');
}

async function validateSourceBinding(base,binding,{expectedCommit,target}={}){
 if(!binding||binding.currentCommit!==expectedCommit||binding.historicalSource!==BASE_SOURCE||binding.relation!=='EXACT_CURRENT_SOURCE'||!checkHex(binding.candidatePackageSha256)||!binding.candidatePackagePath||!binding.phaseSourceHashes)fail('SOURCE_BINDING_REQUIRED');
 const packagePath=trustedRelative(base,binding.candidatePackagePath);const {actual:packageActual,bytes:packageBytes}=await trustedFile(packagePath,'PACKAGE_ARTIFACT_MISSING');if(!packageActual.startsWith(`${base}${sep}`))fail('PACKAGE_ARTIFACT_PATH_INVALID');
 if(sha(packageBytes)!==binding.candidatePackageSha256)fail('PACKAGE_ARTIFACT_DRIFT');let pkg;try{pkg=JSON.parse(packageBytes.toString('utf8'));}catch{fail('PACKAGE_ARTIFACT_INVALID');}
 if(pkg.format!=='wms-portable-foundation-release/v1'||pkg.status!=='INACTIVE_CANDIDATE'||pkg.source!==BASE_SOURCE||pkg.promotionSource!==expectedCommit||pkg.activeMigrationPath===true||pkg.releaseAuthorized===true)fail('PACKAGE_ARTIFACT_BINDING');
 for(const phase of ['010','020','030','040']){if(!checkHex(binding.phaseSourceHashes[phase])||!binding.phaseSourcePaths?.[phase]||pkg.phases?.[phase]?.sourceSha256!==BASELINE_HASHES[phase]||binding.phaseSourceHashes[phase]!==BASELINE_HASHES[phase])fail('PHASE_SOURCE_BINDING_REQUIRED');const phasePath=trustedRelative(base,binding.phaseSourcePaths[phase]);const {actual:phaseActual,bytes:phaseBytes}=await trustedFile(phasePath,'PHASE_ARTIFACT_MISSING');if(!phaseActual.startsWith(`${base}${sep}`)||sha(phaseBytes)!==binding.phaseSourceHashes[phase])fail('PHASE_ARTIFACT_DRIFT');}
 if(binding.target&&!matchesReviewedTarget(binding.target,target))fail('SOURCE_TARGET_MISMATCH');
}

export async function inspectReadinessV2({file,expectedCommit,env=process.env}={}){
 if(!file||!commit.test(expectedCommit??''))fail('EVIDENCE_REQUIRED');
 let base,evidence;try{const evidencePath=resolve(file);const evidenceFile=await trustedFile(evidencePath,'EVIDENCE_INVALID');base=await realpath(dirname(evidencePath));evidence=JSON.parse(evidenceFile.bytes.toString('utf8'));}catch(error){if(error?.code&&error.code!=='EVIDENCE_INVALID')throw error;fail('EVIDENCE_INVALID');}
 if(evidence.format!==READINESS_V2_FORMAT||evidence.version!==2||evidence.environment!=='isolated-test'||evidence.commit!==expectedCommit)fail('APPROVAL_OR_REVISION_MISMATCH');
 if(evidence.runtimeRole!=='wms_app_runtime'||!Array.isArray(evidence.routines)||evidence.routines.length!==REQUIRED_ROUTINES.length||REQUIRED_ROUTINES.some(x=>!evidence.routines.includes(x)))fail('FROZEN_ROUTINE_INVENTORY_REQUIRED');
 if(!evidence.target||!['direct','session-pooler'].includes(evidence.target.transport)||evidence.target.tlsPolicy!=='verify-full')fail('TARGET_CONFIGURATION_REQUIRED');
 if(!env.WMS_TEST_RUNTIME_DB_URL||!env.WMS_TEST_PROJECT_REF||!env.WMS_TEST_SUPABASE_URL||!env.WMS_TEST_BANNER_BUCKET)fail('TARGET_CONFIGURATION_REQUIRED');
 const target=reviewedTestTarget({project:env.WMS_TEST_PROJECT_REF,databaseUrl:env.WMS_TEST_RUNTIME_DB_URL,authUrl:env.WMS_TEST_SUPABASE_URL});if(!matchesReviewedTarget(evidence.target,target))fail('EVIDENCE_TARGET_MISMATCH');
 if(!evidence.provenancePolicy||evidence.provenancePolicy.automaticInheritance===true||evidence.provenancePolicy.effectRelationRequired!==true||evidence.provenancePolicy.hostedCannotBeSatisfiedByLocal!==true||evidence.provenancePolicy.fixedCriteria!==true||evidence.provenancePolicy.artifactContentRequired!==true)fail('PROVENANCE_POLICY_REQUIRED');
 validateInventory(evidence.inventory,env);await validateSourceBinding(base,evidence.sourceBinding,{expectedCommit,target});
 const checks=evidence.checks;if(!checks||JSON.stringify(Object.keys(checks).sort())!==JSON.stringify([...REQUIRED_EVIDENCE].sort()))fail('ALL_READINESS_GROUPS_REQUIRED');
 const criteria=requiredCriteria(evidence.criteria);
 for(const id of REQUIRED_EVIDENCE){const spec=CRITERION_POLICY[id],check=checks[id],criterion=criteria.find(x=>x.id===id);if(!criterion||criterion.evidenceGroup!==spec.evidenceGroup||criterion.requiredForRelease!==spec.requiredForRelease||!spec.allowedScopes.includes(criterion.scope)||criterion.status!==check.status||criterion.path!==check.path||criterion.sha256!==check.sha256||JSON.stringify(criterion.effectMapping)!==JSON.stringify(check.effectMapping))fail('CRITERION_RELATION_INVALID');if(check.evidenceGroup!==spec.evidenceGroup||!spec.allowedScopes.includes(check.scope))fail('CHECK_RELATION_INVALID');await validateBinding(check,{expectedCommit,target,base,group:id,format:spec.artifactFormat});await validateBinding(criterion,{expectedCommit,target,base,group:id,format:spec.artifactFormat});await validateEffectMapping(base,check,{expectedCommit,target,group:id});}
 const incomplete=criteria.filter(item=>item.status!=='PASS'||item.requiredForRelease!==true).map(item=>item.id);const hostedMissing=criteria.filter(item=>CRITERION_POLICY[item.id].hostedRequired&&item.scope!=='HOSTED_TEST').map(item=>item.id);const reviewerPending=criteria.filter(item=>item.scope==='HOSTED_TEST'&&!['DIRECT_OBSERVER','INDEPENDENT_REVIEWER'].includes(item.reviewer.relationship)).map(item=>item.id);const incompleteEvidenceGroups=REQUIRED_EVIDENCE.filter(id=>checks[id].status!=='PASS');
 return {status:'READINESS_V2_INTEGRITY_PASS',version:2,currentSource:expectedCommit,evidenceGroups:REQUIRED_EVIDENCE.length,criteria:criteria.length,hostedEvidenceNotInferred:true,partialIntegrity:true,releaseEligible:incomplete.length===0&&hostedMissing.length===0&&reviewerPending.length===0&&incompleteEvidenceGroups.length===0&&evidence.releaseApproval==='APPROVED'&&evidence.targetAuthorization==='AUTHORIZED',incompleteCriteria:incomplete,hostedMissingCriteria:hostedMissing,reviewerPendingCriteria:reviewerPending,incompleteEvidenceGroups,releaseApproval:evidence.releaseApproval??'NOT_GRANTED',targetAuthorization:evidence.targetAuthorization??'NOT_GRANTED'};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{console.log(JSON.stringify(await inspectReadinessV2({file:process.argv[2],expectedCommit:process.argv[3]})));}catch(error){console.log(JSON.stringify({status:'BLOCKED',code:error.code??'READINESS_V2_INVALID'}));process.exitCode=2;}}
