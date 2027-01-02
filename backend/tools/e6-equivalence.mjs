// Offline statement/effect evidence for the inactive portable package.
// Protected E6 bytes are an external trust input. This tool never substitutes
// candidate bytes for them and never turns a hash-only receipt into approval.
import {createHash} from 'node:crypto';
import {lstat,readFile,realpath} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {BASE_SOURCE,PROTECTED_PHASE_HASHES} from './portable-foundation-release.mjs';

const root=resolve(fileURLToPath(new URL('../../',import.meta.url)));
const phases=Object.freeze(['010','020','030','040']);
const sha=value=>createHash('sha256').update(value,'utf8').digest('hex');
const fail=code=>{throw Object.assign(new Error(code),{code})};
const patterns=Object.freeze({
 '010':Object.freeze([
  ['role-bootstrap',/bootstrap_roles|Bootstrap roles must be created by the lifecycle executor/iu],
  ['h04b-membership',/pg_auth_members|grantor_role\.rolname='supabase_admin'|H04-B/iu],
  ['effective-deny',/effective EXECUTE|REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM wms_app_runtime|has_function_privilege/iu],
  ['rls-access',/ROW LEVEL SECURITY|\$rls\$|Unexpected direct business exposure|wms_.*policy/iu],
 ]),
 '020':Object.freeze([
  ['helper-definitions',/CREATE FUNCTION wms\.(trim_input|lock_actor|project_workshop)/iu],
  ['helper-acl',/\$helper_acl\$|aclexplode|supabase_auth_admin/iu],
  ['helper-search-path',/SET search_path|SET LOCAL search_path|SET search_path=''/iu],
 ]),
 '030':Object.freeze([
  ['provisioning-trigger',/CREATE TRIGGER|on_auth_user_created|provision/iu],
  ['new-only-provisioning',/DROP FUNCTION IF EXISTS wms\.backfill_profiles|new-only|NEW_ONLY/iu],
  ['provisioning-acl',/REVOKE|GRANT|SECURITY DEFINER|provision_owner/iu],
 ]),
 '040':Object.freeze([
  ['issue3-routines',/CREATE FUNCTION wms\.(get_my_profile|assert_workshop_owner|create_workshop|set_workshop_banner)/iu],
  ['issue3-security',/SECURITY DEFINER|SET search_path|assert_workshop_owner/iu],
  ['issue3-acl',/GRANT|REVOKE|EXECUTE/iu],
 ]),
});

function analyzeGroup(lines,pattern){
 const matches=[];for(let i=0;i<lines.length;i++)if(pattern.test(lines[i]))matches.push(i);
 if(matches.length===0)return null;
 const selected=matches.map(i=>lines[i]).join('\n')+'\n';
 return {sha256:sha(selected),matchedLineCount:matches.length,firstLine:matches[0]+1,lastLine:matches.at(-1)+1};
}

export function analyzePhaseSql(phase,sql){
 if(!phases.includes(phase)||typeof sql!=='string')fail('E6_PHASE_INPUT_REQUIRED');
 const lines=sql.split(/\r?\n/u);const groups={};const missing=[];
 for(const [name,pattern] of patterns[phase]){const group=analyzeGroup(lines,pattern);if(!group)missing.push(name);else groups[name]=group;}
 return {phase,sha256:sha(sql),lineCount:lines.length,groups,missingGroups:missing,coverage:{requiredGroupCount:patterns[phase].length,matchedGroupCount:Object.keys(groups).length,complete:missing.length===0}};
}

export function analyzePayloadSet(payloads){
 if(!payloads||JSON.stringify(Object.keys(payloads).sort())!==JSON.stringify([...phases].sort()))fail('E6_PHASE_SET_REQUIRED');
 return Object.fromEntries(phases.map(phase=>[phase,analyzePhaseSql(phase,payloads[phase])]));
}

async function trustedExternalFile(path,code){
 const stat=await lstat(path).catch(()=>fail(code));
 if(stat.isSymbolicLink()||!stat.isFile()||(stat.mode&0o022)!==0||(process.getuid&&stat.uid!==process.getuid()))fail(code);
 const actual=await realpath(path).catch(()=>fail(code));
 if(actual===root||actual.startsWith(`${root}${sep}`))fail('E6_PROTECTED_BYTES_MUST_BE_EXTERNAL');
 return readFile(actual,'utf8');
}

