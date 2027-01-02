// Offline candidate only. Raw inventory DRIFT and CLI status remain untouched.
import {evidenceEligibility} from './manifest-evidence.mjs';
import {normalizeFunction,fingerprint,validateManifest,acl} from './strict-manifest.mjs';
const signatures=Object.freeze(['auth.email()','auth.jwt()','auth.role()','auth.uid()']);
/** Explicit reviewed digest is an external input, never inferred from observation. */
export function classifyHelperExceptions({manifestText,expectedManifestSha256,functions,context,expectedContextSha256,evidencePacket}) {
 const denied=reason=>({status:'DRIFT',rawDriftRetained:true,exceptionAccepted:false,reason});
 try {
  const manifest=validateManifest(manifestText);
  if(!evidenceEligibility(manifest,evidencePacket).eligible)return denied('SEMANTIC_EVIDENCE_REQUIRED');
  if(manifest.status==='INCOMPLETE'||fingerprint(manifest)!==expectedManifestSha256)return denied('MANIFEST_BINDING');
  if(!context||fingerprint(context)!==fingerprint(evidencePacket.context)||expectedContextSha256!==manifest.evidenceBinding.contextSha256)return denied('CONTEXT_BINDING');
  if(!Array.isArray(functions)||functions.length!==4)return denied('FUNCTION_SET');
  const actual=functions.map(normalizeFunction);
  if(new Set(actual.map(f=>f.signature)).size!==4||actual.some(f=>!signatures.includes(f.signature)))return denied('FUNCTION_SET');
  for(const f of actual){const expected=manifest.functions.find(x=>x.signature===f.signature);if(!expected||fingerprint(expected)!==fingerprint(f))return denied('FUNCTION_BINDING');if(!f.acl.some(a=>a.grantee==='PUBLIC'&&a.privilege==='EXECUTE'&&!a.grantable))return denied('PUBLIC_ACL');}
  return {status:'EXACT_EXCEPTION_CANDIDATE_MATCH',rawDriftRetained:true,exceptionAccepted:true,releaseAuthorized:false,scope:'FOUR_EXACT_HELPERS_AND_REVIEWED_CONTEXT',limitations:['No exhaustive dynamic/cached reachability proof','External owner approval and actual role/effective privilege checks required']};
 } catch {return denied('INVALID_OR_MISSING_METADATA');}
}
// Supplemental SQL metadata assertion for local candidate installation, NOT a
// replacement for reachability-deny checks or external manifest approval.
// Definition digests must be independently derived from reviewed raw definitions.
export function helperBindingSql(bindings){
 if(!Array.isArray(bindings)||bindings.length!==4||new Set(bindings.map(x=>x.signature)).size!==4)throw Error('HELPER_BINDINGS');
 const literal=x=>"'"+x.replace(/'/gu,"''")+"'";
 const assertions=bindings.map(b=>{if(Object.keys(b).sort().join('|')!=='acl|definitionSha256|owner|signature'||!signatures.includes(b.signature)||b.owner!=='supabase_auth_admin'||!/^[a-f0-9]{64}$/u.test(b.definitionSha256))throw Error('HELPER_BINDINGS');const expectedAcl=acl(b.acl).sort((a,b)=>a.grantee.localeCompare(b.grantee,'en')||a.grantor.localeCompare(b.grantor,'en'));if(!expectedAcl.some(a=>a.grantee==='PUBLIC'&&!a.grantable&&a.grantor===b.owner))throw Error('HELPER_ACL');const aclJson=literal(JSON.stringify(expectedAcl));const result={'auth.email()':'text','auth.jwt()':'jsonb','auth.role()':'text','auth.uid()':'uuid'}[b.signature];return `IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_roles r ON r.oid=p.proowner JOIN pg_catalog.pg_language l ON l.oid=p.prolang WHERE p.oid=pg_catalog.to_regprocedure(${literal(b.signature)}) AND r.rolname=${literal(b.owner)} AND l.lanname='sql' AND NOT p.prosecdef AND p.prokind='f' AND p.prorettype=pg_catalog.to_regtype(${literal(result)}) AND pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.replace(pg_catalog.pg_get_functiondef(p.oid),pg_catalog.chr(13)||pg_catalog.chr(10),pg_catalog.chr(10)),'UTF8')),'hex')=${literal(b.definitionSha256)} AND (SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('grantee',CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_catalog.pg_get_userbyid(a.grantee) END,'grantor',pg_catalog.pg_get_userbyid(a.grantor),'privilege',a.privilege_type,'grantable',a.is_grantable) ORDER BY CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_catalog.pg_get_userbyid(a.grantee) END,pg_catalog.pg_get_userbyid(a.grantor),a.privilege_type,a.is_grantable) FROM pg_catalog.aclexplode(COALESCE(p.proacl,pg_catalog.acldefault('f',p.proowner))) a) @> ${aclJson}::jsonb AND (SELECT count(*) FROM pg_catalog.aclexplode(COALESCE(p.proacl,pg_catalog.acldefault('f',p.proowner))))=${expectedAcl.length} AND EXISTS(SELECT 1 FROM pg_catalog.aclexplode(COALESCE(p.proacl,pg_catalog.acldefault('f',p.proowner))) a WHERE a.grantee=0 AND a.privilege_type='EXECUTE' AND NOT a.is_grantable AND a.grantor=p.proowner)) THEN RAISE EXCEPTION 'Helper metadata binding mismatch'; END IF;`;}).join('\n');return `DO $helper_binding$ BEGIN\n${assertions}\nEND $helper_binding$;`;
}
// Explicit unapplied candidate transformation; accepted draft source is immutable.
export function transformCandidateRolesSql(source,{policy='A'}={}){
 if(!['A','B'].includes(policy))throw Error('POLICY');
 const once=(text,anchor,replacement)=>{if(text.split(anchor).length!==2)throw Error('BASELINE_ANCHOR');return text.replace(anchor,replacement);};
 let sql=source;
 sql=once(sql,'-- Existing role drift must fail closed, never silently preserve elevated owners.',`DO $namespace_binding$ BEGIN IF EXISTS(SELECT FROM pg_catalog.pg_roles r CROSS JOIN pg_catalog.pg_namespace n WHERE r.rolname IN ('wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_provision_owner') AND n.nspname IN ('auth','public') AND (n.nspowner=r.oid OR pg_catalog.has_schema_privilege(r.oid,n.oid,'CREATE') OR n.nspname='auth' AND pg_catalog.has_schema_privilege(r.oid,n.oid,'USAGE'))) THEN RAISE EXCEPTION 'Unsafe namespace authority'; END IF; END $namespace_binding$;\n-- Existing role drift must fail closed, never silently preserve elevated owners.`);
 const anchor="WHERE n.nspname IN ('public','auth') AND EXISTS(";
 sql=once(sql,anchor,"WHERE n.nspname IN ('public','auth') AND p.oid NOT IN ("+signatures.map(s=>`pg_catalog.to_regprocedure('${s}')`).join(',')+") AND EXISTS(");
 if(policy==='B'){
 const edge="OR EXISTS(SELECT FROM pg_catalog.pg_auth_members m JOIN pg_catalog.pg_roles r ON r.oid=m.member OR r.oid=m.roleid\n   WHERE r.rolname IN ('wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_provision_owner'))";
 const names="('wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_provision_owner')";
 const exact=`r.oid=m.roleid AND member_role.rolname='postgres' AND grantor_role.rolname='supabase_admin' AND m.admin_option AND NOT m.set_option AND NOT m.inherit_option`;
 sql=once(sql,edge,`OR EXISTS(SELECT FROM pg_catalog.pg_auth_members m JOIN pg_catalog.pg_roles r ON r.oid=m.member OR r.oid=m.roleid JOIN pg_catalog.pg_roles member_role ON member_role.oid=m.member JOIN pg_catalog.pg_roles grantor_role ON grantor_role.oid=m.grantor WHERE r.rolname IN ${names} AND NOT (${exact}))\n OR 4<>(SELECT count(*) FROM pg_catalog.pg_auth_members m JOIN pg_catalog.pg_roles r ON r.oid=m.roleid JOIN pg_catalog.pg_roles member_role ON member_role.oid=m.member JOIN pg_catalog.pg_roles grantor_role ON grantor_role.oid=m.grantor WHERE r.rolname IN ${names} AND ${exact})`);
 }
 return sql;
}
// The four WMS roles are created only by the reviewed lifecycle executor. The
// phase payload may assert their exact bootstrap state, but must never create
// a role or silently repair role ownership/membership.
export function portableRolePayload(source,{policy='B'}={}){
 let sql=transformCandidateRolesSql(source,{policy});
 const roleBlock=/DO \$body\$[\s\S]*?END \$body\$;\n/;
 const match=sql.match(roleBlock);
 if(!match||!match[0].includes("CREATE ROLE wms_app_runtime"))throw Error('ROLE_BOOTSTRAP_ANCHOR');
 const assertion=`DO $bootstrap_roles$\nBEGIN\n IF (SELECT count(*) FROM pg_catalog.pg_roles WHERE rolname IN ('wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_provision_owner'))<>4\n OR EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname IN ('wms_read_owner','wms_mutation_owner','wms_provision_owner') AND (rolcanlogin OR rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolinherit OR rolreplication OR rolconnlimit<>-1 OR rolvaliduntil IS NOT NULL OR rolconfig IS NOT NULL))\n OR EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname='wms_app_runtime' AND (NOT rolcanlogin OR rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolinherit OR rolreplication OR rolconnlimit<>-1 OR rolvaliduntil IS NOT NULL OR rolconfig IS NOT NULL))\n THEN RAISE EXCEPTION 'Bootstrap roles must be created by the lifecycle executor'; END IF;\nEND $bootstrap_roles$;\n`;
 sql=sql.replace(match[0],assertion);
 return sql;
}

export function candidateRolesSql(source,{policy='A',reviewedHelpers}={}){
 if(!['A','B'].includes(policy))throw Error('POLICY');
 const once=(text,anchor,replacement)=>{if(text.split(anchor).length!==2)throw Error('BASELINE_ANCHOR');return text.replace(anchor,replacement);};
 // Historical materializer path. Keep this transformation byte/behavior
 // compatible with the reviewed generator. Portable transformations are
 // deliberately isolated in portableRolePayload above.
 let sql=once(source,'BEGIN;','BEGIN;\n-- LOCAL_CANDIDATE_PENDING_REVIEW: exact helper bindings before role creation\n'+helperBindingSql(reviewedHelpers));
 sql=once(sql,'-- Existing role drift must fail closed, never silently preserve elevated owners.',`DO $namespace_binding$ BEGIN IF EXISTS(SELECT FROM pg_catalog.pg_roles r CROSS JOIN pg_catalog.pg_namespace n WHERE r.rolname IN ('wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_provision_owner') AND n.nspname IN ('auth','public') AND (n.nspowner=r.oid OR pg_catalog.has_schema_privilege(r.oid,n.oid,'CREATE') OR n.nspname='auth' AND pg_catalog.has_schema_privilege(r.oid,n.oid,'USAGE'))) THEN RAISE EXCEPTION 'Unsafe namespace authority'; END IF; END $namespace_binding$;\n-- Existing role drift must fail closed, never silently preserve elevated owners.`);
 const anchor="WHERE n.nspname IN ('public','auth') AND EXISTS(";
 sql=once(sql,anchor,"WHERE n.nspname IN ('public','auth') AND p.oid NOT IN ("+signatures.map(s=>`pg_catalog.to_regprocedure('${s}')`).join(',')+") AND EXISTS(");
 if(policy==='B'){
  const edge="OR EXISTS(SELECT FROM pg_catalog.pg_auth_members m JOIN pg_catalog.pg_roles r ON r.oid=m.member OR r.oid=m.roleid\n   WHERE r.rolname IN ('wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_provision_owner'))";
  const names="('wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_provision_owner')";
  const exact=`r.oid=m.roleid AND member_role.rolname='postgres' AND grantor_role.rolname='supabase_admin' AND m.admin_option AND NOT m.set_option AND NOT m.inherit_option`;
  sql=once(sql,edge,`OR EXISTS(SELECT FROM pg_catalog.pg_auth_members m JOIN pg_catalog.pg_roles r ON r.oid=m.member OR r.oid=m.roleid JOIN pg_catalog.pg_roles member_role ON member_role.oid=m.member JOIN pg_catalog.pg_roles grantor_role ON grantor_role.oid=m.grantor WHERE r.rolname IN ${names} AND NOT (${exact}))\n OR 4<>(SELECT count(*) FROM pg_catalog.pg_auth_members m JOIN pg_catalog.pg_roles r ON r.oid=m.roleid JOIN pg_catalog.pg_roles member_role ON member_role.oid=m.member JOIN pg_catalog.pg_roles grantor_role ON grantor_role.oid=m.grantor WHERE r.rolname IN ${names} AND ${exact})`);
 }
 return sql;
}
