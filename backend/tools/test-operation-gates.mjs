// Offline operator packet verification only. Never connects or executes SQL.
// Gate records are external attestations, not proof obtained by this program.
import {readFile,lstat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,dirname,relative,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {homedir} from 'node:os';
import {parseStrictJson,fixedKeys} from './strict-json.mjs';
export const stages=Object.freeze({
 E4:['E2','H02_RESTORE','EXCLUSIVE_WINDOW','LATER_GATES_READY'],
 E5:['E4','EXPECTED_ACL_DEPENDENCY_DELTA'],
 E6:['E2','E5','BOOTSTRAP','GRANTOR','AUTH_TRIGGER_ROLLBACK','CREDENTIAL_RECOVERY','COMPENSATION'],
 E7:['E6','FIXTURES','PROVIDER_RESTORE','STORAGE_CLEANUP','SESSION_DRAIN','RECOVERY']
});
const fail=()=>{throw Object.assign(Error('Operation gate not satisfied'),{code:'OPERATION_GATE_BLOCKED'})};
const digest=x=>createHash('sha256').update(x).digest('hex');
const hex=(s,n)=>typeof s==='string'&&new RegExp(`^[a-f0-9]{${n}}$`,'u').test(s);
const text=s=>typeof s==='string'&&s.trim().length>0&&!/[\x00-\x1f]/u.test(s);
const instant=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/u.test(s)&&new Date(s).toISOString().replace('.000','')===s;
export function checkOperationRecord(record,{stage,source,manifestBytes,artifactBytes,now=Date.now()}){
 fixedKeys(record,['version','stage','environment','project','source','manifestSha256','artifactSha256','actor','operator','approvedBy','approvalReference','startsAt','expiresAt','requirements']);
 if(record.version!==1||record.stage!==stage||!Object.hasOwn(stages,stage)||record.environment!=='isolated-test'||record.project!=='mvvrejbrsiqihxkgwmtd'||!hex(source,40)||record.source!==source||!hex(record.manifestSha256,64)||record.manifestSha256!==digest(manifestBytes)||!hex(record.artifactSha256,64)||record.artifactSha256!==digest(artifactBytes)||!['actor','operator','approvedBy','approvalReference'].every(k=>text(record[k]))||!instant(record.startsAt)||!instant(record.expiresAt)||Date.parse(record.startsAt)>now||Date.parse(record.expiresAt)<=now||Date.parse(record.expiresAt)<=Date.parse(record.startsAt))fail();
 fixedKeys(record.requirements,stages[stage]);
 for(const value of Object.values(record.requirements))if(!text(value))fail();
 const manifest=parseStrictJson(manifestBytes.toString('utf8'));
 if(manifest.status!=='LOCAL_CANDIDATE_PENDING_REVIEW'||manifest.review?.externalApprovalRequired!==true||Date.parse(manifest.review.expiresAt)<=now)fail();
 // This is a readiness report only. Full manifest validation is independently required.
 return {status:'EXTERNAL_RECORDS_MATCH_ONLY',stage,source,manifestSha256:record.manifestSha256,artifactSha256:record.artifactSha256,execution:'NOT_RUN',authority:'EXTERNALLY_ATTESTED_NOT_VERIFIED',next:'Validate strict manifest; verify actual actor authority, before-state and rollback; execute only reviewed operation.'};
}
export async function protectedBytes(path,root=join(homedir(),'.config/wms-test')){
 const absolute=resolve(path),boundary=resolve(root),rel=relative(boundary,absolute);
 if(!rel||rel.startsWith('..')||rel.startsWith('/'))fail();
 for(let item=absolute;;item=dirname(item)){
  const meta=await lstat(item);
  if(meta.isSymbolicLink()||meta.uid!==process.getuid()||(meta.mode&0o077)!==0||item===absolute&&!meta.isFile()||item!==absolute&&!meta.isDirectory())fail();
  if(item===boundary)break;
 }
 return readFile(absolute);
}
export async function runGateCli(args,write=console.log){
 try{
  if(args.length===1&&args[0]==='--plan'){write(JSON.stringify({status:'PREPARED_NOT_AUTHORIZED',stages}));return 0;}
  if(args.length!==5)fail();
  const [stage,approvalPath,manifestPath,artifactPath,source]=args;
  const [approval,manifestBytes,artifactBytes]=await Promise.all([protectedBytes(approvalPath),protectedBytes(manifestPath),protectedBytes(artifactPath)]);
  const result=checkOperationRecord(parseStrictJson(approval.toString('utf8')),{stage,source,manifestBytes,artifactBytes});
  write(JSON.stringify(result));return 0;
 }catch{write(JSON.stringify({status:'BLOCKED_APPROVAL',code:'OPERATION_GATE_BLOCKED',execution:'NOT_RUN'}));return 2;}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))process.exitCode=await runGateCli(process.argv.slice(2));
