// E1.7.4 exact routine metadata capture, v2 local candidate. NOT a migration or approved manifest.
import { readFileSync, statSync, lstatSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { homedir, userInfo } from 'node:os';
import { join, resolve, relative, dirname } from 'node:path';
import { parseEnv } from 'node:util';
import { fileURLToPath } from 'node:url';

const project = 'mvvrejbrsiqihxkgwmtd';
const host = 'aws-1-ap-northeast-2.pooler.supabase.com';
const root = join(homedir(), '.config', 'wms-test');
const ca = join(root, 'supabase-ca.crt');
const fail = code => { throw Object.assign(new Error('Capture stopped'), { code }); };
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

function protectedPath(path, directory=false) {
  const absolute=resolve(path), boundary=resolve(root), rel=relative(boundary,absolute);
  if(rel.startsWith('..') || rel.startsWith('/')) fail('UNPROTECTED_PATH');
  for(let item=absolute;;item=dirname(item)) {
    const meta=lstatSync(item), isFile=item===absolute&&!directory;
    if(meta.isSymbolicLink() || meta.uid!==process.getuid() || (meta.mode&0o077)!==0 || (isFile?!meta.isFile():!meta.isDirectory())) fail('UNPROTECTED_PATH');
    if(item===boundary)break;
  }
  return lstatSync(absolute);
}

async function main() {
  process.umask(0o077);
  if (process.argv.length !== 3 || process.argv[2] !== "--owner-operator-scope-confirmed") fail("SCOPE_CONFIRMATION_REQUIRED");
  if (userInfo().username !== 'anhnguyen' || process.versions.node !== '24.24.0') fail('LOCAL_USER_OR_NODE_MISMATCH');
  if (git('status', '--porcelain')) fail('SOURCE_MISMATCH_OR_DIRTY');
  const dir = protectedPath(root,true);
  if (!dir.isDirectory() || (dir.mode & 0o077) !== 0 || dir.uid !== process.getuid()) fail('UNPROTECTED_EVIDENCE_DIRECTORY');
  if (process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0' || process.env.NODE_EXTRA_CA_CERTS !== ca || !protectedPath(ca).isFile()) fail('TLS_CONFIGURATION_INVALID');
  if (process.env.PGOPTIONS || process.env.PGSSLKEY || process.env.PGSSLCERT || process.env.PGSSLROOTCERT || process.env.PGSERVICE || process.env.WMS_TEST_MAINTENANCE_DB_URL) fail('UNEXPECTED_PG_ENVIRONMENT');
  const scopePath=process.env.WMS_E17_SCOPE_RECORD;
  if(!scopePath||!process.env.WMS_E17_SCOPE_RECORD_SHA256)fail('PROTECTED_SCOPE_RECORD_REQUIRED');
  protectedPath(scopePath);
  const scopeBytes=readFileSync(scopePath);
  if(!/^[a-f0-9]{64}$/.test(process.env.WMS_E17_SCOPE_RECORD_SHA256)||createHash('sha256').update(scopeBytes).digest('hex')!==process.env.WMS_E17_SCOPE_RECORD_SHA256)fail('SCOPE_RECORD_REJECTED');
  const scopeEnvelope=JSON.parse(scopeBytes.toString('utf8')),revision=scopeEnvelope.authorizedSourceRevision,supportSources={};
  for(const name of ['realtime-scope.mjs','strict-json.mjs','catalog-policy.mjs','h02-rehearsal.mjs','strict-manifest.mjs','foundation-policy-candidate.mjs','sql-quote.mjs']){
    supportSources[name]=readFileSync(new URL(name,import.meta.url));
    if(createHash('sha256').update(supportSources[name]).digest('hex')!==scopeEnvelope.supportSources?.[name])fail('SCOPE_RECORD_REJECTED');
  }
  const {verifyRealtimeScope}=await import('./realtime-scope.mjs');
  if (git('rev-parse','HEAD') !== revision) fail('SOURCE_MISMATCH_OR_DIRTY');
  const scopeBinding=verifyRealtimeScope(scopeBytes,{expectedRecordSha256:process.env.WMS_E17_SCOPE_RECORD_SHA256,collectorBytes:readFileSync(fileURLToPath(import.meta.url)),supportSources,sourceRevision:git('rev-parse','HEAD'),operator:userInfo().username});
  const envPath = process.env.WMS_TEST_ENV_FILE;
  if (!envPath) fail('CREDENTIAL_FILE_PATH_MISSING');
  const file = protectedPath(envPath);
  if (!file.isFile() || (file.mode & 0o077) !== 0 || file.uid !== process.getuid()) fail('UNPROTECTED_CREDENTIAL_FILE');
  const env = parseEnv(readFileSync(envPath, 'utf8'));
  let url;
  try { url = new URL(env.WMS_TEST_DB_URL); } catch { fail('INVALID_DB_URL'); }
  const user = decodeURIComponent(url.username);
  if (env.WMS_TEST_PROJECT_REF !== project || url.protocol !== 'postgresql:' || url.hostname !== host || url.port !== '5432' || url.pathname !== '/postgres' || user !== `postgres.${project}` || !url.password || url.hash || !(url.searchParams.size === 0 || (url.searchParams.size === 1 && url.searchParams.get('sslmode') === 'verify-full'))) fail('TARGET_MISMATCH');
  const priorSpecs = [
    ['e1-2-vK7BBZ/auth-helpers.raw.json','a6d123a82eddcfdfd9dc74d4959603621a6ec247632744c0a3bf92a484b50b7f','wms-e1-2-raw/v1'],
    ['e1-3-6OfoHW/rls-event.raw.json','dc88264070db03662ea8660d34069435725735099c5bc35217d90f4a0d1cc69d','wms-e1-3-raw/v1'],
    ['e1-4-mZslS3/dependencies.raw.json','d9d90d631e58b8e19afb2abc671c3206cff10c30b30b13ff22afdef2be7f4330','wms-e1-4-raw/v1']
  ];
  const prior = priorSpecs.map(([name,digest,format]) => {
    const path=join(root,name), st=protectedPath(path), parent=protectedPath(dirname(path),true);
    if (!st.isFile() || st.uid!==process.getuid() || (st.mode & 0o077) || !parent.isDirectory() || parent.uid!==process.getuid() || (parent.mode & 0o077)) fail('UNPROTECTED_PRIOR_EVIDENCE');
    const raw=readFileSync(path);
    if (createHash('sha256').update(raw).digest('hex')!==digest) fail('PRIOR_EVIDENCE_HASH_MISMATCH');
    const d=JSON.parse(raw.toString('utf8'));
    if(d.captureFormat!==format || d.baselineSourceRevision!==scopeBinding.evidenceSourceRevision || d.target?.project!==project || d.target?.host!==host || d.mutations!=='NONE') fail('PRIOR_EVIDENCE_TARGET_MISMATCH');
    return d;
  });
  const require = createRequire(join(process.cwd(), 'backend', 'package.json'));
  const { Client } = require('pg');
  // Explicit TLS verification: no connection-string SSL override, no credential logging.
  const client = new Client({ host, port: 5432, database: 'postgres', user,
    password: decodeURIComponent(url.password), ssl: { rejectUnauthorized: true, servername: host, ca: readFileSync(ca, 'utf8') },
    connectionTimeoutMillis: 5000, query_timeout: 12000 });
  let connected = false, transaction = false, transportError = null, evidence;
  client.on('error', error => { transportError = error; });
  try {
    await client.connect(); connected = true;
    const stream = client.connection.stream;
    if (stream.encrypted !== true || stream.authorized !== true) fail('TLS_NOT_AUTHORIZED');
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY'); transaction = true;
    await client.query("SET LOCAL statement_timeout='10s'; SET LOCAL lock_timeout='2s'; SET LOCAL search_path=pg_catalog");
    const { rows: [identity] } = await client.query(`SELECT current_user, session_user, current_database() AS database,
      current_setting('server_version') AS server_version, current_setting('server_version_num') AS version_num,
      current_setting('transaction_read_only') AS read_only, pg_is_in_recovery() AS recovery`);
    if (identity.current_user !== 'postgres' || identity.session_user !== 'postgres' || identity.database !== 'postgres' || identity.version_num !== '170012' || identity.read_only !== 'on' || identity.recovery !== false) fail('IDENTITY_OR_VERSION_MISMATCH');
    const { rows } = await client.query(`SELECT p.oid::text AS oid, n.nspname AS schema_name, p.proname AS function_name,
      pg_get_function_identity_arguments(p.oid) AS identity_arguments, pg_get_function_result(p.oid) AS return_type,
      pg_get_userbyid(p.proowner) AS owner, l.lanname AS language, p.prokind AS kind,
      p.prosecdef AS security_definer, p.provolatile AS volatility, p.proparallel AS parallel,
      p.proleakproof AS leakproof, p.proisstrict AS strict, p.proretset AS returns_set,
      p.procost AS cost, p.prorows AS estimated_rows, p.prosupport::regproc::text AS support_function,
      p.proconfig AS configuration, p.proacl::text AS raw_acl,
      COALESCE((SELECT jsonb_agg(jsonb_build_object('grantee', CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,
        'grantor', pg_get_userbyid(a.grantor), 'privilege', a.privilege_type, 'grantable', a.is_grantable)
        ORDER BY a.grantee, a.grantor, a.privilege_type, a.is_grantable)
        FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a), '[]'::jsonb) AS acl,
      pg_get_functiondef(p.oid) AS definition
      FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace JOIN pg_language l ON l.oid=p.prolang
      WHERE ((n.nspname='public' AND p.proname='rls_auto_enable') OR (n.nspname='auth' AND p.proname IN ('uid','role','email','jwt'))) AND p.pronargs=0 AND p.prokind='f' ORDER BY n.nspname,p.proname`);
    const keys = rows.map(r=>`${r.schema_name}.${r.function_name}`);
    if (keys.join(',') !== 'auth.email,auth.jwt,auth.role,auth.uid,public.rls_auto_enable' || rows.some(r=>r.identity_arguments!=='' || !r.definition)) fail('INCOMPLETE_TARGET_METADATA');
    const fn = rows.find(r=>r.schema_name==='public');
    // Collect the named event and all event triggers attached to the target function.
    const { rows: events } = await client.query(`SELECT e.oid::text AS oid, e.evtname AS event_name,
      e.evtevent AS event_type, e.evtenabled AS enabled, e.evttags AS tags,
      pg_get_userbyid(e.evtowner) AS owner, e.evtfoid::text AS function_oid,
      n.nspname AS function_schema, p.proname AS function_name,
      pg_get_function_identity_arguments(p.oid) AS function_arguments,
      pg_get_userbyid(p.proowner) AS function_owner
      FROM pg_event_trigger e JOIN pg_proc p ON p.oid=e.evtfoid
      JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE e.evtname='ensure_rls' OR e.evtfoid=$1::oid
      ORDER BY e.evtname`, [fn.oid]);
    const expected = events.find(e => e.event_name === 'ensure_rls');
    if (!expected || expected.function_oid !== fn.oid) fail('EVENT_TRIGGER_MISSING_OR_BINDING_MISMATCH');
    const canonical=value=>Array.isArray(value)?value.map(canonical):value && typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])])):value;
    const eq=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
    const hash=value=>createHash('sha256').update(value).digest('hex');
    const known=prior[2].candidates;
    if (!prior[2].snapshotConsistent || !Array.isArray(known) || known.length!==1 || known[0].kind!=='routine' || known[0].schema_name!=='realtime' || known[0].identity!=='realtime.apply_rls(wal jsonb, max_record_bytes integer)' || known[0].owner!=='supabase_realtime_admin' || known[0].security_definer!==false) fail('UNEXPECTED_PRIOR_CANDIDATE');
    const oldFunctions=[...prior[0].functions,...prior[1].functions];
    if (!rows.every(r=>eq(r,oldFunctions.find(x=>x.schema_name===r.schema_name && x.function_name===r.function_name))) || !eq(events,prior[1].eventTriggers)) fail('TARGET_METADATA_CHANGED');
    const { rows: routines } = await client.query(`SELECT p.oid::text AS oid, n.nspname AS schema_name, p.proname AS function_name,
      pg_get_function_identity_arguments(p.oid) AS identity_arguments, pg_get_function_result(p.oid) AS return_type,
      pg_get_userbyid(p.proowner) AS owner, l.lanname AS language, p.prokind AS kind,
      p.prosecdef AS security_definer, p.provolatile AS volatility, p.proparallel AS parallel,
      p.proleakproof AS leakproof, p.proisstrict AS strict, p.proretset AS returns_set,
      p.procost AS cost, p.prorows AS estimated_rows, p.prosupport::regproc::text AS support_function,
      p.proconfig AS configuration, p.proacl::text AS raw_acl,
      COALESCE((SELECT jsonb_agg(jsonb_build_object('grantee', CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,
        'grantor', pg_get_userbyid(a.grantor), 'privilege', a.privilege_type, 'grantable', a.is_grantable)
        ORDER BY a.grantee, a.grantor, a.privilege_type, a.is_grantable)
        FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a), '[]'::jsonb) AS acl,
      pg_get_functiondef(p.oid) AS definition
      FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace JOIN pg_language l ON l.oid=p.prolang
      WHERE n.nspname='realtime' AND p.proname='apply_rls' AND p.prokind='f'
        AND p.pronargs=2 AND p.proargtypes[0]='pg_catalog.jsonb'::regtype AND p.proargtypes[1]='pg_catalog.int4'::regtype`);
    if (routines.length!==1 || !routines[0].definition) fail('CANDIDATE_MISSING_OR_INCOMPLETE');
    const routine=routines[0];
    if (routine.oid!==known[0].oid || routine.owner!==known[0].owner || routine.security_definer!==known[0].security_definer || routine.identity_arguments!=='wal jsonb, max_record_bytes integer') fail('CANDIDATE_METADATA_CHANGED');
    const q=async (sql,params=[]) => (await client.query(sql,params)).rows;
    const roles=['postgres','anon','authenticated','authenticator','service_role','supabase_admin','supabase_auth_admin','supabase_realtime_admin','wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_provision_owner'];
    const schemas=await q(`SELECT n.nspname AS schema_name,n.oid::text,pg_get_userbyid(n.nspowner) AS owner,n.nspacl::text AS raw_acl,
      COALESCE((SELECT jsonb_agg(jsonb_build_object('grantee',CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,'grantor',pg_get_userbyid(a.grantor),'privilege',a.privilege_type,'grantable',a.is_grantable) ORDER BY a.grantee,a.grantor,a.privilege_type) FROM aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a),'[]'::jsonb) AS acl
      FROM pg_namespace n WHERE n.nspname IN ('auth','public','realtime','wms') ORDER BY n.nspname`);
    const rolePresence=await q(`SELECT wanted.name AS role,r.oid IS NOT NULL AS present FROM unnest($1::text[]) wanted(name) LEFT JOIN pg_roles r ON r.rolname=wanted.name ORDER BY wanted.name`,[roles]);
    const privileges=await q(`SELECT r.rolname AS role,has_schema_privilege(r.oid,n.oid,'USAGE') AS schema_usage,has_schema_privilege(r.oid,n.oid,'CREATE') AS schema_create,has_function_privilege(r.oid,p.oid,'EXECUTE') AS execute,has_function_privilege(r.oid,p.oid,'EXECUTE WITH GRANT OPTION') AS execute_grantable FROM pg_roles r CROSS JOIN pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE r.rolname::text=ANY($1::text[]) AND p.oid=$2::oid ORDER BY r.rolname`,[roles,routine.oid]);
    const dependencies=await q(`SELECT d.classid::regclass::text AS object_catalog,d.objid::text AS object_oid,d.objsubid,pg_describe_object(d.classid,d.objid,d.objsubid) AS object_identity,d.refclassid::regclass::text AS referenced_catalog,d.refobjid::text AS referenced_oid,d.refobjsubid,pg_describe_object(d.refclassid,d.refobjid,d.refobjsubid) AS referenced_identity,d.deptype FROM pg_depend d WHERE (d.classid='pg_proc'::regclass AND d.objid=$1::oid) OR (d.refclassid='pg_proc'::regclass AND d.refobjid=$1::oid) ORDER BY d.classid,d.objid,d.objsubid,d.refclassid,d.refobjid,d.refobjsubid,d.deptype`,[routine.oid]);
    // Bounded caller supplement: catalog identities only, never additional bodies/data.
    const callerRoles=await q(`WITH RECURSIVE reachable(oid) AS (
      SELECT oid FROM pg_roles WHERE rolname IN ('dashboard_user','postgres','anon','authenticated','service_role','supabase_realtime_admin','wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_provision_owner')
      UNION SELECT m.roleid FROM pg_auth_members m JOIN reachable r ON m.member=r.oid)
      SELECT r.rolname,r.rolsuper,r.rolcreaterole,r.rolcreatedb,r.rolcanlogin,r.rolinherit,r.rolbypassrls,
      has_schema_privilege(r.oid,'realtime','USAGE') AS schema_usage,
      has_schema_privilege(r.oid,'realtime','CREATE') AS schema_create,
      has_function_privilege(r.oid,$1::oid,'EXECUTE') AS routine_execute
      FROM pg_roles r JOIN reachable x ON x.oid=r.oid ORDER BY r.rolname`,[routine.oid]);
    const callerEdges=await q(`SELECT pg_get_userbyid(m.roleid) AS role_name,pg_get_userbyid(m.member) AS member,
      pg_get_userbyid(m.grantor) AS grantor,m.admin_option,m.set_option,m.inherit_option
      FROM pg_auth_members m WHERE pg_get_userbyid(m.member)=ANY($1::text[])
      ORDER BY role_name,member,grantor`,[callerRoles.map(r=>r.rolname)]);
    const sharedDependencies=await q(`SELECT d.deptype,d.refclassid::regclass::text AS referenced_catalog,d.refobjid::text AS referenced_oid,CASE WHEN d.refclassid='pg_authid'::regclass THEN pg_get_userbyid(d.refobjid) END AS referenced_role FROM pg_shdepend d WHERE d.dbid=(SELECT oid FROM pg_database WHERE datname=current_database()) AND d.classid='pg_proc'::regclass AND d.objid=$1::oid ORDER BY d.refclassid,d.refobjid,d.deptype`,[routine.oid]);
    const attachments=await q(`SELECT 'table_trigger' AS kind,n.nspname AS schema_name,c.relname AS object_name,t.tgname AS trigger_name,t.tgenabled AS enabled FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE t.tgfoid=$1::oid UNION ALL SELECT 'event_trigger',NULL,NULL,e.evtname,e.evtenabled FROM pg_event_trigger e WHERE e.evtfoid=$1::oid ORDER BY 1,2,3,4`,[routine.oid]);
    // Compare observed candidate access with the E1.4 rows; include the realtime owner separately.
    const oldPrivileges=prior[2].candidatePrivileges.map(({role,schema_usage,execute})=>({role,schema_usage,execute})).sort((a,b)=>a.role.localeCompare(b.role));
    const currentPrivileges=privileges.filter(x=>oldPrivileges.some(o=>o.role===x.role)).map(({role,schema_usage,execute})=>({role,schema_usage,execute})).sort((a,b)=>a.role.localeCompare(b.role));
    const oldSchemas=prior[2].schemas.filter(x=>x.oid!==null);
    const snapshotConsistent=oldPrivileges.length>0 && eq(oldPrivileges,currentPrivileges) && oldSchemas.every(x=>eq(x,schemas.find(y=>y.schema_name===x.schema_name))) && rolePresence.filter(x=>x.role.startsWith('wms_')).every(x=>!x.present) && !schemas.some(x=>x.schema_name==='wms');
    const definition=routine.definition;
    const lexicalSignals={authHelperReferences:['uid','role','email','jwt'].filter(n=>new RegExp('\\bauth\\s*\\.\\s*"?'+n+'"?\\s*\\(','i').test(definition)),currentSettingText:/\bcurrent_setting\s*\(/i.test(definition),setConfigText:/\bset_config\s*\(/i.test(definition),dynamicExecuteText:/\bexecute\b/i.test(definition),roleSwitchText:/\bset\s+(?:local\s+|session\s+)?role\b|\breset\s+role\b/i.test(definition),searchPathText:/\bsearch_path\b/i.test(definition)};
    const {capturePolicy}=await import('./catalog-policy.mjs');
    const catalogPolicy=await capturePolicy(client);
    evidence={catalogPolicy,scopeBinding,captureFormat:'wms-e1-7-4-raw/v2',status:snapshotConsistent?'OBSERVED_NOT_APPROVED':'SNAPSHOT_CHANGED_REVIEW_REQUIRED',baselineSourceRevision:scopeBinding.evidenceSourceRevision,authorizedSourceRevision:scopeBinding.authorizedSourceRevision,observedAt:new Date().toISOString(),target:{project,host,port:5432,transport:'session-pooler',tlsPolicy:'verify-full',tlsAuthorized:true},identity,priorEvidence:priorSpecs.map(([path,sha256])=>({path,sha256})),originalTargetsMatched:true,snapshotConsistent,routine,definitionSha256:hash(definition),schemas,rolePresence,privileges,callerRoles,callerEdges,dependencies,sharedDependencies,attachments,lexicalSignals,limitations:['Only exact candidate definition captured; no additional routine bodies exported','No complete call graph, no function invocation, no runtime behavior proof','Absent WMS roles cannot be tested','Fresh comparisons limited to captured fields; not continuous snapshot'],mutations:'NONE',executionPathsCertified:false};
  } finally {
    try { if (transaction) await client.query('ROLLBACK'); }
    finally { if (connected) await client.end(); else await client.end().catch(() => {}); }
  }
  if (transportError) throw transportError;
  const out=mkdtempSync(join(root,'e1-7-4-'));
  const path=join(out,'realtime-candidate.raw.json');
  const raw=JSON.stringify(evidence,null,2)+'\n';
  writeFileSync(path,raw,{mode:0o600,flag:'wx'});
  const {definition,...metadata}=evidence.routine;
  const reviewPath=join(out,'realtime-review.private.txt');
  const rawSha256=createHash('sha256').update(raw).digest('hex');
  writeFileSync(reviewPath,'E1.7.4 PRIVATE REVIEW — NOT APPROVED\nRaw evidence SHA-256: '+rawSha256+'\nReview only; do not execute. Inspect for sensitive literals before sharing.\n\nActual metadata and context:\n'+JSON.stringify({...evidence,routine:metadata},null,2)+'\n\nActual definition (read only):\n'+definition+'\n',{mode:0o600,flag:'wx'});
  console.log(JSON.stringify({status:evidence.snapshotConsistent?'CAPTURED_NOT_APPROVED':'SNAPSHOT_CHANGED_REVIEW_REQUIRED',identity:evidence.identity,tlsAuthorized:true,priorEvidenceHashVerified:3,originalTargetsMatched:true,snapshotConsistent:evidence.snapshotConsistent,routine:{signature:'realtime.apply_rls(jsonb, integer)',owner:metadata.owner,returnType:metadata.return_type,language:metadata.language,securityDefiner:metadata.security_definer,volatility:metadata.volatility,configurationEntryCount:metadata.configuration?.length??0,aclTupleCount:metadata.acl.length,publicExecute:metadata.acl.some(a=>a.grantee==='PUBLIC'&&a.privilege==='EXECUTE'),definitionSha256:evidence.definitionSha256},lexicalSignals:evidence.lexicalSignals,rolePresence:evidence.rolePresence,privileges:evidence.privileges,directDependencyCount:evidence.dependencies.length,sharedDependencyCount:evidence.sharedDependencies.length,attachmentCount:evidence.attachments.length,evidenceFile:path,rawSha256,privateReviewFile:reviewPath,privateReviewComplete:false,executionPathsCertified:false,approved:false,mutationAuthorized:false,mutations:'NONE'},null,2));
  if(!evidence.snapshotConsistent) process.exitCode=2;
}
try { await main(); }
catch (error) {
  const code = typeof error?.code === 'string' && /^[A-Z0-9_]+$/.test(error.code) ? error.code : 'CAPTURE_FAILED';
  console.error(`E1.7.4: BLOCKED (${code})`);
  process.exitCode = 1;
}
