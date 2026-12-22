// Fixed catalog-only TEST discovery. No routine invocation, user rows or mutations.
import {readFile,lstat,mkdtemp,writeFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {parseEnv} from 'node:util';
import {Client} from 'pg';
import {digest} from './realtime-scope.mjs';
export const authoritySql=`SELECT jsonb_build_object(
 'identity',jsonb_build_object('currentUser',current_user,'sessionUser',session_user,'database',current_database(),'version',current_setting('server_version_num'),'readOnly',current_setting('transaction_read_only')),
 'roles',(SELECT jsonb_agg(jsonb_build_object('name',rolname,'super',rolsuper,'createRole',rolcreaterole,'login',rolcanlogin,'bypass',rolbypassrls)) FROM pg_roles WHERE rolname IN ('postgres','supabase_admin','supabase_auth_admin','supabase_realtime_admin','wms_read_owner','wms_write_owner','wms_provision_owner','wms_app_runtime')),
 'memberships',(SELECT jsonb_agg(jsonb_build_object('role',r.rolname,'member',m.rolname,'grantor',g.rolname,'admin',a.admin_option,'set',a.set_option,'inherit',a.inherit_option)) FROM pg_auth_members a JOIN pg_roles r ON r.oid=a.roleid JOIN pg_roles m ON m.oid=a.member JOIN pg_roles g ON g.oid=a.grantor WHERE m.rolname='postgres' OR r.rolname IN ('supabase_auth_admin','supabase_realtime_admin')),
 'schemas',(SELECT jsonb_agg(jsonb_build_object('schema',nspname,'owner',pg_get_userbyid(nspowner),'usage',has_schema_privilege(current_user,oid,'USAGE'),'create',has_schema_privilege(current_user,oid,'CREATE'))) FROM pg_namespace WHERE nspname IN ('public','auth','realtime')),
 'authUsers',(SELECT jsonb_build_object('owner',pg_get_userbyid(relowner),'trigger',has_table_privilege(current_user,oid,'TRIGGER'),'ownerMembership',pg_has_role(current_user,relowner,'USAGE')) FROM pg_class WHERE oid=to_regclass('auth.users')),
 'sessionControl',jsonb_build_object('signalMembership',pg_has_role(current_user,'pg_signal_backend','USAGE'),'terminateExecute',has_function_privilege(current_user,'pg_catalog.pg_terminate_backend(integer,bigint)','EXECUTE')),
 'customTriggerDependencies',(SELECT jsonb_agg(jsonb_build_object('name',t.tgname,'table',t.tgrelid::regclass::text,'function',t.tgfoid::regprocedure::text)) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgrelid=to_regclass('auth.users'))
) AS result`;
async function main(){
 if(process.argv[2]!=='--capture'){console.log(JSON.stringify({execution:'NOT_RUN',scope:'FIXED_CATALOG_READ_ONLY',querySha256:digest(authoritySql)}));return;}
 if(process.versions.node!=='24.24.0')throw Error('NODE_VERSION');
 const envPath='/home/anhnguyen/Code/se/se-event-management/.env.supabase-test.local';
 const meta=await lstat(envPath);if(meta.isSymbolicLink()||meta.uid!==process.getuid()||(meta.mode&0o077))throw Error('ENV_PERMISSIONS');
 const env=parseEnv(await readFile(envPath,'utf8')),u=new URL(env.WMS_TEST_DB_URL);
 if(env.WMS_TEST_PROJECT_REF!=='mvvrejbrsiqihxkgwmtd'||u.hostname!=='aws-1-ap-northeast-2.pooler.supabase.com'||u.port!=='5432'||u.pathname!=='/postgres'||decodeURIComponent(u.username)!=='postgres.mvvrejbrsiqihxkgwmtd'||u.search||u.hash)throw Error('TARGET');
 const root=join(homedir(),'.config/wms-test');const ca=await readFile(join(root,'supabase-ca.crt'),'utf8');
 const client=new Client({host:u.hostname,port:5432,database:'postgres',user:decodeURIComponent(u.username),password:decodeURIComponent(u.password),ssl:{ca,rejectUnauthorized:true,servername:u.hostname},connectionTimeoutMillis:5000,query_timeout:15000});
 client.on('error',()=>{});
 try{await client.connect();if(!client.connection.stream.authorized)throw Error('TLS');
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  await client.query("SET LOCAL statement_timeout='10s'");
  const result=(await client.query(authoritySql)).rows[0].result;
  if(result.identity.currentUser!=='postgres'||result.identity.sessionUser!=='postgres'||result.identity.database!=='postgres'||result.identity.readOnly!=='on')throw Error('IDENTITY');
  await client.query('ROLLBACK');
  const record={format:'wms-authority-discovery/v1',observedAt:new Date().toISOString(),project:env.WMS_TEST_PROJECT_REF,tlsAuthorized:true,querySha256:digest(authoritySql),authorizationReference:'USER_SINGLE_PASS_DELEGATION_BOUNDED_CATALOG_DISCOVERY',mutations:'NONE',result};
  const bytes=JSON.stringify(record,null,2)+'\n',dir=await mkdtemp(join(root,'authority-'));
  await writeFile(join(dir,'catalog.json'),bytes,{mode:0o600});console.log(JSON.stringify({status:'OBSERVED_NOT_OPERATION_PROOF',path:join(dir,'catalog.json'),sha256:digest(bytes),result}));
 }finally{await client.query('ROLLBACK').catch(()=>{});await client.end().catch(()=>{});}
}
main().catch(e=>{console.log(JSON.stringify({status:'FAILED',code:/^[A-Z0-9_]+$/.test(e.code??'')?e.code:'DISCOVERY_FAILED',execution:'NO_MUTATION'}));process.exitCode=2;});
