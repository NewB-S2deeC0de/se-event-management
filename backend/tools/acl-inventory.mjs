// DEC-06 PRE-INSTALL catalog inventory only. No RPC/Auth/Storage/data-row access.
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {checkoutRevision,executionProvenance} from './build-provenance.mjs';
const require=createRequire(new URL('../package.json',import.meta.url)),pg=require('pg');
const wms=['wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_provision_owner'];
const reject=code=>{throw Object.assign(new Error('Authorized isolated TEST inventory required.'),{code})};
const identifier=x=>typeof x==='string'&&/^[a-z_][a-z0-9_]{0,62}$/.test(x);
export function inventoryConfig(approval,env){
 if(approval?.version!==1||approval.environment!=='isolated-test'||approval.scope!=='preinstall-catalog'||approval.approvedReadOnly!==true||approval.fixture===true||!approval.operator||!identifier(approval.principal)||!identifier(approval.maintenancePrincipal)||!identifier(approval.deploymentPrincipal))reject('BLOCKED_TARGET');
 if(approval.commit!==checkoutRevision())reject('SOURCE_REVISION_MISMATCH');
 const project=env.WMS_TEST_PROJECT_REF;if(!/^[a-z0-9]{20}$/.test(project??''))reject('BLOCKED_TARGET');
 let db,auth;try{db=new URL(env.WMS_TEST_MAINTENANCE_DB_URL);auth=new URL(env.WMS_TEST_SUPABASE_URL)}catch{reject('BLOCKED_TARGET')}
 if(!['postgres:','postgresql:'].includes(db.protocol)||db.pathname!=='/postgres'||db.hash||db.searchParams.size!==1||db.searchParams.get('sslmode')!=='verify-full'||auth.href!==`https://${project}.supabase.co/`)reject('BLOCKED_TARGET');
 const direct=db.hostname===`db.${project}.supabase.co`&&['','5432'].includes(db.port),pooler=/^aws-\d+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(db.hostname)&&['5432','6543'].includes(db.port);
 const transport=direct?'direct':pooler?(db.port==='5432'?'session-pooler':'transaction-pooler'):null;
 let name;try{name=decodeURIComponent(db.username)}catch{reject('BLOCKED_TARGET')}
 if(!transport||name!==(direct?approval.principal:`${approval.principal}.${project}`))reject('BLOCKED_TARGET');
 const target={project,databaseHost:db.hostname,databasePort:db.port||'5432',transport,tlsPolicy:'verify-full',principal:approval.principal};
 if(Object.entries(target).some(([k,v])=>approval[k]!==v))reject('BLOCKED_TARGET');
 return {target,connectionString:db.href,maintenancePrincipal:approval.maintenancePrincipal,deploymentPrincipal:approval.deploymentPrincipal};
}
const acl=`coalesce((SELECT jsonb_agg(jsonb_build_object('role',coalesce(g.rolname,'PUBLIC'),'grantor',gr.rolname,'privilege',a.privilege_type,'grantable',a.is_grantable)) FROM pg_catalog.aclexplode(ACLS) a LEFT JOIN pg_catalog.pg_roles g ON g.oid=a.grantee LEFT JOIN pg_catalog.pg_roles gr ON gr.oid=a.grantor),'[]'::jsonb)`;
export async function collectCatalog(client,config){
 // caller owns the connection; transaction is always rolled back, including errors.
 const query=(text,values)=>client.query(text,values);
 await query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
 try{
  await query("SET LOCAL statement_timeout='10s'; SET LOCAL lock_timeout='2s'; SET LOCAL search_path=pg_catalog");
  const identity=(await query("SELECT current_user,session_user,pg_catalog.current_setting('server_version_num') AS version,pg_catalog.pg_is_in_recovery() AS recovery")).rows[0];
  if(identity.current_user!==config.target.principal||identity.session_user!==config.target.principal)reject('PRINCIPAL_MISMATCH');
  if(Number(identity.version)<170000)return {status:'INSUFFICIENT_AUTHORITY',identity,notVerified:['SERVER_COMPATIBILITY_BELOW_REVIEWED_PG17']};
  const roots=[...wms,config.maintenancePrincipal,config.deploymentPrincipal,config.target.principal];
  const roles=(await query("SELECT rolname,rolcanlogin,rolsuper,rolcreatedb,rolcreaterole,rolinherit,rolreplication,rolbypassrls,rolconnlimit,rolvaliduntil IS NOT NULL AS expires,ARRAY(SELECT split_part(x,'=',1) FROM unnest(coalesce(rolconfig,ARRAY[]::text[])) x) AS setting_keys FROM pg_catalog.pg_roles WHERE rolname=ANY($1)",[roots])).rows;
  const settings=(await query("SELECT r.rolname,d.datname,ARRAY(SELECT split_part(x,'=',1) FROM unnest(s.setconfig) x) AS setting_keys FROM pg_catalog.pg_db_role_setting s JOIN pg_catalog.pg_roles r ON r.oid=s.setrole LEFT JOIN pg_catalog.pg_database d ON d.oid=s.setdatabase WHERE r.rolname=ANY($1) AND s.setdatabase IN (0,(SELECT oid FROM pg_catalog.pg_database WHERE datname=pg_catalog.current_database()))",[roots])).rows;
  const memberships=(await query("WITH RECURSIVE connected(oid) AS (SELECT oid FROM pg_catalog.pg_roles WHERE rolname=ANY($1) UNION SELECT CASE WHEN m.member=c.oid THEN m.roleid ELSE m.member END FROM connected c JOIN pg_catalog.pg_auth_members m ON m.member=c.oid OR m.roleid=c.oid) SELECT r.rolname AS role,u.rolname AS member,g.rolname AS grantor,m.admin_option,m.inherit_option,m.set_option FROM pg_catalog.pg_auth_members m JOIN pg_catalog.pg_roles r ON r.oid=m.roleid JOIN pg_catalog.pg_roles u ON u.oid=m.member JOIN pg_catalog.pg_roles g ON g.oid=m.grantor WHERE m.member IN (SELECT oid FROM connected) OR m.roleid IN (SELECT oid FROM connected)",[roots])).rows;
  const relations=(await query(`SELECT c.oid::text AS oid,n.nspname||'.'||c.relname AS object,c.relkind AS kind,o.rolname AS owner,c.relrowsecurity,${acl.replace('ACLS',"coalesce(c.relacl,CASE WHEN c.relkind='S' THEN pg_catalog.acldefault('s',c.relowner) ELSE pg_catalog.acldefault('r',c.relowner) END)")} AS acl FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace JOIN pg_catalog.pg_roles o ON o.oid=c.relowner WHERE n.nspname IN ('public','auth','wms') AND c.relkind IN ('r','p','S')`)).rows;
  const columns=(await query(`SELECT n.nspname||'.'||c.relname||'.'||v.attname AS object,${acl.replace('ACLS','v.attacl')} AS acl FROM pg_catalog.pg_attribute v JOIN pg_catalog.pg_class c ON c.oid=v.attrelid JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','auth','wms') AND v.attnum>0 AND NOT v.attisdropped AND v.attacl IS NOT NULL`)).rows;
  const functions=(await query(`SELECT p.oid::text AS oid,n.nspname||'.'||p.proname||'('||pg_catalog.pg_get_function_identity_arguments(p.oid)||')' AS object,o.rolname AS owner,p.prosecdef,${acl.replace('ACLS',"coalesce(p.proacl,pg_catalog.acldefault('f',p.proowner))")} AS acl FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace JOIN pg_catalog.pg_roles o ON o.oid=p.proowner WHERE n.nspname IN ('public','auth','wms')`)).rows;
  const schemas=(await query(`SELECT n.nspname AS object,o.rolname AS owner,${acl.replace('ACLS',"coalesce(n.nspacl,pg_catalog.acldefault('n',n.nspowner))")} AS acl FROM pg_catalog.pg_namespace n JOIN pg_catalog.pg_roles o ON o.oid=n.nspowner WHERE n.nspname IN ('public','auth','wms')`)).rows;
  const database=(await query(`SELECT d.datname AS object,o.rolname AS owner,${acl.replace('ACLS',"coalesce(d.datacl,pg_catalog.acldefault('d',d.datdba))")} AS acl FROM pg_catalog.pg_database d JOIN pg_catalog.pg_roles o ON o.oid=d.datdba WHERE d.datname=pg_catalog.current_database()`)).rows;
  const defaults=(await query(`SELECT o.rolname AS owner,coalesce(n.nspname,'GLOBAL') AS schema,d.defaclobjtype,${acl.replace('ACLS','d.defaclacl')} AS acl FROM pg_catalog.pg_default_acl d JOIN pg_catalog.pg_roles o ON o.oid=d.defaclrole LEFT JOIN pg_catalog.pg_namespace n ON n.oid=d.defaclnamespace`)).rows;
  const effective=[
   ...(await query("SELECT r.rolname AS role,n.nspname||'.'||c.relname AS object,'DATA_OR_SEQUENCE' AS kind FROM pg_catalog.pg_roles r CROSS JOIN pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE r.rolname=ANY($1) AND n.nspname IN ('public','auth','wms') AND c.relkind IN ('r','p','S') AND CASE WHEN c.relkind='S' THEN pg_catalog.has_sequence_privilege(r.oid,c.oid,'SELECT,USAGE,UPDATE') ELSE pg_catalog.has_table_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR pg_catalog.has_any_column_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,REFERENCES') END",[wms])).rows,
   ...(await query("SELECT r.rolname AS role,n.nspname||'.'||p.proname||'('||pg_catalog.pg_get_function_identity_arguments(p.oid)||')' AS object,'EXECUTE' AS kind FROM pg_catalog.pg_roles r CROSS JOIN pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE r.rolname=ANY($1) AND n.nspname IN ('public','auth','wms') AND pg_catalog.has_function_privilege(r.oid,p.oid,'EXECUTE')",[wms])).rows,
  ];
  const triggers=(await query("SELECT n.nspname||'.'||c.relname AS object,t.tgname,t.tgenabled,pn.nspname||'.'||p.proname AS function,o.rolname AS function_owner FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_class c ON c.oid=t.tgrelid JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace JOIN pg_catalog.pg_proc p ON p.oid=t.tgfoid JOIN pg_catalog.pg_namespace pn ON pn.oid=p.pronamespace JOIN pg_catalog.pg_roles o ON o.oid=p.proowner WHERE NOT t.tgisinternal AND n.nspname IN ('public','auth','wms')")).rows;
  const migrationLedger=(await query("SELECT n.nspname||'.'||c.relname AS object,o.rolname AS owner,pg_catalog.has_table_privilege(current_user,c.oid,'SELECT') AS select_allowed,ARRAY(SELECT a.attname FROM pg_catalog.pg_attribute a WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped ORDER BY a.attnum) AS columns FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace JOIN pg_catalog.pg_roles o ON o.oid=c.relowner WHERE n.nspname='supabase_migrations' AND c.relname='schema_migrations'")).rows;
  const authority=roles.some(r=>r.rolname===config.maintenancePrincipal)?(await query("SELECT pg_catalog.has_database_privilege($1,pg_catalog.current_database(),'CREATE') AS database_create,pg_catalog.has_schema_privilege($1,'public','CREATE') AS public_create,NOT EXISTS(SELECT FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','auth') AND c.relkind IN ('r','p') AND NOT pg_catalog.pg_has_role($1,c.relowner,'SET')) AS can_set_table_owners",[config.maintenancePrincipal])).rows[0]:{};
  const drift=[...effective];
  for(const role of roles.filter(r=>wms.includes(r.rolname)))if(role.rolsuper||role.rolcreatedb||role.rolcreaterole||role.rolinherit||role.rolreplication||role.rolbypassrls||role.rolconnlimit!==-1||role.expires||role.setting_keys.length||role.rolcanlogin!==(role.rolname==='wms_app_runtime'))drift.push({role:role.rolname,kind:'ROLE_ATTRIBUTES'});
  for(const edge of memberships)if(wms.includes(edge.role)||wms.includes(edge.member))drift.push({...edge,kind:'MEMBERSHIP'});
  for(const setting of settings)if(wms.includes(setting.rolname)&&setting.setting_keys.length)drift.push({...setting,kind:'ROLE_SETTINGS'});
  for(const object of [...relations,...functions,...schemas,...database]){if(wms.includes(object.owner))drift.push({object:object.object,role:object.owner,kind:'OWNERSHIP'});for(const entry of object.acl)if(wms.includes(entry.role)||(entry.role==='PUBLIC'&&!((schemas.includes(object)&&entry.privilege==='USAGE')||(database.includes(object)&&['CONNECT','TEMPORARY'].includes(entry.privilege)))))drift.push({object:object.object,...entry,kind:'OBJECT_ACL'});}
  for(const object of [...columns,...defaults])for(const entry of object.acl)if(wms.includes(entry.role)||entry.role==='PUBLIC'&&columns.includes(object))drift.push({object:object.object??object.schema,...entry,kind:'COLUMN_OR_DEFAULT_ACL'});
  const maintenance=roles.find(r=>r.rolname===config.maintenancePrincipal),deployment=roles.find(r=>r.rolname===config.deploymentPrincipal);
  const sufficient=maintenance&&deployment&&(maintenance.rolsuper||maintenance.rolcreaterole)&&authority.database_create&&authority.public_create&&authority.can_set_table_owners&&!identity.recovery;
  return {status:drift.length?'DRIFT':sufficient?'ELIGIBLE_FOR_POLICY_REVIEW':'INSUFFICIENT_AUTHORITY',observed:{identity,roles,settings,memberships,relations,columns,functions,schemas,database,defaults,triggers,migrationLedger,effective,authority},drift,notVerified:['successful privileged operations','hosted deployment bootstrap/transfer','migration ledger contents/revision','actual Auth/Storage/runtime'],nextAction:drift.length?'Owner approval required for exact object/role/grantor remediation; no repair':'Owner/operator must verify concrete authority and rollout; no promotion'};
 }finally{await query('ROLLBACK')}
}
export async function inventory(approval,env){
 const config=inventoryConfig(approval,env),provenance=executionProvenance();
 const client=new pg.Client({connectionString:config.connectionString,connectionTimeoutMillis:5000,query_timeout:12000});
 let transportError;client.on('error',error=>{transportError=error});
 try{await client.connect();const result=await collectCatalog(client,config);if(transportError)throw transportError;return {...result,target:config.target,sourceRevision:provenance.sourceRevision,observedAt:new Date().toISOString(),attested:{operator:approval.operator,maintenancePrincipal:config.maintenancePrincipal,deploymentPrincipal:config.deploymentPrincipal,migrationEvidenceDigest:typeof approval.migrationEvidenceRef==='string'?createHash('sha256').update(approval.migrationEvidenceRef).digest('hex'):null,deployedDatabaseRevision:/^[a-f0-9]{40}$/.test(approval.deployedDatabaseRevision??'')?approval.deployedDatabaseRevision:null},mutations:'NONE',runtimeReadiness:'NOT CERTIFIED'};}catch(error){return {status:'INSUFFICIENT_AUTHORITY',code:error.code??'INVENTORY_FAILED',target:config.target,sourceRevision:provenance.sourceRevision,observedAt:new Date().toISOString(),observed:'INCOMPLETE',mutations:'NONE',runtimeReadiness:'NOT CERTIFIED'};}finally{await client.end()}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{if(!process.argv[2])reject('BLOCKED_TARGET');const approval=JSON.parse(await readFile(process.argv[2],'utf8'));console.log(JSON.stringify(await inventory(approval,process.env)))}
 catch(error){console.log(JSON.stringify({status:error.code==='BLOCKED_TARGET'?'BLOCKED_TARGET':'INSUFFICIENT_AUTHORITY',code:error.code??'INVENTORY_FAILED',mutations:'NONE',runtimeReadiness:'NOT CERTIFIED'}));process.exitCode=2}
}
