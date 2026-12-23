// Bounded stored-catalog reachability. Dynamic bodies remain a separate bounded review.
import {doBlock} from './sql-quote.mjs';
import {oidLookup,wmsRoles} from './catalog-policy.mjs';
export function realtimeResiduals(policy){return policy.context.effectivePrivileges.filter(r=>wmsRoles.includes(r.role)&&r.signature.startsWith('realtime.')&&r.execute).map(r=>({role:r.role,signature:r.signature,rawExecute:true,namespaceUsage:policy.context.schemaPrivileges.find(s=>s.role===r.role&&s.schema==='realtime')?.usage,disposition:'OWNER_DECISION_REQUIRED_NOT_APPROVED_SAFE'}));}
export const approvedRealtimeResidualAcceptance=Object.freeze({signature:'realtime.apply_rls(wal jsonb, max_record_bytes integer)',roles:Object.freeze([...wmsRoles]),disposition:'CONDITIONALLY_ACCEPTED_HOSTED_BOUNDARY'});
export function acceptExactRealtimeResiduals(policy,decision){
 if(!decision||decision.signature!==approvedRealtimeResidualAcceptance.signature||decision.disposition!==approvedRealtimeResidualAcceptance.disposition||!Array.isArray(decision.roles)||decision.roles.length!==approvedRealtimeResidualAcceptance.roles.length||new Set(decision.roles).size!==approvedRealtimeResidualAcceptance.roles.length||!decision.roles.every(r=>approvedRealtimeResidualAcceptance.roles.includes(r)))throw Error('REALTIME_ACCEPTANCE_REQUIRED');
 const rt=policy.functions?.find(f=>f.identity===decision.signature);
 if(!rt||rt.owner!=='supabase_realtime_admin'||rt.securityDefiner!==false||!Array.isArray(rt.dependencies)||rt.dependencies.some(d=>d.referencedClass==='pg_proc'&&/^(?:function )?realtime\.apply_rls\(/u.test(d.referencedIdentity)))throw Error('REALTIME_RESIDUAL_SET');
 if(policy.context.effectivePrivileges.some(r=>wmsRoles.includes(r.role)&&r.signature.startsWith('realtime.')&&r.grantable!==false))throw Error('REALTIME_RESIDUAL_SET');
 if(policy.context.schemaPrivileges.some(s=>wmsRoles.includes(s.role)&&s.schema==='realtime'&&(s.usage!==false||s.create!==false)))throw Error('REALTIME_RESIDUAL_SET');
 const rows=realtimeResiduals(policy);if(rows.length!==4||new Set(rows.map(r=>r.role)).size!==4||rows.some(r=>!approvedRealtimeResidualAcceptance.roles.includes(r.role)||r.signature!==decision.signature||r.namespaceUsage!==false))throw Error('REALTIME_RESIDUAL_SET');
 return rows.map(r=>({...r,disposition:decision.disposition,acceptanceBound:true}));
}
export const realtimeDenySql=doBlock(` BEGIN
 IF EXISTS(SELECT FROM pg_catalog.pg_roles r JOIN pg_catalog.pg_namespace n ON n.nspname='realtime' WHERE r.rolname IN ('wms_read_owner','wms_mutation_owner','wms_provision_owner','wms_app_runtime') AND pg_catalog.has_schema_privilege(r.oid,n.oid,'USAGE')) THEN RAISE EXCEPTION 'WMS Realtime namespace reachability'; END IF;
 IF EXISTS(
 WITH RECURSIVE path(classid,objid) AS (
 SELECT 'pg_catalog.pg_proc'::pg_catalog.regclass,${oidLookup('realtime.apply_rls(jsonb,integer)')}
 UNION
 SELECT e.classid,e.objid FROM path p JOIN (
 SELECT classid,objid,refclassid,refobjid FROM pg_catalog.pg_depend
 UNION ALL SELECT 'pg_catalog.pg_class'::pg_catalog.regclass,ev_class,'pg_catalog.pg_rewrite'::pg_catalog.regclass,oid FROM pg_catalog.pg_rewrite
 UNION ALL SELECT 'pg_catalog.pg_class'::pg_catalog.regclass,polrelid,'pg_catalog.pg_policy'::pg_catalog.regclass,oid FROM pg_catalog.pg_policy
 ) e ON e.refclassid=p.classid AND e.refobjid=p.objid
 ) SELECT FROM path p CROSS JOIN pg_catalog.pg_roles r WHERE r.rolname IN ('wms_read_owner','wms_mutation_owner','wms_provision_owner','wms_app_runtime') AND (
 (p.classid='pg_catalog.pg_proc'::pg_catalog.regclass AND p.objid<>${oidLookup('realtime.apply_rls(jsonb,integer)')} AND pg_catalog.has_function_privilege(r.oid,p.objid,'EXECUTE')) OR
 (p.classid='pg_catalog.pg_class'::pg_catalog.regclass AND EXISTS(SELECT FROM pg_catalog.pg_class c WHERE c.oid=p.objid AND c.relkind IN ('r','p','v','m','f') AND (pg_catalog.has_table_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,DELETE') OR pg_catalog.has_any_column_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE'))))
 )) THEN RAISE EXCEPTION 'WMS stored Realtime path'; END IF;
 END `);
