// Shape, verified bounded capture provenance, and owner approval are separate gates.
import {validateManifest,fingerprint,normalizeFunction,projectH02,acl,normalizeDependencies} from './strict-manifest.mjs';
import {parseStrictJson,canonical,canonicalSet,fixedKeys} from './strict-json.mjs';
import {verifyRealtimeScope,evidenceRevision,digest} from './realtime-scope.mjs';
import {policyQueryText} from './catalog-policy.mjs';
import {snapshotFunction} from './h02-rehearsal.mjs';
import {makeLifecycle,validateLifecycle,samePolicy,currentTransitionSources,verifyHistoricalTransitionSources} from './evidence-phases.mjs';
import {validateCoverage,manifestDependencies} from './semantic-coverage.mjs';
import {ALLOWED_CONTINUATION_OPS,checkPhaseCompletion,hasValidDualApprovals,protectedBytes} from './test-operation-gates.mjs';
import {loadProtectedRecoveryContext,recoveryFormat,validateContinuationAuthorization,validateFreshAfterVerification,validateRecoveryPredecessor,validateSourceTransition,validateSingleOwnerFreshAfterVerification,validateHistoricalE4Record} from './e4-recovery.mjs';
import {assertActiveGovernanceTransition,singleOwnerAuthorizationFormat,validateSingleOwnerAuthorization} from './governance-transition.mjs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const protectedPhaseContexts=new WeakMap();
export async function loadProtectedPhaseContext(packet,path,{root,read=protectedBytes}={}){
 const index=parseStrictJson((await read(path,root)).toString('utf8'));
 const contexts={};
 for(const [phase,entry] of Object.entries(index)){
  const context={...entry};
  if(root===undefined){const revision=execFileSync('git',['-C',fileURLToPath(new URL('../../',import.meta.url)),'rev-parse','HEAD'],{encoding:'utf8'}).trim();need(context.source===revision,'PHASE_CANDIDATE_SOURCE');}
  for(const key of ['approval','completion','manifest','artifact','query']){
   const bytes=await read(entry[key+'Path'],root);
   need(digest(bytes)===entry[key+'Sha256'],'PROTECTED_PHASE_DIGEST');
   context[key==='approval'?'approvalBytes':key==='completion'?'completionBytes':key+'Bytes']=bytes;
  }
  if(entry.governanceTransitionPath){
   const bytes=await read(entry.governanceTransitionPath,root);
   need(digest(bytes)===entry.governanceTransitionSha256,'PROTECTED_GOVERNANCE_TRANSITION_DIGEST');
   context.governanceTransitionBytes=bytes;
  }
  for(const [key,code] of [
   ['verifyAfterHistorical','PROTECTED_VERIFY_AFTER_HISTORICAL_DIGEST'],
   ['verifyAfterFreshAfter','PROTECTED_VERIFY_AFTER_FRESH_AFTER_DIGEST'],
   ['verifyAfterAuthorization','PROTECTED_VERIFY_AFTER_AUTHORIZATION_DIGEST'],
   ['verifyAfterArtifact','PROTECTED_VERIFY_AFTER_ARTIFACT_DIGEST'],
   ['verifyAfterTransition','PROTECTED_VERIFY_AFTER_TRANSITION_DIGEST'],
  ]){
   if(entry[key+'Path']){
    const bytes=await read(entry[key+'Path'],root);
    need(digest(bytes)===entry[key+'Sha256'],code);
    context[key+'Bytes']=bytes;
   }
  }
  if(entry.predecessorPath){
   const bytes=await read(entry.predecessorPath,root);
   need(digest(bytes)===entry.predecessorSha256,'PROTECTED_PREDECESSOR_DIGEST');
   context.predecessorBytes=bytes;
   context.predecessor={...parseStrictJson(bytes.toString('utf8')),sha256:digest(bytes)};
  }
  if(entry.recoveryPackagePath){
   const pkgBytes=await read(entry.recoveryPackagePath,root);
   need(digest(pkgBytes)===entry.recoveryPackageSha256,'PROTECTED_RECOVERY_PACKAGE_DIGEST');
   const spec=parseStrictJson(pkgBytes.toString('utf8'));
   context.recoveryFiles=await loadProtectedRecoveryContext(spec,{root,read});
  }
  contexts[phase]=context;
 }
 protectedPhaseContexts.set(packet,contexts);
}
export function verifyProtectedPhaseObservations(manifest,packet,phaseReceipts=captureReceipts(packet.phaseCaptures),{now=Date.now()}={}){
 const contexts=protectedPhaseContexts.get(packet);let predecessor=null;let activeContinuation=null;
 const rtTarget=Array.isArray(packet?.captures)?parseStrictJson(packet.captures.find(c=>c.stage==='E1.7.4')?.text??'{}')?.target:undefined;
 for(const capture of phaseReceipts){
  const context=contexts?.[capture.stage];need(context,'PROTECTED_PHASE_CONTEXT_REQUIRED');
  need(fingerprint(parseStrictJson(context.manifestBytes.toString('utf8')))===fingerprint(manifest),'PHASE_MANIFEST_BINDING');
  const stage={E5_OBSERVED_AFTER:'E5',E6_OBSERVED_BOOTSTRAP:'E6',POSTCLEANUP_OBSERVED:'E7'}[capture.stage];need(stage,'PHASE_OPERATION_STAGE');
  need(context.queryBytes.toString('utf8')===policyQueryText(capture.raw.catalogPolicy.actors),'PHASE_QUERY_SOURCE');
  if(!predecessor){
   predecessor=context.predecessor;
   if(predecessor?.format===recoveryFormat){
    need(Buffer.isBuffer(context.predecessorBytes)&&context.recoveryFiles,'PROTECTED_RECOVERY_PACKAGE_REQUIRED');
    need(digest(context.predecessorBytes)===digest(context.recoveryFiles.recordBytes),'PROTECTED_RECOVERY_RECORD_MISMATCH');
    need(digest(context.manifestBytes)===digest(context.recoveryFiles.manifestBytes),'PROTECTED_RECOVERY_MANIFEST_MISMATCH');
    const histSource=parseStrictJson(context.predecessorBytes.toString('utf8')).source;
    const histPacket=decodeEvidencePacket(parseStrictJson(context.recoveryFiles.packetBytes.toString('utf8')));
    need(
     canonical(packet.captures)===canonical(histPacket.captures)
     &&packet.scopeRecordSha256===histPacket.scopeRecordSha256
     &&packet.lifecycle?.planSha256===histPacket.lifecycle?.planSha256
     &&canonical(packet.context)===canonical(histPacket.context)
     &&canonical(packet.prePolicy)===canonical(histPacket.prePolicy)
     &&canonical(packet.postPolicy)===canonical(histPacket.postPolicy)
     &&packet.register?.manifestSha256===histPacket.register?.manifestSha256
     &&packet.register?.contextSha256===histPacket.register?.contextSha256
     &&packet.register?.postContextSha256===histPacket.register?.postContextSha256
     &&packet.register?.scopeRecordSha256===histPacket.register?.scopeRecordSha256
     &&packet.register?.lifecycleSha256===histPacket.register?.lifecycleSha256,
     'PROTECTED_RECOVERY_PACKET_MISMATCH',
    );
    const recovery=validateRecoveryPredecessor(context.predecessorBytes,{...context.recoveryFiles,source:context.source,historicalSource:histSource,operator:context.operator,now});
    const continuation=validateContinuationAuthorization(context.recoveryFiles.continuationAuthorizationBytes,{recovery,fromSource:histSource,toSource:context.source,target:rtTarget,operator:context.operator,now});
    validateSourceTransition(context.recoveryFiles.sourceTransitionBytes,{recovery,authorization:context.recoveryFiles.continuationAuthorizationBytes,fromSource:histSource,toSource:context.source,stage,stageArtifactBytes:context.artifactBytes});
    validateFreshAfterVerification(context.recoveryFiles.freshAfterVerificationBytes,{record:recovery,authorizationBytes:context.recoveryFiles.continuationAuthorizationBytes,manifest,packet,source:context.source,target:rtTarget,now});
    activeContinuation={authorization:continuation,recovery,files:context.recoveryFiles,fromSource:histSource,toSource:context.source};
    predecessor={sha256:recovery.sha256,completedAt:recovery.completedAt};
   } else {
    need(predecessor?.kind==='OPERATION_COMPLETION'&&predecessor.stage==='E4'&&predecessor.outcome==='SUCCEEDED'&&predecessor.source===context.source&&predecessor.manifestSha256===digest(context.manifestBytes),'E4_COMPLETION_REQUIRED');
    const verifyAfter=typeof predecessor.rehearsalPassedRef==='string'&&predecessor.rehearsalPassedRef.startsWith('E4_VERIFY_AFTER:');
    if(verifyAfter){
     need(
      Buffer.isBuffer(context.verifyAfterHistoricalBytes)
      &&Buffer.isBuffer(context.verifyAfterFreshAfterBytes)
      &&Buffer.isBuffer(context.verifyAfterAuthorizationBytes)
      &&Buffer.isBuffer(context.verifyAfterArtifactBytes)
      &&Buffer.isBuffer(context.verifyAfterTransitionBytes),
      'PROTECTED_VERIFY_AFTER_EVIDENCE_REQUIRED',
     );
     need(
      predecessor.historicalRecordSha256===digest(context.verifyAfterHistoricalBytes)
      &&predecessor.freshAfterVerificationSha256===digest(context.verifyAfterFreshAfterBytes)
      &&predecessor.recoveryAuthorizationSha256===digest(context.verifyAfterAuthorizationBytes)
      &&predecessor.verifyAfterArtifactSha256===digest(context.verifyAfterArtifactBytes)
      &&Buffer.isBuffer(context.governanceTransitionBytes)
      &&predecessor.transitionSha256===digest(context.verifyAfterTransitionBytes)
      &&digest(context.verifyAfterTransitionBytes)===digest(context.governanceTransitionBytes),
      'PROTECTED_VERIFY_AFTER_BINDING',
     );
     const checked=validateSingleOwnerFreshAfterVerification(context.verifyAfterFreshAfterBytes,{historicalRecordBytes:context.verifyAfterHistoricalBytes,authorizationBytes:context.verifyAfterAuthorizationBytes,transitionBytes:context.verifyAfterTransitionBytes,source:context.source,manifestBytes:context.manifestBytes,artifactBytes:context.verifyAfterArtifactBytes,target:rtTarget?{...rtTarget,tlsAuthorized:true}:rtTarget,now});
     need(checked.historical.record.manifestSha256===digest(context.manifestBytes),'PROTECTED_VERIFY_AFTER_HISTORICAL_MANIFEST_BINDING');
     need(predecessor.freshAfterVerificationSha256===checked.verificationSha256,'PROTECTED_VERIFY_AFTER_FRESH_AFTER_BINDING');
    }
   }
  } else if(activeContinuation){
   need(context.source===activeContinuation.toSource&&digest(context.manifestBytes)===digest(activeContinuation.files.manifestBytes),'PROTECTED_RECOVERY_CHAIN_BINDING');
   validateSourceTransition(activeContinuation.files.sourceTransitionBytes,{recovery:activeContinuation.recovery,authorization:activeContinuation.files.continuationAuthorizationBytes,fromSource:activeContinuation.fromSource,toSource:activeContinuation.toSource,stage,stageArtifactBytes:context.artifactBytes});
  }
  const result=checkPhaseCompletion(capture.raw,{...context,stage,transitionBytes:context.governanceTransitionBytes??null,previousCompletionSha256:predecessor.sha256,previousCompletedAt:predecessor.completedAt,continuationAuthorization:activeContinuation?.authorization??null,now});
  predecessor={sha256:result.completionSha256,completedAt:result.completedAt};
 }
 return {status:'PROTECTED_RECORDS_VERIFIED',releaseAuthorized:false,recoveryMode:Boolean(activeContinuation)};
}
export const baselineSource=evidenceRevision;
export const contextSections=['schemas','callers','roles','memberships','defaultPrivileges','effectivePrivileges','dependencies','sharedDependencies','storedOidPaths','dynamicPaths'];
const need=(b,code)=>{if(!b)throw Error(code);};
export function normalizeContext(c){fixedKeys(c,contextSections);return Object.fromEntries(contextSections.map(k=>{const s=c[k];fixedKeys(s,['status','scope','captureStage','querySha256','rows']);need(['OBSERVED','REVIEWED_BOUNDED','PROJECTED','UNKNOWN'].includes(s.status)&&typeof s.scope==='string'&&s.scope.length>0&&typeof s.captureStage==='string'&&/^[a-f0-9]{64}$/u.test(s.querySha256)&&Array.isArray(s.rows),'CONTEXT_SHAPE');return [k,{...s,rows:canonicalSet(s.rows)}];}));}
export function captureReceipts(captures){need(Array.isArray(captures),'CAPTURES');const rows=captures.map(c=>{fixedKeys(c,['stage','text']);need(typeof c.stage==='string'&&typeof c.text==='string','CAPTURE');return {stage:c.stage,rawSha256:digest(c.text),canonicalSha256:fingerprint(parseStrictJson(c.text)),raw:parseStrictJson(c.text)};});need(new Set(rows.map(c=>c.stage)).size===rows.length,'DUPLICATE_STAGE');return rows.sort((a,b)=>a.stage<b.stage?-1:a.stage>b.stage?1:0);}
// Parse PostgreSQL text[] without discarding identifier quotes inside ACL items.
export function parseCatalogAcl(value){if(value===null||Array.isArray(value))return value;need(typeof value==='string'&&value.startsWith('{')&&value.endsWith('}'),'ACL_TEXT');if(value==='{}')return [];const rows=[];let token='',quoted=false,escaped=false;for(const ch of value.slice(1,-1)){if(escaped){token+=ch;escaped=false;}else if(ch==='\\')escaped=true;else if(ch==='"')quoted=!quoted;else if(ch===','&&!quoted){rows.push(token);token='';}else token+=ch;}need(!quoted&&!escaped&&token.length>0,'ACL_TEXT');rows.push(token);return rows;}
export function adaptFunction(r){if(Object.hasOwn(r,'returnType'))return normalizeFunction(r);return normalizeFunction({signature:`${r.schema_name}.${r.function_name}(${r.identity_arguments})`,returnType:r.return_type,owner:r.owner,language:r.language,kind:r.kind,securityDefiner:r.security_definer,volatility:r.volatility,parallel:r.parallel,leakproof:r.leakproof,strict:r.strict,returnsSet:r.returns_set,cost:r.cost,rows:r.estimated_rows,support:r.support_function==='-'?null:r.support_function,configuration:r.configuration,rawAcl:parseCatalogAcl(r.raw_acl),acl:r.acl,definition:r.definition});}
const observedFunctions=receipts=>{
 const result=new Map();
 for(const r of receipts.flatMap(c=>c.raw.functions??(c.raw.routine?[c.raw.routine]:[])).filter(r=>typeof r.definition==='string')){
  const f=adaptFunction(r),prior=result.get(f.signature);if(prior&&fingerprint(prior)!==fingerprint(f))throw Error('CONFLICTING_FUNCTION_OBSERVATION');result.set(f.signature,f);
 }
 return canonicalSet([...result.values()]);
};
export function buildFromCaptures(template,{captures,context,scopeRecordBytes,prePolicy,postPolicy,lifecycle,bootstrapPlan=null,phaseCaptures=[]}){
 const receipts=captureReceipts(captures),m=structuredClone(template);delete m.evidenceBinding;
 m.functions=observedFunctions(receipts);if(m.functions.length!==6||!['B5','E1.2','E1.3','E1.4','E1.5','E1.6','E1.7.4'].every(stage=>receipts.some(c=>c.stage===stage)))m.status='INCOMPLETE';
 m.evidence=receipts.map(c=>({stage:c.stage,rawSha256:c.rawSha256,canonicalSha256:c.canonicalSha256,source:c.raw.baselineSourceRevision??c.raw.sourceRevision,status:'OBSERVED_NOT_APPROVED'}));
 const e1Policy=receipts.find(c=>c.stage==='E1.7.4')?.raw.catalogPolicy;
 const schemas=new Map(),edges=new Map(),deps=[];
 for(const {raw} of receipts){for(const s of (raw.schemas??[]).filter(s=>s.owner!==null&&Object.hasOwn(s,'acl')&&s.acl!==null))schemas.set(s.schema_name??s.name,{name:s.schema_name??s.name,owner:s.owner,acl:acl(s.acl,['USAGE','CREATE'])});for(const e of raw.callerEdges??[]){const row={role:e.role_name,member:e.member,grantor:e.grantor,admin:e.admin_option,set:e.set_option,inherit:e.inherit_option};edges.set([row.role,row.member,row.grantor].join('\0'),row);}for(const d of raw.dependencies??[])if(d.object_catalog)deps.push({catalog:d.object_catalog.replace('pg_catalog.',''),identity:d.object_identity,subid:d.objsubid,referencedCatalog:d.referenced_catalog.replace('pg_catalog.',''),referencedIdentity:d.referenced_identity,referencedSubid:d.refobjsubid,type:d.deptype});}
 for(const edge of e1Policy?.context.memberships??[]){const key=[edge.role,edge.member,edge.grantor].join('\0'),prior=edges.get(key);need(!prior||canonical(prior)===canonical(edge),'CONFLICTING_MEMBERSHIP_OBSERVATION');edges.set(key,edge);}
 m.schemas=[...schemas.values()];m.memberships=[...edges.values()];for(const f of e1Policy?.functions??[])for(const d of f.dependencies)deps.push({catalog:d.class,identity:d.identity,subid:d.subid,referencedCatalog:d.referencedClass,referencedIdentity:d.referencedIdentity,referencedSubid:d.referencedSubid,type:d.type});m.dependencies=canonicalSet([...new Map(deps.map(d=>[canonical(d),d])).values()]);
 const b=m.functions.find(f=>f.signature==='public.rls_auto_enable()');if(b){m.h02.before=b;m.h02.after=projectH02(b);m.h02.beforeSha256=fingerprint(b);m.h02.afterSha256=fingerprint(m.h02.after);}
 const events=receipts.flatMap(c=>c.raw.eventTriggers??[]);if(events.length){const mapped=events.map(e=>({name:e.event_name,owner:e.owner,signature:`${e.function_schema}.${e.function_name}(${e.function_arguments})`,event:e.event_type,enabled:e.enabled,tags:canonicalSet(e.tags)}));m.events=canonicalSet([...new Map(mapped.map(e=>[canonical(e),e])).values()]);}
 const coverage=context??Object.fromEntries(contextSections.map(k=>[k,{status:'UNKNOWN',scope:'Not captured in supplied bounded raw inputs',captureStage:'NONE',querySha256:'0'.repeat(64),rows:[]}]));
 const phaseReceipts=captureReceipts(phaseCaptures);
 lifecycle=lifecycle??(e1Policy?makeLifecycle(e1Policy,receipts.find(c=>c.stage==='E1.7.4').rawSha256,{bootstrapPlan,observations:phaseReceipts}):null);
 prePolicy=prePolicy??lifecycle?.e6Expected?.policy??null;postPolicy=postPolicy??lifecycle?.postExpected?.policy??null;
 m.evidenceBinding={lifecycleSha256:lifecycle?.planSha256??fingerprint(lifecycle?.plan),contextSha256:fingerprint({coverage:normalizeContext(coverage),policy:e1Policy??null}),postContextSha256:fingerprint(postPolicy??null),captureSetSha256:fingerprint(receipts.map(({raw,...r})=>r)),scopeRecordSha256:digest(scopeRecordBytes??Buffer.alloc(0))};
 return {manifest:validateManifest(m),context:coverage,prePolicy,postPolicy,lifecycle,phaseCaptures,status:'PENDING_EVIDENCE_REVIEW'};
}
export function evidenceEligibility(manifest,p={}, {purpose='REVIEW',now=Date.now(),maxAgeMs=24*60*60*1000,continuationAuthorization=null,governanceTransitionBytes=null,governanceSource=null,singleOwnerAuthorizationBytes=null,singleOwnerArtifactBytes=null,singleOwnerManifestBytes=null,historicalLifecycleCompatibility=null}={}){try{
 const m=validateManifest(manifest),b=m.evidenceBinding;need(m.status!=='INCOMPLETE'&&b,'SEMANTIC_BINDING_REQUIRED');
 const {register,registerSha256,captures,context,prePolicy,postPolicy,scopeRecordBytes,scopeRecordSha256,collectorBytes,supportSources,extractorBytes,lifecycle,phaseCaptures}=p;
 need(Object.hasOwn(p,'prePolicy')&&Object.hasOwn(p,'postPolicy'),'PACKET_POLICY_FIELDS');
 need(register&&fingerprint(register)===registerSha256,'EXTERNAL_REGISTER_DIGEST');
 fixedKeys(register,['provenance','baselineSource','manifestSha256','extractorVersion','extractorSha256','contextSha256','postContextSha256','scopeRecordSha256','catalogQuerySha256','captures','coverage','privateReview','expiresAt','lifecycleSha256','phaseCaptures']);const clockNow=register.provenance==='SYNTHETIC_LOCAL'?now:Date.now();const contEv=continuationAuthorization?.privateReviewerApproval?.evidenceHashes;const continuationEligible=continuationAuthorization?.purpose==='POST_E4_CONTINUATION'&&Array.isArray(continuationAuthorization.allowedOperations)&&canonical(continuationAuthorization.allowedOperations)===canonical(ALLOWED_CONTINUATION_OPS)&&hasValidDualApprovals(continuationAuthorization,{expectedHistoricalSource:continuationAuthorization.historicalSource,expectedSource:continuationAuthorization.continuationSource,expectedScope:continuationAuthorization.allowedOperations,expectedEvidenceHashes:{recoverySha256:continuationAuthorization.recoverySha256,manifestSha256:contEv?.manifestSha256,packetSha256:contEv?.packetSha256,e5ArtifactSha256:contEv?.e5ArtifactSha256,e6ArtifactSha256:contEv?.e6ArtifactSha256,e7ArtifactSha256:contEv?.e7ArtifactSha256},window:{startsAt:continuationAuthorization.startsAt,expiresAt:continuationAuthorization.expiresAt},operator:continuationAuthorization.operator,now:clockNow});need(['SYNTHETIC_LOCAL','AUTHORIZED_CAPTURE'].includes(register.provenance)&&Number.isFinite(Date.parse(register.expiresAt)),'REGISTER_PROVENANCE');
 need(register.manifestSha256===fingerprint(m)&&m.baselineSource===baselineSource&&register.baselineSource===baselineSource,'SOURCE_MANIFEST_BINDING');
 need(register.extractorVersion===m.extractor.version&&digest(extractorBytes)===m.extractor.sha256&&register.extractorSha256===m.extractor.sha256,'EXTRACTOR_SOURCE');
 const historicalRealtime=parseStrictJson(captures.find(c=>c.stage==='E1.7.4')?.text??'{}');
 const authorizedSource=historicalRealtime.authorizedSourceRevision??historicalRealtime.scopeBinding?.authorizedSourceRevision??historicalRealtime.baselineSourceRevision;
 need(/^[a-f0-9]{40}$/u.test(authorizedSource??''),'AUTHORIZED_SOURCE_REVISION');
 // Governance is an external protected record. It is optional here so old
 // historical packets remain valid under their historical rules; when a new
 // execution packet supplies it, the transition must already be ACTIVE and
 // source-bound. No legacy reviewer field is rewritten or synthesized.
 let delegatedAuthorization=null;
 if(singleOwnerAuthorizationBytes){
  need(singleOwnerAuthorizationBytes instanceof Buffer&&singleOwnerArtifactBytes instanceof Buffer&&singleOwnerManifestBytes instanceof Buffer&&governanceTransitionBytes instanceof Buffer,'SINGLE_OWNER_AUTHORIZATION_INPUTS');
  const suppliedManifest=parseStrictJson(singleOwnerManifestBytes.toString('utf8'));
  need(fingerprint(suppliedManifest)===fingerprint(m),'SINGLE_OWNER_MANIFEST_BINDING');
  const suppliedAuthorization=parseStrictJson(singleOwnerAuthorizationBytes.toString('utf8'));
  need(suppliedAuthorization.format===singleOwnerAuthorizationFormat,'SINGLE_OWNER_AUTHORIZATION_FORMAT');
  delegatedAuthorization=validateSingleOwnerAuthorization(singleOwnerAuthorizationBytes,{stage:suppliedAuthorization.stage,source:governanceSource??suppliedAuthorization.source,manifestBytes:singleOwnerManifestBytes,artifactBytes:singleOwnerArtifactBytes,transitionBytes:governanceTransitionBytes,now}).authorization;
 }
 const executionSource=governanceSource??delegatedAuthorization?.source??authorizedSource;
 let governanceStatus='HISTORICAL_RULES';
 if(governanceTransitionBytes){
  const transition=assertActiveGovernanceTransition(governanceTransitionBytes,{source:executionSource,now});
  governanceStatus=transition.status;
 }
 const historicalExpiryAllowed=Boolean(delegatedAuthorization)
  &&['RECOVERY','PHASE'].includes(delegatedAuthorization.authorizationType)
  &&['E4','E5','E6','E7'].includes(delegatedAuthorization.stage)
  &&executionSource!==authorizedSource
  &&Date.parse(m.review?.expiresAt)<=clockNow
  &&Date.parse(register.expiresAt)<=clockNow
  &&m.review?.expiresAt===register.expiresAt;
 need(Date.parse(register.expiresAt)>clockNow||continuationEligible||historicalExpiryAllowed,'REGISTER_PROVENANCE_EXPIRY');
 const captureTime=register.provenance==='SYNTHETIC_LOCAL'?Date.now():Date.parse(historicalRealtime.observedAt);
 need(Number.isFinite(captureTime)&&captureTime<=Date.now(),'REALTIME_CAPTURE_TIME');
 const verifiedScope=verifyRealtimeScope(scopeRecordBytes,{expectedRecordSha256:scopeRecordSha256,collectorBytes,supportSources,sourceRevision:authorizedSource,now:captureTime});
 need(register.scopeRecordSha256===scopeRecordSha256&&b.scopeRecordSha256===scopeRecordSha256,'SCOPE_BINDING');
 const receipts=captureReceipts(captures);need(['B5','E1.2','E1.3','E1.4','E1.5','E1.6','E1.7.4'].every(stage=>receipts.some(c=>c.stage===stage)),'PARTIAL_CAPTURE');need(receipts.length===m.evidence.length&&register.captures.length===receipts.length,'PARTIAL_CAPTURE');
 need(fingerprint(receipts.map(({raw,...r})=>r))===b.captureSetSha256,'CAPTURE_SET');
 for(const e of m.evidence){const c=receipts.find(c=>c.stage===e.stage),r=register.captures.find(c=>c.stage===e.stage);if(c)for(const flag of ['snapshotConsistent','rolePresenceConsistent','schemaPresenceConsistent'])if(Object.hasOwn(c.raw,flag))need(c.raw[flag]===true,'CAPTURE_INCONSISTENT');need(c&&r&&c.rawSha256===e.rawSha256&&c.canonicalSha256===e.canonicalSha256&&r.rawSha256===e.rawSha256&&r.canonicalSha256===e.canonicalSha256&&e.source===baselineSource,'RAW_CANONICAL_SOURCE');need((c.raw.baselineSourceRevision??c.raw.sourceRevision)===baselineSource&&c.raw.target?.project===m.target.project,'CAPTURE_TARGET');if(register.provenance==='AUTHORIZED_CAPTURE'&&c.stage==='B5')need(c.raw.status==='DRIFT'&&c.raw.target.databaseHost==='aws-1-ap-northeast-2.pooler.supabase.com'&&String(c.raw.target.databasePort)==='5432'&&c.raw.target.principal==='postgres'&&c.raw.mutations==='NONE','B5_SCOPE');if(register.provenance==='AUTHORIZED_CAPTURE'&&!['B5','E1.6'].includes(c.stage))need(c.raw.status==='OBSERVED_NOT_APPROVED'&&c.raw.identity&&c.raw.identity.read_only==='on'&&c.raw.identity.recovery===false&&c.raw.target?.tlsAuthorized===true&&c.raw.target?.host==='aws-1-ap-northeast-2.pooler.supabase.com'&&c.raw.target.port===5432&&c.raw.target.transport==='session-pooler'&&c.raw.target.tlsPolicy==='verify-full'&&c.raw.mutations==='NONE','CAPTURE_SCOPE');if(c.raw.identity)need(c.raw.identity.current_user==='postgres'&&c.raw.identity.session_user==='postgres'&&c.raw.identity.database==='postgres'&&c.raw.identity.version_num==='170012','CAPTURE_IDENTITY');}
 const rt=receipts.find(c=>c.stage==='E1.7.4');need(rt?.raw.scopeBinding?.scopeRecordSha256===scopeRecordSha256&&rt.raw.scopeBinding.collectorSha256===digest(collectorBytes)&&rt.raw.scopeBinding.evidenceSourceRevision===baselineSource&&rt.raw.scopeBinding.authorizedSourceRevision===verifiedScope.authorizedSourceRevision&&(rt.raw.authorizedSourceRevision??rt.raw.baselineSourceRevision)===verifiedScope.authorizedSourceRevision&&rt.raw.target.host==='aws-1-ap-northeast-2.pooler.supabase.com'&&rt.raw.target.port===5432&&rt.raw.target.transport==='session-pooler'&&rt.raw.target.tlsPolicy==='verify-full'&&rt.raw.mutations==='NONE','REALTIME_CAPTURE');
 // Immutable historical reference is an evidence gate, not a shape/type rule.
 if(register.provenance!=='SYNTHETIC_LOCAL')need(m.events[0]?.owner==='postgres'&&m.evidence.find(e=>e.stage==='E1.6')?.rawSha256==='436eec1c04590f050b5c1ee75fff529f27c477e2742d887092d7182d6733ae2d','E16_PIN');
 const e1Policy=rt.raw.catalogPolicy;
 const phaseReceipts=captureReceipts(phaseCaptures);need(register.lifecycleSha256===lifecycle.planSha256&&b.lifecycleSha256===lifecycle.planSha256,'LIFECYCLE_BINDING');
 const phaseAuthority=p.phaseAuthority??null;
 need(!phaseAuthority||Object.keys(phaseAuthority).length===0,'LEGACY_EMBEDDED_PHASE_AUTHORITY_UNSUPPORTED');
 if(register.provenance==='AUTHORIZED_CAPTURE'){
  verifyProtectedPhaseObservations(m,p,phaseReceipts);
 }
 need(canonical(register.phaseCaptures)===canonical(phaseReceipts.map(({raw,...r})=>r)),'PHASE_RECEIPTS');
 const trustedNow=register.provenance==='AUTHORIZED_CAPTURE'?Date.now():now;
 const trustedMaxAge=register.provenance==='AUTHORIZED_CAPTURE'?24*60*60*1000:maxAgeMs;
 need(Number.isFinite(trustedNow)&&Number.isFinite(trustedMaxAge)&&trustedMaxAge>=0,'TRUSTED_CLOCK');
 let previous='GENESIS',lastTime=-Infinity,lastSequence=0;
 for(const c of phaseReceipts){
  const r=c.raw;fixedKeys(r,['captureFormat','phase','kind','sourceRevision','authorizationReference','operationReference','authorizationRecordSha256','operationRecordSha256','target','identity','observedAt','sequence','previousReceiptSha256','querySha256','windowStart','windowEnd','mutations','catalogPolicy']);
  const observedTime=Date.parse(r.observedAt),start=Date.parse(r.windowStart),end=Date.parse(r.windowEnd),synthetic=register.provenance==='SYNTHETIC_LOCAL';
  const expectedPhaseSource=register.provenance==='AUTHORIZED_CAPTURE'?protectedPhaseContexts.get(p)?.[c.stage]?.source:verifiedScope.authorizedSourceRevision;
  need(['E5_OBSERVED_AFTER','E6_OBSERVED_BOOTSTRAP','POSTCLEANUP_OBSERVED'][lastSequence]===r.phase&&c.stage===r.phase&&r.captureFormat==='wms-phase-capture/v1'&&r.kind==='OBSERVED'&&r.sourceRevision===expectedPhaseSource&&r.mutations==='NONE'&&typeof r.authorizationReference==='string'&&r.authorizationReference.length>0&&typeof r.operationReference==='string'&&r.operationReference.length>0&&Number.isFinite(observedTime)&&Number.isFinite(start)&&Number.isFinite(end)&&start<=observedTime&&observedTime<=end&&observedTime<=trustedNow&&(!synthetic||trustedNow-observedTime<=trustedMaxAge)&&observedTime>=lastTime&&r.sequence===lastSequence+1&&r.previousReceiptSha256===previous&&(!synthetic||r.querySha256===digest('wms-phase-capture/v1:'+r.phase))&&canonical(r.target)===canonical(rt.raw.target)&&canonical(r.identity)===canonical(rt.raw.identity),'PHASE_OBSERVATION');
  previous=c.rawSha256;lastTime=observedTime;lastSequence=r.sequence;
 }
 const lifecycleTransitionSources=canonical(lifecycle.plan.transitionSources)===canonical(currentTransitionSources())
  ? null
  : (()=>{
   need(historicalLifecycleCompatibility&&Buffer.isBuffer(historicalLifecycleCompatibility.historicalStatusBytes)&&Buffer.isBuffer(historicalLifecycleCompatibility.manifestBytes),'HISTORICAL_LIFECYCLE_COMPATIBILITY_REQUIRED');
   need(delegatedAuthorization&&((delegatedAuthorization.authorizationType==='RECOVERY'&&delegatedAuthorization.stage==='E4')||(delegatedAuthorization.authorizationType==='PHASE'&&['E5','E6','E7'].includes(delegatedAuthorization.stage))),'HISTORICAL_LIFECYCLE_COMPATIBILITY_AUTH');
   const historical=validateHistoricalE4Record(historicalLifecycleCompatibility.historicalStatusBytes,{now}).record;
   need(historical.manifestSha256===digest(historicalLifecycleCompatibility.manifestBytes)&&historical.historicalSourceRevision!==executionSource,'HISTORICAL_LIFECYCLE_COMPATIBILITY_SOURCE');
   const checked=verifyHistoricalTransitionSources(lifecycle.plan.transitionSources,{currentSource:executionSource});
   return checked.recorded;
  })();
 validateLifecycle(lifecycle,{e1Policy,e1RawSha:rt.rawSha256,observations:phaseReceipts,policy:m.policies.h04==='B_LOCAL_CANDIDATE'?'B':'A',purpose,transitionSources:lifecycleTransitionSources});
 if(purpose==='MATERIALIZE')need(prePolicy&&postPolicy&&lifecycle.e6Expected.kind==='PROJECTED'&&lifecycle.postExpected.kind==='PROJECTED'&&samePolicy(prePolicy,lifecycle.e6Expected.policy)&&samePolicy(postPolicy,lifecycle.postExpected.policy),'INSTALL_ALIAS_BINDING');
 const coverage=normalizeContext(context);need(fingerprint({coverage,policy:e1Policy})===b.contextSha256&&fingerprint(postPolicy)===b.postContextSha256&&register.contextSha256===b.contextSha256&&register.postContextSha256===b.postContextSha256,'CONTEXT_IMMUTABLE_BINDING');
 for(const key of contextSections){const s=coverage[key],r=register.coverage[key];need(['OBSERVED','REVIEWED_BOUNDED'].includes(s.status)&&r?.querySha256===s.querySha256&&r.rowsSha256===fingerprint(s.rows)&&r.captureStage===s.captureStage&&receipts.some(c=>c.stage===s.captureStage),'UNKNOWN_OR_UNBOUND_COVERAGE');}
 need(register.catalogQuerySha256===digest(policyQueryText(e1Policy.actors)),'QUERY_SOURCE');validateCoverage(coverage,e1Policy,register.coverage,register.privateReview?.reviewerRef);
 const capturedPolicy=receipts.find(c=>c.raw.catalogPolicy);need(capturedPolicy&&canonical(capturedPolicy.raw.catalogPolicy)===canonical(e1Policy),'POLICY_NOT_CAPTURED');
 const observed=observedFunctions(receipts);for(const f of m.functions)need(observed.some(x=>fingerprint(x)===fingerprint(f)),'FUNCTION_ATTRIBUTE_PROVENANCE');
 need(['auth','public','realtime'].every(n=>m.schemas.some(s=>s.name===n))&&canonical(canonicalSet(m.schemas))===canonical(canonicalSet(e1Policy.context.schemas)),'SCHEMA_COVERAGE');need(canonical(canonicalSet(m.memberships))===canonical(canonicalSet(e1Policy.context.memberships)),'MEMBERSHIP_PROVENANCE');const rawDeps=receipts.flatMap(({raw})=>(raw.dependencies??[]).map(d=>{need(d&&typeof d.object_catalog==='string','RAW_DEPENDENCY_SCHEMA');return ({catalog:d.object_catalog.replace('pg_catalog.',''),identity:d.object_identity,subid:d.objsubid,referencedCatalog:d.referenced_catalog.replace('pg_catalog.',''),referencedIdentity:d.referenced_identity,referencedSubid:d.refobjsubid,type:d.deptype});}));normalizeDependencies(rawDeps);need(rawDeps.every(d=>manifestDependencies(e1Policy).some(p=>canonical(p)===canonical(d))),'RAW_DEPENDENCY_POLICY_MISMATCH');const expectedDeps=canonicalSet([...new Map([...rawDeps,...manifestDependencies(e1Policy)].map(d=>[canonical(d),d])).values()]);need(canonical(m.dependencies)===canonical(expectedDeps),'DEPENDENCY_COVERAGE');
 for(const fn of e1Policy.functions)need(observed.some(f=>fingerprint(f)===fingerprint(snapshotFunction(fn))), 'CATALOG_FUNCTION_BINDING');
 fixedKeys(register.privateReview,['complete','manifestSha256','reviewerRef']);need(register.privateReview?.complete===true&&register.privateReview.manifestSha256===fingerprint(m)&&typeof register.privateReview.reviewerRef==='string'&&register.privateReview.reviewerRef.length>0&&register.privateReview.reviewerRef!=='PENDING_ACTUAL_PRIVATE_REVIEW','PRIVATE_REVIEW');
 const result={eligible:true,status:register.provenance==='SYNTHETIC_LOCAL'?'ELIGIBLE_LOCAL_FIXTURE':'ELIGIBLE_FOR_OWNER_REVIEW',releaseAuthorized:false};
 if(governanceTransitionBytes)result.governanceStatus=governanceStatus;
 return result;
 }catch(e){return {eligible:false,status:'INELIGIBLE',reason:e.message,releaseAuthorized:false};}}
