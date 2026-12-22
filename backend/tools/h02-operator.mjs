// Isolated TEST rehearsal adapter. Always rollback; never commits.
import {evidenceEligibility,decodeEvidencePacket,loadProtectedPhaseContext} from './manifest-evidence.mjs';
import {policyBindingSql} from './catalog-policy.mjs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {parseEnv} from 'node:util';
import {protectedBytes,checkOperationRecord} from './test-operation-gates.mjs';
import {parseStrictJson,fixedKeys,canonical} from './strict-json.mjs';
import {validateManifest,verifyExpectedManifest,fingerprint,normalizeFunction} from './strict-manifest.mjs';
import {rehearseH02,normalizeSnapshot} from './h02-rehearsal.mjs';
const sourceRoot=fileURLToPath(new URL('../../',import.meta.url));
export async function runH02Operator(args,{load=protectedBytes,connect,write=console.log,verifyEvidence=(m,a)=>evidenceEligibility(m,decodeEvidencePacket(a.evidencePacket),{purpose:'E4'}),localFixture=false,checkout=()=>({revision:execFileSync('git',['-C',sourceRoot,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),dirty:execFileSync('git',['-C',sourceRoot,'status','--porcelain'],{encoding:'utf8'}).trim()})}={}){
 let client;
 try{
  if(args.length===0){write(JSON.stringify({status:'PREPARED_NOT_AUTHORIZED',network:'NONE',commitSupported:false}));return 0;}
  if(process.versions.node!=='24.24.0')throw Error();
  if(args.length!==7||args[0]!=='--rehearse')throw Error();
  const [,approvalPath,manifestPath,artifactPath,envPath,caPath,source]=args;
  const actual=checkout();if(actual.revision!==source||actual.dirty)throw Error();
  const [approvalBytes,manifestBytes,artifactBytes,envBytes,ca]=await Promise.all([approvalPath,manifestPath,artifactPath,envPath,caPath].map(x=>load(x)));
  const approval=parseStrictJson(approvalBytes.toString());
  checkOperationRecord(approval,{stage:'E4',source,manifestBytes,artifactBytes});
  const manifest=validateManifest(manifestBytes.toString());
  const artifact=parseStrictJson(artifactBytes.toString());
  fixedKeys(artifact,['version','operation','project','manifestCanonicalSha256','before','after',...(Object.hasOwn(artifact,'evidencePacket')?['evidencePacket']:[])]);
  if(artifact.version!==1||artifact.operation!=='H02_REVOKE_ROLLBACK_REHEARSAL_ONLY'||artifact.project!=='mvvrejbrsiqihxkgwmtd'||artifact.manifestCanonicalSha256!==fingerprint(manifest)||approval.actor!=='postgres')throw Error();
  verifyExpectedManifest(manifestBytes.toString(),artifact.manifestCanonicalSha256);
  let eligibility;
  if(!localFixture&&artifact.evidencePacket){
   const packet=decodeEvidencePacket(artifact.evidencePacket);
   if(packet.phaseCaptures.length){if(!process.env.WMS_PHASE_CONTEXT_INDEX)throw Error('PROTECTED_PHASE_CONTEXT_REQUIRED');await loadProtectedPhaseContext(packet,process.env.WMS_PHASE_CONTEXT_INDEX);}
   eligibility=evidenceEligibility(manifest,packet,{purpose:'E4'});
  }else eligibility=await verifyEvidence(manifest,artifact);
  if(!eligibility?.eligible||(!localFixture&&eligibility.status!=='ELIGIBLE_FOR_OWNER_REVIEW'))throw Error('SEMANTIC_EVIDENCE_REQUIRED');
  if(artifact.evidencePacket){
   const context=decodeEvidencePacket(artifact.evidencePacket).lifecycle.e1.policy.functions.find(f=>f.identity==='public.rls_auto_enable()');if(!context)throw Error('H02_CONTEXT_REQUIRED');
   for(const raw of [artifact.before,artifact.after]){const snap=normalizeSnapshot(raw);if(canonical(snap.dependencies)!==canonical(context.dependencies)||canonical(snap.sharedDependencies)!==canonical(context.sharedDependencies))throw Error('H02_DEPENDENCY_BINDING');}
  }
  for(const [snapshot,fn] of [[artifact.before,manifest.h02.before],[artifact.after,manifest.h02.after]]){
   const mapped={signature:snapshot.identity,owner:snapshot.owner,definition:snapshot.definition,configuration:snapshot.config,securityDefiner:snapshot.securityDefiner,...Object.fromEntries(['returnType','language','kind','volatility','parallel','leakproof','strict','returnsSet','cost','rows','support','rawAcl','acl'].map(k=>[k,snapshot[k]]))};
   if(canonical(normalizeFunction(mapped))!==canonical(fn))throw Error();
   const events=x=>x.map(e=>({...e,tags:[...e.tags].sort()})).sort((a,b)=>a.name.localeCompare(b.name));
   if(canonical(events(snapshot.events))!==canonical(events(manifest.events)))throw Error();
  }
  const env=parseEnv(envBytes.toString());
  const u=new URL(env.WMS_TEST_DB_URL);
  if(env.WMS_TEST_PROJECT_REF!==artifact.project||u.protocol!=='postgresql:'||u.hostname!=='aws-1-ap-northeast-2.pooler.supabase.com'||u.port!=='5432'||u.pathname!=='/postgres'||decodeURIComponent(u.username)!=='postgres.mvvrejbrsiqihxkgwmtd'||!u.password||u.search||u.hash||!ca.length)throw Error();
  if(process.env.PGOPTIONS||process.env.NODE_TLS_REJECT_UNAUTHORIZED||process.env.PGSERVICE)throw Error();
  const config={host:u.hostname,port:5432,database:'postgres',user:decodeURIComponent(u.username),password:decodeURIComponent(u.password),ssl:{rejectUnauthorized:true,servername:u.hostname,ca:ca.toString()},connectionTimeoutMillis:5000,query_timeout:12000};
  if(connect)client=await connect(config);else{const {Client}=await import('pg');client=new Client(config);client.on('error',()=>{});await client.connect();}
  if(client.connection?.stream?.encrypted!==true||client.connection.stream.authorized!==true)throw Error();
  const result=await rehearseH02(client,{before:artifact.before,after:artifact.after,gateVerified:true,preflightSql:artifact.evidencePacket?policyBindingSql(decodeEvidencePacket(artifact.evidencePacket).lifecycle.e1.policy):undefined});
  write(JSON.stringify(result));return 0;
 }catch{write(JSON.stringify({status:'BLOCKED_OR_FAILED',code:'H02_OPERATOR_BLOCKED',committed:false}));return 2;}
 finally{if(client)await client.end().catch(()=>{});}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))process.exitCode=await runH02Operator(process.argv.slice(2));
