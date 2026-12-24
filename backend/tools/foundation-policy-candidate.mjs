// LOCAL_CANDIDATE_PENDING_REVIEW. Never selected by deployed/default guards.
export const roles = Object.freeze(['wms_read_owner','wms_mutation_owner','wms_provision_owner','wms_app_runtime']);
export const maintenanceRoles = Object.freeze(['wms_test_owner','wms_test_deployer']);
export const creatorRoles = Object.freeze([...roles,...maintenanceRoles]);
export function assertMembershipPolicy(edges, policy='A', {maintenanceBoundary=false}={}) {
 if (!['A','B'].includes(policy)) throw Error('Unknown membership policy');
 const expected=maintenanceBoundary?creatorRoles:roles;
 const touching=edges.filter(e=>creatorRoles.includes(e.role)||creatorRoles.includes(e.member));
 if(policy==='A' && touching.length) throw Error('Unexpected WMS membership');
 const seen=new Set();
 for(const e of touching){
  if(!expected.includes(e.role)||e.member!=='postgres'||e.grantor!=='supabase_admin'||e.admin!==true||e.set!==false||e.inherit!==false||seen.has(e.role)) throw Error('Unexpected H04-B edge');
  seen.add(e.role);
 }
 if(policy==='B'&&seen.size!==expected.length) throw Error('Missing retained creator edge');
 return true;
}
export function newOnlyProvisioning(source) {
 for(const anchor of ['GRANT USAGE ON SCHEMA auth TO wms_provision_owner;','GRANT SELECT (id,raw_user_meta_data) ON auth.users TO wms_provision_owner;','CREATE FUNCTION wms.backfill_profiles(','-- No backfill is run automatically; operator reviews dry-run count before execution.']) if(source.split(anchor).length!==2) throw Error('Unexpected provisioning baseline');
 return source.replace('GRANT USAGE ON SCHEMA auth TO wms_provision_owner;','REVOKE USAGE ON SCHEMA auth FROM wms_provision_owner;')
 .replace('GRANT SELECT (id,raw_user_meta_data) ON auth.users TO wms_provision_owner;','REVOKE SELECT (id,raw_user_meta_data) ON auth.users FROM wms_provision_owner;')
 .replace(/CREATE FUNCTION wms\.backfill_profiles\([\s\S]*?-- No backfill is run automatically; operator reviews dry-run count before execution\./,
 `-- Legacy privileged bridge retired; unrelated dependencies stop retirement.\nDROP FUNCTION IF EXISTS wms.backfill_profiles(boolean) RESTRICT;\nDO $retirement$ BEGIN\n IF pg_catalog.to_regprocedure('wms.backfill_profiles(boolean)') IS NOT NULL THEN\n RAISE EXCEPTION 'Legacy backfill remains'; END IF;\nEND $retirement$;`);
}
