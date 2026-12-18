// Internal integrity/configuration preflight. Never public health/runtime certification.
import {readFile,realpath} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,dirname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {reviewedTestTarget,matchesReviewedTarget} from '../test/support/targets.mjs';
export const REQUIRED_ROUTINES=['wms.get_my_profile(uuid)','wms.assert_workshop_owner(uuid,bigint)','wms.create_workshop(uuid,jsonb)','wms.set_workshop_banner(uuid,bigint,text)'];
export const REQUIRED_EVIDENCE=['foundation-clean','foundation-upgrade','poc01','poc02','poc03','poc04','poc06-storage','poc06-db','server-timeout','pooler','provider-controls','issue3-acceptance'];
const blocked=code=>{throw Object.assign(new Error('Preflight blocked.'),{code})};
export async function inspectReadiness({file,expectedCommit,env=process.env}){
 if(!file)blocked('EVIDENCE_REQUIRED');
 let base,evidence;try{base=await realpath(dirname(resolve(file)));evidence=JSON.parse(await readFile(file,'utf8'))}catch{blocked('EVIDENCE_INVALID')}
 if(evidence.version!==1||evidence.environment!=='isolated-test'||evidence.fixture===true||evidence.commit!==expectedCommit||!/^([a-f0-9]{40})$/.test(expectedCommit??'')||!evidence.operator||evidence.approvedReadOnly!==true)blocked('APPROVAL_OR_REVISION_MISMATCH');
 if(!Array.isArray(evidence.migrations)||evidence.migrations.length<4||evidence.migrations.some((id,index)=>!/^\d{14}_[a-z0-9_]+$/.test(id)||(index>0&&id.slice(0,14)<=evidence.migrations[index-1].slice(0,14))))blocked('REVIEWED_MIGRATION_INVENTORY_REQUIRED');
 if(evidence.runtimeRole!=='wms_app_runtime'||!Array.isArray(evidence.routines)||evidence.routines.length!==REQUIRED_ROUTINES.length||REQUIRED_ROUTINES.some(signature=>!evidence.routines.includes(signature)))blocked('FROZEN_ROUTINE_INVENTORY_REQUIRED');
 const permissions=evidence.permissions;
 if(permissions?.runtimeDirectAccess!==false||permissions.browserBusinessWrite!==false||permissions.ownerMembership!==false||permissions.scopedRpcExecute!==true||!permissions.reviewedBy)blocked('PERMISSION_REVIEW_REQUIRED');
 if(!evidence.bucket?.name||evidence.bucket.name!==env.WMS_TEST_BANNER_BUCKET||evidence.bucket.publicRead!==true||evidence.bucket.serverOnlyWrite!==true||!evidence.bucket.reviewedBy||evidence.providerControls?.publicSignupIsolated!==true||!evidence.providerControls.reviewedBy)blocked('STORAGE_OR_PROVIDER_APPROVAL_REQUIRED');
 if(!env.WMS_TEST_RUNTIME_DB_URL||!env.WMS_TEST_PROJECT_REF||!env.WMS_TEST_SUPABASE_URL)blocked('TARGET_CONFIGURATION_REQUIRED');
 const target=reviewedTestTarget({project:env.WMS_TEST_PROJECT_REF,databaseUrl:env.WMS_TEST_RUNTIME_DB_URL,authUrl:env.WMS_TEST_SUPABASE_URL});
 if(!matchesReviewedTarget(evidence,target))blocked('EVIDENCE_TARGET_MISMATCH');
 for(const name of REQUIRED_EVIDENCE){
  const item=evidence.checks?.[name];
  if(item?.status!=='PASS'||item.scope!=='SUPABASE_TEST'||!matchesReviewedTarget(item,target)||item.commit!==expectedCommit||!item.reviewedBy||!Number.isFinite(Date.parse(item.reviewedAt)))blocked('UNVERIFIED_EVIDENCE');
  if(typeof item.path!=='string'||!/^([a-f0-9]{64})$/.test(item.sha256??''))blocked('ARTIFACT_REFERENCE_REQUIRED');
  const artifact=resolve(base,item.path);if(!artifact.startsWith(base+sep))blocked('ARTIFACT_PATH_INVALID');
  let bytes;try{const actual=await realpath(artifact);if(!actual.startsWith(base+sep))blocked('ARTIFACT_PATH_INVALID');bytes=await readFile(actual)}catch(error){if(error.code==='ARTIFACT_PATH_INVALID')throw error;blocked('ARTIFACT_MISSING')}
  if(createHash('sha256').update(bytes).digest('hex')!==item.sha256)blocked('ARTIFACT_DRIFT');
 }
 return {status:'PRECHECK_INTEGRITY_PASS',configuration:'PASS',evidence:'OPERATOR_ATTESTED_REFERENCES',actualProbe:'NOT RUN',activation:'NOT MODIFIED',runtimeReadiness:'REQUIRES_OPERATOR_REVIEW'};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{console.log(JSON.stringify(await inspectReadiness({file:process.argv[2],expectedCommit:process.argv[3]})))}
 catch(error){console.log(JSON.stringify({status:'BLOCKED',code:error.code??'PREFLIGHT_INVALID',actualProbe:'NOT RUN',activation:'NOT MODIFIED'}));process.exitCode=2}
}
