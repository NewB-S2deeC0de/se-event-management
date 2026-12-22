// Filesystem-only preparation. No SQL execution, no approval, no network.
import {readFile,mkdir,writeFile,lstat,rm} from 'node:fs/promises';import {resolve,dirname,relative,join} from 'node:path';import {homedir} from 'node:os';import {fileURLToPath} from 'node:url';
import {protectedBytes} from './test-operation-gates.mjs';import {parseStrictJson} from './strict-json.mjs';import {decodeEvidencePacket,loadProtectedPhaseContext} from './manifest-evidence.mjs';import {materializeVerifiedFoundation} from './materialize-foundation-candidate.mjs';import {digest} from './realtime-scope.mjs';
export async function prepareCandidate(args,write=console.log){
 let created;
 try{
  if(args.length===0){write(JSON.stringify({status:'PREPARED_NOT_AUTHORIZED',network:'NONE',execution:'NOT_RUN',required:'--prepare MANIFEST EXTERNAL_MANIFEST_SHA PACKET EXTERNAL_PACKET_RAW_SHA EXTERNAL_REGISTER_SHA NEW_PROTECTED_OUTPUT_DIR'}));return 0;}
  if(args.length!==7||args[0]!=='--prepare'||process.versions.node!=='24.24.0')throw Error();
  const [,manifestPath,manifestSha,packetPath,packetRawSha,registerSha,outputPath]=args;
  const [manifestBytes,packetBytes]=await Promise.all([protectedBytes(manifestPath),protectedBytes(packetPath)]);
  if(!/^[a-f0-9]{64}$/u.test(packetRawSha)||digest(packetBytes)!==packetRawSha)throw Error();
  const packet=decodeEvidencePacket(parseStrictJson(packetBytes.toString('utf8')));if(packet.registerSha256!==registerSha)throw Error();
  if(packet.register.provenance==='AUTHORIZED_CAPTURE'&&packet.phaseCaptures.length){
   if(!process.env.WMS_PHASE_CONTEXT_INDEX)throw Error('PROTECTED_PHASE_CONTEXT_REQUIRED');
   await loadProtectedPhaseContext(packet,process.env.WMS_PHASE_CONTEXT_INDEX);
  }
  const manifest=parseStrictJson(manifestBytes.toString('utf8'));
  const sources=Object.fromEntries(await Promise.all([['roles','foundation/010_roles_acl.sql'],['helpers','foundation/020_shared_helpers.sql'],['provisioning','foundation/030_provisioning.sql'],['routines','issue3/040_routines.sql']].map(async([k,p])=>[k,await readFile(new URL('../../database/drafts/'+p,import.meta.url),'utf8')])));
  const result=materializeVerifiedFoundation({sources,manifestText:manifestBytes.toString('utf8'),expectedManifestSha256:manifestSha,evidencePacket:packet,policy:manifest.policies.h04==='B_LOCAL_CANDIDATE'?'B':'A'});
  const boundary=join(homedir(),'.config/wms-test'),out=resolve(outputPath),rel=relative(boundary,out);if(!rel||rel.startsWith('..')||rel.startsWith('/'))throw Error();
  for(let p=dirname(out);;p=dirname(p)){const s=await lstat(p);if(!s.isDirectory()||s.isSymbolicLink()||s.uid!==process.getuid()||(s.mode&0o077))throw Error();if(p===boundary)break;}
  await mkdir(out,{mode:0o700});created=out;
  for(const [phase,sql] of Object.entries(result.sql))await writeFile(join(out,phase+'.sql'),sql,{mode:0o600,flag:'wx'});
  await writeFile(join(out,'postcleanup.sql'),result.postcleanupSql,{mode:0o600,flag:'wx'});await writeFile(join(out,'receipt.json'),JSON.stringify(result.receipt,null,2)+'\n',{mode:0o600,flag:'wx'});
  write(JSON.stringify({status:'RENDERED_PENDING_EXTERNAL_APPROVAL',path:out,receipt:result.receipt,execution:'NOT_RUN'}));return 0;
 }catch{if(created)await rm(created,{recursive:true,force:true}).catch(()=>{});write(JSON.stringify({status:'BLOCKED_EVIDENCE_OR_SCOPE',execution:'NOT_RUN'}));return 2;}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))process.exitCode=await prepareCandidate(process.argv.slice(2));
