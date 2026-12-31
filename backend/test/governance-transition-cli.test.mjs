import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {chmod,mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {
 accountableOwner,
 makeProposedTransition,
 phaseRequirements,
 transitionPlanDigest,
 transitionScope,
 singleOwnerAuthorizationFormat,
} from '../tools/governance-transition.mjs';
import {historicalE4Format,singleOwnerFreshAfterFormat} from '../tools/e4-recovery.mjs';
import {canonical} from '../tools/strict-json.mjs';
import {normalizeFunction} from '../tools/strict-manifest.mjs';
import {normalizeSnapshot} from '../tools/h02-rehearsal.mjs';
import {fn} from './support/manifest-fixtures.mjs';

const SOURCE='a'.repeat(40);
const PROJECT='mvvrejbrsiqihxkgwmtd';
const digest=value=>createHash('sha256').update(value).digest('hex');
const bytes=value=>Buffer.from(JSON.stringify(value,null,2)+'\n','utf8');
const utc=ms=>new Date(ms).toISOString().replace(/\.\d{3}Z$/u,'Z');
const governanceCli=fileURLToPath(new URL('../tools/governance-transition.mjs',import.meta.url));
const recoveryCli=fileURLToPath(new URL('../tools/e4-recovery.mjs',import.meta.url));
const normalizedFunction=normalizeFunction(fn());
const validSnapshot={identity:normalizedFunction.signature,owner:normalizedFunction.owner,definition:normalizedFunction.definition,config:normalizedFunction.configuration,securityDefiner:normalizedFunction.securityDefiner,returnType:normalizedFunction.returnType,language:normalizedFunction.language,kind:normalizedFunction.kind,volatility:normalizedFunction.volatility,parallel:normalizedFunction.parallel,leakproof:normalizedFunction.leakproof,strict:normalizedFunction.strict,returnsSet:normalizedFunction.returnsSet,cost:normalizedFunction.cost,rows:normalizedFunction.rows,support:normalizedFunction.support,rawAcl:normalizedFunction.rawAcl,acl:normalizedFunction.acl,events:[],dependencies:[],sharedDependencies:[]};
const validSnapshotSha=digest(canonical(normalizeSnapshot(validSnapshot)));
const run=(script,args,env)=>{
 const result=spawnSync(process.execPath,[script,...args],{encoding:'utf8',env:{...process.env,...env}});
 assert.equal(result.error,undefined,result.error?.message);
 return {code:result.status,stdout:result.stdout.trim(),stderr:result.stderr.trim()};
};

test('governance and E4 recovery CLIs execute the corrected argument workflow with disposable protected fixtures',async()=>{
 const home=await mkdtemp(join(tmpdir(),'wms-governance-cli-'));
 const protectedRoot=join(home,'.config','wms-test');
 await mkdir(protectedRoot,{recursive:true,mode:0o700});
 await chmod(protectedRoot,0o700);
 const env={HOME:home};
 const sourcePath=path=>join(protectedRoot,path);
 const put=async(path,value)=>{const absolute=sourcePath(path);await writeFile(absolute,value,{mode:0o600});await chmod(absolute,0o600);return absolute;};
 try{
  const proposedPath=sourcePath('proposed.json');
  const privatePath=sourcePath('private-delegation.json');
  const foundationPath=sourcePath('foundation-delegation.json');
  const activePath=sourcePath('active.json');
  const proposal=run(governanceCli,['--propose',SOURCE,proposedPath],env);
  assert.equal(proposal.code,0,proposal.stderr||proposal.stdout);
  assert.equal(JSON.parse(proposal.stdout).status,'PROPOSED_NOT_ACTIVE');
  const planSha=transitionPlanDigest(makeProposedTransition({source:SOURCE}));
  const issuedAt=utc(Date.now()-60000),expiresAt=utc(Date.now()+3600000);
  const delegation=(authorityId,authorityRole,externalId)=>bytes({
   format:'wms-delegation-approval/v1',version:1,authorityId,authorityRole,decision:'DELEGATE_SINGLE_OWNER',source:SOURCE,
   scope:transitionScope(),transitionPlanSha256:planSha,
   reference:{provider:'github',type:'github-comment',url:'https://github.com/NewB-S2deeC0de/se-event-management/pull/35#issuecomment-'+externalId,externalId:'issuecomment-'+externalId},
   statementSha256:'b'.repeat(64),issuedAt,expiresAt,
  });
  await put('private-delegation.json',delegation('DatBui1826','Private Reviewer','1001'));
  await put('foundation-delegation.json',delegation('chaengnchang','Foundation Owner','1002'));
  const activation=run(governanceCli,['--activate',proposedPath,privatePath,foundationPath,activePath],env);
  assert.equal(activation.code,0,activation.stderr||activation.stdout);
  assert.equal(JSON.parse(activation.stdout).status,'ACTIVE');
  const active=JSON.parse(await readFile(activePath,'utf8'));
  assert.equal(active.delegationRecords.length,2);
  assert.equal(active.delegationRecords[0].recordSha256,digest(await readFile(privatePath)));
  assert.equal(active.delegationRecords[1].recordSha256,digest(await readFile(foundationPath)));
  const activeBytes=await readFile(activePath);

  const manifest=bytes({status:'LOCAL_CANDIDATE_PENDING_REVIEW',review:{externalApprovalRequired:true,expiresAt:'2099-01-01T00:00:00Z'},policies:{h04:'B_LOCAL_CANDIDATE'}});
  const artifact=bytes({format:'wms-e4-verify-after-artifact/v1',version:1,stage:'E4',operation:'E4_VERIFY_AFTER_READ_ONLY',project:PROJECT,source:SOURCE,actor:'postgres',operator:accountableOwner.id,manifestSha256:digest(manifest),snapshotQuerySha256:'c'.repeat(64),policyQuerySha256:'d'.repeat(64),mutations:'NONE'});
  const authorization=bytes({
   format:singleOwnerAuthorizationFormat,version:1,authorizationType:'RECOVERY',stage:'E4',environment:'isolated-test',project:PROJECT,issue:'3',scope:transitionScope(),source:SOURCE,
   manifestSha256:digest(manifest),artifactSha256:digest(artifact),actor:'postgres',operator:accountableOwner.id,accountableOwner,
   transitionSha256:digest(activeBytes),
   authorizationReference:'SO-E4-CLI-1001',startsAt:issuedAt,expiresAt:'2099-01-01T00:00:00Z',allowedOperations:['E4_VERIFY_AFTER'],
   requirements:Object.fromEntries(phaseRequirements.E4.map(key=>[key,'OWNER_GATE_REFERENCE_'+key])),
  });
  const historical=bytes({format:historicalE4Format,version:1,stage:'E4',status:'COMMITTED_VERIFIED',project:PROJECT,historicalSourceRevision:'d'.repeat(40),manifestSha256:digest(manifest),afterSha256:validSnapshotSha,originalCompletionReceiptAvailable:false,originalResultStatus:'UNRECOVERABLE',mutationReplayAllowed:false,approvalRequirements:Object.fromEntries(phaseRequirements.E4.map(key=>[key,'HISTORICAL_APPROVAL_'+key])),observedAt:utc(Date.now()-120000),verificationReference:'CdYRNA-HISTORICAL-CLI'});
  const fresh=bytes({format:singleOwnerFreshAfterFormat,version:1,stage:'E4',status:'PASS',project:PROJECT,historicalRecordSha256:digest(historical),historicalSourceRevision:'d'.repeat(40),source:SOURCE,manifestSha256:digest(manifest),artifactSha256:digest(artifact),authorizationSha256:digest(authorization),transitionSha256:digest(activeBytes),afterSha256:validSnapshotSha,target:{project:PROJECT,host:'aws-1-ap-northeast-2.pooler.supabase.com',port:5432,tlsAuthorized:true,tlsPolicy:'verify-full'},identity:{current_user:'postgres',session_user:'postgres',database:'postgres',server_version:'17.12',version_num:'170012',read_only:'on',recovery:false},observedAt:utc(Date.now()-30000),windowStart:issuedAt,windowEnd:'2099-01-01T00:00:00Z',mutations:'NONE',snapshot:validSnapshot,catalogPolicy:{},publicExecute:false,explicitGrantsPreserved:true,functionUnchanged:true,eventBindingsUnchanged:true,dependenciesUnchanged:true,samePolicy:true,assertPolicyE5:true});
  await put('historical.json',historical);await put('fresh.json',fresh);await put('recovery-auth.json',authorization);await put('manifest.json',manifest);await put('artifact.json',artifact);
  const verify=run(recoveryCli,['--verify-after',sourcePath('historical.json'),sourcePath('fresh.json'),sourcePath('recovery-auth.json'),activePath,sourcePath('manifest.json'),sourcePath('artifact.json'),SOURCE,sourcePath('completion.json')],env);
  assert.equal(verify.code,0,verify.stderr||verify.stdout);
  assert.equal(JSON.parse(verify.stdout).status,'E4_VERIFY_AFTER_ACCEPTED');
  const completion=JSON.parse(await readFile(sourcePath('completion.json'),'utf8'));
  assert.equal(completion.mode,undefined);
  assert.equal(completion.stage,'E4');
  assert.equal(completion.rehearsalPassedRef.startsWith('E4_VERIFY_AFTER:'),true);
 }finally{
  await rm(home,{recursive:true,force:true});
 }
});