export function encodeEvidencePacket(p){return {...p,scopeRecordBytes:Buffer.from(p.scopeRecordBytes).toString('base64'),collectorBytes:Buffer.from(p.collectorBytes).toString('base64'),extractorBytes:Buffer.from(p.extractorBytes).toString('base64'),supportSources:Object.fromEntries(Object.entries(p.supportSources).map(([k,v])=>[k,Buffer.from(v).toString('base64')]))};}
export function decodeEvidencePacket(p){
 fixedKeys(p,['captures','register','registerSha256','context','prePolicy','postPolicy','scopeRecordBytes','scopeRecordSha256','collectorBytes','supportSources','extractorBytes','lifecycle','phaseCaptures',...(Object.hasOwn(p,'phaseAuthority')?['phaseAuthority']:[])]);
 const bytes=s=>{need(typeof s==='string'&&Buffer.from(s,'base64').toString('base64')===s,'PACKET_BYTES');return Buffer.from(s,'base64');};
 return {...p,scopeRecordBytes:bytes(p.scopeRecordBytes),collectorBytes:bytes(p.collectorBytes),extractorBytes:bytes(p.extractorBytes),supportSources:Object.fromEntries(Object.entries(p.supportSources).map(([k,v])=>[k,bytes(v)]))};
}
