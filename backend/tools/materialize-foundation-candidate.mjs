// Deterministic unapplied candidate; no approval or deployment side effects.
import {createHash} from 'node:crypto';
import {candidateRolesSql} from './hosted-policy-candidate.mjs';
import {newOnlyProvisioning} from './foundation-policy-candidate.mjs';
export const baselineHashes=Object.freeze({roles:'9527f9f7d770ffd524a004a0d2ca18a6ad59f370b5feb8c6a8d9a1470d1f050e',helpers:'738d1ec39f57523adfe43763044faed1c4b785418046cc04a855b48f9a59a1ee',provisioning:'f4a165969ebc845fe88c21f0a6b85233460e2a6673d982c56909d283ed22b351',routines:'ea4ff37cfbe2fe0a5760838bcb318b8866de82fab302e3b383258510b5d14ed1'});
export const sha256=value=>createHash('sha256').update(value,'utf8').digest('hex');
export const effectiveDenySql=`DO $candidate_deny$ BEGIN IF EXISTS(SELECT FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace CROSS JOIN pg_catalog.pg_roles r WHERE n.nspname='public' AND r.rolname IN ('wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_provision_owner') AND pg_catalog.has_function_privilege(r.oid,p.oid,'EXECUTE')) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Candidate effective EXECUTE drift'; END IF; END $candidate_deny$;`;
export const rlsEnableAndPostconditionsSql=`ALTER TABLE public.users ENABLE ROW LEVEL SECURITY; ALTER TABLE public.workshops ENABLE ROW LEVEL SECURITY; ALTER TABLE public.registrations ENABLE ROW LEVEL SECURITY; ALTER TABLE public.waiting_list ENABLE ROW LEVEL SECURITY;
DO $rls$ BEGIN IF EXISTS(SELECT FROM pg_catalog.pg_class WHERE oid IN ('public.users'::regclass,'public.workshops'::regclass,'public.registrations'::regclass,'public.waiting_list'::regclass) AND NOT relrowsecurity) THEN RAISE EXCEPTION 'RLS postcondition'; END IF; END $rls$;`;
// Low-level fixture renderer only. Reviewed entry point must verify manifest evidence.
export function renderSyntheticFoundation({sources,policy='A',reviewedHelpers,guard}){
 if(Object.keys(sources).sort().join('|')!=='helpers|provisioning|roles|routines')throw Error('SOURCE_SET');
 for(const [key,digest] of Object.entries(baselineHashes))if(sha256(sources[key])!==digest)throw Error('BASELINE_HASH:'+key);
 if(guard?.provenance!=='SYNTHETIC_LOCAL_NOT_RELEASE'||!guard.preflightSql?.trim()||!guard.postcleanupSql?.trim())throw Error('GUARD_REQUIRED');
 let roles=candidateRolesSql(sources.roles,{policy,reviewedHelpers});
 const broad='REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM wms_app_runtime;';
 if(roles.split(broad).length!==2)throw Error('H05_ANCHOR');
 roles=roles.replace(broad,effectiveDenySql).replace('BEGIN;','BEGIN;\nSET LOCAL search_path=pg_catalog;\n'+guard.preflightSql+'\n').replace(/COMMIT;\s*$/,effectiveDenySql+`\nALTER TABLE public.users ENABLE ROW LEVEL SECURITY; ALTER TABLE public.workshops ENABLE ROW LEVEL SECURITY; ALTER TABLE public.registrations ENABLE ROW LEVEL SECURITY; ALTER TABLE public.waiting_list ENABLE ROW LEVEL SECURITY;\nDO $rls$ BEGIN IF EXISTS(SELECT FROM pg_class WHERE oid IN ('public.users'::regclass,'public.workshops'::regclass,'public.registrations'::regclass,'public.waiting_list'::regclass) AND NOT relrowsecurity) THEN RAISE EXCEPTION 'RLS postcondition'; END IF; END $rls$;\nCOMMIT;\n`);
 roles=roles.replace(/COMMIT;\s*$/,accessPostconditionsSql+'\nCOMMIT;\n');
 const sql={'010':roles,'020':sources.helpers.replace('BEGIN;','BEGIN;\nSET LOCAL search_path=pg_catalog;'),'030':newOnlyProvisioning(sources.provisioning).replace('BEGIN;','BEGIN;\nSET LOCAL search_path=pg_catalog;'),'040':sources.routines.replace('BEGIN;','BEGIN;\nSET LOCAL search_path=pg_catalog;')};
 return {sql,postcleanupSql:guard.postcleanupSql,receipt:{version:'wms-foundation-materializer/v1',status:'LOCAL_CANDIDATE_PENDING_REVIEW',provenance:guard.provenance,policy,baselineHashes,sqlSha256:Object.fromEntries(Object.entries(sql).map(([k,v])=>[k,sha256(v)])),postcleanupSha256:sha256(guard.postcleanupSql),releaseAuthorized:false}};
}

