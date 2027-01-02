// Protected, PostgreSQL-backed adapter for the inactive portable lifecycle.
// The adapter is deliberately separate from the package renderer: payloads are
// portable, while guard bytes and target identity are loaded from an external
// protected package and verified before any mutation.
import {createHash} from 'node:crypto';
import {lstat,readFile,realpath} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {cleanupPostconditionsSql} from './materialize-foundation-candidate.mjs';
import {doContainsDynamicMutation,splitSqlStatements} from './sql-statement-groups.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const fail=code=>{throw Object.assign(new Error(code),{code})};
const qi=value=>`"${String(value).replaceAll('"','""')}"`;
const guardName=(step,stage='pre')=>{if(step==='bootstrap-roles'||step==='bootstrap-policy'||step==='bootstrap-h04b')return 'bootstrap';if(step==='grant-temp-owner-authority')return 'post-010';if(step==='revoke-temp-authority')return 'post-040';if(step==='postcleanup')return 'postcleanup';if(step==='independent-final-observation')return 'final';return stage==='post'?`post-${step}`:step;};
const requiredChecks=Object.freeze(['bootstrap','010','020','030','040','post-010','post-020','post-030','post-040','postcleanup','final']);
const repoRoot=resolve(fileURLToPath(new URL('../../',import.meta.url)));
const loadedGuard=Symbol('loaded-protected-guard');
const assertHex=value=>typeof value==='string'&&/^[a-f0-9]{64}$/u.test(value);
const sameTarget=(a,b)=>['projectRef','transport','tlsPolicy','database','databaseHost','databasePort'].every(key=>(a?.[key]??null)===(b?.[key]??null));

export function classifyCatalogState({catalog={},candidateIds=[],wmsRoles=[]}={}){
 const candidateMigrations=Number(catalog.candidate_migrations??0);
 const wmsSchema=Number(catalog.wms_schema??0);
 const wmsRoleCount=Number(catalog.wms_roles??0);
 const installedRoutines=Number(catalog.installed_issue3_routines??0);
 const installedEffectVerified=wmsSchema===1&&wmsRoleCount===wmsRoles.length&&wmsRoles.length===4&&installedRoutines===4;
 if(installedEffectVerified){
  const historyReconciled=candidateIds.length>0&&candidateMigrations===candidateIds.length;
  return {state:'C',classification:historyReconciled?'C_ALREADY_INSTALLED_RECONCILIATION_ONLY':'C_ALREADY_INSTALLED_UNRECONCILED_HISTORY',historyReconciled,installedEffectVerified};
 }
 if(candidateMigrations>0||wmsSchema>0||wmsRoleCount>0||installedRoutines>0)return {state:'D',classification:'D_UNKNOWN_OR_PARTIAL_FAIL_CLOSED',historyReconciled:false,installedEffectVerified:false};
 return null;
}

async function assertTrustedPath(path,{directory=false}={}){
 const requested=resolve(path);
 const initial=await lstat(requested).catch(()=>fail('GUARD_PATH_MISSING'));
 if(initial.isSymbolicLink()||(!directory&&!initial.isFile())||(directory&&!initial.isDirectory()))fail('GUARD_PATH_NOT_REGULAR');
 const actual=await realpath(requested).catch(()=>fail('GUARD_PATH_MISSING'));
 if(actual===repoRoot||actual.startsWith(`${repoRoot}${sep}`))fail('GUARD_MUST_BE_EXTERNAL');
 const runnerTemp=process.env.RUNNER_TEMP?resolve(process.env.RUNNER_TEMP):null;
 let cursor=requested;
 while(cursor&&cursor!==sep){
  const stat=await lstat(cursor).catch(()=>fail('GUARD_PATH_MISSING'));
  if(stat.isSymbolicLink())fail('GUARD_PATH_SYMLINK');
  const trustedRunnerParent=runnerTemp&&stat.isDirectory()&&(cursor===runnerTemp||cursor.startsWith(`${runnerTemp}${sep}`)||runnerTemp.startsWith(`${cursor}${sep}`));
  // Protected artifacts may live below a root-owned, non-writable system
  // ancestor such as /home. Require ownership for the artifact and protected
  // directories themselves, while allowing only non-writable shared
  // ancestors; writable unowned ancestors remain fail-closed.
  const sharedReadOnlyAncestor=stat.isDirectory()&&(stat.mode&0o022)===0;
  if(process.getuid&&stat.uid!==process.getuid()&&!trustedRunnerParent&&!sharedReadOnlyAncestor&&!(stat.isDirectory()&&(stat.mode&0o1000)!==0&&(stat.mode&0o002)!==0))fail('GUARD_OWNER_MISMATCH');
  if((stat.mode&0o022)!==0&&!(stat.isDirectory()&&(stat.mode&0o1000)!==0))fail('GUARD_WRITABLE_BY_OTHER');
  const parent=resolve(cursor,'..');if(parent===cursor)break;cursor=parent;
 }
 return actual;
}

