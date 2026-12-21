// Exact H02 transactional rehearsal only. No commit API or credential handling.
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const fail=()=>{throw Error('H02_REHEARSAL_BLOCKED');};
export const snapshotSql=`SELECT jsonb_build_object(
 'identity',p.oid::regprocedure::text,'owner',pg_get_userbyid(p.proowner),
 'definition',pg_get_functiondef(p.oid),'config',p.proconfig,'securityDefiner',p.prosecdef,
 'acl',(SELECT jsonb_agg(jsonb_build_object('grantee',CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,'grantor',pg_get_userbyid(a.grantor),'privilege',a.privilege_type,'grantable',a.is_grantable) ORDER BY a.grantee,a.grantor,a.privilege_type,a.is_grantable) FROM aclexplode(COALESCE(p.proacl,acldefault('f',p.proowner))) a),
 'events',(SELECT jsonb_agg(jsonb_build_object('name',e.evtname,'event',e.evtevent,'enabled',e.evtenabled,'tags',e.evttags) ORDER BY e.evtname) FROM pg_event_trigger e WHERE e.evtfoid=p.oid),
 'dependencies',(SELECT jsonb_agg(jsonb_build_object('class',d.refclassid::regclass::text,'identity',pg_describe_object(d.refclassid,d.refobjid,d.refobjsubid),'type',d.deptype) ORDER BY d.refclassid,d.refobjid,d.refobjsubid,d.deptype) FROM pg_depend d WHERE d.classid='pg_proc'::regclass AND d.objid=p.oid),
 'sharedDependencies',(SELECT jsonb_agg(jsonb_build_object('class',d.refclassid::regclass::text,'role',pg_get_userbyid(d.refobjid),'type',d.deptype) ORDER BY d.refclassid,d.refobjid,d.deptype) FROM pg_shdepend d WHERE d.dbid=(SELECT oid FROM pg_database WHERE datname=current_database()) AND d.classid='pg_proc'::regclass AND d.objid=p.oid)
) AS snapshot FROM pg_proc p WHERE p.oid=to_regprocedure('public.rls_auto_enable()')`;
export async function rehearseH02(client,{before,after,gateVerified=false}={}){
 if(!gateVerified||!before||!after||before.identity!=='rls_auto_enable()'&&before.identity!=='public.rls_auto_enable()'||before.owner!=='postgres')fail();
 const removed=before.acl.filter(a=>a.grantee==='PUBLIC');
 if(before.acl.length!==5||after.acl.length!==4||removed.length!==1||removed[0].grantor!=='postgres'||removed[0].privilege!=='EXECUTE'||removed[0].grantable!==false)fail();
 if(hash(before.acl.filter(a=>a.grantee!=='PUBLIC'))!==hash(after.acl))fail();
 for(const k of ['identity','owner','definition','config','securityDefiner','events','dependencies'])if(hash(before[k])!==hash(after[k]))fail();
 let started=false;
 const capture=async()=>{const r=await client.query(snapshotSql);if(r.rows.length!==1)fail();return r.rows[0].snapshot;};
 try{
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');started=true;
  await client.query("SET LOCAL statement_timeout='5s'; SET LOCAL lock_timeout='2s'; SET LOCAL search_path=pg_catalog");
  const r=await client.query("SELECT current_user,session_user,current_database() AS database,current_setting('server_version_num') AS version");
  const i=r.rows[0];if(i.current_user!=='postgres'||i.session_user!=='postgres'||i.database!=='postgres'||i.version!=='170012')fail();
  if(hash(await capture())!==hash(before))fail();
  await client.query('SAVEPOINT h02_restore');
  await client.query('REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC RESTRICT');
  if(hash(await capture())!==hash(after))fail();
  await client.query('ROLLBACK TO SAVEPOINT h02_restore');
  if(hash(await capture())!==hash(before))fail();
  return {status:'PASS_REHEARSAL_ONLY',beforeSha256:hash(before),expectedAfterSha256:hash(after),committed:false};
 }catch{fail();}finally{if(started){try{await client.query('ROLLBACK');}catch{fail();}}}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 console.log(JSON.stringify({status:'PREPARED_NOT_AUTHORIZED',network:'NONE',execution:'NOT_RUN',commitSupported:false,required:'Externally verify E2/E4 operation gates, protected target TLS and exact approved snapshots; inject verified maintenance client into rehearseH02. Actual commit remains unsupported pending concrete later-gate authority.'}));
}
