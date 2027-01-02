// Inactive, fail-closed promotion package for the Issue #3 Foundation.
// This module never connects to a database and never activates a migration.
import {createHash} from 'node:crypto';
import {lstat, mkdir, readFile, realpath, rename, writeFile} from 'node:fs/promises';
import {dirname, join, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {newOnlyProvisioning} from './foundation-policy-candidate.mjs';
import {portableRolePayload} from './hosted-policy-candidate.mjs';
import {effectiveDenySql,accessPostconditionsSql,rlsEnableAndPostconditionsSql} from './materialize-foundation-candidate.mjs';

export const RELEASE_FORMAT='wms-portable-foundation-release/v1';
export const BASE_SOURCE='f9703b251b4a8db8ac46be99207cd1043061f56b';
export const PR34_SOURCE='2668462c4cbda8df17e0c8ff408bfb0c6c87f6d8';
export const PROTECTED_PHASE_HASHES=Object.freeze({
  '010':'2a6a10bc18596db177ebb409d05621fd415dfeab0dd671767937def0423f4886',
  '020':'a92e91fcf746c28681ae9b6300685c3e2abe8083a93789b50e992d79e7f0e21d',
  '030':'7b8fb9daf048d94af08cf8421077a761ec1b287b5ed9b7c1d91a2d27c7c6f9de',
  '040':'5af9fb358ecb5d5caa98418dae18d499a25a07b01328c56304868061d84ad32f',
});
export const SOURCE_PATHS=Object.freeze({
  '010':'database/drafts/foundation/010_roles_acl.sql',
  '020':'database/drafts/foundation/020_shared_helpers.sql',
  '030':'database/drafts/foundation/030_provisioning.sql',
  '040':'database/drafts/issue3/040_routines.sql',
});
export const BASELINE_HASHES=Object.freeze({
  '010':'9527f9f7d770ffd524a004a0d2ca18a6ad59f370b5feb8c6a8d9a1470d1f050e',
  '020':'738d1ec39f57523adfe43763044faed1c4b785418046cc04a855b48f9a59a1ee',
  '030':'f4a165969ebc845fe88c21f0a6b85233460e2a6673d982c56909d283ed22b351',
  '040':'ea4ff37cfbe2fe0a5760838bcb318b8866de82fab302e3b383258510b5d14ed1',
});
export const OFFICIAL_MIGRATIONS=Object.freeze([
  {id:'20261127212544_init_wms',sha256:'a4452855629893d29b439ab80372bf9800b2ac9baaf618d80adc2830780a2d61'},
  {id:'20261129194644_update_wms_schema',sha256:'9266c94720d0dcc24ea1101668aeebbd0b5a2730577c127887eb71c1b02bbac0'},
  {id:'20261214000000_registration_request_payload',sha256:'4070a3056b1dd96e8969696634828b843b2045bec3ad47c9bf762b70c52d6ff8'},
]);

const root=fileURLToPath(new URL('../../',import.meta.url));
const loadedAuthorization=Symbol('loaded-protected-authorization');
const phaseKeys=['010','020','030','040'];
const phaseNames={
  '010':'roles_acl',
  '020':'shared_helpers',
  '030':'provisioning',
  '040':'issue3_routines',
};
export const GUARD_CHECK_NAMES=Object.freeze(['bootstrap','010','020','030','040','post-010','post-020','post-030','post-040','postcleanup','final']);
export const CANDIDATE_IDS=Object.freeze([
  '20270101151852_roles_acl_candidate',
  '20270101151853_shared_helpers_candidate',
  '20270101151854_provisioning_candidate',
  '20270101151855_issue3_routines_candidate',
]);
const assertHex=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const assertCommit=value=>typeof value==='string'&&/^[a-f0-9]{40}$/.test(value);
export const sha256=value=>createHash('sha256').update(value,'utf8').digest('hex');
const fail=(code,message=code)=>{throw Object.assign(new Error(message),{code})};

// These are ACL/effective-owner bindings only. Provider function bodies and
// raw catalog snapshots remain external protected guard material.
export const helperAclPostconditionsSql=`DO $helper_acl$ DECLARE actual pg_catalog.jsonb; expected pg_catalog.jsonb; BEGIN
 expected:=pg_catalog.jsonb_build_object(
  'auth.email()',pg_catalog.jsonb_build_array('PUBLIC','dashboard_user','supabase_auth_admin'),
  'auth.jwt()',pg_catalog.jsonb_build_array('PUBLIC','dashboard_user','postgres','supabase_auth_admin'),
  'auth.role()',pg_catalog.jsonb_build_array('PUBLIC','dashboard_user','supabase_auth_admin'),
  'auth.uid()',pg_catalog.jsonb_build_array('PUBLIC','dashboard_user','supabase_auth_admin'));
 FOR actual IN SELECT pg_catalog.jsonb_build_object('signature',p.oid::regprocedure::text,'owner',pg_catalog.pg_get_userbyid(p.proowner),'acl',COALESCE((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('grantee',CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_catalog.pg_get_userbyid(a.grantee) END,'grantor',pg_catalog.pg_get_userbyid(a.grantor),'privilege',a.privilege_type,'grantable',a.is_grantable) ORDER BY CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_catalog.pg_get_userbyid(a.grantee) END,pg_catalog.pg_get_userbyid(a.grantor),a.privilege_type,a.is_grantable) FROM pg_catalog.aclexplode(COALESCE(p.proacl,pg_catalog.acldefault('f',p.proowner))) a),'[]'::jsonb)) FROM pg_catalog.pg_proc p WHERE p.oid IN (pg_catalog.to_regprocedure('auth.email()'),pg_catalog.to_regprocedure('auth.jwt()'),pg_catalog.to_regprocedure('auth.role()'),pg_catalog.to_regprocedure('auth.uid()')) LOOP
  IF (actual->>'owner') IS DISTINCT FROM 'supabase_auth_admin' OR EXISTS(SELECT FROM pg_catalog.jsonb_array_elements(actual->'acl') a WHERE a->>'grantee' NOT IN (SELECT value FROM pg_catalog.jsonb_array_elements_text(expected->(actual->>'signature'))) OR (a->>'grantor') IS DISTINCT FROM 'supabase_auth_admin' OR (a->>'privilege') IS DISTINCT FROM 'EXECUTE' OR (a->>'grantable') IS DISTINCT FROM 'false') OR pg_catalog.jsonb_array_length(actual->'acl')<>pg_catalog.jsonb_array_length(expected->(actual->>'signature')) THEN RAISE EXCEPTION 'Auth helper ACL binding mismatch'; END IF;
 END LOOP;
 IF (SELECT count(*) FROM pg_catalog.pg_proc WHERE oid IN (pg_catalog.to_regprocedure('auth.email()'),pg_catalog.to_regprocedure('auth.jwt()'),pg_catalog.to_regprocedure('auth.role()'),pg_catalog.to_regprocedure('auth.uid()')))<>4 THEN RAISE EXCEPTION 'Auth helper inventory mismatch'; END IF;
END $helper_acl$;`;

function phaseBody(source,phase){
  if(typeof source!=='string')fail('SOURCE_NOT_TEXT',phase);
  const start=/^(?:\uFEFF)?BEGIN;\r?\n/.exec(source);
  if(!start)fail('TRANSACTION_START_ANCHOR',phase);
  const ending=/(?:\r?\n)COMMIT;\s*$/.exec(source);
  if(!ending)fail('TRANSACTION_END_ANCHOR',phase);
  const body=source.slice(start[0].length,ending.index);
  assertNoTopLevelTransactionEscape(body,phase);
  return {body,removed:[{kind:'executor_transaction_start',text:start[0]},{kind:'executor_transaction_end',text:source.slice(ending.index)}]};
}

// Transaction keywords inside a dollar-quoted function/DO body are payload
// text, not executor transaction escapes. Inspect top-level lines instead of
// using a regex over the whole payload, while still rejecting every payload-
// owned transaction boundary.
function assertNoTopLevelTransactionEscape(sql,phase='payload'){
  let dollar=null;
  for(const line of String(sql).split(/(?<=\n)/u)){
    const trimmed=line.trim();
    if(dollar===null){
      const opener=trimmed.match(/^\$[A-Za-z_][A-Za-z0-9_]*\$/u)||trimmed.match(/^\$\$/u);
      if(opener&&trimmed.startsWith(opener[0])){dollar=opener[0];continue;}
      if(/^(?:BEGIN|COMMIT|ROLLBACK)\s*;$/iu.test(trimmed)||/^START\s+TRANSACTION\s*;$/iu.test(trimmed))fail('PAYLOAD_TRANSACTION_ESCAPE',phase);
    }else if(line.includes(dollar)){
      dollar=null;
    }
  }
  return true;
}

export function assertPortableLeakageFree(payloads){
  const forbidden=[
    ['PROVIDER_FUNCTION_BODY',/\b(?:CREATE|CREATE\s+OR\s+REPLACE)\s+FUNCTION\s+realtime\./i],
    ['REALTIME_APPLY_RLS_BODY',/\brealtime\.apply_rls\s*\(/i],
    ['RAW_CATALOG_SNAPSHOT',/\b(?:pg_depend|pg_proc|pg_auth_members|pg_shdepend)\b[^\n]*(?:json|snapshot|definition)/i],
    ['SECRET_LITERAL',/(?:SUPABASE_SERVICE_ROLE_KEY\s*=|BEGIN\s+(?:RSA|OPENSSH)\s+PRIVATE KEY|(?:password|secret|token)\s*[:=]\s*['"][^'"]{8,})/i],
  ];
  for(const [phase,sql] of Object.entries(payloads))for(const [code,re] of forbidden)if(re.test(sql))fail(code,`${phase}:${code}`);
  return true;
}

export function renderPortablePayloads(sources){
  if(!sources||Object.keys(sources).sort().join('|')!==phaseKeys.join('|'))fail('SOURCE_SET');
  const payloads={};const transformations={};
  for(const phase of phaseKeys){
    const sourceHash=sha256(sources[phase]);
    if(sourceHash!==BASELINE_HASHES[phase])fail(`BASELINE_HASH_${phase}`);
    let structuredSource=phase==='030'?newOnlyProvisioning(sources[phase]):sources[phase];
    if(phase==='010'){
      structuredSource=portableRolePayload(sources[phase],{policy:'B'});
      const denyAnchor='REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM wms_app_runtime;';
      if(structuredSource.split(denyAnchor).length!==2)fail('EFFECTIVE_DENY_ANCHOR');
      structuredSource=structuredSource.replace(denyAnchor,effectiveDenySql);
      structuredSource=structuredSource.replace(/COMMIT;\s*$/,`${rlsEnableAndPostconditionsSql}\n${accessPostconditionsSql}\nCOMMIT;\n`);
    }
    const transformed=phaseBody(structuredSource,phase);
    payloads[phase]=`SET LOCAL search_path=pg_catalog;\n${phase==='020'?`${helperAclPostconditionsSql}\n`:''}${transformed.body}`;
    transformations[phase]={
      phase,
      sourcePath:SOURCE_PATHS[phase],
      sourceSha256:sourceHash,
      originalProtectedE6Sha256:PROTECTED_PHASE_HASHES[phase],
      payloadSha256:sha256(payloads[phase]),
      retainedStatementGroups:[phaseNames[phase], 'WMS-owned SQL', 'explicit ACL/policy assertions'],
      removedStatementGroups:phase==='030'
        ?['payload BEGIN/COMMIT; executor owns transaction boundaries','retired wms.backfill_profiles(boolean) bridge; replaced by bounded operator-only candidate procedure']
        :['payload BEGIN/COMMIT; executor owns transaction boundaries'],
      protectedReplacementGroups:['H01/H02 target guard binding', 'per-phase Realtime deny', 'catalog evidence binding', 'postcleanup observation'],
      removedAnchors:transformed.removed.map(x=>x.kind),
      effectRelation:phase==='010'?'STRUCTURED_ROLE_BOOTSTRAP_ASSERTION_H04B_EFFECTIVE_DENY_RLS_ACCESS_WITH_EXTERNAL_GUARDS':phase==='020'?'STRUCTURED_HELPER_ACL_BINDING_WITH_EXTERNAL_GUARDS':phase==='030'?'STRUCTURED_PHASE_TRANSFORMATION_WITH_REVIEWED_BRIDGE_RETIREMENT':'STRUCTURED_OUTER_TRANSACTION_EXTRACTION_WITH_EXTERNAL_GUARDS',
    };
  }
  assertPortableLeakageFree(payloads);
  return {payloads,transformations};
}

function validatePayloadBytes(payloads){
  if(!payloads||Object.keys(payloads).sort().join('|')!==phaseKeys.join('|'))fail('PAYLOAD_SET');
  for(const phase of phaseKeys){
    if(typeof payloads[phase]!=='string')fail(`PAYLOAD_TRANSACTION_ESCAPE_${phase}`);
    assertNoTopLevelTransactionEscape(payloads[phase],phase);
  }
  assertPortableLeakageFree(payloads);
  return true;
}

export async function loadProtectedAuthorization({file,expectedSha256,source,historicalSource=BASE_SOURCE,target,currentCheckoutCommit}={}){
  if(typeof file!=='string'||!file.startsWith('/')||file.includes(`${sep}.git${sep}`)||!assertHex(expectedSha256))fail('AUTHORIZATION_FILE_REQUIRED');
  const requested=resolve(file);const stat=await lstat(requested).catch(()=>fail('AUTHORIZATION_FILE_MISSING'));
  if(stat.isSymbolicLink()||!stat.isFile()||(stat.mode&0o077)!==0)fail('AUTHORIZATION_FILE_UNTRUSTED');
  if(process.getuid&&stat.uid!==process.getuid())fail('AUTHORIZATION_FILE_OWNER');
  const actual=await realpath(requested).catch(()=>fail('AUTHORIZATION_FILE_MISSING'));
  if(actual===root||actual.startsWith(`${root}${sep}`))fail('AUTHORIZATION_FILE_MUST_BE_EXTERNAL');
  const bytes=await readFile(actual);if(sha256(bytes.toString('utf8'))!==expectedSha256)fail('AUTHORIZATION_FILE_HASH_MISMATCH');
  let authorization;try{authorization=JSON.parse(bytes.toString('utf8'));}catch{fail('AUTHORIZATION_RECORD_INVALID');}
  if(!authorization||!['wms-portable-qualification-authorization/v1','wms-single-owner-authorization/v1'].includes(authorization.format)||authorization.status!=='ACTIVE'||authorization.source!==currentCheckoutCommit||authorization.historicalSource!==historicalSource||authorization.checkoutCommit!==currentCheckoutCommit)fail('AUTHORIZATION_BINDING_REQUIRED');
  if(JSON.stringify(authorization.target)!==JSON.stringify(target)||authorization.exclusive!==true||!Array.isArray(authorization.scope)||authorization.scope.length===0)fail('AUTHORIZATION_BINDING_REQUIRED');
  if(!Number.isFinite(Date.parse(authorization.validUntil))||Date.parse(authorization.validUntil)<=Date.now())fail('AUTHORIZATION_EXPIRED');
  return Object.freeze({...authorization,[loadedAuthorization]:true,loadedFromProtectedFile:true,recordPath:actual,recordSha256:expectedSha256});
}

export function makeGuardBinding({preflightSha256,postcleanupSha256,policySha256,realtimeSha256,checkHashes,source=BASE_SOURCE,promotionSource=source,target}={}){
  for(const value of [preflightSha256,postcleanupSha256,policySha256,realtimeSha256])if(!assertHex(value))fail('GUARD_HASH_REQUIRED');
  if(!checkHashes||JSON.stringify(Object.keys(checkHashes).sort())!==JSON.stringify([...GUARD_CHECK_NAMES].sort())||Object.values(checkHashes).some(value=>!assertHex(value)))fail('GUARD_CHECK_MAPPING_REQUIRED');
  if(checkHashes.bootstrap!==preflightSha256||checkHashes.postcleanup!==postcleanupSha256||checkHashes['010']!==policySha256||checkHashes['020']!==realtimeSha256)fail('GUARD_CHECK_MAPPING_REQUIRED');
  if(!assertCommit(source)||!assertCommit(promotionSource))fail('GUARD_SOURCE_REQUIRED');
  return {
    format:'wms-protected-target-guard-binding/v1',
    source,historicalSource:source,promotionSource,
    targetBinding:target?{projectRef:target.projectRef,transport:target.transport,tlsPolicy:target.tlsPolicy,database:target.database,databaseHost:target.databaseHost,databasePort:target.databasePort}:null,
    storage:'protected-external-only',
    rawBytesCommitted:false,
    containsProviderDefinitions:false,
    containsRawCatalogSnapshots:false,
    guards:{preflightSha256,postcleanupSha256,policySha256,realtimeSha256},
    checkHashes:{...checkHashes},
    requiredAt:['bootstrap-policy','before-010','before-020','before-030','before-040','postcleanup','independent-final-observation'],
    failClosedOn:['missing guard','hash mismatch','target mismatch','source mismatch','expired authorization','unknown commit outcome'],
  };
}

export function makeTransformationManifest({source=BASE_SOURCE,payloads,transformations,guardBinding,generatedAt='2027-01-01T15:18:55.000Z',candidateIds=[]}={}){
  if(source!==BASE_SOURCE)fail('SOURCE_MISMATCH');
  if(!payloads||!transformations||!guardBinding)fail('TRANSFORMATION_INPUT_REQUIRED');
  if(!Array.isArray(candidateIds)||candidateIds.length!==4)fail('CANDIDATE_ID_COUNT');
  if(candidateIds.some((id,index)=>typeof id!=='string'||!/^\d{14}_[a-z0-9_]+$/.test(id)||index>0&&id<=candidateIds[index-1]))fail('CANDIDATE_ID_ORDER');
  return {
    format:RELEASE_FORMAT,
    status:'INACTIVE_CANDIDATE',
    source,
    promotionSource:null,
    previousSource:PR34_SOURCE,
    candidateIds,
    generatedAt,
    activeMigrationPath:false,
    releaseAuthorized:false,
    executorRequired:true,
    phaseOrder:['bootstrap-roles','bootstrap-policy','bootstrap-h04b','010','grant-temp-owner-authority','020','030','040','revoke-temp-authority','postcleanup','independent-final-observation'],
    officialMigrations:OFFICIAL_MIGRATIONS,
    protectedGuardBinding:guardBinding,
    originalProtectedPhaseHashes:PROTECTED_PHASE_HASHES,
    phases:transformations,
    payloadSha256:Object.fromEntries(Object.entries(payloads).map(([phase,sql])=>[phase,sha256(sql)])),
    securityInvariants:[
      'bootstrap owner/deployer and four WMS roles precede 010',
      'owner-to-deployer ADMIN FALSE, SET TRUE, INHERIT FALSE',
      'temporary three-owner-to-postgres edges ADMIN FALSE, SET TRUE, INHERIT TRUE only after 010',
      'temporary WMS CREATE is bounded and revoked before completion',
      'deployer CREATEROLE disabled and deployer-to-owner edge removed before completion',
      'six retained H04-B ADMIN-only edges are verified unchanged',
      'per-phase Realtime deny and WMS postconditions run before commit',
      'durable intent, phase ledger, failure/recovery records and independent observation are required',
    ],
  };
}

export function validateReleasePackage({manifest,payloads,guardBinding,guardPackage,source=BASE_SOURCE,target,authorization,currentCheckoutCommit,now=new Date(),requireProtectedAuthorization=false}={}){
  if(!manifest||manifest.format!==RELEASE_FORMAT||manifest.status!=='INACTIVE_CANDIDATE')fail('PACKAGE_NOT_INACTIVE_CANDIDATE');
  if(manifest.source!==source||source!==BASE_SOURCE)fail('PACKAGE_SOURCE_MISMATCH');
  if(manifest.activeMigrationPath||manifest.releaseAuthorized)fail('PACKAGE_ACTIVE_OR_AUTHORIZED');
  if(!payloads||!guardBinding||JSON.stringify(manifest.protectedGuardBinding)!==JSON.stringify(guardBinding))fail('PACKAGE_GUARD_MISMATCH');
  if(manifest.previousSource===source||manifest.previousSource===undefined)fail('PREVIOUS_SOURCE_BINDING_REQUIRED');
  if(!currentCheckoutCommit||!/^[a-f0-9]{40}$/u.test(currentCheckoutCommit))fail('CURRENT_CHECKOUT_REQUIRED');
  if(manifest.promotionSource!==currentCheckoutCommit)fail('PROMOTION_SOURCE_BINDING_REQUIRED');
  validatePayloadBytes(payloads);
  for(const phase of phaseKeys){
    if(manifest.payloadSha256?.[phase]!==sha256(payloads[phase]))fail(`PACKAGE_PAYLOAD_HASH_${phase}`);
    if(manifest.phases?.[phase]?.payloadSha256!==sha256(payloads[phase])||manifest.phases?.[phase]?.sourceSha256!==BASELINE_HASHES[phase]||manifest.phases?.[phase]?.originalProtectedE6Sha256!==PROTECTED_PHASE_HASHES[phase])fail(`PACKAGE_PHASE_BINDING_${phase}`);
  }
  const localTarget=target?.tlsPolicy==='fixture-no-tls'&&typeof target.projectRef==='string'&&target.projectRef.startsWith('local-');
  const reviewedRemoteTarget=target?.transport==='session-pooler'&&target.tlsPolicy==='verify-full'&&target.database==='postgres'&&target.databaseHost&&String(target.databasePort)==='5432';
  if(!target?.projectRef||(!localTarget&&!reviewedRemoteTarget))fail('TARGET_BINDING_REQUIRED');
 if(localTarget&&(!authorization||authorization.kind!=='fixture-only'))fail('FIXTURE_AUTHORIZATION_REQUIRED');
  if(!guardBinding.targetBinding||['projectRef','transport','tlsPolicy','database','databaseHost','databasePort'].some(key=>(guardBinding.targetBinding[key]??null)!==(target[key]??null)))fail('GUARD_TARGET_MISMATCH');
  if(guardBinding.historicalSource!==source||guardBinding.promotionSource!==currentCheckoutCommit)fail('GUARD_SOURCE_MISMATCH');
 if(!authorization||authorization.source!==currentCheckoutCommit||authorization.historicalSource!==source||authorization.checkoutCommit!==currentCheckoutCommit||authorization.exclusive!==true||authorization.validUntil===undefined||!Array.isArray(authorization.scope))fail('AUTHORIZATION_BINDING_REQUIRED');
 if(requireProtectedAuthorization){
  if(authorization.format!=='wms-single-owner-authorization/v1'||!authorization.scope.includes('PORTABLE_FOUNDATION_RELEASE'))fail('RELEASE_AUTHORIZATION_REQUIRED');
  if(!authorization.guardManifestSha256||authorization.guardManifestSha256!==guardPackage?.manifestSha256||guardPackage?.manifest?.approvalStatus!=='APPROVED'||guardPackage?.manifest?.releaseAuthorized!==true||guardPackage?.trust?.approvalStatus!=='APPROVED'||guardPackage?.trust?.releaseAuthorized!==true)fail('PROTECTED_GUARD_APPROVAL_REQUIRED');
  if(authorization[loadedAuthorization]!==true)fail('PROTECTED_AUTHORIZATION_REQUIRED');
  if(authorization.guardBindingSha256!==sha256(JSON.stringify(guardBinding)))fail('GUARD_AUTHORIZATION_BINDING_REQUIRED');
  for(const phase of phaseKeys)if(authorization.payloadSha256?.[phase]!==manifest.payloadSha256?.[phase]||authorization.payloadSha256?.[phase]!==sha256(payloads[phase]))fail('PAYLOAD_AUTHORIZATION_BINDING_REQUIRED');
 }else if(authorization.format!=='wms-portable-qualification-authorization/v1'||!authorization.scope.includes('PORTABLE_FOUNDATION_QUALIFICATION')||!localTarget)fail('QUALIFICATION_AUTHORIZATION_REQUIRED');
  if(authorization.target&&JSON.stringify(authorization.target)!==JSON.stringify(target))fail('AUTHORIZATION_TARGET_MISMATCH');
  const validUntil=Date.parse(authorization.validUntil);
  if(!Number.isFinite(validUntil)||validUntil<=now.getTime())fail('AUTHORIZATION_EXPIRED');
  if(authorization.advisoryOnly===true)fail('ADVISORY_AUTHORIZATION_NOT_SUFFICIENT');
  return {status:'PACKAGE_VALID_INACTIVE',source,target:target.projectRef,authorization:authorization.reference??null};
}

export const EXECUTOR_STEPS=Object.freeze([
  {name:'bootstrap-roles',transaction:true,action:'create bootstrap owner/deployer and four WMS roles; grant owner to deployer with ADMIN FALSE, SET TRUE, INHERIT FALSE'},
  {name:'bootstrap-policy',transaction:true,action:'capture and validate bootstrap policy'},
  {name:'bootstrap-h04b',transaction:true,action:'establish and verify the six provider-managed H04-B postgres membership edges through the approved grantor'},
  {name:'010',transaction:true,payload:'010',action:'apply portable WMS roles/ACL/policies; assert expected role presence'},
  {name:'grant-temp-owner-authority',transaction:true,action:'grant three WMS owners to postgres with ADMIN FALSE, SET TRUE, INHERIT TRUE; grant bounded WMS CREATE'},
  {name:'020',transaction:true,payload:'020',action:'apply portable shared helpers and ACL assertions'},
  {name:'030',transaction:true,payload:'030',action:'apply portable provisioning and ACL assertions'},
  {name:'040',transaction:true,payload:'040',action:'apply portable Issue #3 routines and ACL assertions'},
  {name:'revoke-temp-authority',transaction:true,action:'revoke exact grantor-specific temporary edges and CREATE; remove deployer edge; disable CREATEROLE; verify six H04-B edges'},
  {name:'postcleanup',transaction:true,action:'run exact postcleanup and recovery assertions'},
  {name:'independent-final-observation',transaction:false,action:'fresh-session catalog and durable evidence observation'},
]);

const timestamp=()=>new Date().toISOString();
async function durableRecord(durable,record){
  if(!durable?.write)fail('DURABLE_LEDGER_REQUIRED');
  await durable.write(record);
}
const recordDigest=record=>sha256(JSON.stringify(record));
async function transactionStep(client,step,payload,context){
  await client.begin(step.name);
  let commitAttempted=false;
  try{
    await client.guardBefore(step.name,context);
    if(step.name==='bootstrap-roles')await client.bootstrapRoles(context);
    else if(step.name==='bootstrap-policy')await client.captureBootstrapPolicy(context);
    else if(step.name==='bootstrap-h04b')await client.bootstrapH04B(context);
    else if(step.name==='grant-temp-owner-authority')await client.grantTemporaryAuthority(context);
    else if(step.name==='revoke-temp-authority')await client.revokeTemporaryAuthority(context);
    else if(step.name==='postcleanup')await client.postcleanup(context);
    else await client.applyPayload(step.name,payload,context);
    await client.assertRealtimeDeny(step.name,context);
    await client.assertWmsPostconditions(step.name,context);
    if(Date.parse(context.authorization.validUntil)<=Date.now())fail('AUTHORIZATION_EXPIRED_BEFORE_COMMIT');
    commitAttempted=true;
    await client.commit(step.name);
    return {committed:true};
  }catch(error){
    if(!commitAttempted)await client.rollback(step.name).catch(()=>{});
    else error=Object.assign(error,{code:error.code??'UNKNOWN_COMMIT_OUTCOME',unknownCommitOutcome:true});
    throw Object.assign(error,{committed:commitAttempted,phase:step.name});
  }
}

export function assertExecutionState({state}={}){
 if(!state)fail('STATE_CLASSIFICATION_REQUIRED');
 if(!['A','B'].includes(state))fail(state==='C'?'STATE_C_RECONCILIATION_ONLY':'STATE_D_UNKNOWN_OR_PARTIAL_FAIL_CLOSED');
 return state;
}

async function executePortableReleaseCore({manifest,payloads,guardBinding,guardPackage,source=BASE_SOURCE,target,authorization,client,durable,state,currentCheckoutCommit,requireProtectedAuthorization=false,now=new Date(),operationId=`portable-${Date.now()}`}={}){
 validateReleasePackage({manifest,payloads,guardBinding,guardPackage,source,target,authorization,currentCheckoutCommit,now,requireProtectedAuthorization});
  if(!client||!durable)fail('EXECUTOR_DEPENDENCIES_REQUIRED');
  if(typeof client.preflight!=='function'||typeof client.inspectState!=='function')fail('PROTECTED_STATE_ADAPTER_REQUIRED');
  await client.preflight({source,target,authorization,currentCheckoutCommit});
  const detected=await client.inspectState({candidateIds:manifest.candidateIds,source,target});
  const effectiveState=detected?.state??state;assertExecutionState({state:effectiveState});
  if(state!==undefined&&state!==effectiveState)fail('STATE_CLASSIFICATION_MISMATCH');
  const context={source,target,authorization,operationId,executor:RELEASE_FORMAT};
  const intent={format:'wms-portable-operation-intent/v1',operationId,status:'STARTED',source,target,authorizationReference:authorization.reference??null,createdAt:timestamp(),executorRequired:true};
  await durableRecord(durable,intent);
  const completed=[];
  let previousRecordSha256=recordDigest(intent);
  try{
    for(const step of EXECUTOR_STEPS){
      if(step.name==='independent-final-observation'){
        const phaseIntent={format:'wms-portable-phase-intent/v1',operationId,phase:step.name,status:'STARTED',previousRecordSha256,at:timestamp()};
        await durableRecord(durable,phaseIntent);previousRecordSha256=recordDigest(phaseIntent);
        await client.finalObservation(context);
        const record={operationId,phase:step.name,status:'OBSERVED',at:timestamp(),previousRecordSha256};await durableRecord(durable,record);previousRecordSha256=recordDigest(record);completed.push(record);continue;
      }
      if(Date.parse(authorization.validUntil)<=Date.now())fail('AUTHORIZATION_EXPIRED_DURING_EXECUTION');
      const phaseIntent={format:'wms-portable-phase-intent/v1',operationId,phase:step.name,status:'STARTED',previousRecordSha256,at:timestamp()};
      await durableRecord(durable,phaseIntent);previousRecordSha256=recordDigest(phaseIntent);
      const outcome=await transactionStep(client,step,step.payload?payloads[step.payload]:null,context);
      const record={operationId,phase:step.name,status:'COMMITTED',at:timestamp(),previousRecordSha256,payloadSha256:step.payload?sha256(payloads[step.payload]):null};
      // A commit is durable even if the evidence writer fails. Include it in
      // the in-memory chain before writing so the failure ledger cannot omit a
      // committed phase.
      completed.push(record);previousRecordSha256=recordDigest(record);
      await durableRecord(durable,record);
    }
    const protectedExecution=requireProtectedAuthorization===true;
    const receipt={format:'wms-portable-operation-receipt/v1',operationId,status:protectedExecution?'EXECUTED_PROTECTED_PATH':'QUALIFIED_LOCAL_ONLY',state:effectiveState,source,target,completedPhases:completed,releaseAuthorized:protectedExecution,hostedMutation:protectedExecution&&target.transport==='session-pooler'&&!String(target.projectRef).startsWith('local-'),createdAt:timestamp()};
    await durableRecord(durable,receipt);
    return receipt;
  }catch(error){
    const unknown=error.unknownCommitOutcome===true;
    let recovery={status:unknown?'DEFERRED_UNKNOWN_COMMIT':'NOT_REQUIRED',attempted:false};
    if(!unknown&&typeof client.recover==='function'&&completed.length){
      try{recovery=await client.recover({operationId,completedPhases:completed.map(x=>x.phase),reason:error.code??'EXECUTOR_FAILURE'});}catch(recoveryError){recovery={status:'RECOVERY_FAILED',attempted:true,errorCode:recoveryError.code??'RECOVERY_FAILURE'};}
    }
    const failure={format:'wms-portable-failure-ledger/v1',operationId,status:'FAILED_CLOSED',source,target,errorCode:error.code??'EXECUTOR_FAILURE',unknownCommitOutcome:unknown,committedPhase:error.committed===true?error.phase??null:null,completedPhases:completed.map(x=>x.phase),recovery,chainTailSha256:previousRecordSha256,at:timestamp()};
    await durableRecord(durable,failure);
    throw Object.assign(error,{operationId,completedPhases:completed.map(x=>x.phase),failureLedger:failure});
  }
}

export async function executePortableRelease(args={}){
  if(args.client?.kind!=='protected-pg-adapter')fail('PROTECTED_ADAPTER_REQUIRED');
  return executePortableReleaseCore({...args,requireProtectedAuthorization:true});
}

// Disposable PG17 A/B qualification only. This adapter is explicitly not a
// release path and rejects real target transport by construction.
export async function executePortableQualification(args={}){
  if(args.client?.kind!=='protected-pg-qualification-adapter')fail('QUALIFICATION_ADAPTER_REQUIRED');
 return executePortableReleaseCore({...args,requireProtectedAuthorization:false});
}

// Unit tests may exercise the ledger state machine with an in-memory adapter,
// but that adapter is never accepted by the production entry point.
export async function executePortableReleaseForTests(args={}){
 const client=args.client;
 const testClient=client?.preflight&&client?.inspectState?client:{...client,preflight:async()=>{},inspectState:async()=>({state:args.state??'A'})};
 return executePortableReleaseCore({...args,client:testClient,state:args.state??'A',currentCheckoutCommit:args.currentCheckoutCommit??'c'.repeat(40),requireProtectedAuthorization:false});
}

export function rejectOrdinaryRunnerInvocation({command,mode}={}){
  if(mode!=='mandatory-executor'||typeof command!=='string'||/\b(?:supabase\s+db\s+push|supabase\s+migration\s+(?:up|repair)|\bpsql\b|\bpg_restore\b)/i.test(command))fail('MANDATORY_EXECUTOR_REQUIRED','portable candidate requires the reviewed lifecycle executor');
  return {status:'EXECUTOR_MODE_REQUIRED'};
}

export function classifyState({installed=false,partial=false,drift=false,packageValid=true}={}){
  if(drift||partial)return 'D_UNKNOWN_OR_PARTIAL_FAIL_CLOSED';
  if(installed)return 'C_ALREADY_INSTALLED_RECONCILIATION_ONLY';
  if(!packageValid)return 'D_UNKNOWN_OR_PARTIAL_FAIL_CLOSED';
  return 'A_OR_B_FIRST_FOUNDATION_LIFECYCLE';
}

export function schemaProjection(){return {
  format:'wms-reviewed-schema-projection/v1',
  providerDefinitionsExcluded:true,
  rawCatalogSnapshotsExcluded:true,
  officialMigrations:OFFICIAL_MIGRATIONS.map(x=>x.id),
  WMSObjects:['wms schema','wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_provision_owner','four Issue #3 entry points','Foundation helper routines','WMS RLS policies'],
  externalContracts:['auth.users(id,raw_user_meta_data)','auth.uid()','auth.jwt()','auth.role()','auth.email()','realtime schema deny/reachability guard'],
  parityMethod:'object identity, owner, ACL, policy, trigger and invariant assertions; provider bodies remain external evidence',
};}

async function loadSources(){const sources={};for(const [phase,path] of Object.entries(SOURCE_PATHS))sources[phase]=await readFile(join(root,path),'utf8');return sources;}
function candidateIds(){return [...CANDIDATE_IDS];}
async function writeJson(path,value){await mkdir(dirname(path),{recursive:true});const temp=`${path}.tmp-${process.pid}`;await writeFile(temp,`${JSON.stringify(value,null,2)}\n`,{mode:0o600});await rename(temp,path);}
export async function renderCandidateDirectory(out){
  const sources=await loadSources();const rendered=renderPortablePayloads(sources);const guard={
    format:'wms-protected-target-guard-binding/v1',
    source:BASE_SOURCE,
    storage:'protected-external-only',
    status:'EXTERNAL_PROTECTED_BINDING_REQUIRED',
    rawBytesCommitted:false,
    containsProviderDefinitions:false,
    containsRawCatalogSnapshots:false,
    guards:'EXTERNAL_PROTECTED_HASHES_NOT_COMMITTED',
    requiredAt:['bootstrap-policy','before-010','before-020','before-030','before-040','postcleanup','independent-final-observation'],
  };
  const manifest=makeTransformationManifest({payloads:rendered.payloads,transformations:rendered.transformations,guardBinding:guard,candidateIds:candidateIds()});
  await mkdir(out,{recursive:true});
  for(const [phase,sql] of Object.entries(rendered.payloads))await writeFile(join(out,`${phase}.sql`),sql,{mode:0o644});
  await writeJson(join(out,'transformation-manifest.json'),manifest);
  await writeJson(join(out,'guard-binding.example.json'),{...guard,guards:{preflightSha256:'EXTERNAL_PROTECTED_HASH',postcleanupSha256:'EXTERNAL_PROTECTED_HASH',policySha256:'EXTERNAL_PROTECTED_HASH',realtimeSha256:'EXTERNAL_PROTECTED_HASH'}});
  await writeJson(join(out,'schema-projection.json'),schemaProjection());
  return manifest;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)&&process.argv[2]==='--render'){
  const manifest=await renderCandidateDirectory(resolve(process.argv[3]??join(root,'database/promotions/issue3-foundation')));
  console.log(JSON.stringify({status:'INACTIVE_CANDIDATE_RENDERED',source:manifest.source,candidateIds:manifest.candidateIds,activeMigrationPath:false}));
}
