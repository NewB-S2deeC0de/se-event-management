// Exact H02 transactional rehearsal only. No commit API or credential handling.
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {doBlock} from './sql-quote.mjs';
import {canonical,canonicalSet,fixedKeys} from './strict-json.mjs';
import {normalizeFunction} from './strict-manifest.mjs';
const hash=x=>createHash('sha256').update(canonical(x)).digest('hex');
export function normalizeSnapshot(s){
 fixedKeys(s,['identity','owner','definition','config','securityDefiner','returnType','language','kind','volatility','parallel','leakproof','strict','returnsSet','cost','rows','support','rawAcl','acl','events','dependencies','sharedDependencies']);
 const fn=snapshotFunction(s);
 const text=x=>typeof x==='string'&&x.length>0&&!/[\x00-\x1f]/u.test(x);
 const events=canonicalSet(s.events.map(e=>{fixedKeys(e,['name','owner','signature','event','enabled','tags']);if(!['name','owner','signature'].every(k=>text(e[k]))||e.event!=='ddl_command_end'||!['O','A','R','D'].includes(e.enabled))throw Error('EVENT_METADATA');return {...e,tags:canonicalSet(e.tags)};}));
 const catalogs=['pg_proc','pg_namespace','pg_type','pg_language','pg_class','pg_event_trigger','pg_trigger','pg_rewrite','pg_policy','pg_constraint','pg_attrdef','pg_extension'];
 for(const d of s.dependencies){if(!catalogs.includes(d.class)||!catalogs.includes(d.referencedClass))throw Error('DEPENDENCY_CATALOG');fixedKeys(d,['class','identity','subid','referencedClass','referencedIdentity','referencedSubid','type']);if(!['class','identity','referencedClass','referencedIdentity'].every(k=>text(d[k]))||![d.subid,d.referencedSubid].every(x=>Number.isInteger(x)&&x>=0)||!['n','a','i','e','x','o','r'].includes(d.type))throw Error('DEPENDENCY_METADATA');}
 for(const d of s.sharedDependencies){fixedKeys(d,['class','role','type']);if(d.class!=='pg_authid'||!text(d.role)||!['o','a','r','p','t'].includes(d.type))throw Error('SHARED_METADATA');}
 return {...s,definition:fn.definition,rawAcl:fn.rawAcl,acl:fn.acl,events,dependencies:canonicalSet(s.dependencies),sharedDependencies:canonicalSet(s.sharedDependencies)};
}
export function snapshotFunction(s){return normalizeFunction({signature:s.identity,configuration:s.config,owner:s.owner,definition:s.definition,securityDefiner:s.securityDefiner,...Object.fromEntries(['returnType','language','kind','volatility','parallel','leakproof','strict','returnsSet','cost','rows','support','rawAcl','acl'].map(k=>[k,s[k]]))});}