export async function loadProtectedPhaseSet({directory,expectedHashes=PROTECTED_PHASE_HASHES}={}){
 if(typeof directory!=='string'||!directory.startsWith('/')||directory.includes(`${sep}.git${sep}`))fail('E6_PROTECTED_DIRECTORY_REQUIRED');
 const base=resolve(directory);const stat=await lstat(base).catch(()=>fail('E6_PROTECTED_DIRECTORY_MISSING'));
 if(stat.isSymbolicLink()||!stat.isDirectory()||(stat.mode&0o022)!==0||(process.getuid&&stat.uid!==process.getuid()))fail('E6_PROTECTED_DIRECTORY_UNTRUSTED');
 const loaded={};for(const phase of phases){const bytes=await trustedExternalFile(resolve(base,`${phase}.sql`),'E6_PROTECTED_PHASE_BYTES_MISSING');if(sha(bytes)!==expectedHashes[phase])fail(`E6_PROTECTED_PHASE_HASH_MISMATCH_${phase}`);loaded[phase]=bytes;}
 return loaded;
}

export async function compareE6Equivalence({candidatePayloads,protectedDirectory,expectedHashes=PROTECTED_PHASE_HASHES}={}){
 const candidate=analyzePayloadSet(candidatePayloads);const expectedProtectedPhaseSha256={...expectedHashes};
 let protectedPayloads;
 try{protectedPayloads=await loadProtectedPhaseSet({directory:protectedDirectory,expectedHashes});}
 catch(error){
  const status=error.code?.startsWith('E6_PROTECTED_PHASE_HASH_MISMATCH_')?'BLOCKED_PROTECTED_HASH_MISMATCH':'BLOCKED_PROTECTED_BYTES_MISSING';
  return {format:'wms-e6-equivalence/v2',status,source:BASE_SOURCE,protectedBytesAvailable:false,expectedProtectedPhaseSha256,candidate,blockingInvariant:'Exact protected E6 phase bytes are required before statement/effect equivalence can be asserted.',errorCode:error.code};
 }
 const protectedAnalysis=analyzePayloadSet(protectedPayloads);const phaseRelations={};
 for(const phase of phases){const c=candidate[phase],p=protectedAnalysis[phase];phaseRelations[phase]={candidateSha256:c.sha256,protectedSha256:p.sha256,byteEqual:c.sha256===p.sha256,groupHashEqual:Object.fromEntries(Object.keys(c.groups).map(name=>[name,c.groups[name].sha256===p.groups[name]?.sha256])),candidateMissingGroups:c.missingGroups,protectedMissingGroups:p.missingGroups};}
 const allByteEqual=phases.every(phase=>phaseRelations[phase].byteEqual);const allGroupsEqual=phases.every(phase=>Object.values(phaseRelations[phase].groupHashEqual).every(Boolean)&&phaseRelations[phase].candidateMissingGroups.length===0&&phaseRelations[phase].protectedMissingGroups.length===0);
 return {format:'wms-e6-equivalence/v2',status:allByteEqual?'EXACT_BYTE_EQUAL':allGroupsEqual?'EFFECT_GROUPS_BYTE_EQUAL_REVIEW_REQUIRED':'EFFECT_EQUIVALENCE_REVIEW_REQUIRED',source:BASE_SOURCE,protectedBytesAvailable:true,expectedProtectedPhaseSha256,candidate,protected:protectedAnalysis,phaseRelations};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const directory=process.argv[2]??'database/promotions/issue3-foundation';const payloads=Object.fromEntries(await Promise.all(phases.map(async phase=>[phase,await readFile(resolve(directory,`${phase}.sql`),'utf8')])));
  console.log(JSON.stringify(await compareE6Equivalence({candidatePayloads:payloads,protectedDirectory:process.argv[3]}),null,2));
 }catch(error){console.error(JSON.stringify({status:'BLOCKED',code:error.code??'E6_EQUIVALENCE_INVALID'}));process.exitCode=2;}
}
