// Protected, PostgreSQL-backed adapter for the inactive portable lifecycle.
// The adapter is deliberately separate from the package renderer: payloads are
// portable, while guard bytes and target identity are loaded from an external
// protected package and verified before any mutation.
import {createHash} from 'node:crypto';
import {lstat,readFile,realpath} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {cleanupPostconditionsSql} from './materialize-foundation-candidate.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const fail=code=>{throw Object.assign(new Error(code),{code})};
const qi=value=>`"${String(value).replaceAll('"','""')}"`;
const guardName=step=>step==='bootstrap-roles'||step==='bootstrap-policy'||step==='bootstrap-h04b'?'bootstrap':step==='postcleanup'?'postcleanup':step==='independent-final-observation'?'final':step;

export async function loadProtectedGuardPackage({directory,source,target}={}){
 if(typeof directory!=='string'||!directory.startsWith('/')||directory.includes(`${sep}.git${sep}`))fail('GUARD_DIRECTORY_REQUIRED');
 const base=await realpath(directory).catch(()=>fail('GUARD_DIRECTORY_MISSING'));
 const manifestPath=resolve(base,'guard-package.json');
 const manifest=JSON.parse(await readFile(manifestPath,'utf8'));
 if(manifest.format!=='wms-protected-guard-package/v1'||manifest.source!==source||manifest.status!=='PROTECTED_EXTERNAL'||!manifest.guardBinding)fail('GUARD_PACKAGE_BINDING');
 if(!manifest.target||manifest.target.projectRef!==target.projectRef||manifest.target.transport!==target.transport||manifest.target.tlsPolicy!==target.tlsPolicy)fail('GUARD_TARGET_MISMATCH');
 const checks={};
 for(const [name,entry] of Object.entries(manifest.checks??{})){
  if(!entry||typeof entry.path!=='string'||!/^[a-f0-9]{64}$/.test(entry.sha256))fail('GUARD_HASH_REQUIRED');
  const path=resolve(base,entry.path);if(!path.startsWith(base+sep))fail('GUARD_PATH_INVALID');
  const stat=await lstat(path).catch(()=>fail('GUARD_FILE_MISSING'));if(stat.isSymbolicLink()||!stat.isFile())fail('GUARD_FILE_NOT_REGULAR');
  const bytes=await readFile(path);if(sha(bytes)!==entry.sha256)fail('GUARD_HASH_MISMATCH');checks[name]=bytes.toString('utf8');
 }
 for(const key of ['preflightSha256','postcleanupSha256','policySha256','realtimeSha256'])if(!/^[a-f0-9]{64}$/.test(manifest.guardBinding.guards?.[key]??'')||!Object.values(manifest.checks).some(entry=>entry.sha256===manifest.guardBinding.guards[key]))fail('GUARD_BINDING_HASH_MISMATCH');
 return Object.freeze({manifest,checks,base});
}

export function assertGuardIdentity({guardPackage,source,target,guardBinding}){
 if(!guardPackage?.manifest||guardPackage.manifest.source!==source)fail('GUARD_SOURCE_MISMATCH');
 const actual=guardPackage.manifest.target;
 if(!actual||actual.projectRef!==target.projectRef||actual.transport!==target.transport||actual.tlsPolicy!==target.tlsPolicy)fail('GUARD_TARGET_MISMATCH');
 if(guardBinding&&JSON.stringify(guardPackage.manifest.guardBinding)!==JSON.stringify(guardBinding))fail('GUARD_BINDING_MISMATCH');
 for(const required of ['bootstrap','010','020','030','040','postcleanup','final'])if(typeof guardPackage.checks?.[required]!=='string')fail(`GUARD_MISSING_${required}`);
 return true;
}

