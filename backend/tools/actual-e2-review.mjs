// Read existing protected evidence only. No capture, network, approval or mutation.
import {readFile,mkdtemp,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {homedir} from 'node:os';
import {buildFromCaptures,captureReceipts,evidenceEligibility,baselineSource,encodeEvidencePacket} from './manifest-evidence.mjs';
import {makeCoverage} from './semantic-coverage.mjs';
import {makeLifecycle} from './evidence-phases.mjs';
import {supportSourceNames,digest} from './realtime-scope.mjs';
import {policyQueryText} from './catalog-policy.mjs';
import {fingerprint} from './strict-manifest.mjs';
import {canonicalSet} from './strict-json.mjs';
import {protectedBytes} from './test-operation-gates.mjs';
import {execFileSync} from 'node:child_process';
const root=join(homedir(),'.config/wms-test');
const paths={'B5':'inventory-aRCqXBHF/inventory-evidence.json','E1.2':'e1-2-vK7BBZ/auth-helpers.raw.json','E1.3':'e1-3-6OfoHW/rls-event.raw.json','E1.4':'e1-4-mZslS3/dependencies.raw.json','E1.5':'e1-5-chkwcd/authority.raw.json','E1.6':'e1-6-3aDk09/candidate-manifest.private.json','E1.7.4':'e1-7-4-pA5R9T/realtime-candidate.raw.json'};
try{
 const captures=await Promise.all(Object.entries(paths).map(async([stage,path])=>({stage,text:(await protectedBytes(join(root,path))).toString('utf8')})));
 const rt=JSON.parse(captures.find(c=>c.stage==='E1.7.4').text),e16=captures.find(c=>c.stage==='E1.6');
 if(digest(e16.text)!=='436eec1c04590f050b5c1ee75fff529f27c477e2742d887092d7182d6733ae2d')throw Error('E16_PIN');
 const scopeRecordBytes=await protectedBytes(join(root,'r6-e1-scope/e17-scope.json'));
 const collectorBytes=await readFile(new URL('./realtime-review-candidate.mjs',import.meta.url));
 const supportSources=Object.fromEntries(await Promise.all(supportSourceNames.map(async n=>[n,await readFile(new URL(n,import.meta.url))])));
 // The E1.7.4 scope binds the historical collector support implementation. Keep
 // that provenance separate from the current deployment validator/source HEAD.
 supportSources['foundation-policy-candidate.mjs']=execFileSync('git',['show','1452ae323fbac327b1f7e98a98b1c6061bacce9a:backend/tools/foundation-policy-candidate.mjs']);
 const extractorBytes=await readFile(new URL('strict-manifest.mjs',import.meta.url));
 const reviewerRef='USER_DELEGATED_PRIVATE_REVIEW_CODEX_BOUNDED_STATIC_2026_12_22';
 const context=makeCoverage(rt.catalogPolicy,reviewerRef);
 const bootstrapPlan={policy:'B',owner:'wms_test_owner',deployer:'wms_test_deployer',grantor:'supabase_admin',maintenanceBoundary:true,realtimeAcceptance:{signature:'realtime.apply_rls(wal jsonb, max_record_bytes integer)',roles:['wms_read_owner','wms_mutation_owner','wms_provision_owner','wms_app_runtime'],disposition:'CONDITIONALLY_ACCEPTED_HOSTED_BOUNDARY'}};
 const lifecycle=makeLifecycle(rt.catalogPolicy,digest(captures.find(c=>c.stage==='E1.7.4').text),{bootstrapPlan});
 const template={format:'wms-hosted-manifest/v2',status:'LOCAL_CANDIDATE_PENDING_REVIEW',target:{project:rt.target.project,serverVersion:'17.12',versionNum:'170012',database:'postgres',principal:'postgres',transport:'session-pooler',tlsPolicy:'verify-full'},baselineSource,extractor:{version:'wms-strict-manifest/v2',sha256:digest(extractorBytes)},evidence:[],functions:[],dependencies:[],schemas:[],memberships:[],events:[],h02:{aclSharedDependencyDelta:[],effectivePrivilegeDelta:'RECOMPUTE_E5_REQUIRED'},review:{requestedAt:new Date().toISOString(),expiresAt:new Date(Date.now()+86400000).toISOString(),externalApprovalRequired:true},policies:{h01:'EXACT_FOUR_PENDING_REVIEW',h02:'PUBLIC_EXECUTE_ONLY',h03:'NEW_ONLY_OPERATOR_BACKFILL',h04:'B_LOCAL_CANDIDATE',h05:'PRESERVE_PROVIDER_DEFAULTS'}};
 for(const key of ['requestedAt','expiresAt'])template.review[key]=template.review[key].replace(/\.\d{3}Z$/u,'Z');
 const {manifest}=buildFromCaptures(template,{captures,context,scopeRecordBytes,lifecycle,bootstrapPlan,prePolicy:null,postPolicy:null,phaseCaptures:[]});
 const b=manifest.evidenceBinding,scopeRecordSha256=digest(scopeRecordBytes);
 const register={provenance:'AUTHORIZED_CAPTURE',expiresAt:template.review.expiresAt,baselineSource,manifestSha256:fingerprint(manifest),extractorVersion:manifest.extractor.version,extractorSha256:digest(extractorBytes),contextSha256:b.contextSha256,postContextSha256:b.postContextSha256,scopeRecordSha256,lifecycleSha256:lifecycle.planSha256,phaseCaptures:[],catalogQuerySha256:digest(policyQueryText(rt.catalogPolicy.actors)),captures:captureReceipts(captures).map(({raw,...r})=>r),coverage:Object.fromEntries(Object.entries(context).map(([k,s])=>[k,{querySha256:s.querySha256,captureStage:s.captureStage,rowsSha256:fingerprint(canonicalSet(s.rows))}])),privateReview:{complete:true,manifestSha256:fingerprint(manifest),reviewerRef}};
 const packet={captures,context,register,registerSha256:fingerprint(register),prePolicy:null,postPolicy:null,lifecycle,phaseCaptures:[],scopeRecordBytes,scopeRecordSha256,collectorBytes,supportSources,extractorBytes};
 const eligibility=evidenceEligibility(manifest,packet);
 const dir=await mkdtemp(join(root,'actual-e2-'));
 const manifestText=JSON.stringify(manifest,null,2)+'\n',packetText=JSON.stringify(encodeEvidencePacket(packet),null,2)+'\n';
 await writeFile(join(dir,'manifest.json'),manifestText,{mode:0o600});await writeFile(join(dir,'packet.json'),packetText,{mode:0o600});
 console.log(JSON.stringify({status:'ACTUAL_E2_REVIEW_DRAFT',path:dir,manifestSha256:digest(manifestText),manifestCanonicalSha256:fingerprint(manifest),packetSha256:digest(packetText),eligibility,installation:'BLOCKED_AUTH_TRIGGER_POSTCOMMIT_COMPENSATION_AND_BOOTSTRAP_AUTHORITY',releaseAuthorized:false}));
}catch(e){console.log(JSON.stringify({status:'ACTUAL_E2_DRAFT_BLOCKED',reason:e.message,location:e.stack?.split('\n').slice(1,5),releaseAuthorized:false}));process.exitCode=2;}
