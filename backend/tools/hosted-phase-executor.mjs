// Reviewed fail-closed operator executor for E4 commit, E5 observation, E6 install/postcleanup, and E7 postcleanup observation.
// Never bypasses external approval gates; never retries uncertain commits.
import {mkdir,lstat,open,link,unlink} from 'node:fs/promises';
import {dirname,join,relative,resolve} from 'node:path';
import {homedir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {parseEnv} from 'node:util';
import {randomUUID} from 'node:crypto';
import {protectedBytes,checkOperationRecord,checkPhaseCompletion} from './test-operation-gates.mjs';
import {parseStrictJson,fixedKeys,canonical} from './strict-json.mjs';
import {verifyExpectedManifest,fingerprint,normalizeFunction} from './strict-manifest.mjs';
import {evidenceEligibility,decodeEvidencePacket} from './manifest-evidence.mjs';
import {snapshotSql,normalizeSnapshot} from './h02-rehearsal.mjs';
import {capturePolicy,policyBindingSql,policyQueryText,assertPolicy,wmsRoles} from './catalog-policy.mjs';
import {phaseNames,phaseObservation,samePolicy} from './evidence-phases.mjs';
import {digest} from './realtime-scope.mjs';
import {freshAfterFormat,recoveryFormat,validateRecoveryPredecessor,loadProtectedRecoveryContext,validateContinuationAuthorization,validateSourceTransition,validateFreshAfterVerification,singleOwnerFreshAfterFormat,validateSingleOwnerFreshAfterVerification,makeE4VerifyAfterCompletion,validateHistoricalE4Record,validateSingleOwnerE4VerifyAfterArtifact,makeSingleOwnerPredecessorChain,validateSingleOwnerPredecessorChain,singleOwnerPredecessorChainFiles} from './e4-recovery.mjs';
import {singleOwnerAuthorizationFormat,authorizationReference,validateSingleOwnerAuthorization} from './governance-transition.mjs';

const PROJECT='mvvrejbrsiqihxkgwmtd';
const HOST='aws-1-ap-northeast-2.pooler.supabase.com';
const PORT=5432;
const VERSION_NUM='170012';
const MAX_OBSERVATION_AGE_MS=24*60*60*1000;
const OWNER_ROLES=['wms_read_owner','wms_mutation_owner','wms_provision_owner'];
const SOURCE_ROOT=fileURLToPath(new URL('../../',import.meta.url));
const IDENT_RE=/^\w{1,63}$/u;
const SHA40_RE=/^[a-f0-9]{40}$/u;
const SHA64_RE=/^[a-f0-9]{64}$/u;
const toUtcSecond=ms=>new Date(ms).toISOString().replace(/\.\d{3}Z$/u,'Z');
const instant=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/u.test(s)&&Number.isFinite(Date.parse(s))&&toUtcSecond(Date.parse(s))===s;
const safeCode=e=>{
 const raw=e?.code??e?.message;
 return typeof raw==='string'&&/^[A-Z0-9_]{2,64}$/u.test(raw)?raw:'PHASE_EXECUTION_FAILED';
};

async function fsyncDir(dirPath){
 let dh;
 try{
  dh=await open(dirPath,'r');
  await dh.sync();
 }catch(e){
  if(!['EISDIR','EPERM','EACCES','EINVAL','EBADF','ENOSYS'].includes(e?.code))throw e;
 }finally{
  if(dh)await dh.close().catch(()=>{});
 }
}

// Kernel-atomic no-overwrite write: write+fsync temp file, publish via atomic hard link (EEXIST on race), unlink temp, fsync parent dir.
export async function atomicWriteFile(path,data){
 const tmp=`${path}.tmp-${process.pid}-${randomUUID()}`;
 const fh=await open(tmp,'wx',0o600);
 try{
  await fh.writeFile(data);
  await fh.sync();
 }catch(e){
  await fh.close().catch(()=>{});
  await unlink(tmp).catch(()=>{});
  throw e;
 }
 await fh.close();
 try{
  await link(tmp,path);
 }finally{
  await unlink(tmp).catch(()=>{});
 }
 await fsyncDir(dirname(path));
}

async function loadContinuationForStage({packagePath,load,root,source,manifestBytes,manifest,packetBytes,packet,approval,artifactBytes,stage,now,recoveryContext=null}){
 if(!packagePath&&!recoveryContext)return null;
 const files=recoveryContext??await loadProtectedRecoveryContext(parseStrictJson((await load(packagePath)).toString('utf8')),{root,read:load});
 if(digest(manifestBytes)!==digest(files.manifestBytes))fail('RECOVERY_MANIFEST_MISMATCH');
 if(digest(packetBytes)!==digest(files.packetBytes))fail('RECOVERY_PACKET_MISMATCH');
 const record=parseStrictJson(files.recordBytes.toString('utf8'));
 const recovery=validateRecoveryPredecessor(files.recordBytes,{...files,source,historicalSource:record.source,operator:approval.operator,now});
 const target=parseStrictJson(packet.captures.find(c=>c.stage==='E1.7.4').text).target;
 const authorization=validateContinuationAuthorization(files.continuationAuthorizationBytes,{recovery,fromSource:record.source,toSource:source,target,operator:approval.operator,now});
 const operation={E5:'E5_OBSERVE',E6:'E6_INSTALL',E7:'E7_OBSERVE'}[stage];
 if(!authorization.allowedOperations.includes(operation))fail('CONTINUATION_STAGE_UNAUTHORIZED');
 const sourceTransition=validateSourceTransition(files.sourceTransitionBytes,{recovery,authorization:files.continuationAuthorizationBytes,fromSource:record.source,toSource:source,stage,stageArtifactBytes:artifactBytes});
 validateFreshAfterVerification(files.freshAfterVerificationBytes,{record:recovery,authorizationBytes:files.continuationAuthorizationBytes,manifest,packet,source,target,now});
 return {authorization,recovery,sourceTransition,files};
}
const fail=code=>{throw Object.assign(Error(code),{code});};
const quoteIdent=id=>{if(!IDENT_RE.test(id))fail('INVALID_IDENTIFIER');return `"${id}"`;};
const snapshotHash=s=>digest(canonical(normalizeSnapshot(s)));
const text=s=>typeof s==='string'&&s.trim().length>0&&!/[\x00-\x1f]/u.test(s);

function assertCleanEnv(env){
 if(env.PGOPTIONS||env.PGSSLKEY||env.PGSSLCERT||env.PGSSLROOTCERT||env.PGSERVICE||env.NODE_TLS_REJECT_UNAUTHORIZED==='0')fail('UNEXPECTED_PG_OR_TLS_ENV');
}

function assertWindowActive(approval,manifest,nowMs,continuation=null){
 return Number.isFinite(nowMs)&&
  nowMs>=Date.parse(approval.startsAt)&&
  nowMs<Date.parse(approval.expiresAt)&&
  (approval?.format===singleOwnerAuthorizationFormat&&approval?.authorizationType==='PHASE'
   ? true
   : continuation
   ? nowMs>=Date.parse(continuation.startsAt)&&nowMs<Date.parse(continuation.expiresAt)
   : nowMs<Date.parse(manifest.review.expiresAt));
}

function parseTargetConfig(envBytes,caBytes){
 const env=parseEnv(envBytes.toString('utf8'));
 let url;
 try{url=new URL(env.WMS_TEST_DB_URL);}catch{fail('INVALID_DB_URL');}
 const user=decodeURIComponent(url.username);
 if(
  env.WMS_TEST_PROJECT_REF!==PROJECT||
  url.protocol!=='postgresql:'||
  url.hostname!==HOST||
  url.port!==String(PORT)||
  url.pathname!=='/postgres'||
  user!==`postgres.${PROJECT}`||
  !url.password||
  url.hash||
  !(url.searchParams.size===0||(url.searchParams.size===1&&url.searchParams.get('sslmode')==='verify-full'))||
  !caBytes.length
 )fail('TARGET_MISMATCH');
 return {
  host:HOST,
  port:PORT,
  database:'postgres',
  user,
  password:decodeURIComponent(url.password),
  ssl:{rejectUnauthorized:true,servername:HOST,ca:caBytes.toString('utf8')},
  connectionTimeoutMillis:5000,
  query_timeout:15000,
 };
}

async function verifyOutDir(outputPath,root){
 const boundary=resolve(root),out=resolve(outputPath),rel=relative(boundary,out);
 if(!rel||rel.startsWith('..')||rel.startsWith('/'))fail('OUTPUT_OUTSIDE_PROTECTED_ROOT');
 for(let p=dirname(out);;p=dirname(p)){
  const s=await lstat(p);
  if(!s.isDirectory()||s.isSymbolicLink()||s.uid!==process.getuid()||(s.mode&0o077))fail('UNPROTECTED_OUTPUT_PARENT');
  if(p===boundary)break;
 }
 try{await lstat(out);fail('OUTPUT_ALREADY_EXISTS');}catch(e){if(e?.code!=='ENOENT')throw e;}
 await mkdir(out,{mode:0o700});
 await fsyncDir(dirname(out));
 return out;
}

async function connectVerified(config,connectFn){
 let client;
 if(connectFn)client=await connectFn(config);
 else{
  const {Client}=await import('pg');
  client=new Client(config);
  client.on('error',()=>{});
  await client.connect();
 }
 if(client.connection?.stream?.encrypted!==true||client.connection.stream.authorized!==true){
  await client.end().catch(()=>{});
  fail('TLS_NOT_AUTHORIZED');
 }
 return client;
}

async function assertIdentity(client,{readOnly=false,expectedIdentity=null}={}){
 const r=await client.query("SELECT current_user,session_user,current_database() AS database,current_setting('server_version') AS server_version,current_setting('server_version_num') AS version_num,current_setting('transaction_read_only') AS read_only,pg_is_in_recovery() AS recovery");
 const i=r.rows[0];
 if(
  !i||
  i.current_user!=='postgres'||
  i.session_user!=='postgres'||
  i.database!=='postgres'||
  i.version_num!==VERSION_NUM||
  i.recovery!==false||
  !text(i.server_version)||
  (readOnly&&i.read_only!=='on')
 )fail('IDENTITY_OR_VERSION_MISMATCH');
 const normalized={
  current_user:i.current_user,
  session_user:i.session_user,
  database:i.database,
  server_version:i.server_version,
  version_num:i.version_num,
  read_only:i.read_only,
  recovery:i.recovery,
 };
 if(expectedIdentity&&canonical(normalized)!==canonical(expectedIdentity))fail('IDENTITY_OR_VERSION_MISMATCH');
 return normalized;
}

function validateH02CommitPair(beforeRaw,afterRaw,manifest,packet){
 const before=normalizeSnapshot(beforeRaw),after=normalizeSnapshot(afterRaw);
 if((before.identity!=='rls_auto_enable()'&&before.identity!=='public.rls_auto_enable()')||before.owner!=='postgres')fail('H02_SNAPSHOT_IDENTITY');
 const removed=before.acl.filter(a=>a.grantee==='PUBLIC');
 if(before.acl.length!==5||after.acl.length!==4||removed.length!==1||removed[0].grantor!=='postgres'||removed[0].privilege!=='EXECUTE'||removed[0].grantable!==false)fail('H02_ACL_DELTA');
 if(digest(canonical(before.acl.filter(a=>a.grantee!=='PUBLIC')))!==digest(canonical(after.acl)))fail('H02_ACL_DELTA');
 for(const k of Object.keys(before).filter(k=>!['acl','rawAcl','sharedDependencies'].includes(k))){
  if(digest(canonical(before[k]))!==digest(canonical(after[k])))fail('H02_METADATA_DELTA');
 }
 const context=packet.lifecycle.e1.policy.functions.find(f=>f.identity==='public.rls_auto_enable()');
 if(!context)fail('H02_CONTEXT_REQUIRED');
 const sortEvents=x=>x.map(e=>({...e,tags:[...e.tags].sort()})).sort((a,b)=>a.name.localeCompare(b.name));
 for(const [snap,fn] of [[before,manifest.h02.before],[after,manifest.h02.after]]){
  const mapped={signature:snap.identity,owner:snap.owner,definition:snap.definition,configuration:snap.config,securityDefiner:snap.securityDefiner,...Object.fromEntries(['returnType','language','kind','volatility','parallel','leakproof','strict','returnsSet','cost','rows','support','rawAcl','acl'].map(k=>[k,snap[k]]))};
  if(canonical(normalizeFunction(mapped))!==canonical(fn))fail('H02_MANIFEST_MISMATCH');
  if(canonical(sortEvents(snap.events))!==canonical(sortEvents(manifest.events)))fail('H02_EVENT_MISMATCH');
  if(canonical(snap.dependencies)!==canonical(context.dependencies)||canonical(snap.sharedDependencies)!==canonical(context.sharedDependencies))fail('H02_DEPENDENCY_MISMATCH');
 }
 return {before,after};
}

function validatePhaseArtifact(artifact,{stage,source,actor,operator,queryBytes}){
 if(!artifact||artifact.format!=='wms-phase-operation/v1'||artifact.stage!==stage||artifact.source!==source||artifact.project!==PROJECT||artifact.actor!==actor||artifact.operator!==operator||artifact.queryVersion!=='catalog-policy/v1'||artifact.querySha256!==digest(queryBytes))fail('PHASE_ARTIFACT_INVALID');
}

function validateE4Completion(compBytes,comp,{source,manifestBytes}){
 const verifyAfter=typeof comp.rehearsalPassedRef==='string'&&comp.rehearsalPassedRef.startsWith('E4_VERIFY_AFTER:');
 try{
  fixedKeys(comp,['version','kind','stage','operationReference','approvalSha256','manifestSha256','artifactSha256','source','project','actor','operator','startedAt','completedAt','outcome','beforeSha256','afterSha256','rehearsalPassedRef',...(verifyAfter?['historicalRecordSha256','freshAfterVerificationSha256','transitionSha256','recoveryAuthorizationSha256','verifyAfterArtifactSha256']:[])]);
 }catch{fail('PREDECESSOR_INVALID');}
 if(
  comp.version!==1||
  comp.kind!=='OPERATION_COMPLETION'||
  comp.stage!=='E4'||
  comp.outcome!=='SUCCEEDED'||
  comp.source!==source||
  comp.project!==PROJECT||
  comp.actor!=='postgres'||
  !text(comp.operator)||
  !text(comp.operationReference)||
  !text(comp.rehearsalPassedRef)||
  !SHA64_RE.test(comp.approvalSha256)||
  !SHA64_RE.test(comp.manifestSha256)||
  !SHA64_RE.test(comp.artifactSha256)||
  !SHA64_RE.test(comp.beforeSha256)||
  !SHA64_RE.test(comp.afterSha256)||
  comp.manifestSha256!==digest(manifestBytes)||
  !instant(comp.startedAt)||
  !instant(comp.completedAt)||
  Date.parse(comp.startedAt)>Date.parse(comp.completedAt)
 )fail('PREDECESSOR_INVALID');
 if(verifyAfter&&![comp.historicalRecordSha256,comp.freshAfterVerificationSha256,comp.transitionSha256,comp.recoveryAuthorizationSha256,comp.verifyAfterArtifactSha256].every(v=>SHA64_RE.test(v)))fail('PREDECESSOR_INVALID');
 return {sha256:digest(compBytes),completedAt:comp.completedAt};
}

function validatePhaseCompletionRecord(compBytes,comp,{stage,source,manifestBytes,queryBytes}){
 try{
  fixedKeys(comp,['version','kind','stage','operationReference','approvalSha256','manifestSha256','artifactSha256','querySha256','source','project','actor','operator','startedAt','completedAt','outcome','previousCompletionSha256']);
 }catch{fail('PREDECESSOR_INVALID');}
 if(
  comp.version!==1||
  comp.kind!=='OPERATION_COMPLETION'||
  comp.stage!==stage||
  comp.outcome!=='SUCCEEDED'||
  comp.source!==source||
  comp.project!==PROJECT||
  !text(comp.actor)||
  !text(comp.operator)||
  !text(comp.operationReference)||
  !SHA64_RE.test(comp.approvalSha256)||
  !SHA64_RE.test(comp.manifestSha256)||
  !SHA64_RE.test(comp.artifactSha256)||
  !SHA64_RE.test(comp.querySha256)||
  !SHA64_RE.test(comp.previousCompletionSha256)||
  comp.manifestSha256!==digest(manifestBytes)||
  comp.querySha256!==digest(queryBytes)||
  !instant(comp.startedAt)||
  !instant(comp.completedAt)||
  Date.parse(comp.startedAt)>Date.parse(comp.completedAt)
 )fail('PREDECESSOR_INVALID');
 return {sha256:digest(compBytes),completedAt:comp.completedAt};
}

function validatePriorObservation(obsBytes,obs,{phase,sequence,previousReceiptSha256,source,compBytes,comp,queryBytes,rt,expectedPolicy,policyName,assertPhase,bootstrapPlan=null,now,invalidCode='PRIOR_OBSERVATION_INVALID'}){
 try{
  fixedKeys(obs,['captureFormat','phase','kind','sourceRevision','authorizationReference','operationReference','authorizationRecordSha256','operationRecordSha256','target','identity','observedAt','sequence','previousReceiptSha256','querySha256','windowStart','windowEnd','mutations','catalogPolicy']);
 }catch{fail(invalidCode);}
 const obsMs=Date.parse(obs.observedAt);
 const startMs=Date.parse(obs.windowStart);
 const endMs=Date.parse(obs.windowEnd);
 const compStartMs=Date.parse(comp.startedAt);
 const compEndMs=Date.parse(comp.completedAt);
 const prevOk=previousReceiptSha256==='GENESIS'?obs.previousReceiptSha256==='GENESIS':SHA64_RE.test(obs.previousReceiptSha256);
 if(
  obs.captureFormat!=='wms-phase-capture/v1'||
  obs.phase!==phase||
  obs.kind!=='OBSERVED'||
  obs.sourceRevision!==source||
  obs.mutations!=='NONE'||
  obs.sequence!==sequence||
  !prevOk||
  !text(obs.authorizationReference)||
  obs.operationReference!==comp.operationReference||
  obs.authorizationRecordSha256!==comp.approvalSha256||
  obs.operationRecordSha256!==digest(compBytes)||
  obs.querySha256!==digest(queryBytes)||
  canonical(obs.target)!==canonical(rt.target)||
  canonical(obs.identity)!==canonical(rt.identity)||
  !instant(obs.windowStart)||
  !instant(obs.windowEnd)||
  !Number.isFinite(obsMs)||
  !Number.isFinite(now)||
  startMs>compStartMs||
  compEndMs>=endMs||
  compEndMs>obsMs||
  obsMs>=endMs||
  obsMs>now||
  now-obsMs>MAX_OBSERVATION_AGE_MS
 )fail(invalidCode);
 try{
  if(!samePolicy(obs.catalogPolicy,expectedPolicy))fail(invalidCode);
  assertPolicy(obs.catalogPolicy,policyName,{phase:assertPhase,bootstrapPlan});
 }catch{fail(invalidCode);}
 return {sha256:digest(obsBytes),observedAt:obs.observedAt};
}

function checkGateOrFail(fn){
 try{return fn();}catch{fail('OPERATION_GATE_BLOCKED');}
}

export async function runHostedPhaseExecutor(args,{
 root=join(homedir(),'.config/wms-test'),
 load=p=>protectedBytes(p,root),
 connect,
 checkout=()=>({revision:execFileSync('git',['-C',SOURCE_ROOT,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),dirty:execFileSync('git',['-C',SOURCE_ROOT,'status','--porcelain'],{encoding:'utf8'}).trim()}),
 makeOutDir=p=>verifyOutDir(p,root),
 writeFile=atomicWriteFile,
 write=console.log,
 nowFn=()=>Date.now(),
 nodeVersion=process.versions.node,
 env=process.env,
 localFixture=false,
 recoveryContext=null,
 governanceTransitionBytes=null,
}={}){
 let client;
 let governanceTransitionPath=null;
 const transitionFlag=args.indexOf('--governance-transition');
 if(transitionFlag!==-1){
  if(transitionFlag!==args.length-2)throw Object.assign(Error('INVALID_ARGS'),{code:'INVALID_ARGS'});
  governanceTransitionPath=args[transitionFlag+1];
  args=args.slice(0,transitionFlag);
 }
 const mode=args[0];
 const isSingleOwner=approval=>approval?.format===singleOwnerAuthorizationFormat;
 const loadGovernanceTransition=async approval=>{
  if(!isSingleOwner(approval))return null;
  if(governanceTransitionBytes)return Buffer.from(governanceTransitionBytes);
  if(!governanceTransitionPath)fail('GOVERNANCE_TRANSITION_REQUIRED');
  return load(governanceTransitionPath);
 };
 try{
  if(args.length===0||(args.length===1&&(mode==='--help'||mode==='--plan'))){
   write(JSON.stringify({
    status:'PREPARED_NOT_AUTHORIZED',
    network:'NONE',
    execution:'NOT_RUN',
    usage:{
     e4Commit:'node backend/tools/hosted-phase-executor.mjs --e4-commit <E4_APPROVAL> <MANIFEST> <PACKET> <E4_COMMIT_ARTIFACT> <ENV_FILE> <CA_FILE> <SOURCE_SHA> <NEW_OUT_DIR>',
     e4VerifyAfter:'node backend/tools/hosted-phase-executor.mjs --e4-verify-after <MANIFEST> <PACKET> <E4_RECOVERY_OR_HISTORICAL_RECORD> <RECOVERY_OR_CONTINUATION_AUTH> [E4_VERIFY_AFTER_ARTIFACT] <ENV_FILE> <CA_FILE> <SOURCE_SHA> <NEW_OUT_DIR>',
     e5Observe:'node backend/tools/hosted-phase-executor.mjs --e5-observe <E5_APPROVAL> <MANIFEST> <PACKET> <E5_ARTIFACT> <E4_COMPLETION_OR_RECOVERY> <ENV_FILE> <CA_FILE> <SOURCE_SHA> <NEW_OUT_DIR> [RECOVERY_PACKAGE]',
     e6Install:'node backend/tools/hosted-phase-executor.mjs --e6-install <E6_APPROVAL> <MANIFEST> <PACKET> <E6_ARTIFACT> <E5_COMPLETION> <E5_OBSERVATION> <GENERATED_DIR> <ENV_FILE> <CA_FILE> <SOURCE_SHA> <NEW_OUT_DIR> [RECOVERY_PACKAGE]',
     e7Observe:'node backend/tools/hosted-phase-executor.mjs --e7-observe <E7_APPROVAL> <MANIFEST> <PACKET> <E7_ARTIFACT> <E6_COMPLETION> <E6_OBSERVATION> <ENV_FILE> <CA_FILE> <SOURCE_SHA> <NEW_OUT_DIR> [RECOVERY_PACKAGE]',
     governanceTransition:'append --governance-transition <ACTIVE_TRANSITION> for single-owner authorization records',
    },
   }));
   return 0;
  }
  if(nodeVersion!=='24.24.0')fail('NODE_VERSION_MISMATCH');
  assertCleanEnv(env);
  if(mode==='--e4-commit'){
   if(args.length!==9)fail('INVALID_ARGS');
   const [,approvalPath,manifestPath,packetPath,artifactPath,envPath,caPath,source,outPath]=args;
   if(!SHA40_RE.test(source))fail('INVALID_SOURCE_SHA');
   const ck=checkout();if(ck.revision!==source||ck.dirty)fail('SOURCE_MISMATCH_OR_DIRTY');
   const [approvalBytes,manifestBytes,packetBytes,artifactBytes,envBytes,caBytes]=await Promise.all([approvalPath,manifestPath,packetPath,artifactPath,envPath,caPath].map(p=>load(p)));
   const now=nowFn();
   const approval=parseStrictJson(approvalBytes.toString('utf8'));
   if(isSingleOwner(approval))fail('E4_REPLAY_FORBIDDEN');
   checkGateOrFail(()=>checkOperationRecord(approval,{stage:'E4',source,manifestBytes,artifactBytes,now}));
   const manifestText=manifestBytes.toString('utf8');
   const manifest=parseStrictJson(manifestText);
   const packet=decodeEvidencePacket(parseStrictJson(packetBytes.toString('utf8')));
   const artifact=parseStrictJson(artifactBytes.toString('utf8'));
   fixedKeys(artifact,['version','operation','project','manifestCanonicalSha256','rehearsalPassedRef','before','after']);
   if(artifact.version!==1||artifact.operation!=='H02_REVOKE_PUBLIC_EXECUTE_COMMIT'||artifact.project!==PROJECT||approval.actor!=='postgres'||!text(artifact.rehearsalPassedRef))fail('E4_COMMIT_ARTIFACT_INVALID');
   verifyExpectedManifest(manifestText,artifact.manifestCanonicalSha256);
   const elig=evidenceEligibility(manifest,packet,{purpose:'E4',now});
   if(!elig.eligible||(!localFixture&&elig.status!=='ELIGIBLE_FOR_OWNER_REVIEW'))fail('E4_EVIDENCE_INELIGIBLE');
   const {before,after}=validateH02CommitPair(artifact.before,artifact.after,manifest,packet);
   const beforeSha256=snapshotHash(before),afterSha256=snapshotHash(after);
   // Reserve protected output and persist durable pre-commit intent before opening a DB connection.
   const reservedDir=await makeOutDir(outPath);
   const config=parseTargetConfig(envBytes,caBytes);
   const operationReference=`E4-COMMIT-${randomUUID()}`;
   const intentPath=join(reservedDir,'e4-intent.json');
   client=await connectVerified(config,connect);
   const startedAt=toUtcSecond(nowFn());
   const intentBytes=Buffer.from(JSON.stringify({
    version:1,kind:'OPERATION_INTENT',stage:'E4',operationReference,
    approvalSha256:digest(approvalBytes),manifestSha256:digest(manifestBytes),
    artifactSha256:digest(artifactBytes),source,project:PROJECT,actor:'postgres',
    operator:approval.operator,startedAt,beforeSha256,afterSha256,
    rehearsalPassedRef:artifact.rehearsalPassedRef,
   },null,2)+'\n','utf8');
   await writeFile(intentPath,intentBytes);
   let txOpen=false,committing=false;
   try{
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');txOpen=true;
    await client.query("SET LOCAL statement_timeout='5s'; SET LOCAL lock_timeout='2s'; SET LOCAL search_path=pg_catalog");
    await assertIdentity(client);
    const liveBefore=await client.query(snapshotSql);
    if(liveBefore.rows.length!==1||snapshotHash(liveBefore.rows[0].snapshot)!==beforeSha256)fail('H02_BEFORE_MISMATCH');
    await client.query(policyBindingSql(packet.lifecycle.e1.policy));
    await client.query('REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC RESTRICT');
    const liveAfter=await client.query(snapshotSql);
    if(liveAfter.rows.length!==1||snapshotHash(liveAfter.rows[0].snapshot)!==afterSha256)fail('H02_AFTER_MISMATCH');
    if(!assertWindowActive(approval,manifest,nowFn()))fail('WINDOW_EXPIRED_BEFORE_COMMIT');
    committing=true;
    await client.query('COMMIT');
    txOpen=false;
   }catch(e){
    if(committing){
     write(JSON.stringify({
      status:'UNKNOWN_COMMIT_OUTCOME_STOP',
      stage:'E4',
      committed:'UNKNOWN',
      unknownOutcome:true,
      operationReference,
      intentPath,
      code:'COMMIT_OUTCOME_UNCERTAIN',
      next:'Inspect live DB read-only before any recovery; never rerun mutation blindly.',
     }));
     return 3;
    }
    if(txOpen)await client.query('ROLLBACK').catch(()=>{});
    write(JSON.stringify({status:'BLOCKED_OR_ROLLED_BACK',stage:'E4',committed:false,unknownOutcome:false,code:safeCode(e)}));
    return 2;
   }
   const completedAt=toUtcSecond(Math.max(Date.parse(startedAt),nowFn()));
   const completion={
    version:1,
    kind:'OPERATION_COMPLETION',
    stage:'E4',
    operationReference,
    approvalSha256:digest(approvalBytes),
    manifestSha256:digest(manifestBytes),
    artifactSha256:digest(artifactBytes),
    source,
    project:PROJECT,
    actor:'postgres',
    operator:approval.operator,
    startedAt,
    completedAt,
    outcome:'SUCCEEDED',
    beforeSha256,
    afterSha256,
    rehearsalPassedRef:artifact.rehearsalPassedRef,
   };
   const completionBytes=Buffer.from(JSON.stringify(completion,null,2)+'\n','utf8');
   const completionSha256=digest(completionBytes);
   let dir,completionPath;
   try{
    dir=reservedDir;
    completionPath=join(dir,'e4-completion.json');
    await writeFile(completionPath,completionBytes);
   }catch{
    write(JSON.stringify({
     status:'COMMITTED_RECEIPT_WRITE_FAILED',
     stage:'E4',
     committed:true,
     unknownOutcome:false,
     receiptWritten:false,
     code:'RECEIPT_WRITE_FAILED',
     operationReference,
     intentPath,
     completionSha256,
     startedAt,
     completedAt,
     beforeSha256,
     afterSha256,
    }));
    return 4;
   }
   write(JSON.stringify({
    status:'E4_COMMITTED',
    stage:'E4',
    committed:true,
    unknownOutcome:false,
    receiptWritten:true,
    operationReference,
    intentPath,
    path:dir,
    completionPath,
    completionSha256,
    startedAt,
    completedAt,
    beforeSha256,
    afterSha256,
   }));
   return 0;
  }
  if(mode==='--e4-verify-after'){
   if(args.length!==9&&args.length!==10)fail('INVALID_ARGS');
   if(args.length===10){
    const [,manifestPath,packetPath,historicalPath,authorizationPath,artifactPath,envPath,caPath,source,outPath]=args;
    if(!SHA40_RE.test(source))fail('INVALID_SOURCE_SHA');
    const ck=checkout();if(ck.revision!==source||ck.dirty)fail('SOURCE_MISMATCH_OR_DIRTY');
    const [manifestBytes,packetBytes,historicalBytes,authorizationBytes,artifactBytes,envBytes,caBytes]=await Promise.all([
     manifestPath,packetPath,historicalPath,authorizationPath,artifactPath,envPath,caPath,
    ].map(p=>load(p)));
    const now=nowFn();
    const authorization=parseStrictJson(authorizationBytes.toString('utf8'));
    if(authorization.format!==singleOwnerAuthorizationFormat)fail('SINGLE_OWNER_RECOVERY_AUTH_REQUIRED');
    const transitionBytes=await loadGovernanceTransition(authorization);
    const manifest=parseStrictJson(manifestBytes.toString('utf8'));
    const packet=decodeEvidencePacket(parseStrictJson(packetBytes.toString('utf8')));
    const historical=validateHistoricalE4Record(historicalBytes,{now});
    if(historical.record.manifestSha256!==digest(manifestBytes))fail('HISTORICAL_MANIFEST_MISMATCH');
    const rt=parseStrictJson(packet.captures.find(c=>c.stage==='E1.7.4').text);
    const snapshotQueryBytes=Buffer.from(snapshotSql,'utf8');
    const policyQueryBytes=Buffer.from(policyQueryText([]),'utf8');
    validateSingleOwnerE4VerifyAfterArtifact(artifactBytes,{source,manifestBytes,snapshotQueryBytes,policyQueryBytes,operator:authorization.operator});
    validateSingleOwnerAuthorization(authorizationBytes,{stage:'E4',source,manifestBytes,artifactBytes,transitionBytes,now});
    const elig=evidenceEligibility(manifest,packet,{purpose:'E4',now,governanceTransitionBytes:transitionBytes,governanceSource:source,singleOwnerAuthorizationBytes:authorizationBytes,singleOwnerArtifactBytes:artifactBytes,singleOwnerManifestBytes:manifestBytes,historicalLifecycleCompatibility:{historicalStatusBytes:historicalBytes,manifestBytes}});
    if(!elig.eligible||(!localFixture&&elig.status!=='ELIGIBLE_FOR_OWNER_REVIEW'))fail('E4_VERIFY_AFTER_EVIDENCE_INELIGIBLE');
    const policy=manifest.policies.h04==='B_LOCAL_CANDIDATE'?'B':'A';
    const reservedDir=await makeOutDir(outPath);
    const config=parseTargetConfig(envBytes,caBytes);
    const target={...rt.target,tlsAuthorized:true};
    client=await connectVerified(config,connect);
    let snapshot,observedPolicy,identity;
    try{
     await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
     await client.query("SET LOCAL statement_timeout='10s'; SET LOCAL lock_timeout='2s'; SET LOCAL search_path=pg_catalog");
     identity=await assertIdentity(client,{readOnly:true,expectedIdentity:rt.identity});
     const snapRes=await client.query(snapshotSql);
     if(snapRes.rows.length!==1)fail('E4_AFTER_SNAPSHOT_MISSING');
     snapshot=snapRes.rows[0].snapshot;
     observedPolicy=await capturePolicy(client,[]);
    }finally{await client.query('ROLLBACK').catch(()=>{});}
    if(!samePolicy(observedPolicy,packet.lifecycle.e4After.policy))fail('E4_AFTER_POLICY_MISMATCH');
    assertPolicy(observedPolicy,policy,{phase:'E5'});
    const actualAfterSha256=snapshotHash(snapshot);
    if(actualAfterSha256!==historical.record.afterSha256)fail('E4_AFTER_SNAPSHOT_MISMATCH');
    const observedAt=toUtcSecond(Math.max(Date.parse(historical.record.observedAt),nowFn()));
    const verification={
     format:singleOwnerFreshAfterFormat,version:1,stage:'E4',status:'PASS',project:PROJECT,
     historicalRecordSha256:digest(historicalBytes),historicalSourceRevision:historical.record.historicalSourceRevision,
     source,manifestSha256:digest(manifestBytes),artifactSha256:digest(artifactBytes),authorizationSha256:digest(authorizationBytes),
     transitionSha256:digest(transitionBytes),afterSha256:actualAfterSha256,target,identity,observedAt,
     windowStart:authorization.startsAt,windowEnd:authorization.expiresAt,mutations:'NONE',snapshot,catalogPolicy:observedPolicy,
     publicExecute:false,explicitGrantsPreserved:true,functionUnchanged:true,eventBindingsUnchanged:true,dependenciesUnchanged:true,samePolicy:true,assertPolicyE5:true,
    };
    const verificationBytes=Buffer.from(JSON.stringify(verification,null,2)+'\n','utf8');
    validateSingleOwnerFreshAfterVerification(verificationBytes,{historicalRecordBytes:historicalBytes,authorizationBytes,transitionBytes,source,manifestBytes,artifactBytes,target,now:Math.max(nowFn(),Date.parse(observedAt))});
    const completion=makeE4VerifyAfterCompletion({historicalRecordBytes:historicalBytes,freshAfterBytes:verificationBytes,authorizationBytes,transitionBytes,manifestBytes,artifactBytes,source,now:Math.max(nowFn(),Date.parse(observedAt))});
    const verificationPath=join(reservedDir,'e4-fresh-after-verification.json');
    const completionPath=join(reservedDir,'e4-verify-after-completion.json');
    const historicalStatusPath=join(reservedDir,'historical-e4-status.json');
    const recoveryAuthorizationOutputPath=join(reservedDir,'e4-recovery-authorization.json');
    const verifyAfterArtifactPath=join(reservedDir,'e4-verify-after-artifact.json');
    const activeTransitionPath=join(reservedDir,'issue3-governance-active.json');
    await writeFile(verificationPath,verificationBytes);
    await writeFile(completionPath,completion.bytes);
    await writeFile(historicalStatusPath,historicalBytes);
    await writeFile(recoveryAuthorizationOutputPath,authorizationBytes);
    await writeFile(verifyAfterArtifactPath,artifactBytes);
    await writeFile(activeTransitionPath,transitionBytes);
    write(JSON.stringify({status:'E4_VERIFY_AFTER_SINGLE_OWNER_OK',stage:'E4_VERIFY_AFTER',mutations:'NONE',path:reservedDir,verificationPath,verificationSha256:digest(verificationBytes),completionPath,completionSha256:completion.completionSha256,historicalPath:historicalStatusPath,recoveryAuthorizationPath:recoveryAuthorizationOutputPath,artifactPath:verifyAfterArtifactPath,transitionPath:activeTransitionPath,afterSha256:actualAfterSha256,observedAt,transitionSha256:digest(transitionBytes)}));
    return 0;
   }
   const [,manifestPath,packetPath,recoveryRecordPath,continuationAuthPath,envPath,caPath,source,outPath]=args;
   if(!SHA40_RE.test(source))fail('INVALID_SOURCE_SHA');
   const ck=checkout();if(ck.revision!==source||ck.dirty)fail('SOURCE_MISMATCH_OR_DIRTY');
   const [manifestBytes,packetBytes,recordBytes,authBytes,envBytes,caBytes]=await Promise.all([
    manifestPath,packetPath,recoveryRecordPath,continuationAuthPath,envPath,caPath,
   ].map(p=>load(p)));
   const now=nowFn();
   const manifest=parseStrictJson(manifestBytes.toString('utf8'));
   const packet=decodeEvidencePacket(parseStrictJson(packetBytes.toString('utf8')));
   const record=parseStrictJson(recordBytes.toString('utf8'));
   if(record.format!==recoveryFormat||record.stage!=='E4'||record.status!=='COMMITTED_RECEIPT_UNRECOVERABLE'||!SHA64_RE.test(record.afterSha256)||!instant(record.completedAt))fail('RECOVERY_RECORD_INVALID');
   if(record.manifestSha256!==digest(manifestBytes))fail('RECOVERY_MANIFEST_MISMATCH');
   if(record.packetSha256!==digest(packetBytes))fail('RECOVERY_PACKET_MISMATCH');
   if(record.recoverySourceRevision!==source)fail('RECOVERY_SOURCE_TRANSITION');
   const rt=parseStrictJson(packet.captures.find(c=>c.stage==='E1.7.4').text);
   const recoveryStub={sha256:digest(recordBytes),completedAt:record.completedAt,record};
   validateContinuationAuthorization(authBytes,{recovery:recoveryStub,fromSource:record.source,toSource:source,target:rt.target,operator:record.operator,now});
   const policy=manifest.policies.h04==='B_LOCAL_CANDIDATE'?'B':'A';
   const reservedDir=await makeOutDir(outPath);
   const config=parseTargetConfig(envBytes,caBytes);
   client=await connectVerified(config,connect);
   let snapshot,observedPolicy,identity;
   try{
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    await client.query("SET LOCAL statement_timeout='10s'; SET LOCAL lock_timeout='2s'; SET LOCAL search_path=pg_catalog");
    identity=await assertIdentity(client,{readOnly:true,expectedIdentity:rt.identity});
    const snapRes=await client.query(snapshotSql);
    if(snapRes.rows.length!==1)fail('E4_AFTER_SNAPSHOT_MISSING');
    snapshot=snapRes.rows[0].snapshot;
    observedPolicy=await capturePolicy(client,[]);
   }finally{await client.query('ROLLBACK').catch(()=>{});}
   const observedAt=toUtcSecond(Math.max(Date.parse(record.completedAt),nowFn()));
   const verification={
    format:freshAfterFormat,
    status:'PASS',
    mutations:'NONE',
    source,
    recoverySha256:recoveryStub.sha256,
    authorizationSha256:digest(authBytes),
    target:rt.target,
    identity,
    observedAt,
    snapshot,
    catalogPolicy:observedPolicy,
   };
   const verificationBytes=Buffer.from(JSON.stringify(verification,null,2)+'\n','utf8');
   validateFreshAfterVerification(verificationBytes,{
    record:recoveryStub,authorizationBytes:authBytes,manifest,packet,source,target:rt.target,
    now:Math.max(nowFn(),Date.parse(observedAt)),
   });
   const verificationPath=join(reservedDir,'e4-after-verification.json');
   await writeFile(verificationPath,verificationBytes);
   write(JSON.stringify({
    status:'E4_AFTER_VERIFIED_READ_ONLY',
    stage:'E4_VERIFY_AFTER',
    mutations:'NONE',
    path:reservedDir,
    verificationPath,
    verificationSha256:digest(verificationBytes),
    afterSha256:snapshotHash(snapshot),
    observedAt,
   }));
   return 0;
  }
  if(mode==='--e5-observe'){
   if(args.length!==10&&args.length!==11)fail('INVALID_ARGS');
   const [,approvalPath,manifestPath,packetPath,artifactPath,e4CompPath,envPath,caPath,source,outPath,recoveryPackagePath]=args;
   if(!SHA40_RE.test(source))fail('INVALID_SOURCE_SHA');
   const ck=checkout();if(ck.revision!==source||ck.dirty)fail('SOURCE_MISMATCH_OR_DIRTY');
   const [approvalBytes,manifestBytes,packetBytes,artifactBytes,e4CompBytes,envBytes,caBytes]=await Promise.all([approvalPath,manifestPath,packetPath,artifactPath,e4CompPath,envPath,caPath].map(p=>load(p)));
   const recoveryMode=parseStrictJson(e4CompBytes.toString('utf8')).format===recoveryFormat;
   if(recoveryMode&&!recoveryPackagePath&&!recoveryContext)fail('RECOVERY_CONTEXT_REQUIRED');
   const now=nowFn();
   const approval=parseStrictJson(approvalBytes.toString('utf8'));
   const governanceTransition=await loadGovernanceTransition(approval);
   const manifest=parseStrictJson(manifestBytes.toString('utf8'));
   const packet=decodeEvidencePacket(parseStrictJson(packetBytes.toString('utf8')));
   const artifact=parseStrictJson(artifactBytes.toString('utf8'));
   const queryBytes=Buffer.from(policyQueryText([]),'utf8');
   validatePhaseArtifact(artifact,{stage:'E5',source,actor:approval.actor,operator:approval.operator,queryBytes});
   const e4Comp=parseStrictJson(e4CompBytes.toString('utf8'));
   const rt=parseStrictJson(packet.captures.find(c=>c.stage==='E1.7.4').text);
   const continuationContext=recoveryMode
    ? await loadContinuationForStage({packagePath:recoveryPackagePath,load,root,source,manifestBytes,manifest,packetBytes,packet,approval,artifactBytes,stage:'E5',now,recoveryContext})
    : null;
   if(recoveryMode&&digest(e4CompBytes)!==digest(continuationContext.files.recordBytes))fail('RECOVERY_RECORD_SUBSTITUTED');
   let predecessor,singleOwnerChainInputs=null,historicalLifecycleCompatibility=null;
   if(recoveryMode){
    predecessor=continuationContext.recovery;
   }else{
    predecessor=validateE4Completion(e4CompBytes,e4Comp,{source,manifestBytes});
    const verifyAfter=typeof e4Comp.rehearsalPassedRef==='string'&&e4Comp.rehearsalPassedRef.startsWith('E4_VERIFY_AFTER:');
    if(isSingleOwner(approval)){
     if(!verifyAfter)fail('SINGLE_OWNER_VERIFY_AFTER_PREDECESSOR_REQUIRED');
     const verifyDir=dirname(e4CompPath);
     const [historicalBytes,freshAfterBytes,recoveryAuthorizationBytes,verifyAfterArtifactBytes,verifyTransitionBytes]=await Promise.all([
      join(verifyDir,'historical-e4-status.json'),
      join(verifyDir,'e4-fresh-after-verification.json'),
      join(verifyDir,'e4-recovery-authorization.json'),
      join(verifyDir,'e4-verify-after-artifact.json'),
      join(verifyDir,'issue3-governance-active.json'),
     ].map(p=>load(p)));
     if(digest(verifyTransitionBytes)!==digest(governanceTransition))fail('VERIFY_AFTER_TRANSITION_SUBSTITUTED');
     const verifyAfterChecked=validateSingleOwnerFreshAfterVerification(freshAfterBytes,{historicalRecordBytes:historicalBytes,authorizationBytes:recoveryAuthorizationBytes,transitionBytes:verifyTransitionBytes,source,manifestBytes,artifactBytes:verifyAfterArtifactBytes,target:{...rt.target,tlsAuthorized:true},now});
     if(verifyAfterChecked.historical.record.manifestSha256!==digest(manifestBytes))fail('VERIFY_AFTER_HISTORICAL_MANIFEST_BINDING');
     if(
      e4Comp.historicalRecordSha256!==digest(historicalBytes)
      ||e4Comp.freshAfterVerificationSha256!==verifyAfterChecked.verificationSha256
      ||e4Comp.transitionSha256!==digest(verifyTransitionBytes)
      ||e4Comp.recoveryAuthorizationSha256!==digest(recoveryAuthorizationBytes)
      ||e4Comp.verifyAfterArtifactSha256!==digest(verifyAfterArtifactBytes)
     )fail('VERIFY_AFTER_PREDECESSOR_BINDING');
     singleOwnerChainInputs={source,manifestBytes,e4CompletionBytes:e4CompBytes,historicalRecordBytes:historicalBytes,freshAfterBytes,authorizationBytes:recoveryAuthorizationBytes,artifactBytes:verifyAfterArtifactBytes,transitionBytes:verifyTransitionBytes};
     historicalLifecycleCompatibility={historicalStatusBytes:historicalBytes,manifestBytes};
    }
   }
   const continuation=continuationContext?.authorization??null;
   checkGateOrFail(()=>checkOperationRecord(approval,{stage:'E5',source,manifestBytes,artifactBytes,recordBytes:approvalBytes,transitionBytes:governanceTransition,now,continuationAuthorization:continuation}));
   const elig=evidenceEligibility(manifest,packet,{purpose:'E4',now,continuationAuthorization:continuation,governanceTransitionBytes:governanceTransition,governanceSource:source,...(isSingleOwner(approval)?{singleOwnerAuthorizationBytes:approvalBytes,singleOwnerArtifactBytes:artifactBytes,singleOwnerManifestBytes:manifestBytes}: {}),...(historicalLifecycleCompatibility?{historicalLifecycleCompatibility}: {})});
   if(!elig.eligible||(!localFixture&&elig.status!=='ELIGIBLE_FOR_OWNER_REVIEW'))fail('E5_EVIDENCE_INELIGIBLE');
   const policy=manifest.policies.h04==='B_LOCAL_CANDIDATE'?'B':'A';
   const reservedDir=await makeOutDir(outPath);
   const config=parseTargetConfig(envBytes,caBytes);
   client=await connectVerified(config,connect);
   const startedAt=toUtcSecond(Math.max(Date.parse(predecessor.completedAt),nowFn()));
   let observedPolicy,identity;
   try{
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    await client.query("SET LOCAL statement_timeout='10s'; SET LOCAL lock_timeout='2s'; SET LOCAL search_path=pg_catalog");
    identity=await assertIdentity(client,{readOnly:true,expectedIdentity:rt.identity});
    observedPolicy=await capturePolicy(client,[]);
   }finally{await client.query('ROLLBACK').catch(()=>{});}
   if(!samePolicy(observedPolicy,packet.lifecycle.e4After.policy))fail('E5_POLICY_MISMATCH');
   assertPolicy(observedPolicy,policy,{phase:'E5'});
   const completedAt=toUtcSecond(Math.max(Date.parse(startedAt),nowFn()));
   const operationReference=`E5-OBSERVE-${randomUUID()}`;
   const completion={
    version:1,
    kind:'OPERATION_COMPLETION',
    stage:'E5',
    operationReference,
    approvalSha256:digest(approvalBytes),
    manifestSha256:digest(manifestBytes),
    artifactSha256:digest(artifactBytes),
    querySha256:digest(queryBytes),
    source,
    project:PROJECT,
    actor:approval.actor,
    operator:approval.operator,
    startedAt,
    completedAt,
    outcome:'SUCCEEDED',
    previousCompletionSha256:predecessor.sha256,
   };
   const completionBytes=Buffer.from(JSON.stringify(completion,null,2)+'\n','utf8');
   const observation=phaseObservation(phaseNames.e5,observedPolicy,{
    sourceRevision:source,
    authorizationReference:authorizationReference(approval),
    operationReference,
    authorizationRecordSha256:digest(approvalBytes),
    operationRecordSha256:digest(completionBytes),
    target:rt.target,
    identity,
    observedAt:completedAt,
    sequence:1,
    previousReceiptSha256:'GENESIS',
    querySha256:digest(queryBytes),
    windowStart:approval.startsAt,
    windowEnd:approval.expiresAt,
   });
   checkGateOrFail(()=>checkPhaseCompletion(observation,{
    approvalBytes,completionBytes,manifestBytes,artifactBytes,queryBytes,source,stage:'E5',
    actor:approval.actor,operator:approval.operator,
    previousCompletionSha256:predecessor.sha256,previousCompletedAt:predecessor.completedAt,
    transitionBytes:governanceTransition,
    continuationAuthorization:continuation,
    now:Math.max(nowFn(),Date.parse(observation.observedAt)),
   }));
   const dir=reservedDir;
   const queryPath=join(dir,'e5-query.sql'),completionPath=join(dir,'e5-completion.json'),observationPath=join(dir,'e5-observation.json');
   const obsBytes=Buffer.from(JSON.stringify(observation,null,2)+'\n','utf8');
   let chainBytes=null;
   if(singleOwnerChainInputs){
    chainBytes=makeSingleOwnerPredecessorChain({...singleOwnerChainInputs,e5CompletionBytes:completionBytes,e5ObservationBytes:obsBytes});
    validateSingleOwnerPredecessorChain(chainBytes,{...singleOwnerChainInputs,e5CompletionBytes:completionBytes,e5ObservationBytes:obsBytes,source,manifestBytes,target:{...rt.target,tlsAuthorized:true},now:Math.max(nowFn(),Date.parse(observation.observedAt))});
   }
   await writeFile(queryPath,queryBytes);
   await writeFile(completionPath,completionBytes);
   await writeFile(observationPath,obsBytes);
   if(chainBytes){
    await writeFile(join(dir,singleOwnerPredecessorChainFiles.completion),singleOwnerChainInputs.e4CompletionBytes);
    await writeFile(join(dir,singleOwnerPredecessorChainFiles.historical),singleOwnerChainInputs.historicalRecordBytes);
    await writeFile(join(dir,singleOwnerPredecessorChainFiles.freshAfter),singleOwnerChainInputs.freshAfterBytes);
    await writeFile(join(dir,singleOwnerPredecessorChainFiles.authorization),singleOwnerChainInputs.authorizationBytes);
    await writeFile(join(dir,singleOwnerPredecessorChainFiles.artifact),singleOwnerChainInputs.artifactBytes);
    await writeFile(join(dir,singleOwnerPredecessorChainFiles.transition),singleOwnerChainInputs.transitionBytes);
    await writeFile(join(dir,singleOwnerPredecessorChainFiles.e5Completion),completionBytes);
    await writeFile(join(dir,singleOwnerPredecessorChainFiles.e5Observation),obsBytes);
    await writeFile(join(dir,singleOwnerPredecessorChainFiles.chain),chainBytes);
   }
   write(JSON.stringify({
    status:'E5_OBSERVED_OK',
    stage:'E5',
    path:dir,
    queryPath,querySha256:digest(queryBytes),
    completionPath,completionSha256:digest(completionBytes),
    observationPath,observationSha256:digest(obsBytes),
    startedAt,completedAt,
   }));
   return 0;
  }
  if(mode==='--e6-install'){
   if(args.length!==12&&args.length!==13)fail('INVALID_ARGS');
   const [,approvalPath,manifestPath,packetPath,artifactPath,e5CompPath,e5ObsPath,generatedDir,envPath,caPath,source,outPath,recoveryPackagePath]=args;
   if(!SHA40_RE.test(source))fail('INVALID_SOURCE_SHA');
   const ck=checkout();if(ck.revision!==source||ck.dirty)fail('SOURCE_MISMATCH_OR_DIRTY');
   const [approvalBytes,manifestBytes,packetBytes,artifactBytes,e5CompBytes,e5ObsBytes,envBytes,caBytes,receiptBytes,sql010,sql020,sql030,sql040,sqlPost]=await Promise.all([
    approvalPath,manifestPath,packetPath,artifactPath,e5CompPath,e5ObsPath,envPath,caPath,
    join(generatedDir,'receipt.json'),
    join(generatedDir,'010.sql'),
    join(generatedDir,'020.sql'),
    join(generatedDir,'030.sql'),
    join(generatedDir,'040.sql'),
    join(generatedDir,'postcleanup.sql'),
   ].map(p=>load(p)));
   const now=nowFn();
   const approval=parseStrictJson(approvalBytes.toString('utf8'));
   const governanceTransition=await loadGovernanceTransition(approval);
   const manifest=parseStrictJson(manifestBytes.toString('utf8'));
   const packet=decodeEvidencePacket(parseStrictJson(packetBytes.toString('utf8')));
   const artifact=parseStrictJson(artifactBytes.toString('utf8'));
   const continuationContext=await loadContinuationForStage({packagePath:recoveryPackagePath,load,root,source,manifestBytes,manifest,packetBytes,packet,approval,artifactBytes,stage:'E6',now,recoveryContext:recoveryPackagePath?null:recoveryContext});
   const continuation=continuationContext?.authorization??null;
   checkGateOrFail(()=>checkOperationRecord(approval,{stage:'E6',source,manifestBytes,artifactBytes,recordBytes:approvalBytes,transitionBytes:governanceTransition,now,continuationAuthorization:continuation}));
   const receipt=parseStrictJson(receiptBytes.toString('utf8'));
   const policy=manifest.policies.h04==='B_LOCAL_CANDIDATE'?'B':'A';
   const bootstrapPlan=packet.lifecycle.plan.bootstrapPlan;
   if(!bootstrapPlan||bootstrapPlan.maintenanceBoundary!==true||policy!=='B')fail('E6_BOOTSTRAP_PLAN_INVALID');
   const owner=bootstrapPlan.owner,deployer=bootstrapPlan.deployer;
   const e5QueryBytes=Buffer.from(policyQueryText([]),'utf8');
   const queryBytes=Buffer.from(policyQueryText([owner,deployer]),'utf8');
   validatePhaseArtifact(artifact,{stage:'E6',source,actor:approval.actor,operator:approval.operator,queryBytes});
   if(receipt.policy!==policy||receipt.manifestSha256!==fingerprint(manifest)||receipt.registerSha256!==packet.registerSha256)fail('E6_RECEIPT_MISMATCH');
   const sqlMap={'010':sql010,'020':sql020,'030':sql030,'040':sql040};
   if(artifact.receiptSha256!==digest(receiptBytes)||artifact.postcleanupSha256!==digest(sqlPost)||receipt.postcleanupSha256!==digest(sqlPost))fail('E6_SQL_HASH_MISMATCH');
   if(!artifact.sqlSha256||Object.keys(artifact.sqlSha256).sort().join('|')!=='010|020|030|040')fail('E6_SQL_HASH_MISMATCH');
   for(const [k,buf] of Object.entries(sqlMap)){
    const h=digest(buf);
    if(h!==receipt.sqlSha256?.[k]||h!==artifact.sqlSha256?.[k])fail('E6_SQL_HASH_MISMATCH');
   }
   const rt=parseStrictJson(packet.captures.find(c=>c.stage==='E1.7.4').text);
   const e5Comp=parseStrictJson(e5CompBytes.toString('utf8'));
   const predecessor=validatePhaseCompletionRecord(e5CompBytes,e5Comp,{stage:'E5',source,manifestBytes,queryBytes:e5QueryBytes});
   if(continuationContext){
    const e5Transition=continuationContext.sourceTransition.artifacts.find(a=>a.stage==='E5');
    if(
     e5Comp.previousCompletionSha256!==continuationContext.recovery.sha256
     ||Date.parse(e5Comp.startedAt)<Date.parse(continuationContext.recovery.completedAt)
     ||!e5Transition
     ||e5Comp.artifactSha256!==e5Transition.sha256
    )fail('E6_RECOVERY_PREDECESSOR_MISMATCH');
   }
   const e5Obs=parseStrictJson(e5ObsBytes.toString('utf8'));
   validatePriorObservation(e5ObsBytes,e5Obs,{
    phase:phaseNames.e5,sequence:1,previousReceiptSha256:'GENESIS',source,
    compBytes:e5CompBytes,comp:e5Comp,queryBytes:e5QueryBytes,rt,
    expectedPolicy:packet.lifecycle.e4After.policy,policyName:policy,assertPhase:'E5',now,
    invalidCode:'E5_OBSERVATION_INVALID',
   });
   let singleOwnerChain=null,historicalLifecycleCompatibility=null;
   if(isSingleOwner(approval)&&!continuationContext){
    const chainDir=dirname(e5CompPath);
    const [chainBytes,e4CompletionBytes,historicalRecordBytes,freshAfterBytes,recoveryAuthorizationBytes,verifyAfterArtifactBytes,verifyTransitionBytes]=await Promise.all([
     join(chainDir,singleOwnerPredecessorChainFiles.chain),
     join(chainDir,singleOwnerPredecessorChainFiles.completion),
     join(chainDir,singleOwnerPredecessorChainFiles.historical),
     join(chainDir,singleOwnerPredecessorChainFiles.freshAfter),
     join(chainDir,singleOwnerPredecessorChainFiles.authorization),
     join(chainDir,singleOwnerPredecessorChainFiles.artifact),
     join(chainDir,singleOwnerPredecessorChainFiles.transition),
    ].map(p=>load(p)));
    if(digest(verifyTransitionBytes)!==digest(governanceTransition))fail('SINGLE_OWNER_CHAIN_TRANSITION_SUBSTITUTED');
    singleOwnerChain=validateSingleOwnerPredecessorChain(chainBytes,{source,manifestBytes,transitionBytes:verifyTransitionBytes,e4CompletionBytes,historicalRecordBytes,freshAfterBytes,authorizationBytes:recoveryAuthorizationBytes,artifactBytes:verifyAfterArtifactBytes,e5CompletionBytes:e5CompBytes,e5ObservationBytes:e5ObsBytes,target:{...rt.target,tlsAuthorized:true},now});
    historicalLifecycleCompatibility={historicalStatusBytes:historicalRecordBytes,manifestBytes};
   }
   const elig=evidenceEligibility(manifest,packet,{purpose:'MATERIALIZE',now,continuationAuthorization:continuation,governanceTransitionBytes:governanceTransition,governanceSource:source,...(isSingleOwner(approval)?{singleOwnerAuthorizationBytes:approvalBytes,singleOwnerArtifactBytes:artifactBytes,singleOwnerManifestBytes:manifestBytes}: {}),...(historicalLifecycleCompatibility?{historicalLifecycleCompatibility}: {})});
   if(!elig.eligible||(!localFixture&&elig.status!=='ELIGIBLE_FOR_OWNER_REVIEW'))fail('E6_EVIDENCE_INELIGIBLE');
   const dir=await makeOutDir(outPath);
   if(singleOwnerChain){
    await writeFile(join(dir,singleOwnerPredecessorChainFiles.completion),singleOwnerChain.e4CompletionBytes);
    await writeFile(join(dir,singleOwnerPredecessorChainFiles.historical),singleOwnerChain.historicalRecordBytes);
    await writeFile(join(dir,singleOwnerPredecessorChainFiles.freshAfter),singleOwnerChain.freshAfterBytes);
    await writeFile(join(dir,singleOwnerPredecessorChainFiles.authorization),singleOwnerChain.authorizationBytes);
    await writeFile(join(dir,singleOwnerPredecessorChainFiles.artifact),singleOwnerChain.artifactBytes);
    await writeFile(join(dir,singleOwnerPredecessorChainFiles.transition),singleOwnerChain.transitionBytes);
    await writeFile(join(dir,singleOwnerPredecessorChainFiles.e5Completion),singleOwnerChain.e5CompletionBytes);
    await writeFile(join(dir,singleOwnerPredecessorChainFiles.e5Observation),singleOwnerChain.e5ObservationBytes);
    await writeFile(join(dir,singleOwnerPredecessorChainFiles.chain),singleOwnerChain.chainBytes);
   }
   const config=parseTargetConfig(envBytes,caBytes);
   client=await connectVerified(config,connect);
   const startedAt=toUtcSecond(Math.max(Date.parse(predecessor.completedAt),nowFn()));
   await assertIdentity(client);
   const allRoles=[...wmsRoles,owner,deployer];
   const existing=await client.query('SELECT rolname FROM pg_catalog.pg_roles WHERE rolname=ANY($1::text[])',[allRoles]);
   if(existing.rows.length!==0)fail('E6_ROLES_ALREADY_PRESENT');
   const trig=await client.query("SELECT pg_catalog.has_table_privilege('postgres','auth.users','TRIGGER') AS ok");
   if(!trig.rows[0]?.ok)fail('E6_MISSING_AUTH_TRIGGER_PRIVILEGE');
   if(!assertWindowActive(approval,manifest,nowFn(),continuation))fail('WINDOW_EXPIRED_BEFORE_MUTATION');
   const operationReference=`E6-INSTALL-${randomUUID()}`;
   const intentPath=join(dir,'e6-intent.json');
   await writeFile(intentPath,Buffer.from(JSON.stringify({
    version:1,kind:'OPERATION_INTENT',stage:'E6',operationReference,
    approvalSha256:digest(approvalBytes),manifestSha256:digest(manifestBytes),
    artifactSha256:digest(artifactBytes),querySha256:digest(queryBytes),
    source,project:PROJECT,actor:approval.actor,operator:approval.operator,
    startedAt,previousCompletionSha256:predecessor.sha256,
   },null,2)+'\n','utf8'));
   const phaseLedger=[];
   const createdRoles=[];
   let dbMutated=false;
   let tempOwnerAuthorityGranted=false;
   let deployerCreateRoleActive=false;
   let deployerTempGrantActive=false;
   let e6ObsPolicy,postObsPolicy,e6Identity;
   try{
    await client.query(`CREATE ROLE ${quoteIdent(owner)} NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS`);
    dbMutated=true;
    createdRoles.push(owner);
    await client.query(`CREATE ROLE ${quoteIdent(deployer)} LOGIN NOSUPERUSER NOCREATEDB CREATEROLE NOINHERIT NOBYPASSRLS`);
    dbMutated=true;
    createdRoles.push(deployer);
    deployerCreateRoleActive=true;
    for(const r of wmsRoles){
     await client.query(`CREATE ROLE ${quoteIdent(r)} ${r==='wms_app_runtime'?'LOGIN':'NOLOGIN'} NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS`);
     dbMutated=true;
     createdRoles.push(r);
    }
    await client.query(`GRANT ${quoteIdent(owner)} TO ${quoteIdent(deployer)} WITH ADMIN FALSE, INHERIT FALSE, SET TRUE`);
    dbMutated=true;
    deployerTempGrantActive=true;
    phaseLedger.push('bootstrap-roles');
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    try{
     await client.query("SET LOCAL statement_timeout='10s'; SET LOCAL lock_timeout='2s'; SET LOCAL search_path=pg_catalog");
     e6Identity=await assertIdentity(client,{readOnly:true,expectedIdentity:rt.identity});
     e6ObsPolicy=await capturePolicy(client,[owner,deployer]);
    }finally{await client.query('ROLLBACK').catch(()=>{});}
    if(!samePolicy(e6ObsPolicy,packet.lifecycle.e6Expected.policy))fail('E6_BOOTSTRAP_MISMATCH');
    assertPolicy(e6ObsPolicy,policy,{phase:'E6',bootstrapPlan});
    phaseLedger.push('e6-observed-bootstrap');
    await client.query(sql010.toString('utf8'));
    phaseLedger.push('010');
    for(const r of OWNER_ROLES){
     tempOwnerAuthorityGranted=true;
     await client.query(`GRANT ${quoteIdent(r)} TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET TRUE`);
     await client.query(`GRANT CREATE ON SCHEMA wms TO ${quoteIdent(r)}`);
    }
    phaseLedger.push('grant-temp-owner-authority');
    for(const [k,buf] of [['020',sql020],['030',sql030],['040',sql040]]){
     await client.query(buf.toString('utf8'));
     phaseLedger.push(k);
    }
    for(const r of OWNER_ROLES){
     await client.query(`REVOKE CREATE ON SCHEMA wms FROM ${quoteIdent(r)}`);
     await client.query(`REVOKE ${quoteIdent(r)} FROM postgres GRANTED BY postgres`);
    }
    tempOwnerAuthorityGranted=false;
    await client.query(`REVOKE ${quoteIdent(owner)} FROM ${quoteIdent(deployer)}`);
    deployerTempGrantActive=false;
    await client.query(`ALTER ROLE ${quoteIdent(deployer)} NOCREATEROLE`);
    deployerCreateRoleActive=false;
    phaseLedger.push('revoke-temp-authority');
    await client.query(sqlPost.toString('utf8'));
    phaseLedger.push('postcleanup');
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    try{
     await client.query("SET LOCAL statement_timeout='10s'; SET LOCAL lock_timeout='2s'; SET LOCAL search_path=pg_catalog");
     await assertIdentity(client,{readOnly:true,expectedIdentity:rt.identity});
     postObsPolicy=await capturePolicy(client,[owner,deployer]);
    }finally{await client.query('ROLLBACK').catch(()=>{});}
    if(!samePolicy(postObsPolicy,packet.lifecycle.postExpected.policy))fail('POSTCLEANUP_MISMATCH');
    assertPolicy(postObsPolicy,policy,{phase:'POSTCLEANUP',bootstrapPlan});
    phaseLedger.push('postcleanup-observed');
   }catch(e){
    await client.query('ROLLBACK').catch(()=>{});
    const recovery={attempted:false,revoked:[],failed:[]};
    if(tempOwnerAuthorityGranted){
     recovery.attempted=true;
     let ownerRevokeFailed=false;
     for(const r of OWNER_ROLES){
      const revokeCreate=`REVOKE CREATE ON SCHEMA wms FROM ${quoteIdent(r)}`;
      try{await client.query(revokeCreate);recovery.revoked.push(revokeCreate);}
      catch(re){ownerRevokeFailed=true;recovery.failed.push({action:revokeCreate,code:safeCode(re)});}
      const revokeMember=`REVOKE ${quoteIdent(r)} FROM postgres GRANTED BY postgres`;
      try{await client.query(revokeMember);recovery.revoked.push(revokeMember);}
      catch(re){ownerRevokeFailed=true;recovery.failed.push({action:revokeMember,code:safeCode(re)});}
     }
     tempOwnerAuthorityGranted=ownerRevokeFailed;
    }
    if(deployerTempGrantActive){
     recovery.attempted=true;
     const revokeDeployer=`REVOKE ${quoteIdent(owner)} FROM ${quoteIdent(deployer)}`;
     try{await client.query(revokeDeployer);recovery.revoked.push(revokeDeployer);deployerTempGrantActive=false;}
     catch(re){recovery.failed.push({action:revokeDeployer,code:safeCode(re)});}
    }
    if(deployerCreateRoleActive){
     recovery.attempted=true;
     const dropCreateRole=`ALTER ROLE ${quoteIdent(deployer)} NOCREATEROLE`;
     try{await client.query(dropCreateRole);recovery.revoked.push(dropCreateRole);deployerCreateRoleActive=false;}
     catch(re){recovery.failed.push({action:dropCreateRole,code:safeCode(re)});}
    }
    const residualAuthority={
     tempOwnerAuthority:tempOwnerAuthorityGranted,
     deployerTempGrant:deployerTempGrantActive,
     deployerCreateRole:deployerCreateRoleActive,
    };
    const committed=dbMutated||phaseLedger.length>0;
    const code=safeCode(e);
    const ledgerPath=join(dir,'e6-failure-ledger.json');
    const failLedger={
     stage:'E6',
     source,
     status:'E6_FAILED_PARTIAL_OR_BLOCKED',
     committed,
     createdRoles,
     code,
     phaseLedger,
     tempOwnerAuthorityGranted,
     residualAuthority,
     recovery,
     startedAt,
     failedAt:toUtcSecond(Math.max(Date.parse(startedAt),nowFn())),
    };
    let ledgerWritten=false;
    try{
     await writeFile(ledgerPath,Buffer.from(JSON.stringify(failLedger,null,2)+'\n','utf8'));
     ledgerWritten=true;
    }catch{}
    write(JSON.stringify({
     status:'E6_FAILED_PARTIAL_OR_BLOCKED',
     stage:'E6',
     committed,
     createdRoles,
     phaseLedger,
     residualAuthority,
     recovery,
     ledgerPath:ledgerWritten?ledgerPath:null,
     code,
    }));
    return 2;
   }
   const completedAt=toUtcSecond(Math.max(Date.parse(startedAt),nowFn()));
   const completion={
    version:1,
    kind:'OPERATION_COMPLETION',
    stage:'E6',
    operationReference,
    approvalSha256:digest(approvalBytes),
    manifestSha256:digest(manifestBytes),
    artifactSha256:digest(artifactBytes),
    querySha256:digest(queryBytes),
    source,
    project:PROJECT,
    actor:approval.actor,
    operator:approval.operator,
    startedAt,
    completedAt,
    outcome:'SUCCEEDED',
    previousCompletionSha256:predecessor.sha256,
   };
   const completionBytes=Buffer.from(JSON.stringify(completion,null,2)+'\n','utf8');
   const e6Obs=phaseObservation(phaseNames.e6,e6ObsPolicy,{
    sourceRevision:source,
    authorizationReference:authorizationReference(approval),
    operationReference,
    authorizationRecordSha256:digest(approvalBytes),
    operationRecordSha256:digest(completionBytes),
    target:rt.target,
    identity:e6Identity,
    observedAt:completedAt,
    sequence:2,
    previousReceiptSha256:digest(e5ObsBytes),
    querySha256:digest(queryBytes),
    windowStart:approval.startsAt,
    windowEnd:approval.expiresAt,
   });
   const e6ObsBytes=Buffer.from(JSON.stringify(e6Obs,null,2)+'\n','utf8');
   try{
    checkGateOrFail(()=>checkPhaseCompletion(e6Obs,{
     approvalBytes,completionBytes,manifestBytes,artifactBytes,queryBytes,source,stage:'E6',
     actor:approval.actor,operator:approval.operator,
     previousCompletionSha256:predecessor.sha256,previousCompletedAt:predecessor.completedAt,
     transitionBytes:governanceTransition,
     continuationAuthorization:continuation,
     now:Math.max(nowFn(),Date.parse(e6Obs.observedAt)),
    }));
   }catch(e){
    const code=safeCode(e);
    const ledgerPath=join(dir,'e6-failure-ledger.json');
    const failLedger={
     stage:'E6',
     source,
     status:'COMMITTED_POSTCOMMIT_GATE_FAILED',
     committed:true,
     postcleanupVerified:true,
     receiptWritten:false,
     code,
     phaseLedger,
     createdRoles,
     startedAt,
     completedAt,
     failedAt:toUtcSecond(Math.max(Date.parse(completedAt),nowFn())),
    };
    let ledgerWritten=false;
    try{
     await writeFile(ledgerPath,Buffer.from(JSON.stringify(failLedger,null,2)+'\n','utf8'));
     ledgerWritten=true;
    }catch{}
    write(JSON.stringify({
     status:'COMMITTED_POSTCOMMIT_GATE_FAILED',
     stage:'E6',
     committed:true,
     postcleanupVerified:true,
     receiptWritten:false,
     path:dir,
     phaseLedger,
     ledgerPath:ledgerWritten?ledgerPath:null,
     code,
    }));
    return 4;
   }
   const queryPath=join(dir,'e6-query.sql'),completionPath=join(dir,'e6-completion.json'),e6ObsPath=join(dir,'e6-observation.json'),ledgerPath=join(dir,'e6-phase-ledger.json');
   const ledgerBytes=Buffer.from(JSON.stringify({stage:'E6',source,phaseLedger,postcleanupVerified:true,startedAt,completedAt},null,2)+'\n','utf8');
   try{
    await writeFile(queryPath,queryBytes);
    await writeFile(completionPath,completionBytes);
    await writeFile(e6ObsPath,e6ObsBytes);
    await writeFile(ledgerPath,ledgerBytes);
   }catch{
    write(JSON.stringify({
     status:'COMMITTED_RECEIPT_WRITE_FAILED',
     stage:'E6',
     committed:true,
     receiptWritten:false,
     code:'RECEIPT_WRITE_FAILED',
     operationReference,
     intentPath,
     path:dir,
     phaseLedger,
     completionSha256:digest(completionBytes),
     e6ObservationSha256:digest(e6ObsBytes),
     startedAt,
     completedAt,
    }));
    return 4;
   }
   write(JSON.stringify({
    status:'E6_INSTALLED_AND_VERIFIED',
    stage:'E6',
    committed:true,
    receiptWritten:true,
    path:dir,
    phaseLedger,
    postcleanupVerified:true,
    queryPath,querySha256:digest(queryBytes),
    completionPath,completionSha256:digest(completionBytes),
    e6ObsPath,e6ObservationSha256:digest(e6ObsBytes),
    ledgerPath,
    startedAt,completedAt,
   }));
   return 0;
  }
  if(mode==='--e7-observe'){
   if(args.length!==11&&args.length!==12)fail('INVALID_ARGS');
   const [,approvalPath,manifestPath,packetPath,artifactPath,e6CompPath,e6ObsPath,envPath,caPath,source,outPath,recoveryPackagePath]=args;
   if(!SHA40_RE.test(source))fail('INVALID_SOURCE_SHA');
   const ck=checkout();if(ck.revision!==source||ck.dirty)fail('SOURCE_MISMATCH_OR_DIRTY');
   const [approvalBytes,manifestBytes,packetBytes,artifactBytes,e6CompBytes,e6ObsBytes,envBytes,caBytes]=await Promise.all([
    approvalPath,manifestPath,packetPath,artifactPath,e6CompPath,e6ObsPath,envPath,caPath,
   ].map(p=>load(p)));
   const now=nowFn();
   const approval=parseStrictJson(approvalBytes.toString('utf8'));
   const governanceTransition=await loadGovernanceTransition(approval);
   const manifest=parseStrictJson(manifestBytes.toString('utf8'));
   const packet=decodeEvidencePacket(parseStrictJson(packetBytes.toString('utf8')));
   const artifact=parseStrictJson(artifactBytes.toString('utf8'));
   const continuationContext=await loadContinuationForStage({packagePath:recoveryPackagePath,load,root,source,manifestBytes,manifest,packetBytes,packet,approval,artifactBytes,stage:'E7',now,recoveryContext:recoveryPackagePath?null:recoveryContext});
   const continuation=continuationContext?.authorization??null;
   checkGateOrFail(()=>checkOperationRecord(approval,{stage:'E7',source,manifestBytes,artifactBytes,recordBytes:approvalBytes,transitionBytes:governanceTransition,now,continuationAuthorization:continuation}));
   const policy=manifest.policies.h04==='B_LOCAL_CANDIDATE'?'B':'A';
   const bootstrapPlan=packet.lifecycle.plan.bootstrapPlan;
   if(!bootstrapPlan||bootstrapPlan.maintenanceBoundary!==true||policy!=='B')fail('E7_BOOTSTRAP_PLAN_INVALID');
   const owner=bootstrapPlan.owner,deployer=bootstrapPlan.deployer;
   const queryBytes=Buffer.from(policyQueryText([owner,deployer]),'utf8');
   validatePhaseArtifact(artifact,{stage:'E7',source,actor:approval.actor,operator:approval.operator,queryBytes});
   const rt=parseStrictJson(packet.captures.find(c=>c.stage==='E1.7.4').text);
   const e6Comp=parseStrictJson(e6CompBytes.toString('utf8'));
   const predecessor=validatePhaseCompletionRecord(e6CompBytes,e6Comp,{stage:'E6',source,manifestBytes,queryBytes});
   if(continuationContext){
    const e6Transition=continuationContext.sourceTransition.artifacts.find(a=>a.stage==='E6');
    if(
     Date.parse(e6Comp.startedAt)<Date.parse(continuationContext.recovery.completedAt)
     ||!e6Transition
     ||e6Comp.artifactSha256!==e6Transition.sha256
    )fail('E7_RECOVERY_PREDECESSOR_MISMATCH');
   }
   const e6Obs=parseStrictJson(e6ObsBytes.toString('utf8'));
   validatePriorObservation(e6ObsBytes,e6Obs,{
    phase:phaseNames.e6,sequence:2,previousReceiptSha256:'CHAIN',source,
    compBytes:e6CompBytes,comp:e6Comp,queryBytes,rt,
    expectedPolicy:packet.lifecycle.e6Expected.policy,policyName:policy,assertPhase:'E6',bootstrapPlan,now,
    invalidCode:'E6_OBSERVATION_INVALID',
   });
   let historicalLifecycleCompatibility=null;
   if(isSingleOwner(approval)&&!continuationContext){
    const chainDir=dirname(e6CompPath);
    const [chainBytes,e4CompletionBytes,historicalRecordBytes,freshAfterBytes,recoveryAuthorizationBytes,verifyAfterArtifactBytes,verifyTransitionBytes,e5CompletionBytes,e5ObservationBytes]=await Promise.all([
     join(chainDir,singleOwnerPredecessorChainFiles.chain),
     join(chainDir,singleOwnerPredecessorChainFiles.completion),
     join(chainDir,singleOwnerPredecessorChainFiles.historical),
     join(chainDir,singleOwnerPredecessorChainFiles.freshAfter),
     join(chainDir,singleOwnerPredecessorChainFiles.authorization),
     join(chainDir,singleOwnerPredecessorChainFiles.artifact),
     join(chainDir,singleOwnerPredecessorChainFiles.transition),
     join(chainDir,singleOwnerPredecessorChainFiles.e5Completion),
     join(chainDir,singleOwnerPredecessorChainFiles.e5Observation),
    ].map(p=>load(p)));
    if(digest(verifyTransitionBytes)!==digest(governanceTransition))fail('SINGLE_OWNER_CHAIN_TRANSITION_SUBSTITUTED');
    validateSingleOwnerPredecessorChain(chainBytes,{source,manifestBytes,transitionBytes:verifyTransitionBytes,e4CompletionBytes,historicalRecordBytes,freshAfterBytes,authorizationBytes:recoveryAuthorizationBytes,artifactBytes:verifyAfterArtifactBytes,e5CompletionBytes,e5ObservationBytes,target:{...rt.target,tlsAuthorized:true},now});
    historicalLifecycleCompatibility={historicalStatusBytes:historicalRecordBytes,manifestBytes};
   }
   const elig=evidenceEligibility(manifest,packet,{purpose:'MATERIALIZE',now,continuationAuthorization:continuation,governanceTransitionBytes:governanceTransition,governanceSource:source,...(isSingleOwner(approval)?{singleOwnerAuthorizationBytes:approvalBytes,singleOwnerArtifactBytes:artifactBytes,singleOwnerManifestBytes:manifestBytes}: {}),...(historicalLifecycleCompatibility?{historicalLifecycleCompatibility}: {})});
   if(!elig.eligible||(!localFixture&&elig.status!=='ELIGIBLE_FOR_OWNER_REVIEW'))fail('E7_EVIDENCE_INELIGIBLE');
   const reservedDir=await makeOutDir(outPath);
   const config=parseTargetConfig(envBytes,caBytes);
   client=await connectVerified(config,connect);
   const startedAt=toUtcSecond(Math.max(Date.parse(predecessor.completedAt),nowFn()));
   let postObsPolicy,identity;
   try{
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    await client.query("SET LOCAL statement_timeout='10s'; SET LOCAL lock_timeout='2s'; SET LOCAL search_path=pg_catalog");
    identity=await assertIdentity(client,{readOnly:true,expectedIdentity:rt.identity});
    postObsPolicy=await capturePolicy(client,[owner,deployer]);
   }finally{await client.query('ROLLBACK').catch(()=>{});}
   if(!samePolicy(postObsPolicy,packet.lifecycle.postExpected.policy))fail('POSTCLEANUP_MISMATCH');
   assertPolicy(postObsPolicy,policy,{phase:'POSTCLEANUP',bootstrapPlan});
   const completedAt=toUtcSecond(Math.max(Date.parse(startedAt),nowFn()));
   const operationReference=`E7-OBSERVE-${randomUUID()}`;
   const completion={
    version:1,
    kind:'OPERATION_COMPLETION',
    stage:'E7',
    operationReference,
    approvalSha256:digest(approvalBytes),
    manifestSha256:digest(manifestBytes),
    artifactSha256:digest(artifactBytes),
    querySha256:digest(queryBytes),
    source,
    project:PROJECT,
    actor:approval.actor,
    operator:approval.operator,
    startedAt,
    completedAt,
    outcome:'SUCCEEDED',
    previousCompletionSha256:predecessor.sha256,
   };
   const completionBytes=Buffer.from(JSON.stringify(completion,null,2)+'\n','utf8');
   const postObs=phaseObservation(phaseNames.post,postObsPolicy,{
    sourceRevision:source,
    authorizationReference:authorizationReference(approval),
    operationReference,
    authorizationRecordSha256:digest(approvalBytes),
    operationRecordSha256:digest(completionBytes),
    target:rt.target,
    identity,
    observedAt:completedAt,
    sequence:3,
    previousReceiptSha256:digest(e6ObsBytes),
    querySha256:digest(queryBytes),
    windowStart:approval.startsAt,
    windowEnd:approval.expiresAt,
   });
   checkGateOrFail(()=>checkPhaseCompletion(postObs,{
    approvalBytes,completionBytes,manifestBytes,artifactBytes,queryBytes,source,stage:'E7',
    actor:approval.actor,operator:approval.operator,
    previousCompletionSha256:predecessor.sha256,previousCompletedAt:predecessor.completedAt,
    transitionBytes:governanceTransition,
    continuationAuthorization:continuation,
    now:Math.max(nowFn(),Date.parse(postObs.observedAt)),
   }));
   const dir=reservedDir;
   const queryPath=join(dir,'e7-query.sql'),completionPath=join(dir,'e7-completion.json'),postObsPath=join(dir,'postcleanup-observation.json');
   const postObsBytes=Buffer.from(JSON.stringify(postObs,null,2)+'\n','utf8');
   await writeFile(queryPath,queryBytes);
   await writeFile(completionPath,completionBytes);
   await writeFile(postObsPath,postObsBytes);
   write(JSON.stringify({
    status:'E7_POSTCLEANUP_OBSERVED_OK',
    stage:'E7',
    path:dir,
    queryPath,querySha256:digest(queryBytes),
    completionPath,completionSha256:digest(completionBytes),
    postObsPath,postObservationSha256:digest(postObsBytes),
    startedAt,completedAt,
   }));
   return 0;
  }
  fail('INVALID_ARGS');
 }catch(e){
  write(JSON.stringify({status:'BLOCKED_OR_FAILED',stage:mode??'UNKNOWN',committed:false,code:safeCode(e)}));
  return 2;
 }finally{if(client)await client.end().catch(()=>{});}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 process.exitCode=await runHostedPhaseExecutor(process.argv.slice(2));
}
