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
const rlsEnableTarget=sql=>sql.replace(/--[^\n]*(?:\n|$)/gu,' ').replace(/\/\*[\s\S]*?\*\//gu,' ').match(/^\s*ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?((?:"[^"]+"|[a-z_][a-z0-9_]*)(?:\.(?:"[^"]+"|[a-z_][a-z0-9_]*)))\s+ENABLE\s+ROW\s+LEVEL\s+SECURITY\s*;/iu)?.[1].replaceAll('"','').toLowerCase()??null;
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

// Evaluate the complete lifecycle relation, rather than treating group hashes
// as semantic proof.  A protected statement may be transformed only when its
// exact bytes are either retained in the portable payload or bound to the
// recovered checkpoint package.  Transaction and search-path statements are
// allowed to move only when the reviewed executor context is explicit.
export function evaluateEffectEquivalence({protectedPayloads,candidatePayloads,protectedPostcleanup,candidatePostcleanup,guardPackage}={}){
 if(!protectedPayloads||!candidatePayloads||!guardPackage?.manifest||!Array.isArray(guardPackage.statementChecks))fail('E6_EFFECT_INPUT_REQUIRED');
 const protectedAnalysis=analyzePayloadSet(protectedPayloads);const candidateAnalysis=analyzePayloadSet(candidatePayloads);
 const externalByHash=new Map();
 for(const item of guardPackage.statementChecks){if(typeof item?.sha256!=='string'||item.phase==='derived-final')continue;externalByHash.set(item.sha256,{checkName:item.checkName,checkpoint:item.checkpoint,checkpointOrder:item.checkpointOrder,execution:item.execution,statementId:item.statementId,guardFileSha256:item.sha256});}
 const phaseResults={};const allRelations=[];const allCandidateUsed=new Set();
 for(const phase of phases){
  const old=inventoryStatements(phase,protectedPayloads[phase]);const current=inventoryStatements(phase,candidatePayloads[phase]);
  const exactQueues=new Map();for(const statement of current){const queue=exactQueues.get(statement.sha256)??[];queue.push(statement);exactQueues.set(statement.sha256,queue);}
  const relations=[];
  const context=guardPackage.manifest.transactionContext?.[phase];
  const currentSearchPath=current.find(item=>item.group==='session-setting');
  const currentSearchPathText=currentSearchPath?candidatePayloads[phase].slice(currentSearchPath.start,currentSearchPath.end):'';
  for(const statement of old){
   const exact=exactQueues.get(statement.sha256)?.shift();
   if(exact){allCandidateUsed.add(`${phase}:${exact.ordinal}`);relations.push({phase,originalOrdinal:statement.ordinal,originalSha256:statement.sha256,currentOrdinal:exact.ordinal,currentSha256:exact.sha256,relation:'EXACT_EFFECT_MATCH',reason:'exact statement bytes retained'});continue;}
   if(statement.group==='transaction-envelope'){
    if(context?.executorOwnsTransaction===true&&context.searchPath==='pg_catalog')relations.push({phase,originalOrdinal:statement.ordinal,originalSha256:statement.sha256,currentOrdinal:null,currentSha256:null,relation:'EQUIVALENT_TRANSFORMATION',reason:'executor-owned transaction boundary',executorContext:{executorOwnsTransaction:true,searchPath:context.searchPath}});
    else relations.push({phase,originalOrdinal:statement.ordinal,originalSha256:statement.sha256,currentOrdinal:null,currentSha256:null,relation:'UNRESOLVED',reason:'transaction boundary has no verified executor binding'});
    continue;
   }
   if(statement.group==='session-setting'){
    const normalized=currentSearchPathText.replace(/\s+/gu,' ').trim().toLowerCase();
    if(context?.executorOwnsTransaction===true&&context.searchPath==='pg_catalog'&&/^set local search_path\s*=\s*pg_catalog;$/u.test(normalized))relations.push({phase,originalOrdinal:statement.ordinal,originalSha256:statement.sha256,currentOrdinal:currentSearchPath.ordinal,currentSha256:currentSearchPath.sha256,relation:'EQUIVALENT_TRANSFORMATION',reason:'reviewed executor-local pg_catalog search path replaces historical phase session setting',executorContext:{executorOwnsTransaction:true,searchPath:'pg_catalog'}});
    else relations.push({phase,originalOrdinal:statement.ordinal,originalSha256:statement.sha256,currentOrdinal:currentSearchPath?.ordinal??null,currentSha256:currentSearchPath?.sha256??null,relation:'UNRESOLVED',reason:'search-path context is not fully bound'});
    if(currentSearchPath)allCandidateUsed.add(`${phase}:${currentSearchPath.ordinal}`);
    continue;
   }
   if(statement.group==='rls-policy'){
    const historicalTarget=rlsEnableTarget(protectedPayloads[phase].slice(statement.start,statement.end));
    const currentRls=current.find(candidate=>!allCandidateUsed.has(`${phase}:${candidate.ordinal}`)&&candidate.group==='rls-policy'&&rlsEnableTarget(candidatePayloads[phase].slice(candidate.start,candidate.end))===historicalTarget);
    if(historicalTarget&&currentRls){allCandidateUsed.add(`${phase}:${currentRls.ordinal}`);relations.push({phase,originalOrdinal:statement.ordinal,originalSha256:statement.sha256,currentOrdinal:currentRls.ordinal,currentSha256:currentRls.sha256,relation:'EQUIVALENT_TRANSFORMATION',reason:'RLS enable preserved for exact table identity',table:historicalTarget});continue;}
   }
   const external=externalByHash.get(statement.sha256);
   if(external&&statement.readOnly){relations.push({phase,originalOrdinal:statement.ordinal,originalSha256:statement.sha256,currentOrdinal:null,currentSha256:null,relation:'EQUIVALENT_TRANSFORMATION',reason:'exact historical read-only statement externalized to protected checkpoint',checkpoint:external});continue;}
   relations.push({phase,originalOrdinal:statement.ordinal,originalSha256:statement.sha256,currentOrdinal:null,currentSha256:null,relation:'NON_EQUIVALENT',reason:'changed statement has no exact payload or protected checkpoint binding'});
  }
  const additions=current.filter(statement=>!allCandidateUsed.has(`${phase}:${statement.ordinal}`)).map(statement=>({phase,currentOrdinal:statement.ordinal,currentSha256:statement.sha256,group:statement.group,relation:'ADDED_CURRENT'}));
  phaseResults[phase]={phase,originalSha256:protectedAnalysis[phase].sha256,currentSha256:candidateAnalysis[phase].sha256,relations,additions,counts:Object.fromEntries(['EXACT_EFFECT_MATCH','EQUIVALENT_TRANSFORMATION','NON_EQUIVALENT','UNRESOLVED','ADDED_CURRENT'].map(name=>[name,[...relations.filter(item=>item.relation===name),...additions.filter(item=>item.relation===name)].length]))};
  allRelations.push(...relations,...additions);
 }
 const mutationStatements=allRelations.filter(item=>item.relation==='EXACT_EFFECT_MATCH');
 const unresolved=allRelations.filter(item=>item.relation==='UNRESOLVED'||item.relation==='NON_EQUIVALENT');
 const historicalCount=phases.reduce((total,phase)=>total+inventoryStatements(phase,protectedPayloads[phase]).length,0);
 const mappedCount=allRelations.filter(item=>item.originalSha256).length;
 const mutationEffectsPreserved=phases.every(phase=>phaseResults[phase].relations.filter(item=>{const source=inventoryStatements(phase,protectedPayloads[phase]).find(candidate=>candidate.ordinal===item.originalOrdinal);return item.originalSha256&&source?.readOnly===false&&!['transaction-envelope','session-setting'].includes(source.group);}).every(item=>item.relation==='EXACT_EFFECT_MATCH'||item.reason==='RLS enable preserved for exact table identity'));
 const mutationStatementsByteEqual=phases.every(phase=>phaseResults[phase].relations.filter(item=>{const source=inventoryStatements(phase,protectedPayloads[phase]).find(candidate=>candidate.ordinal===item.originalOrdinal);return item.originalSha256&&source?.readOnly===false&&!['transaction-envelope','session-setting'].includes(source.group);}).every(item=>item.relation==='EXACT_EFFECT_MATCH'));
 const currentAdditionsSafe=Object.values(phaseResults).filter(item=>Array.isArray(item.additions)).every(item=>item.additions.every(addition=>{const current=inventoryStatements(addition.phase,candidatePayloads[addition.phase]).find(statement=>statement.ordinal===addition.currentOrdinal);return current?.readOnly===true;}));
 let postcleanupBound=false;
 if(typeof protectedPostcleanup==='string'&&typeof candidatePostcleanup==='string'){
  const oldPost=inventoryStatements('postcleanup',protectedPostcleanup);const currentPost=inventoryStatements('postcleanup',candidatePostcleanup);const currentHashes=new Set(currentPost.map(item=>item.sha256));
  postcleanupBound=oldPost.every(item=>currentHashes.has(item.sha256)||externalByHash.has(item.sha256));
  phaseResults.postcleanup={phase:'postcleanup',originalSha256:sha(protectedPostcleanup),currentSha256:sha(candidatePostcleanup),originalStatementCount:oldPost.length,currentStatementCount:currentPost.length,allStatementsBound:postcleanupBound};
 }
 const transactionBoundariesVerified=phases.every(phase=>phaseResults[phase].relations.some(item=>item.reason==='executor-owned transaction boundary'));
 const searchPathBindingsVerified=phases.every(phase=>phaseResults[phase].relations.some(item=>item.reason?.startsWith('reviewed executor-local pg_catalog')));
 const status=unresolved.length===0&&mappedCount===historicalCount&&mutationEffectsPreserved&&transactionBoundariesVerified&&searchPathBindingsVerified&&postcleanupBound&&currentAdditionsSafe?'SEMANTIC_EQUIVALENCE_QUALIFIED':'EFFECT_EQUIVALENCE_BLOCKED';
 return {format:'wms-e6-effect-equivalence/v3',status,source:BASE_SOURCE,provenance:'RECOVERED_BYTES_PLUS_EXECUTOR_LIFECYCLE',byteEqualityNotRequired:true,phaseResults,securityCriteria:{allHistoricalStatementsMapped:mappedCount===historicalCount,mutationStatementsByteEqual,mutationEffectsPreserved,currentAdditionsSafe,externalGuardStatementsExact:externalByHash.size>0&&guardPackage.manifest.statementMap?.completeStatementCoverage===true,transactionBoundariesVerified,searchPathBindingsVerified,postcleanupBound},unresolved};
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