const fail=()=>{throw Error('H02_REHEARSAL_BLOCKED');};
export const snapshotSql=`SELECT jsonb_build_object(
 'identity',n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')','returnType',pg_get_function_result(p.oid),'language',l.lanname,'kind',p.prokind,'volatility',p.provolatile,'parallel',p.proparallel,'leakproof',p.proleakproof,'strict',p.proisstrict,'returnsSet',p.proretset,'cost',p.procost,'rows',p.prorows,'support',CASE WHEN p.prosupport=0 THEN NULL ELSE p.prosupport::regproc::text END,'rawAcl',to_jsonb(p.proacl),'owner',pg_get_userbyid(p.proowner),
 'definition',pg_get_functiondef(p.oid),'config',p.proconfig,'securityDefiner',p.prosecdef,
 'acl',(SELECT jsonb_agg(jsonb_build_object('grantee',CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,'grantor',pg_get_userbyid(a.grantor),'privilege',a.privilege_type,'grantable',a.is_grantable) ORDER BY a.grantee,a.grantor,a.privilege_type,a.is_grantable) FROM aclexplode(COALESCE(p.proacl,acldefault('f',p.proowner))) a),
 'events',COALESCE((SELECT jsonb_agg(jsonb_build_object('name',e.evtname,'owner',pg_get_userbyid(e.evtowner),'signature',n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')','event',e.evtevent,'enabled',e.evtenabled,'tags',e.evttags) ORDER BY e.evtname) FROM pg_event_trigger e WHERE e.evtfoid=p.oid),'[]'::jsonb),
 'dependencies',COALESCE((SELECT jsonb_agg(jsonb_build_object('class',d.classid::regclass::text,'identity',pg_describe_object(d.classid,d.objid,d.objsubid),'subid',d.objsubid,'referencedClass',d.refclassid::regclass::text,'referencedIdentity',pg_describe_object(d.refclassid,d.refobjid,d.refobjsubid),'referencedSubid',d.refobjsubid,'type',d.deptype) ORDER BY d.refclassid,d.refobjid,d.refobjsubid,d.deptype) FROM pg_depend d WHERE (d.classid='pg_proc'::regclass AND d.objid=p.oid) OR (d.refclassid='pg_proc'::regclass AND d.refobjid=p.oid)),'[]'::jsonb),
 'sharedDependencies',COALESCE((SELECT jsonb_agg(jsonb_build_object('class',d.refclassid::regclass::text,'role',pg_get_userbyid(d.refobjid),'type',d.deptype) ORDER BY d.refclassid,d.refobjid,d.deptype) FROM pg_shdepend d WHERE d.dbid=(SELECT oid FROM pg_database WHERE datname=current_database()) AND d.classid='pg_proc'::regclass AND d.objid=p.oid),'[]'::jsonb)
) AS snapshot FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace JOIN pg_language l ON l.oid=p.prolang WHERE p.oid=to_regprocedure('public.rls_auto_enable()')`;
export async function rehearseH02(client,{before,after,gateVerified=false,preflightSql}={}){
 before=normalizeSnapshot(before);after=normalizeSnapshot(after);
 if(!gateVerified||!before||!after||before.identity!=='rls_auto_enable()'&&before.identity!=='public.rls_auto_enable()'||before.owner!=='postgres')fail();
 const removed=before.acl.filter(a=>a.grantee==='PUBLIC');
 if(before.acl.length!==5||after.acl.length!==4||removed.length!==1||removed[0].grantor!=='postgres'||removed[0].privilege!=='EXECUTE'||removed[0].grantable!==false)fail();
 if(hash(before.acl.filter(a=>a.grantee!=='PUBLIC'))!==hash(after.acl))fail();
 for(const k of Object.keys(before).filter(k=>!['acl','rawAcl','sharedDependencies'].includes(k)))if(hash(before[k])!==hash(after[k]))fail();
 let started=false;
 const capture=async()=>{const r=await client.query(snapshotSql);if(r.rows.length!==1)fail();return normalizeSnapshot(r.rows[0].snapshot);};
 try{
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');started=true;
  await client.query("SET LOCAL statement_timeout='5s'; SET LOCAL lock_timeout='2s'; SET LOCAL search_path=pg_catalog");
  const r=await client.query("SELECT current_user,session_user,current_database() AS database,current_setting('server_version_num') AS version");
  const i=r.rows[0];if(i.current_user!=='postgres'||i.session_user!=='postgres'||i.database!=='postgres'||i.version!=='170012')fail();
  if(hash(await capture())!==hash(before))fail();
  if(preflightSql)await client.query(preflightSql);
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
export function snapshotBindingSql(expected){
 const json=canonical(normalizeSnapshot(expected));const delimiter='$wms_'+createHash('sha256').update(json).digest('hex')+'$';
 const norm=x=>`((${x})-'acl'-'rawAcl'-'events'-'dependencies'-'sharedDependencies'-'definition')||jsonb_build_object('definition',pg_catalog.replace((${x})->>'definition',pg_catalog.chr(13)||pg_catalog.chr(10),pg_catalog.chr(10)),'acl',(SELECT jsonb_agg(v ORDER BY v) FROM jsonb_array_elements((${x})->'acl') v),'rawAcl',CASE WHEN jsonb_typeof((${x})->'rawAcl')='array' THEN (SELECT jsonb_agg(v ORDER BY v) FROM jsonb_array_elements((${x})->'rawAcl') v) ELSE 'null'::jsonb END,'events',COALESCE((SELECT jsonb_agg(v ORDER BY v) FROM (SELECT (e-'tags')||jsonb_build_object('tags',(SELECT jsonb_agg(t ORDER BY t) FROM jsonb_array_elements(e->'tags') t)) v FROM jsonb_array_elements((${x})->'events') e) z),'[]'::jsonb),'dependencies',COALESCE((SELECT jsonb_agg(v ORDER BY v) FROM jsonb_array_elements((${x})->'dependencies') v),'[]'::jsonb),'sharedDependencies',COALESCE((SELECT jsonb_agg(v ORDER BY v) FROM jsonb_array_elements((${x})->'sharedDependencies') v),'[]'::jsonb))`;
 return doBlock(` DECLARE actual pg_catalog.jsonb; expected pg_catalog.jsonb := ${delimiter}${json}${delimiter}::pg_catalog.jsonb; BEGIN PERFORM pg_catalog.set_config('search_path','pg_catalog',true); SELECT snapshot INTO actual FROM (${snapshotSql}) q; IF actual IS NULL OR (${norm('actual')}) IS DISTINCT FROM (${norm('expected')}) THEN RAISE EXCEPTION 'H02 snapshot mismatch'; END IF; END `);
}
