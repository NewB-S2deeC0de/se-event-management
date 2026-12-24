// Read existing protected evidence only. No capture, network, approval or mutation.
import {readFile,mkdtemp,writeFile as fsWriteFile} from 'node:fs/promises';
import {isAbsolute,join,resolve} from 'node:path';
import {homedir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {buildFromCaptures,captureReceipts,evidenceEligibility,baselineSource,encodeEvidencePacket} from './manifest-evidence.mjs';
import {makeCoverage} from './semantic-coverage.mjs';
import {makeLifecycle} from './evidence-phases.mjs';
import {supportSourceNames,digest} from './realtime-scope.mjs';
import {policyQueryText} from './catalog-policy.mjs';
import {fingerprint} from './strict-manifest.mjs';
import {canonicalSet,fixedKeys,parseStrictJson} from './strict-json.mjs';
import {protectedBytes} from './test-operation-gates.mjs';

export const PENDING_PRIVATE_REVIEW_REF='PENDING_ACTUAL_PRIVATE_REVIEW';
export const HISTORICAL_REVIEWER_REF='USER_DELEGATED_PRIVATE_REVIEW_CODEX_BOUNDED_STATIC_2026_12_22';
const E16_PIN_SHA256='436eec1c04590f050b5c1ee75fff529f27c477e2742d887092d7182d6733ae2d';
const HISTORICAL_PATHS={
 'B5':'inventory-aRCqXBHF/inventory-evidence.json',
 'E1.2':'e1-2-vK7BBZ/auth-helpers.raw.json',
 'E1.3':'e1-3-6OfoHW/rls-event.raw.json',
 'E1.4':'e1-4-mZslS3/dependencies.raw.json',
 'E1.5':'e1-5-chkwcd/authority.raw.json',
 'E1.6':'e1-6-3aDk09/candidate-manifest.private.json',
};
const BOOTSTRAP_PLAN={
 policy:'B',
 owner:'wms_test_owner',
 deployer:'wms_test_deployer',
 grantor:'supabase_admin',
 maintenanceBoundary:true,
 realtimeAcceptance:{
  signature:'realtime.apply_rls(wal jsonb, max_record_bytes integer)',
  roles:['wms_read_owner','wms_mutation_owner','wms_provision_owner','wms_app_runtime'],
  disposition:'CONDITIONALLY_ACCEPTED_HOSTED_BOUNDARY',
 },
};
const SHA256_RE=/^[a-f0-9]{64}$/u;
const INSTANT_RE=/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z$/u;

function parseArgs(args){
 const out={};
 const allowed={'--scope':'scope','--e174':'e174','--private-review':'privateReview'};
 for(let i=0;i<args.length;){
  const flag=args[i];
  const key=allowed[flag];
  if(!key||Object.hasOwn(out,key))throw Error('INVALID_ARGS');
  const path=args[i+1],sha256=args[i+2];
  if(typeof path!=='string'||!path.length||typeof sha256!=='string'||!SHA256_RE.test(sha256))throw Error('INVALID_ARGS');
  out[key]={path,sha256};
  i+=3;
 }
 if(!out.scope||!out.e174)throw Error('INVALID_ARGS');
 return out;
}

export function validatePrivateReviewRecord(bytes,{expectedSha256,scope,rt,scopeRecordSha256,e174RawSha256,now=Date.now()}={}){
 if(!SHA256_RE.test(expectedSha256??'')||digest(bytes)!==expectedSha256)throw Error('PRIVATE_REVIEW_SHA_MISMATCH');
 let rec;
 try{
  rec=parseStrictJson(Buffer.from(bytes).toString('utf8'));
  fixedKeys(rec,['format','reviewer','reviewerRef','reviewedAt','authorizedSourceRevision','scopeRecordSha256','e174RawSha256','realtimeDefinitionSha256','complete','releaseAuthorized']);
 }catch{
  throw Error('PRIVATE_REVIEW_RECORD_INVALID');
 }
 const reviewedAtMs=typeof rec.reviewedAt==='string'&&INSTANT_RE.test(rec.reviewedAt)?Date.parse(rec.reviewedAt):NaN;
 const observedAtMs=Date.parse(rt?.observedAt??'');
 const roundTripOk=Number.isFinite(reviewedAtMs)&&new Date(reviewedAtMs).toISOString().slice(0,19)===rec.reviewedAt.slice(0,19);
 const valid=
  rec.format==='wms-private-review/v1'&&
  typeof rec.reviewer==='string'&&rec.reviewer.trim().length>0&&rec.reviewer===scope?.reviewer&&
  typeof rec.reviewerRef==='string'&&rec.reviewerRef.trim().length>0&&!/[\x00-\x1f]/u.test(rec.reviewerRef)&&!/unknown/iu.test(rec.reviewerRef)&&rec.reviewerRef!==PENDING_PRIVATE_REVIEW_REF&&rec.reviewerRef!==HISTORICAL_REVIEWER_REF&&
  roundTripOk&&Number.isFinite(observedAtMs)&&Number.isFinite(now)&&reviewedAtMs>=observedAtMs&&reviewedAtMs<=now&&
  rec.authorizedSourceRevision===rt?.authorizedSourceRevision&&
  rec.scopeRecordSha256===scopeRecordSha256&&
  rec.e174RawSha256===e174RawSha256&&
  rec.realtimeDefinitionSha256===rt?.definitionSha256&&
  rec.complete===true&&
  rec.releaseAuthorized===false;
 if(!valid)throw Error('PRIVATE_REVIEW_RECORD_INVALID');
 return rec;
}

export async function runActualE2Review(args,{
 root=join(homedir(),'.config/wms-test'),
 load=p=>protectedBytes(p,root),
 makeOutDir=prefix=>mkdtemp(join(root,prefix)),
 writeFile=(p,data)=>fsWriteFile(p,data,{mode:0o600}),
 write=console.log,
 now=Date.now(),
 readSource=u=>readFile(u),
}={}){
 try{
  if(args.length===0||(args.length===1&&args[0]==='--help')){
   write(JSON.stringify({
    status:'PREPARED_NOT_AUTHORIZED',
    network:'NONE',
    execution:'NOT_RUN',
    usage:{
     draft:'node backend/tools/actual-e2-review.mjs --scope <SCOPE_PATH> <SCOPE_SHA256> --e174 <E174_RAW_PATH> <E174_RAW_SHA256>',
     finalize:'node backend/tools/actual-e2-review.mjs --scope <SCOPE_PATH> <SCOPE_SHA256> --e174 <E174_RAW_PATH> <E174_RAW_SHA256> --private-review <REVIEW_JSON_PATH> <REVIEW_SHA256>',
    },
   }));
   return 0;
  }
  const parsed=parseArgs(args);
  const resolveInput=p=>isAbsolute(p)?p:join(root,p);
  const historical=await Promise.all(Object.entries(HISTORICAL_PATHS).map(async([stage,path])=>({stage,text:(await load(join(root,path))).toString('utf8')})));
  const e16=historical.find(c=>c.stage==='E1.6');
  if(digest(e16.text)!==E16_PIN_SHA256)throw Error('E16_PIN');
  const scopeRecordBytes=await load(resolveInput(parsed.scope.path));
  const scopeRecordSha256=digest(scopeRecordBytes);
  if(scopeRecordSha256!==parsed.scope.sha256)throw Error('SCOPE_SHA_MISMATCH');
  const e174Bytes=await load(resolveInput(parsed.e174.path));
  const e174RawSha256=digest(e174Bytes);
  if(e174RawSha256!==parsed.e174.sha256)throw Error('E174_SHA_MISMATCH');
  const scope=parseStrictJson(scopeRecordBytes.toString('utf8'));
  const rtText=e174Bytes.toString('utf8');
  const rt=parseStrictJson(rtText);
  const privateReviewRecord=parsed.privateReview
   ?validatePrivateReviewRecord(await load(resolveInput(parsed.privateReview.path)),{
     expectedSha256:parsed.privateReview.sha256,
     scope,
     rt,
     scopeRecordSha256,
     e174RawSha256,
     now,
    })
   :null;
  const captures=[...historical,{stage:'E1.7.4',text:rtText}];
  const collectorBytes=await readSource(new URL('./realtime-review-candidate.mjs',import.meta.url));
  const supportSources=Object.fromEntries(await Promise.all(supportSourceNames.map(async n=>[n,await readSource(new URL(n,import.meta.url))])));
  const extractorBytes=await readSource(new URL('strict-manifest.mjs',import.meta.url));
  const reviewerRef=privateReviewRecord?privateReviewRecord.reviewerRef:PENDING_PRIVATE_REVIEW_REF;
  const privateReviewComplete=Boolean(privateReviewRecord);
  const context=makeCoverage(rt.catalogPolicy,reviewerRef);
  const lifecycle=makeLifecycle(rt.catalogPolicy,e174RawSha256,{bootstrapPlan:BOOTSTRAP_PLAN});
  const template={
   format:'wms-hosted-manifest/v2',
   status:'LOCAL_CANDIDATE_PENDING_REVIEW',
   target:{project:rt.target.project,serverVersion:'17.12',versionNum:'170012',database:'postgres',principal:'postgres',transport:'session-pooler',tlsPolicy:'verify-full'},
   baselineSource,
   extractor:{version:'wms-strict-manifest/v2',sha256:digest(extractorBytes)},
   evidence:[],
   functions:[],
   dependencies:[],
   schemas:[],
   memberships:[],
   events:[],
   h02:{aclSharedDependencyDelta:[],effectivePrivilegeDelta:'RECOMPUTE_E5_REQUIRED'},
   review:{requestedAt:new Date(now).toISOString().replace(/\.\d{3}Z$/u,'Z'),expiresAt:new Date(now+86400000).toISOString().replace(/\.\d{3}Z$/u,'Z'),externalApprovalRequired:true},
   policies:{h01:'EXACT_FOUR_PENDING_REVIEW',h02:'PUBLIC_EXECUTE_ONLY',h03:'NEW_ONLY_OPERATOR_BACKFILL',h04:'B_LOCAL_CANDIDATE',h05:'PRESERVE_PROVIDER_DEFAULTS'},
  };
  const {manifest,prePolicy,postPolicy}=buildFromCaptures(template,{captures,context,scopeRecordBytes,lifecycle,bootstrapPlan:BOOTSTRAP_PLAN,prePolicy:null,postPolicy:null,phaseCaptures:[]});
  const b=manifest.evidenceBinding;
  const register={
   provenance:'AUTHORIZED_CAPTURE',
   expiresAt:template.review.expiresAt,
   baselineSource,
   manifestSha256:fingerprint(manifest),
   extractorVersion:manifest.extractor.version,
   extractorSha256:digest(extractorBytes),
   contextSha256:b.contextSha256,
   postContextSha256:b.postContextSha256,
   scopeRecordSha256,
   lifecycleSha256:lifecycle.planSha256,
   phaseCaptures:[],
   catalogQuerySha256:digest(policyQueryText(rt.catalogPolicy.actors)),
   captures:captureReceipts(captures).map(({raw,...r})=>r),
   coverage:Object.fromEntries(Object.entries(context).map(([k,s])=>[k,{querySha256:s.querySha256,captureStage:s.captureStage,rowsSha256:fingerprint(canonicalSet(s.rows))}])),
   privateReview:{complete:privateReviewComplete,manifestSha256:fingerprint(manifest),reviewerRef},
  };
  const registerSha256=fingerprint(register);
  const packet={captures,context,register,registerSha256,prePolicy,postPolicy,lifecycle,phaseCaptures:[],scopeRecordBytes,scopeRecordSha256,collectorBytes,supportSources,extractorBytes};
  const eligibility=evidenceEligibility(manifest,packet,{purpose:'REVIEW',now});
  if(!privateReviewRecord){
   const dir=await makeOutDir('actual-e2-draft-');
   const manifestPath=join(dir,'manifest.json'),packetPath=join(dir,'packet.json');
   const manifestText=JSON.stringify(manifest,null,2)+'\n',packetText=JSON.stringify(encodeEvidencePacket(packet),null,2)+'\n';
   await writeFile(manifestPath,manifestText);
   await writeFile(packetPath,packetText);
   if(eligibility.eligible===false&&eligibility.reason==='PRIVATE_REVIEW'){
    write(JSON.stringify({
     status:'ACTUAL_E2_DRAFT_PENDING_PRIVATE_REVIEW',
     path:dir,
     manifestPath,
     packetPath,
     manifestSha256:digest(manifestText),
     manifestCanonicalSha256:fingerprint(manifest),
     packetSha256:digest(packetText),
     registerSha256,
     scopeRecordSha256,
     e174RawSha256,
     authorizedSourceRevision:rt.authorizedSourceRevision,
     realtimeDefinitionSha256:rt.definitionSha256,
     expectedReviewer:scope.reviewer,
     eligibility,
     privateReviewComplete:false,
     releaseAuthorized:false,
    }));
    return 0;
   }
   write(JSON.stringify({status:'ACTUAL_E2_DRAFT_BLOCKED',path:dir,manifestPath,packetPath,eligibility,privateReviewComplete:false,releaseAuthorized:false}));
   return 2;
  }
  const materializeEligibility=evidenceEligibility(manifest,packet,{purpose:'MATERIALIZE',now});
  if(!eligibility.eligible||eligibility.status!=='ELIGIBLE_FOR_OWNER_REVIEW'||!materializeEligibility.eligible||materializeEligibility.status!=='ELIGIBLE_FOR_OWNER_REVIEW'){
   write(JSON.stringify({status:'ACTUAL_E2_DRAFT_BLOCKED',eligibility,materializeEligibility,privateReviewComplete:false,releaseAuthorized:false}));
   return 2;
  }
  const dir=await makeOutDir('actual-e2-');
  const manifestPath=join(dir,'manifest.json'),packetPath=join(dir,'packet.json');
  const manifestText=JSON.stringify(manifest,null,2)+'\n',packetText=JSON.stringify(encodeEvidencePacket(packet),null,2)+'\n';
  await writeFile(manifestPath,manifestText);
  await writeFile(packetPath,packetText);
  write(JSON.stringify({
   status:'ACTUAL_E2_REVIEW_READY',
   path:dir,
   manifestPath,
   packetPath,
   manifestSha256:digest(manifestText),
   manifestCanonicalSha256:fingerprint(manifest),
   packetSha256:digest(packetText),
   registerSha256,
   scopeRecordSha256,
   e174RawSha256,
   privateReviewSha256:parsed.privateReview.sha256,
   authorizedSourceRevision:rt.authorizedSourceRevision,
   reviewer:privateReviewRecord.reviewer,
   reviewerRef:privateReviewRecord.reviewerRef,
   eligibility,
   materializeEligibility,
   privateReviewComplete:true,
   releaseAuthorized:false,
  }));
  return 0;
 }catch(e){
  write(JSON.stringify({status:'ACTUAL_E2_DRAFT_BLOCKED',reason:e.message,releaseAuthorized:false}));
  return 2;
 }
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 process.exitCode=await runActualE2Review(process.argv.slice(2));
}
