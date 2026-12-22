// The same bounded catalog queries feed evidence capture and generated SQL guards.
import {canonicalSet,fixedKeys} from './strict-json.mjs';
import {snapshotSql,normalizeSnapshot,snapshotBindingSql} from './h02-rehearsal.mjs';
export const wmsRoles=['wms_read_owner','wms_mutation_owner','wms_provision_owner','wms_app_runtime'];
export const helperSignatures=['auth.email()','auth.jwt()','auth.role()','auth.uid()'];
export const targetSignatures=[...helperSignatures,'public.rls_auto_enable()','realtime.apply_rls(jsonb,integer)'];
export const literal=x=>"'"+x.replace(/'/gu,"''")+"'";
export function oidLookup(signature){
 if(!targetSignatures.includes(signature))throw Error('UNBOUNDED_FUNCTION');
 const [schema,name]=signature.split('(')[0].split('.');
 const args=signature.startsWith('realtime.')?"q.pronargs=2 AND q.proargtypes[0]='pg_catalog.jsonb'::regtype AND q.proargtypes[1]='pg_catalog.int4'::regtype":"q.pronargs=0";
 return `(SELECT q.oid FROM pg_catalog.pg_proc q JOIN pg_catalog.pg_namespace ns ON ns.oid=q.pronamespace WHERE ns.nspname=${literal(schema)} AND q.proname=${literal(name)} AND ${args})`;
}
export function functionSnapshotSql(signature){return snapshotSql.replace("to_regprocedure('public.rls_auto_enable()')",oidLookup(signature));}

export function contextSql(actors=[]){
 if(!Array.isArray(actors)||actors.some(x=>!/^\w{1,63}$/u.test(x)))throw Error('ACTOR_SET');
 const roles=[...new Set(['postgres','supabase_admin','anon','authenticated','service_role','dashboard_user','supabase_auth_admin','supabase_realtime_admin',...wmsRoles,...actors])];
 const names=roles.map(literal).join(','),targets=targetSignatures.map(oidLookup).join(',');
 return `WITH roles AS(SELECT * FROM pg_catalog.pg_roles WHERE rolname IN (${names})), schemas AS(SELECT * FROM pg_catalog.pg_namespace WHERE nspname IN ('auth','public','realtime')) SELECT jsonb_build_object(
 'roles',COALESCE((SELECT jsonb_agg(jsonb_build_object('name',rolname,'login',rolcanlogin,'super',rolsuper,'bypass',rolbypassrls,'createRole',rolcreaterole,'createDb',rolcreatedb,'inherit',rolinherit,'replication',rolreplication,'config',rolconfig) ORDER BY rolname) FROM roles),'[]'::jsonb),
 'schemas',COALESCE((SELECT jsonb_agg(jsonb_build_object('name',n.nspname,'owner',pg_get_userbyid(n.nspowner),'acl',COALESCE((SELECT jsonb_agg(jsonb_build_object('grantee',CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,'grantor',pg_get_userbyid(a.grantor),'privilege',a.privilege_type,'grantable',a.is_grantable) ORDER BY a.grantee,a.grantor,a.privilege_type) FROM aclexplode(COALESCE(n.nspacl,acldefault('n',n.nspowner))) a),'[]'::jsonb))) FROM schemas n),'[]'::jsonb),
 'memberships',COALESCE((SELECT jsonb_agg(jsonb_build_object('role',pg_get_userbyid(m.roleid),'member',pg_get_userbyid(m.member),'grantor',pg_get_userbyid(m.grantor),'admin',m.admin_option,'set',m.set_option,'inherit',m.inherit_option)) FROM pg_auth_members m WHERE m.roleid IN(SELECT oid FROM roles) OR m.member IN(SELECT oid FROM roles)),'[]'::jsonb),
 'schemaPrivileges',COALESCE((SELECT jsonb_agg(jsonb_build_object('role',r.rolname,'schema',n.nspname,'usage',has_schema_privilege(r.oid,n.oid,'USAGE'),'create',has_schema_privilege(r.oid,n.oid,'CREATE'))) FROM roles r CROSS JOIN schemas n),'[]'::jsonb),
 'effectivePrivileges',COALESCE((SELECT jsonb_agg(jsonb_build_object('role',r.rolname,'signature',(SELECT nspname FROM pg_catalog.pg_namespace WHERE oid=p.pronamespace)||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')','execute',has_function_privilege(r.oid,p.oid,'EXECUTE'),'grantable',has_function_privilege(r.oid,p.oid,'EXECUTE WITH GRANT OPTION'))) FROM roles r CROSS JOIN pg_proc p WHERE p.oid=ANY(ARRAY[${targets}])),'[]'::jsonb),
 'defaultPrivileges',COALESCE((SELECT jsonb_agg(jsonb_build_object('creator',pg_get_userbyid(d.defaclrole),'schema',CASE WHEN d.defaclnamespace=0 THEN '*' ELSE d.defaclnamespace::regnamespace::text END,'kind',d.defaclobjtype,'acl',to_jsonb(d.defaclacl))) FROM pg_default_acl d WHERE d.defaclrole IN(SELECT oid FROM roles) AND (d.defaclnamespace=0 OR d.defaclnamespace IN(SELECT oid FROM schemas))),'[]'::jsonb)) AS context`;
}
export function normalizeCatalogContext(c){fixedKeys(c,['roles','schemas','memberships','schemaPrivileges','effectivePrivileges','defaultPrivileges']);return Object.fromEntries(Object.entries(c).map(([k,rows])=>[k,canonicalSet(rows.map(r=>k==='schemas'?{...r,acl:canonicalSet(r.acl)}:k==='defaultPrivileges'?{...r,acl:canonicalSet(r.acl)}:r))]));}
export async function capturePolicy(client,actors=[]){const context=normalizeCatalogContext((await client.query(contextSql(actors))).rows[0].context);const functions=[];for(const signature of targetSignatures){const result=await client.query(functionSnapshotSql(signature));if(result.rows.length!==1)throw Error('INCOMPLETE_FUNCTION_CAPTURE');functions.push(normalizeSnapshot(result.rows[0].snapshot));}return {actors:[...actors].sort(),context,functions:canonicalSet(functions)};}
function contextNorm(x){return `(SELECT jsonb_object_agg(key,(SELECT COALESCE(jsonb_agg(v ORDER BY v::text),'[]'::jsonb) FROM(SELECT CASE WHEN key='schemas' THEN (r-'acl')||jsonb_build_object('acl',(SELECT jsonb_agg(a ORDER BY a::text) FROM jsonb_array_elements(r->'acl') a)) WHEN key='defaultPrivileges' THEN (r-'acl')||jsonb_build_object('acl',(SELECT jsonb_agg(a ORDER BY a::text) FROM jsonb_array_elements(r->'acl') a)) ELSE r END v FROM jsonb_array_elements(value) r) q)) FROM jsonb_each(${x}))`;}
export function policyBindingSql(policy){const c=normalizeCatalogContext(policy.context),json=literal(JSON.stringify(c));const sql=contextSql(policy.actors);return `DO $context$ DECLARE actual jsonb; expected jsonb:=${json}::jsonb; BEGIN SELECT context INTO actual FROM(${sql}) q; IF ${contextNorm('actual')} IS DISTINCT FROM ${contextNorm('expected')} THEN RAISE EXCEPTION 'Catalog context mismatch'; END IF; END $context$;\n`+policy.functions.map(fn=>snapshotBindingSql(fn).replaceAll("to_regprocedure('public.rls_auto_enable()')",oidLookup(fn.identity.startsWith('realtime.')?'realtime.apply_rls(jsonb,integer)':fn.identity))).join('\n');}
export function assertPolicy(c){
 normalizeCatalogContext(c.context);if(c.functions.length!==6)throw Error('FUNCTION_COVERAGE');
 for(const sig of helperSignatures){const f=c.functions.find(x=>x.identity===sig);if(!f||f.volatility!=='s'||f.parallel!=='u'||f.securityDefiner||f.strict||f.leakproof||f.returnsSet||f.language!=='sql'||f.owner!=='supabase_auth_admin')throw Error('H01_METADATA');}
 if(!['auth','public','realtime'].every(n=>c.context.schemas.some(x=>x.name===n)))throw Error('SCHEMA_COVERAGE');
 for(const row of c.context.schemaPrivileges)if(wmsRoles.includes(row.role)&&(row.create||row.schema==='auth'&&row.usage))throw Error('UNSAFE_NAMESPACE');
 for(const role of ['postgres','anon','authenticated','service_role','dashboard_user','supabase_auth_admin','supabase_realtime_admin',...wmsRoles])if(!c.context.roles.some(r=>r.name===role))throw Error('ROLE_COVERAGE');
}
export const policyQueryText=actors=>contextSql(actors)+'\n'+targetSignatures.map(functionSnapshotSql).join('\n');
export function projectCleanup(pre,{owner,deployer}={}){
 const post=structuredClone(pre);
 post.context.memberships=post.context.memberships.filter(e=>!(e.role===owner&&e.member===deployer));
 const r=post.context.roles.find(r=>r.name===deployer);if(r)r.createRole=false;
 const schema=post.context.schemas.find(s=>s.name==='public');
 for(const role of wmsRoles)if(!schema.acl.some(a=>a.grantee===role&&a.privilege==='USAGE'))schema.acl.push({grantee:role,grantor:owner,privilege:'USAGE',grantable:false});
 return {...post,context:normalizeCatalogContext(post.context)};
}