export function createPostgresReleaseAdapter({client,freshClient,guardPackage,guardBinding,source,target,plan}){
 if(!client?.query||typeof freshClient!=='function')fail('PG_ADAPTER_DEPENDENCIES_REQUIRED');
 assertGuardIdentity({guardPackage,guardBinding,source,target});
 const query=(text,values)=>client.query(text,values);
 const ownerRoles=plan.ownerRoles;
 const wmsRoles=plan.wmsRoles;
 const expectedH04B=new Set([...wmsRoles,plan.owner,plan.deployer].map(role=>`${role}|postgres|supabase_admin|true|false|false`));
 const exactMemberships=async()=>{
  const result=await query(`SELECT r.rolname AS role,mr.rolname AS member,gr.rolname AS grantor,m.admin_option AS admin,m.set_option AS set,m.inherit_option AS inherit
    FROM pg_catalog.pg_auth_members m JOIN pg_catalog.pg_roles r ON r.oid=m.roleid JOIN pg_catalog.pg_roles mr ON mr.oid=m.member JOIN pg_catalog.pg_roles gr ON gr.oid=m.grantor
    WHERE r.rolname=ANY($1::text[]) AND mr.rolname='postgres' ORDER BY 1,2,3`,[[...expectedH04B].map(x=>x.split('|')[0])]);
  const actual=new Set(result.rows.map(row=>`${row.role}|${row.member}|${row.grantor}|${row.admin}|${row.set}|${row.inherit}`));
  if(actual.size!==expectedH04B.size||[...expectedH04B].some(x=>!actual.has(x)))fail('H04B_MEMBERSHIP_MISMATCH');
 };
 const runGuard=async step=>{const sql=guardPackage.checks[guardName(step)]??guardPackage.checks[step];if(sql?.trim())await query(sql);};
 const roleFlags=async()=>{
  const result=await query("SELECT rolname,rolcanlogin,rolsuper,rolbypassrls,rolcreatedb,rolcreaterole,rolinherit FROM pg_catalog.pg_roles WHERE rolname=ANY($1::text[])",[wmsRoles]);
  if(result.rows.length!==wmsRoles.length||result.rows.some(row=>row.rolsuper||row.rolbypassrls||row.rolcreatedb||row.rolcreaterole||row.rolinherit||row.rolcanlogin!==(row.rolname==='wms_app_runtime')))fail('WMS_ROLE_FLAGS');
 };
 return {
  kind:'protected-pg-adapter',
  begin:async step=>query(`BEGIN ISOLATION LEVEL REPEATABLE READ`),
  commit:async()=>query('COMMIT'),
  rollback:async()=>query('ROLLBACK'),
  guardBefore:async step=>{
   await runGuard(step);
   if(step==='010'){
    const rows=(await query("SELECT r.rolname AS role,mr.rolname AS member,gr.rolname AS grantor,m.admin_option AS admin,m.set_option AS set,m.inherit_option AS inherit FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.roleid JOIN pg_roles mr ON mr.oid=m.member JOIN pg_roles gr ON gr.oid=m.grantor WHERE r.rolname=ANY($1::text[]) AND mr.rolname='postgres' ORDER BY 1",[[...wmsRoles,plan.owner,plan.deployer]])).rows;
    const actual=new Set(rows.map(row=>`${row.role}|${row.member}|${row.grantor}|${row.admin}|${row.set}|${row.inherit}`));
    if(actual.size!==expectedH04B.size||[...expectedH04B].some(x=>!actual.has(x)))fail(`H04B_BOOTSTRAP_MISMATCH:${JSON.stringify(rows)}`);
   }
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
   if(typeof plan.grantorClient!=='function')fail('H04B_GRANTOR_SESSION_REQUIRED');
   const grantor=await plan.grantorClient();try{
    const identity=(await grantor.query('SELECT current_user AS user')).rows[0]?.user;if(identity!=='supabase_admin')fail(`H04B_GRANTOR_IDENTITY:${identity}`);
    for(const role of [...wmsRoles,plan.owner,plan.deployer])await grantor.query(`GRANT ${qi(role)} TO postgres WITH ADMIN TRUE, INHERIT FALSE, SET FALSE`);
   }finally{await grantor.end().catch(()=>{});}
  },
  grantTemporaryAuthority:async()=>{
   for(const role of ownerRoles){await query(`GRANT ${qi(role)} TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET TRUE`);await query(`GRANT CREATE ON SCHEMA wms TO ${qi(role)}`);}
  },
  applyPayload:async(_step,payload)=>{if(typeof payload!=='string'||/^\s*BEGIN;|\bCOMMIT;\s*$/m.test(payload))fail('PAYLOAD_TRANSACTION_ESCAPE');await query(payload);},
  assertRealtimeDeny:async step=>{await runGuard(step);},
  assertWmsPostconditions:async step=>{await roleFlags();if(step==='020'){
    const row=(await query("SELECT count(*)::int AS n FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='wms' AND p.proname IN ('trim_input','lock_actor','project_workshop')")).rows[0];if(row.n!==3)fail('HELPER_POSTCONDITION');
   }if(step==='030'){
    const row=(await query("SELECT count(*)::int AS n FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid WHERE c.oid='auth.users'::regclass AND t.tgname='on_auth_user_created'")).rows[0];if(row.n!==1)fail('PROVISIONING_POSTCONDITION');
   }if(step==='040'){
    const row=(await query("SELECT count(*)::int AS n FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='wms' AND p.proname IN ('get_my_profile','assert_workshop_owner','create_workshop','set_workshop_banner')")).rows[0];if(row.n!==4)fail('ISSUE3_POSTCONDITION');
   }},
  revokeTemporaryAuthority:async()=>{
   for(const role of ownerRoles){await query(`REVOKE CREATE ON SCHEMA wms FROM ${qi(role)}`);await query(`REVOKE ${qi(role)} FROM postgres GRANTED BY postgres`);}
   await query(`REVOKE ${qi(plan.owner)} FROM ${qi(plan.deployer)}`);await query(`ALTER ROLE ${qi(plan.deployer)} NOCREATEROLE`);await exactMemberships();
  },
  recover:async()=>{
   const revoked=[];const failed=[];
   for(const role of ownerRoles){for(const sql of [`REVOKE CREATE ON SCHEMA wms FROM ${qi(role)}`,`REVOKE ${qi(role)} FROM postgres GRANTED BY postgres`]){try{await query(sql);revoked.push(sql);}catch(error){failed.push({sql,code:error.code??'RECOVERY_ERROR'});}}}
   for(const sql of [`REVOKE ${qi(plan.owner)} FROM ${qi(plan.deployer)}`,`ALTER ROLE ${qi(plan.deployer)} NOCREATEROLE`]){try{await query(sql);revoked.push(sql);}catch(error){failed.push({sql,code:error.code??'RECOVERY_ERROR'});}}
   const observer=await freshClient();let residual=null;try{residual=(await observer.query("SELECT EXISTS(SELECT FROM pg_roles r WHERE r.rolname=ANY($1::text[]) AND has_schema_privilege(r.oid,'wms','CREATE')) AS create_residual",[ownerRoles])).rows[0];}finally{await observer.end().catch(()=>{});}
   if(failed.length||residual?.create_residual)fail('RECOVERY_NOT_VERIFIED');
   return {status:'RECOVERY_VERIFIED',attempted:true,revoked};
  },
  postcleanup:async()=>{await query(cleanupPostconditionsSql);},
  finalObservation:async()=>{
   const observer=await freshClient();try{
    const row=(await observer.query("SELECT count(*)::int AS n FROM pg_roles WHERE rolname=ANY($1::text[])",[wmsRoles])).rows[0];if(row.n!==4)fail('FINAL_ROLE_OBSERVATION');
    const memberships=(await observer.query("SELECT count(*)::int AS n FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.roleid JOIN pg_roles mr ON mr.oid=m.member WHERE r.rolname=ANY($1::text[]) AND mr.rolname='postgres'",[[...wmsRoles,plan.owner,plan.deployer]])).rows[0];if(memberships.n!==6)fail('FINAL_H04B_OBSERVATION');
    await observer.query(guardPackage.checks.final);
   }finally{await observer.end().catch(()=>{});}
  },
 };
}
