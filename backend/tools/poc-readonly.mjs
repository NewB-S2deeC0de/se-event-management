// Preparation only until operator supplies approved isolated TEST configuration.
// This runner contains no mutating SQL, Auth signup, Storage writes or flag changes.
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {reviewedTestTarget,matchesReviewedTarget} from '../test/support/targets.mjs';
import {executionProvenance,checkoutRevision} from './build-provenance.mjs';
import {createDatabase} from '../dist/config/db.js';
import {createSupabaseServices} from '../dist/config/supabase.js';
export const pocInventory={
 'POC-01':'Runtime login/TLS configuration/reconnect/bigint; actual pooler evidence separate',
 'POC-02':'Deployment owner transfer/revoked temporary rights; operator maintenance proof',
 'POC-03':'Runtime/owners/browser grants/RLS/column ACL positive-negative matrix',
 'POC-04':'Actual signup/student-only provisioning/AS33/backfill; existing fixture lookup is partial',
 'POC-06-storage':'Public bucket read + server write/anon denial/timeout/compensation; separate from DB',
 'POC-06-db':'Lock/profile/FK/trigger/counter/ACL; full FIFO remains separate',
 'B08/B09':'Server/client ordering, actual cancellation and exact transport/pooler proof',
 'B11':'Operator provider signup control evidence; no automatic configuration change',
};
const reject=code=>{throw Object.assign(new Error('Approved isolated TEST prerequisites required.'),{code})};
export function approvedReadOnlyConfig(approval,env){
 if(approval?.version!==1||approval.environment!=='isolated-test'||approval.approvedReadOnly!==true||approval.fixture===true||!approval.operator||!approval.foundationEvidenceRef||!/^([a-f0-9]{40})$/.test(approval.commit??''))reject('OPERATOR_APPROVAL_REQUIRED');
 const revision=checkoutRevision();
 if(approval.commit!==revision)reject('EXECUTING_REVISION_MISMATCH');
 if(!/^([a-f0-9]{40})$/.test(approval.deployedDatabaseRevision??'')||!approval.deployedDatabaseReviewedBy)reject('DEPLOYED_REVISION_ATTESTATION_REQUIRED');
 const target=reviewedTestTarget({project:env.WMS_TEST_PROJECT_REF,databaseUrl:env.WMS_TEST_RUNTIME_DB_URL,authUrl:env.WMS_TEST_SUPABASE_URL});
 if(!matchesReviewedTarget(approval,target))reject('APPROVAL_TARGET_OR_TLS_MISMATCH');
 if(!env.WMS_TEST_SUPABASE_ANON_KEY||!env.WMS_TEST_STUDENT_TOKEN||!env.WMS_TEST_ORGANIZER_TOKEN||!env.WMS_TEST_STUDENT_ID||!env.WMS_TEST_ORGANIZER_ID)reject('APPROVED_ACTORS_REQUIRED');
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
 if(!uuid.test(env.WMS_TEST_STUDENT_ID)||!uuid.test(env.WMS_TEST_ORGANIZER_ID)||env.WMS_TEST_STUDENT_ID===env.WMS_TEST_ORGANIZER_ID||approval.actors?.student!==env.WMS_TEST_STUDENT_ID||approval.actors?.organizer!==env.WMS_TEST_ORGANIZER_ID)reject('APPROVED_ACTOR_SCOPE_MISMATCH');
 return target;
}
export async function readOnlyPocs(approval,env){
 const target=approvedReadOnlyConfig(approval,env);
 const provenance=executionProvenance();if(provenance.sourceRevision!==approval.commit)reject('EXECUTING_REVISION_MISMATCH');
 const db=createDatabase(env.WMS_TEST_RUNTIME_DB_URL);
 const auth=createSupabaseServices({url:env.WMS_TEST_SUPABASE_URL,serverKey:env.WMS_TEST_SUPABASE_ANON_KEY});
 try{
  const {rows}=await db.query("SELECT current_user,session_user,pg_catalog.jsonb_build_object('id',9223372036854775807::bigint::text) AS precise");
  if(rows[0].current_user!=='wms_app_runtime'||rows[0].session_user!=='wms_app_runtime'||rows[0].precise.id!=='9223372036854775807')reject('RUNTIME_IDENTITY_OR_PRECISION_FAILURE');
  for(const table of ['users','workshops','registrations','waiting_list']){
   const result=await db.query("SELECT has_table_privilege(current_user,$1,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE') OR has_any_column_privilege(current_user,$1,'SELECT,INSERT,UPDATE,REFERENCES') AS broad",[`public.${table}`]);
   if(result.rows[0].broad)reject('DIRECT_BUSINESS_PRIVILEGE_DETECTED');
  }
  for(const owner of ['wms_read_owner','wms_mutation_owner','wms_provision_owner']){if((await db.query("SELECT pg_has_role(current_user,$1,'MEMBER') AS member",[owner])).rows[0].member)reject('OWNER_ROLE_MEMBERSHIP_DETECTED')}
  for(const [role,id,token] of [['student',env.WMS_TEST_STUDENT_ID,env.WMS_TEST_STUDENT_TOKEN],['organizer',env.WMS_TEST_ORGANIZER_ID,env.WMS_TEST_ORGANIZER_TOKEN]]){
   const {data,error}=await auth.auth.getUser(token);if(error||data.user?.id!==id||!data.user.email)reject('VERIFIED_FIXTURE_MISMATCH');
   const result=await db.query('SELECT wms.get_my_profile($1::uuid) AS data',[id]);if(result.rows[0]?.data?.id!==id||result.rows[0].data.role!==role)reject('TRUSTED_PROFILE_MISMATCH');
  }
  return {status:'PARTIAL READONLY',project:target.project,transport:target.transport,sourceRevision:provenance.sourceRevision,buildDigest:provenance.buildDigest,deployedDatabaseRevision:approval.deployedDatabaseRevision,deployedDatabaseEvidence:'OPERATOR_ATTESTED_NOT_INDEPENDENTLY_VERIFIED',
   passed:['runtime login/precision','direct privilege inventory','actual verified existing actors/profile RPC'],
   notRun:['owner deployment transfer','actual signup/AS33/backfill','Storage writes/read fixture/anon denial','DB lock/counter races','server timeout/CancelRequest/pooler semantics','provider controls'],
   g2:'NOT CERTIFIED',g3:'NOT CERTIFIED',mutations:'NONE'};
 }finally{await db.close()}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv[2]==='--plan')console.log(JSON.stringify({status:'PREPARED',inventory:pocInventory,remote:'BLOCKED pending operator/target/fixtures/evidence'}));
 else try{if(!process.argv[2])reject('OPERATOR_APPROVAL_REQUIRED');const approval=JSON.parse(await readFile(process.argv[2],'utf8'));console.log(JSON.stringify(await readOnlyPocs(approval,process.env)))}
 catch(error){console.log(JSON.stringify({status:'BLOCKED',code:error.code??'PREFLIGHT_INVALID',mutations:'NONE'}));process.exitCode=2}
}
