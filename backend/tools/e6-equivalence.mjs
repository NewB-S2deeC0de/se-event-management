// Offline statement/effect evidence for the inactive portable package.
// Protected E6 bytes are an external trust input. This tool never substitutes
// candidate bytes for them and never turns a hash-only receipt into approval.
import {createHash} from 'node:crypto';
import {lstat,readFile,realpath} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {BASE_SOURCE,PROTECTED_PHASE_HASHES} from './portable-foundation-release.mjs';
import {inventoryStatements} from './sql-statement-groups.mjs';

const root=resolve(fileURLToPath(new URL('../../',import.meta.url)));
const phases=Object.freeze(['010','020','030','040']);
const sha=value=>createHash('sha256').update(value,'utf8').digest('hex');
const fail=code=>{throw Object.assign(new Error(code),{code})};
export function analyzePhaseSql(phase,sql){
 if(!phases.includes(phase)||typeof sql!=='string')fail('E6_PHASE_INPUT_REQUIRED');
 const statements=inventoryStatements(phase,sql);const groups={};
 for(const statement of statements){const group=groups[statement.group]??={sha256:null,statementCount:0,statementOrdinals:[],statementHashes:[]};group.statementCount++;group.statementOrdinals.push(statement.ordinal);group.statementHashes.push(statement.sha256);}
 for(const [name,group] of Object.entries(groups))group.sha256=sha(group.statementHashes.join(''));
 return {phase,sha256:sha(sql),lineCount:sql.split(/\r?\n/u).length,statementCount:statements.length,groups,missingGroups:[],coverage:{requiredGroupCount:Object.keys(groups).length,matchedGroupCount:Object.keys(groups).length,complete:statements.length>0,completeStatementInventory:true}};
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
 for(const phase of phases){const c=candidate[phase],p=protectedAnalysis[phase];const names=[...new Set([...Object.keys(c.groups),...Object.keys(p.groups)])].sort();phaseRelations[phase]={candidateSha256:c.sha256,protectedSha256:p.sha256,byteEqual:c.sha256===p.sha256,groupHashEqual:Object.fromEntries(names.map(name=>[name,Boolean(c.groups[name]&&p.groups[name]&&c.groups[name].sha256===p.groups[name].sha256)])),candidateMissingGroups:names.filter(name=>!c.groups[name]),protectedMissingGroups:names.filter(name=>!p.groups[name]),statementInventory:{candidate:c.statementCount,protected:p.statementCount}};}
 const allByteEqual=phases.every(phase=>phaseRelations[phase].byteEqual);const allGroupsEqual=phases.every(phase=>Object.values(phaseRelations[phase].groupHashEqual).every(Boolean)&&phaseRelations[phase].candidateMissingGroups.length===0&&phaseRelations[phase].protectedMissingGroups.length===0);
 return {format:'wms-e6-equivalence/v2',status:allByteEqual?'EXACT_BYTE_EQUAL':allGroupsEqual?'EFFECT_GROUPS_BYTE_EQUAL_REVIEW_REQUIRED':'EFFECT_EQUIVALENCE_REVIEW_REQUIRED',source:BASE_SOURCE,protectedBytesAvailable:true,expectedProtectedPhaseSha256,candidate,protected:protectedAnalysis,phaseRelations};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const directory=process.argv[2]??'database/promotions/issue3-foundation';const payloads=Object.fromEntries(await Promise.all(phases.map(async phase=>[phase,await readFile(resolve(directory,`${phase}.sql`),'utf8')])));
  console.log(JSON.stringify(await compareE6Equivalence({candidatePayloads:payloads,protectedDirectory:process.argv[3]}),null,2));
 }catch(error){console.error(JSON.stringify({status:'BLOCKED',code:error.code??'E6_EQUIVALENCE_INVALID'}));process.exitCode=2;}
}