import {validateManifest,verifyExpectedManifest,fingerprint} from './strict-manifest.mjs';
import {evidenceEligibility} from './manifest-evidence.mjs';
import {realtimeDenySql,realtimeResiduals,acceptExactRealtimeResiduals} from './realtime-deny.mjs';
import {policyBindingSql} from './catalog-policy.mjs';
import {snapshotFunction} from './h02-rehearsal.mjs';
import {canonical} from './strict-json.mjs';
export function materializeVerifiedFoundation({sources,manifestText,expectedManifestSha256,evidencePacket,policy='A',localFixture=false}){
 const m=verifyExpectedManifest(manifestText,expectedManifestSha256);
 const result=evidenceEligibility(m,evidencePacket,{purpose:'MATERIALIZE'});
 if(!result.eligible||(!localFixture&&result.status!=='ELIGIBLE_FOR_OWNER_REVIEW'))throw Error('EVIDENCE_GATE:'+result.reason);
 if((policy==='B')!==(m.policies.h04==='B_LOCAL_CANDIDATE'))throw Error('POLICY_MISMATCH');
 for(const fn of evidencePacket.prePolicy.functions){const expected=fn.identity==='public.rls_auto_enable()'?m.h02.after:m.functions.find(f=>f.signature===fn.identity);if(!expected||canonical(snapshotFunction(fn))!==canonical(expected))throw Error('FUNCTION_POLICY_MISMATCH');}
 const reviewedHelpers=m.functions.filter(f=>f.signature.startsWith('auth.')).map(f=>({signature:f.signature,owner:f.owner,acl:f.acl,definitionSha256:sha256(f.definition)}));
 const deployer=evidencePacket.postPolicy.context.roles.find(r=>evidencePacket.postPolicy.actors.includes(r.name)&&r.login);
 if(!deployer)throw Error('DEPLOYER_SCOPE');
 const actorCleanup="DO $actor_cleanup$ BEGIN IF has_schema_privilege('"+deployer.name.replace(/'/g,"''")+"','wms','CREATE') OR has_database_privilege('"+deployer.name.replace(/'/g,"''")+"',current_database(),'CREATE') THEN RAISE EXCEPTION 'Residual deployer CREATE'; END IF; END $actor_cleanup$;";
 const rendered=renderSyntheticFoundation({sources,policy,reviewedHelpers,guard:{provenance:'SYNTHETIC_LOCAL_NOT_RELEASE',preflightSql:policyBindingSql(evidencePacket.prePolicy)+'\n'+realtimeDenySql,postcleanupSql:policyBindingSql(evidencePacket.postPolicy)+'\n'+realtimeDenySql+'\n'+accessPostconditionsSql+'\n'+effectiveDenySql+'\n'+cleanupPostconditionsSql+'\n'+actorCleanup}});
 for(const phase of Object.keys(rendered.sql))rendered.sql[phase]=rendered.sql[phase].replace(/COMMIT;\s*$/,realtimeDenySql+'\nCOMMIT;\n');
 if(evidencePacket.lifecycle.plan.realtimeAcceptance){acceptExactRealtimeResiduals(evidencePacket.prePolicy,evidencePacket.lifecycle.plan.realtimeAcceptance);acceptExactRealtimeResiduals(evidencePacket.postPolicy,evidencePacket.lifecycle.plan.realtimeAcceptance);}
 rendered.receipt.sqlSha256=Object.fromEntries(Object.entries(rendered.sql).map(([k,v])=>[k,sha256(v)]));
 rendered.receipt.provenance=result.status==='ELIGIBLE_LOCAL_FIXTURE'?'SYNTHETIC_LOCAL_NOT_RELEASE':'VERIFIED_EVIDENCE_PENDING_OWNER_APPROVAL';
 rendered.receipt.lifecycleSha256=fingerprint(evidencePacket.lifecycle);rendered.receipt.runtimeEvidence='PENDING_FRESH_E5_E6_AND_EXTERNAL_GATES';rendered.receipt.realtimeResiduals=evidencePacket.lifecycle.realtimeResiduals;
 rendered.receipt.conditionalResidualAcceptanceSha256=evidencePacket.lifecycle.plan.realtimeAcceptance?fingerprint(evidencePacket.lifecycle.plan.realtimeAcceptance):null;
 rendered.receipt.manifestSha256=fingerprint(m);rendered.receipt.registerSha256=evidencePacket.registerSha256;
 return rendered;
}
export const accessPostconditionsSql=`DO $access$ BEGIN
 IF (SELECT count(*) FROM pg_policy WHERE polname IN ('wms_profile_read','wms_profile_lock','wms_workshop_read','wms_workshop_insert','wms_workshop_banner','wms_registration_read','wms_queue_read','wms_provision_read','wms_provision_insert') AND polrelid IN ('public.users'::regclass,'public.workshops'::regclass,'public.registrations'::regclass,'public.waiting_list'::regclass))<>9 THEN RAISE EXCEPTION 'Policy postcondition'; END IF;
 IF EXISTS(SELECT FROM pg_roles r CROSS JOIN pg_class c WHERE r.rolname IN ('anon','authenticated','wms_app_runtime') AND c.oid IN ('public.users'::regclass,'public.workshops'::regclass,'public.registrations'::regclass,'public.waiting_list'::regclass) AND (has_table_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,REFERENCES'))) THEN RAISE EXCEPTION 'Unexpected direct business exposure'; END IF;
 IF has_column_privilege('wms_mutation_owner','public.workshops','confirmed_count','INSERT,UPDATE') THEN RAISE EXCEPTION 'Counter exposure'; END IF;
END $access$;`;
export const cleanupPostconditionsSql=`DO $cleanup$ BEGIN
 IF EXISTS(SELECT FROM pg_roles r CROSS JOIN pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE r.rolname IN ('wms_read_owner','wms_mutation_owner','wms_provision_owner','wms_app_runtime') AND n.nspname='auth' AND p.oid NOT IN ((SELECT oid FROM pg_proc WHERE pronamespace=n.oid AND proname='uid' AND pronargs=0),(SELECT oid FROM pg_proc WHERE pronamespace=n.oid AND proname='jwt' AND pronargs=0),(SELECT oid FROM pg_proc WHERE pronamespace=n.oid AND proname='role' AND pronargs=0),(SELECT oid FROM pg_proc WHERE pronamespace=n.oid AND proname='email' AND pronargs=0)) AND has_function_privilege(r.oid,p.oid,'EXECUTE')) THEN RAISE EXCEPTION 'Unexpected Auth wrapper exposure'; END IF;
 IF EXISTS(SELECT FROM pg_roles WHERE rolname IN ('wms_read_owner','wms_mutation_owner','wms_provision_owner','wms_app_runtime') AND has_schema_privilege(oid,'wms','CREATE')) THEN RAISE EXCEPTION 'Residual WMS CREATE'; END IF;
 IF (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='wms' AND has_function_privilege('wms_app_runtime',p.oid,'EXECUTE'))<>4 OR EXISTS(SELECT FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='wms' AND has_function_privilege('wms_app_runtime',p.oid,'EXECUTE') AND n.nspname||'.'||p.proname||'('||oidvectortypes(p.proargtypes)||')' NOT IN ('wms.get_my_profile(uuid)','wms.assert_workshop_owner(uuid, bigint)','wms.create_workshop(uuid, jsonb)','wms.set_workshop_banner(uuid, bigint, text)')) THEN RAISE EXCEPTION 'Runtime RPC exposure'; END IF;
END $cleanup$;`;