function assertGuardSql(name,sql){
 if(typeof sql!=='string'||!sql.trim())fail(`GUARD_EMPTY_${name}`);
 // Check statement heads, not arbitrary words in catalog JSON/string literals.
 // DO bodies remain read-only only when they contain no dynamic EXECUTE.
 for(const statement of splitSqlStatements(sql)){
  const clean=statement.text.replace(/--[^\n]*(?:\n|$)/gu,' ').replace(/\/\*[\s\S]*?\*\//gu,' ').trim();
  if(/^(?:BEGIN|COMMIT|ROLLBACK|START\s+TRANSACTION)\s*;/iu.test(clean))fail(`GUARD_TRANSACTION_ESCAPE_${name}`);
  if(/^DO\b/iu.test(clean)){if(doContainsDynamicMutation(clean))fail(`GUARD_DYNAMIC_MUTATION_${name}`);continue;}
  if(/^(?:CREATE|ALTER|DROP|GRANT|REVOKE|INSERT|UPDATE|DELETE|TRUNCATE|VACUUM|COPY)\b/iu.test(clean))fail(`GUARD_MUTATION_${name}`);
 }
 return sql;
}

export async function loadProtectedGuardPackage({directory,source,promotionSource,target,allowApproved=false}={}){
 if(typeof directory!=='string'||!directory.startsWith('/')||directory.includes(`${sep}.git${sep}`))fail('GUARD_DIRECTORY_REQUIRED');
 const base=await assertTrustedPath(directory,{directory:true});
 const manifestPath=resolve(base,'guard-package.json');
 await assertTrustedPath(manifestPath);
 const manifestBytes=await readFile(manifestPath);const manifest=JSON.parse(manifestBytes.toString('utf8'));
 const unapproved=manifest.approvalStatus==='UNAPPROVED'&&manifest.releaseAuthorized===false;const approved=manifest.approvalStatus==='APPROVED'&&manifest.releaseAuthorized===true;
 if(manifest.format!=='wms-protected-guard-package/v1'||manifest.source!==source||manifest.promotionSource!==promotionSource||manifest.status!=='PROTECTED_EXTERNAL'||(!unapproved&&!(allowApproved&&approved))||!manifest.guardBinding)fail('GUARD_PACKAGE_BINDING');
 if(!manifest.target||!sameTarget(manifest.target,target))fail('GUARD_TARGET_MISMATCH');
 const trustPath=resolve(base,'trust-anchor.json');await assertTrustedPath(trustPath);const trust=JSON.parse(await readFile(trustPath,'utf8'));
 if(trust.format!=='wms-protected-guard-trust/v1'||trust.source!==source||trust.promotionSource!==promotionSource||JSON.stringify(trust.target)!==JSON.stringify(manifest.target)||trust.manifestSha256!==sha(manifestBytes)||(unapproved?(trust.approvalStatus!=='UNAPPROVED'||trust.releaseAuthorized!==false):(trust.approvalStatus!=='APPROVED'||trust.releaseAuthorized!==true)))fail('GUARD_TRUST_ANCHOR_MISMATCH');
 if(!Array.isArray(trust.requiredChecks)||JSON.stringify(trust.requiredChecks)!==JSON.stringify(requiredChecks))fail('GUARD_CHECK_SET_MISMATCH');
 const checks={};
 if(JSON.stringify(Object.keys(manifest.checks??{}).sort())!==JSON.stringify([...requiredChecks].sort()))fail('GUARD_CHECK_SET_MISMATCH');
 for(const name of requiredChecks){const entry=manifest.checks[name];
  if(!entry||entry.checkName!==name||typeof entry.path!=='string'||!/^[a-f0-9]{64}$/.test(entry.sha256)||typeof entry.sourcePhase!=='string'||typeof entry.checkpoint!=='string'||!Array.isArray(entry.statementHashes)||entry.statementCount!==entry.statementHashes.length||entry.statementCount<1||entry.statementHashes.some(hash=>!assertHex(hash)))fail('GUARD_HASH_REQUIRED');
  const path=resolve(base,entry.path);if(!path.startsWith(base+sep))fail('GUARD_PATH_INVALID');
  await assertTrustedPath(path);const bytes=await readFile(path);if(sha(bytes)!==entry.sha256)fail('GUARD_HASH_MISMATCH');checks[name]=bytes.toString('utf8');assertGuardSql(name,checks[name]);
 }
 const mapping=manifest.guardBinding.checkHashes;if(!mapping||JSON.stringify(Object.keys(mapping).sort())!==JSON.stringify([...requiredChecks].sort()))fail('GUARD_BINDING_HASH_MISMATCH');
 for(const name of requiredChecks)if(mapping[name]!==manifest.checks[name].sha256)fail('GUARD_BINDING_HASH_MISMATCH');
 for(const key of ['preflightSha256','postcleanupSha256','policySha256','realtimeSha256'])if(!assertHex(manifest.guardBinding.guards?.[key])||!requiredChecks.some(name=>manifest.checks[name].sha256===manifest.guardBinding.guards[key]))fail('GUARD_BINDING_HASH_MISMATCH');
 if(JSON.stringify(Object.keys(manifest.checkpoints??{}).sort())!==JSON.stringify([...requiredChecks].sort()))fail('GUARD_CHECKPOINT_MAPPING_REQUIRED');
 for(const name of requiredChecks){const checkpoint=manifest.checkpoints[name];const entry=manifest.checks[name];if(!checkpoint||checkpoint.checkName!==name||checkpoint.sourcePhase!==entry.sourcePhase||checkpoint.checkpoint!==entry.checkpoint||checkpoint.hash!==entry.sha256||checkpoint.state!==entry.state||JSON.stringify(checkpoint.sourceOrdinals)!==JSON.stringify(entry.sourceOrdinals)||JSON.stringify(checkpoint.checkpointOrder)!==JSON.stringify(entry.checkpointOrder))fail('GUARD_CHECKPOINT_MAPPING_REQUIRED');}
 const statementMap=manifest.statementMap;
 const syntheticStatementMap=statementMap?.provenance==='LOCAL_SYNTHETIC_QUALIFICATION'&&statementMap.completeStatementCoverage===false;
 if(!statementMap||statementMap.format!=='wms-e6-checkpoint-map/v1'||(!syntheticStatementMap&&(statementMap.provenance!=='SOURCE_DERIVED_RECONSTRUCTION'||statementMap.completeStatementCoverage!==true))||!Array.isArray(statementMap.entries)||statementMap.entries.length===0)fail('GUARD_STATEMENT_MAP_REQUIRED');
 const statementChecks=Array.isArray(manifest.statementChecks)?manifest.statementChecks:null;
 if(!syntheticStatementMap&&(!statementChecks||statementChecks.length!==statementMap.entries.length))fail('GUARD_STATEMENT_MAP_REQUIRED');
 const loadedStatementChecks=[];
 const mappedKeys=new Set();let lastOrder=0;
 if(syntheticStatementMap){for(const item of statementMap.entries){if(!item||typeof item.phase!=='string'||!Number.isInteger(item.ordinal)||typeof item.checkName!=='string'||!requiredChecks.includes(item.checkName)||!Number.isInteger(item.checkpointOrder)||item.checkpointOrder<=lastOrder)fail('GUARD_STATEMENT_MAP_INVALID');const key=`${item.phase}:${item.ordinal}`;if(mappedKeys.has(key))fail('GUARD_STATEMENT_MAP_DUPLICATE');mappedKeys.add(key);lastOrder=item.checkpointOrder;}}
 if(syntheticStatementMap&&statementChecks){for(const statement of statementChecks){if(typeof statement.statementId!=='string'||typeof statement.path!=='string'||!/^[a-f0-9]{64}$/.test(statement.sha256))fail('GUARD_STATEMENT_CHECK_BINDING');const statementPath=resolve(base,statement.path);if(!statementPath.startsWith(base+sep))fail('GUARD_PATH_INVALID');await assertTrustedPath(statementPath);const statementBytes=await readFile(statementPath);if(sha(statementBytes)!==statement.sha256)fail('GUARD_STATEMENT_HASH_MISMATCH');assertGuardSql(statement.checkName,statementBytes.toString('utf8'));loadedStatementChecks.push({...statement,sql:statementBytes.toString('utf8')});}}
 if(!syntheticStatementMap)for(const item of statementMap.entries){if(!item||typeof item.phase!=='string'||!Number.isInteger(item.ordinal)||!/^[a-f0-9]{64}$/.test(item.sha256)||!Number.isInteger(item.start)||!Number.isInteger(item.end)||item.start<0||item.end<item.start||typeof item.checkName!=='string'||!requiredChecks.includes(item.checkName)||typeof item.checkpoint!=='string'||typeof item.state!=='string'||!Number.isInteger(item.checkpointOrder)||item.checkpointOrder<=lastOrder||!['pre-010','before-phase','after-payload','after-postcleanup','final-observation'].includes(item.execution)||(item.checkName==='bootstrap'&&item.execution!=='pre-010')||(item.execution==='pre-010'&&(item.checkName!=='bootstrap'||item.phase!=='010'||item.currentPhase!==undefined||item.currentAfterOrdinal!==undefined)))fail('GUARD_STATEMENT_MAP_INVALID');const key=`${item.phase}:${item.ordinal}`;if(mappedKeys.has(key))fail('GUARD_STATEMENT_MAP_DUPLICATE');mappedKeys.add(key);lastOrder=item.checkpointOrder;const entry=manifest.checks[item.checkName];if(entry.sourcePhase!==item.phase||!entry.sourceOrdinals.includes(item.ordinal)||!entry.statementHashes.includes(item.sha256)||entry.checkpoint!==item.checkpoint||entry.state!==item.state)fail('GUARD_STATEMENT_MAP_BINDING');const statement=statementChecks.find(candidate=>candidate.statementId===key);if(!statement||statement.path!==item.path||statement.sha256!==item.guardFileSha256||statement.checkpointOrder!==item.checkpointOrder||statement.execution!==item.execution)fail('GUARD_STATEMENT_CHECK_BINDING');const statementPath=resolve(base,statement.path);if(!statementPath.startsWith(base+sep))fail('GUARD_PATH_INVALID');await assertTrustedPath(statementPath);const statementBytes=await readFile(statementPath);if(sha(statementBytes)!==statement.sha256)fail('GUARD_STATEMENT_HASH_MISMATCH');assertGuardSql(`${item.checkName}-${item.checkpointOrder}`,statementBytes.toString('utf8'));loadedStatementChecks.push({...statement,sql:statementBytes.toString('utf8')});}
 return Object.freeze({manifest,checks,base,statementMap,statementChecks:loadedStatementChecks,trust,manifestSha256:sha(manifestBytes),loadedFromDisk:true,[loadedGuard]:true});
}

export function assertGuardIdentity({guardPackage,source,target,guardBinding}){
 if(!guardPackage?.manifest||guardPackage[loadedGuard]!==true||guardPackage.loadedFromDisk!==true)fail('GUARD_PACKAGE_NOT_LOADED');
 if(guardPackage.manifest.source!==source)fail('GUARD_SOURCE_MISMATCH');
 const actual=guardPackage.manifest.target;
 if(!actual||!sameTarget(actual,target))fail('GUARD_TARGET_MISMATCH');
 if(guardBinding&&JSON.stringify(guardPackage.manifest.guardBinding)!==JSON.stringify(guardBinding))fail('GUARD_BINDING_MISMATCH');
 for(const required of requiredChecks){if(typeof guardPackage.checks?.[required]!=='string')fail(`GUARD_MISSING_${required}`);assertGuardSql(required,guardPackage.checks[required]);}
 return true;
}

async function membershipRows(db,roles){
 const result=await db.query(`SELECT r.rolname AS role,mr.rolname AS member,gr.rolname AS grantor,m.admin_option AS admin,m.set_option AS set,m.inherit_option AS inherit
   FROM pg_catalog.pg_auth_members m JOIN pg_catalog.pg_roles r ON r.oid=m.roleid JOIN pg_catalog.pg_roles mr ON mr.oid=m.member JOIN pg_catalog.pg_roles gr ON gr.oid=m.grantor
   WHERE r.rolname=ANY($1::text[]) AND mr.rolname='postgres' ORDER BY 1,2,3`,[roles]);
 return result.rows;
}

export async function establishLocalH04BFixture({grantorClient,plan}={}){
 if(typeof grantorClient!=='function')fail('LOCAL_H04B_GRANTOR_REQUIRED');
 const grantor=await grantorClient();try{
  const identity=(await grantor.query('SELECT current_user AS user')).rows[0]?.user;if(identity!=='supabase_admin')fail(`LOCAL_H04B_GRANTOR_IDENTITY:${identity}`);
  for(const role of [...plan.wmsRoles,plan.owner,plan.deployer])await grantor.query(`GRANT ${qi(role)} TO postgres WITH ADMIN TRUE, INHERIT FALSE, SET FALSE`);
 }finally{await grantor.end().catch(()=>{});}
 return {status:'LOCAL_FIXTURE_H04B_ESTABLISHED',grantor:'supabase_admin',roles:[...plan.wmsRoles,plan.owner,plan.deployer]};
}

export function createPostgresReleaseAdapter({client,freshClient,guardPackage,guardBinding,source,target,plan,localQualification=false}){
 if(!client?.query||typeof freshClient!=='function')fail('PG_ADAPTER_DEPENDENCIES_REQUIRED');
 assertGuardIdentity({guardPackage,guardBinding,source,target});
 const query=(text,values)=>client.query(text,values);
 const ownerRoles=plan.ownerRoles;
 const wmsRoles=plan.wmsRoles;
 if(!Array.isArray(ownerRoles)||ownerRoles.length!==3||!Array.isArray(wmsRoles)||wmsRoles.length!==4)fail('ROLE_PLAN_REQUIRED');
 const expectedH04B=new Set([...wmsRoles,plan.owner,plan.deployer].map(role=>`${role}|postgres|supabase_admin|true|false|false`));
 const expectedRoles=[...expectedH04B].map(x=>x.split('|')[0]);
 const exactMemberships=async(db=client)=>{
  const rows=await membershipRows(db,expectedRoles);
  const actual=new Set(rows.map(row=>`${row.role}|${row.member}|${row.grantor}|${row.admin}|${row.set}|${row.inherit}`));
  if(actual.size!==expectedH04B.size||[...expectedH04B].some(x=>!actual.has(x)))fail('H04B_MEMBERSHIP_MISMATCH');
  return rows;
 };
 let sessionUser=null;
 const runGuard=async(db,step,stage='pre')=>{const name=guardName(step,stage);const sql=guardPackage.checks[name];if(typeof sql!=='string'||!sql.trim())fail(`GUARD_MISSING_${name}`);await db.query(sql);};
 const assertNoTemporaryAuthority=async(db)=>{
  const temp=ownerRoles.length===0?[]:await membershipRows(db,ownerRoles);
  const retained=new Set(ownerRoles.map(role=>`${role}|postgres|supabase_admin|true|false|false`));
  if(temp.some(row=>!retained.has(`${row.role}|${row.member}|${row.grantor}|${row.admin}|${row.set}|${row.inherit}`)))fail('TEMPORARY_MEMBERSHIP_RESIDUAL');
  const create=(await db.query("SELECT EXISTS(SELECT FROM pg_catalog.pg_roles r WHERE r.rolname=$1 AND r.rolcreaterole) AS create_role",[plan.deployer])).rows[0]?.create_role;
  if(create)fail('DEPLOYER_CREATEROLE_RESIDUAL');
  const ownerEdge=(await db.query("SELECT EXISTS(SELECT FROM pg_catalog.pg_auth_members m WHERE m.roleid=(SELECT oid FROM pg_catalog.pg_roles WHERE rolname=$1) AND m.member=(SELECT oid FROM pg_catalog.pg_roles WHERE rolname=$2)) AS present",[plan.owner,plan.deployer])).rows[0]?.present;
  if(ownerEdge)fail('DEPLOYER_OWNER_EDGE_RESIDUAL');
 };
 const roleFlags=async()=>{
  const result=await query("SELECT rolname,rolcanlogin,rolsuper,rolbypassrls,rolcreatedb,rolcreaterole,rolinherit FROM pg_catalog.pg_roles WHERE rolname=ANY($1::text[])",[wmsRoles]);
  if(result.rows.length!==wmsRoles.length||result.rows.some(row=>row.rolsuper||row.rolbypassrls||row.rolcreatedb||row.rolcreaterole||row.rolinherit||row.rolcanlogin!==(row.rolname==='wms_app_runtime')))fail('WMS_ROLE_FLAGS');
 };
 const hasStatementMap=Array.isArray(guardPackage.statementChecks)&&guardPackage.statementChecks.length>0;
 const dispatchTrace=[];
 const runMappedGuard=async(db,name,{execution,currentPhase,currentAfterOrdinal,dispatchStep}={})=>{
  if(!hasStatementMap)return false;
  const statements=guardPackage.statementChecks.filter(statement=>statement.checkName===name&&statement.execution===execution&&(currentPhase===undefined||statement.currentPhase===currentPhase)&&(currentAfterOrdinal===undefined||statement.currentAfterOrdinal===currentAfterOrdinal)).sort((a,b)=>a.checkpointOrder-b.checkpointOrder);
  for(const statement of statements){await db.query(statement.sql);dispatchTrace.push({checkName:name,statementId:statement.statementId,checkpointOrder:statement.checkpointOrder,execution,dispatchStep:dispatchStep??currentPhase??(execution==='final-observation'?'independent-final-observation':execution),currentPhase:statement.currentPhase,currentAfterOrdinal:statement.currentAfterOrdinal});}
  return statements.length>0;
 };
 return {
  kind:localQualification?'protected-pg-qualification-adapter':'protected-pg-adapter',
  preflight:async()=>{
   const stream=client.connection?.stream;
   const encrypted=Boolean(stream?.encrypted);const authorized=stream?.authorized===true&&stream?.authorizationError==null;
   if(localQualification){if(target.tlsPolicy!=='fixture-no-tls'||!target.projectRef.startsWith('local-')||encrypted)fail('LOCAL_FIXTURE_TRANSPORT_MISMATCH');}
   else if(target.transport!=='session-pooler'||target.tlsPolicy!=='verify-full'||target.database!=='postgres'||String(target.databasePort)!=='5432'||!encrypted||!authorized)fail('TLS_VERIFY_FULL_REQUIRED');
   const identity=(await query("SELECT current_user AS current_user,session_user AS session_user,current_database() AS database,pg_catalog.current_setting('transaction_read_only') AS read_only")).rows[0];
   sessionUser=identity?.current_user;
   if(!sessionUser||sessionUser!== (plan.executorRole??'postgres')||identity.session_user!==sessionUser||identity.database!==(target.database??'postgres')||identity.read_only!=='off')fail('EXECUTOR_SESSION_BINDING');
   if(target.tlsPolicy==='verify-full'&&(client.connectionParameters?.host!==target.databaseHost||String(client.connectionParameters?.port??'5432')!==String(target.databasePort)))fail('TARGET_HOST_MISMATCH');
   return {status:'SESSION_BOUND',identity,transport:localQualification?'LOCAL_PLAIN_FIXTURE':'TLS_VERIFY_FULL'};
  },
  inspectState:async({candidateIds=[]}={})=>{
   const row=(await query(`SELECT
    (SELECT count(*)::int FROM pg_catalog.pg_namespace WHERE nspname='wms') AS wms_schema,
    (SELECT count(*)::int FROM pg_catalog.pg_roles WHERE rolname=ANY($1::text[])) AS wms_roles,
    (SELECT count(*)::int FROM supabase_migrations.schema_migrations WHERE version=ANY($2::text[])) AS candidate_migrations,
    (SELECT count(*)::int FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='wms' AND p.proname IN ('get_my_profile','assert_workshop_owner','create_workshop','set_workshop_banner')) AS installed_issue3_routines,
    (SELECT count(*)::int FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('users','workshops','registrations')) AS business_tables`,[wmsRoles,candidateIds])).rows[0];
   const classified=classifyCatalogState({catalog:row,candidateIds,wmsRoles});
   if(classified)return {...classified,catalog:row};
   const data=(await query("SELECT (SELECT count(*)::int FROM public.users) AS users,(SELECT count(*)::int FROM public.workshops) AS workshops,(SELECT count(*)::int FROM public.registrations) AS registrations")).rows[0];
   return {state:Number(data.users)+Number(data.workshops)+Number(data.registrations)>0?'B':'A',classification:'FIRST_FOUNDATION_LIFECYCLE',catalog:{...row,data}};
  },
  begin:async step=>query(`BEGIN ISOLATION LEVEL REPEATABLE READ`),
  commit:async()=>query('COMMIT'),
  rollback:async()=>query('ROLLBACK'),
  guardBefore:async step=>{
   if(step==='010'){
    const rows=(await query("SELECT r.rolname AS role,mr.rolname AS member,gr.rolname AS grantor,m.admin_option AS admin,m.set_option AS set,m.inherit_option AS inherit FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.roleid JOIN pg_roles mr ON mr.oid=m.member JOIN pg_roles gr ON gr.oid=m.grantor WHERE r.rolname=ANY($1::text[]) AND mr.rolname='postgres' ORDER BY 1",[[...wmsRoles,plan.owner,plan.deployer]])).rows;
    const actual=new Set(rows.map(row=>`${row.role}|${row.member}|${row.grantor}|${row.admin}|${row.set}|${row.inherit}`));
    if(actual.size!==expectedH04B.size||[...expectedH04B].some(x=>!actual.has(x)))fail(`H04B_BOOTSTRAP_MISMATCH:${JSON.stringify(rows)}`);
    if(hasStatementMap)await runMappedGuard(client,'bootstrap',{execution:'pre-010',dispatchStep:step});
    else await runGuard(client,step);
    return;
   }
   if(hasStatementMap){if(['020','030','040'].includes(step))await runMappedGuard(client,step,{execution:'before-phase',dispatchStep:step});}
   else await runGuard(client,step);
  },
  bootstrapRoles:async()=>{
   await query(`CREATE ROLE ${qi(plan.owner)} NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS`);
   await query(`CREATE ROLE ${qi(plan.deployer)} LOGIN NOSUPERUSER NOCREATEDB CREATEROLE NOINHERIT NOBYPASSRLS`);
   for(const role of wmsRoles)await query(`CREATE ROLE ${qi(role)} ${role==='wms_app_runtime'?'LOGIN':'NOLOGIN'} NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS`);
   const managed=(await query("SELECT rolsuper,rolcanlogin FROM pg_catalog.pg_roles WHERE rolname='supabase_admin'")).rows[0];
   if(!managed?.rolsuper||!managed?.rolcanlogin)fail('MANAGED_ADMIN_CONTRACT_MISMATCH');
   await query(`GRANT ${qi(plan.owner)} TO ${qi(plan.deployer)} WITH ADMIN FALSE, INHERIT FALSE, SET TRUE`);
  },
  captureBootstrapPolicy:async()=>{
   const row=(await query(`SELECT admin_option,inherit_option,set_option FROM pg_catalog.pg_auth_members WHERE roleid=(SELECT oid FROM pg_roles WHERE rolname=$1) AND member=(SELECT oid FROM pg_roles WHERE rolname=$2)`,[plan.owner,plan.deployer])).rows[0];
   if(!row||row.admin_option||row.inherit_option||!row.set_option)fail('BOOTSTRAP_EDGE_MISMATCH');
  },
  bootstrapH04B:async()=>{
   // Provider-managed H04-B membership is an external prerequisite on the
   // real path. Only the disposable qualification runner may create it.
   if(localQualification&&typeof plan.establishH04B==='function')await plan.establishH04B();
   await exactMemberships();
  },
  grantTemporaryAuthority:async()=>{
   if(!sessionUser)fail('EXECUTOR_SESSION_NOT_BOUND');
   for(const role of ownerRoles){await query(`GRANT ${qi(role)} TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET TRUE`);await query(`GRANT CREATE ON SCHEMA wms TO ${qi(role)}`);}
  },
  applyPayload:async(step,payload)=>{if(typeof payload!=='string'||/^\s*BEGIN;|\bCOMMIT;\s*$/m.test(payload))fail('PAYLOAD_TRANSACTION_ESCAPE');if(!hasStatementMap){await query(payload);return;}const statements=splitSqlStatements(payload);for(const [index,statement] of statements.entries()){await query(statement.text);const ordinal=index+1;for(const name of [step,`post-${step}`])await runMappedGuard(client,name,{execution:'after-payload',currentPhase:step,currentAfterOrdinal:ordinal});}},
  assertRealtimeDeny:async step=>{if(hasStatementMap){if(step==='postcleanup')await runMappedGuard(client,'postcleanup',{execution:'after-postcleanup'});return;}await runGuard(client,step,step.match(/^(010|020|030|040)$/u)?'post':'pre');},
  assertWmsPostconditions:async step=>{await roleFlags();if(step==='020'){
    const row=(await query("SELECT count(*)::int AS n FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='wms' AND p.proname IN ('trim_input','lock_actor','project_workshop')")).rows[0];if(row.n!==3)fail('HELPER_POSTCONDITION');
   }if(step==='030'){
    const row=(await query("SELECT count(*)::int AS n FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid WHERE c.oid='auth.users'::regclass AND t.tgname='on_auth_user_created'")).rows[0];if(row.n!==1)fail('PROVISIONING_POSTCONDITION');
   }if(step==='040'){
    const row=(await query("SELECT count(*)::int AS n FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='wms' AND p.proname IN ('get_my_profile','assert_workshop_owner','create_workshop','set_workshop_banner')")).rows[0];if(row.n!==4)fail('ISSUE3_POSTCONDITION');
   }},
  revokeTemporaryAuthority:async()=>{
   if(!sessionUser)fail('EXECUTOR_SESSION_NOT_BOUND');
   for(const role of ownerRoles){await query(`REVOKE CREATE ON SCHEMA wms FROM ${qi(role)}`);await query(`REVOKE ${qi(role)} FROM postgres GRANTED BY ${qi(sessionUser)}`);}
   await query(`REVOKE ${qi(plan.owner)} FROM ${qi(plan.deployer)}`);await query(`ALTER ROLE ${qi(plan.deployer)} NOCREATEROLE`);await exactMemberships();await assertNoTemporaryAuthority(client);
  },
  recover:async()=>{
   const revoked=[];const failed=[];
   for(const role of ownerRoles){for(const sql of [`REVOKE CREATE ON SCHEMA wms FROM ${qi(role)}`,`REVOKE ${qi(role)} FROM postgres GRANTED BY ${qi(sessionUser??'postgres')}`]){try{await query(sql);revoked.push(sql);}catch(error){failed.push({sql,code:error.code??'RECOVERY_ERROR'});}}}
   for(const sql of [`REVOKE ${qi(plan.owner)} FROM ${qi(plan.deployer)}`,`ALTER ROLE ${qi(plan.deployer)} NOCREATEROLE`]){try{await query(sql);revoked.push(sql);}catch(error){failed.push({sql,code:error.code??'RECOVERY_ERROR'});}}
   const observer=await freshClient();try{await assertNoTemporaryAuthority(observer);await exactMemberships(observer);}finally{await observer.end().catch(()=>{});}
   if(failed.length)fail('RECOVERY_NOT_VERIFIED');
   return {status:'RECOVERY_VERIFIED',attempted:true,revoked};
  },
  postcleanup:async()=>{await query(cleanupPostconditionsSql);},
  finalObservation:async()=>{
   const observer=await freshClient();try{
    const observerStream=observer.connection?.stream;if(!localQualification&&(!observerStream?.encrypted||observerStream.authorized!==true||observerStream.authorizationError!=null))fail('FINAL_OBSERVER_TLS_REQUIRED');
    const observerIdentity=(await observer.query("SELECT current_user AS current_user,session_user AS session_user,current_database() AS database,pg_catalog.current_setting('transaction_read_only') AS read_only")).rows[0];
    if(observerIdentity?.current_user!==(plan.executorRole??'postgres')||observerIdentity?.session_user!==observerIdentity?.current_user||observerIdentity?.database!==(target.database??'postgres')||observerIdentity?.read_only!=='off')fail('FINAL_OBSERVER_IDENTITY_MISMATCH');
    const row=(await observer.query("SELECT count(*)::int AS n FROM pg_roles WHERE rolname=ANY($1::text[])",[wmsRoles])).rows[0];if(row.n!==4)fail('FINAL_ROLE_OBSERVATION');
    const memberships=(await observer.query("SELECT count(*)::int AS n FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.roleid JOIN pg_roles mr ON mr.oid=m.member WHERE r.rolname=ANY($1::text[]) AND mr.rolname='postgres'",[[...wmsRoles,plan.owner,plan.deployer]])).rows[0];if(memberships.n!==6)fail('FINAL_H04B_OBSERVATION');
    await assertNoTemporaryAuthority(observer);await exactMemberships(observer);if(hasStatementMap)await runMappedGuard(observer,'final',{execution:'final-observation'});else await runGuard(observer,'independent-final-observation');
   }finally{await observer.end().catch(()=>{});}
  },
  checkpointDispatch:()=>dispatchTrace.map(entry=>({...entry})),
 };
}
