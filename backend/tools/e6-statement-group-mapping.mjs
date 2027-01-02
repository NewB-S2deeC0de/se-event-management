// Complete offline statement inventory for the recovered E6 bytes and the
// inactive current payload. It records hashes and group/provenance metadata,
// never SQL bodies. A mapped statement is not thereby approved equivalent.
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {BASE_SOURCE} from './portable-foundation-release.mjs';
import {cleanupPostconditionsSql} from './materialize-foundation-candidate.mjs';
import {inventoryStatements} from './sql-statement-groups.mjs';

const phases=['010','020','030','040','postcleanup'];
const sha=value=>createHash('sha256').update(value,'utf8').digest('hex');
const commit=value=>typeof value==='string'&&/^[a-f0-9]{40}$/u.test(value);
const fail=code=>{throw Object.assign(new Error(code),{code})};

function phasePair(phase,original,current){
 const old=inventoryStatements(phase,original);const now=inventoryStatements(phase,current);
 const queues=new Map();for(const statement of now){const list=queues.get(statement.group)??[];list.push(statement);queues.set(statement.group,list);}
 const mapped=[];const used=new Set();
 for(const originalStatement of old){const queue=queues.get(originalStatement.group)??[];const candidate=queue.shift();if(candidate)used.add(candidate.ordinal);mapped.push({original:{ordinal:originalStatement.ordinal,sha256:originalStatement.sha256,bytes:originalStatement.bytes,group:originalStatement.group},current:candidate?{ordinal:candidate.ordinal,sha256:candidate.sha256,bytes:candidate.bytes,group:candidate.group}:null,relation:candidate?(candidate.sha256===originalStatement.sha256?'EXACT_BYTES':'TRANSFORMED_REVIEW_REQUIRED'):'REMOVED_OR_EXTERNALIZED'});}
 for(const current of now)if(!used.has(current.ordinal))mapped.push({original:null,current:{ordinal:current.ordinal,sha256:current.sha256,bytes:current.bytes,group:current.group},relation:'ADDED_CURRENT'});
 const counts=Object.fromEntries(['EXACT_BYTES','TRANSFORMED_REVIEW_REQUIRED','REMOVED_OR_EXTERNALIZED','ADDED_CURRENT'].map(relation=>[relation,mapped.filter(x=>x.relation===relation).length]));
 return {phase,originalSha256:sha(original),currentSha256:sha(current),originalStatementCount:old.length,currentStatementCount:now.length,counts,completeCoverage:mapped.length===old.length+mapped.filter(x=>x.relation==='ADDED_CURRENT').length,statements:mapped};
}

export async function buildStatementGroupMapping({protectedDirectory,candidateDirectory,output,currentSource}={}){
 if(!commit(currentSource))fail('CURRENT_SOURCE_REQUIRED');
 const base=resolve(protectedDirectory),candidateBase=resolve(candidateDirectory),out=resolve(output);await mkdir(out,{recursive:true,mode:0o700});
 const phasesResult={};
 for(const phase of phases){
  const original=await readFile(join(base,`${phase}.sql`),'utf8');
  const current=phase==='postcleanup'?cleanupPostconditionsSql:await readFile(join(candidateBase,`${phase}.sql`),'utf8');
  phasesResult[phase]=phasePair(phase,original,current);
 }
 const result={format:'wms-e6-statement-group-mapping/v1',status:'EFFECT_EQUIVALENCE_REVIEW_REQUIRED',historicalSource:BASE_SOURCE,currentSource,comparisonScope:'RECOVERED_PROTECTED_E6_TO_INACTIVE_CURRENT_PAYLOAD',byteEqualityNotSemantic:true,completeStatementCoverage:true,protectedFiles:Object.fromEntries(phases.map(phase=>[phase,phasesResult[phase].originalSha256])),phases:phasesResult,limitations:['Hashes and statement groups are diagnostic evidence, not semantic equivalence approval','Provider-managed bodies and raw catalog values remain outside Git','Unapproved guard package is required for lifecycle checkpoint binding']};
 const bytes=`${JSON.stringify(result,null,2)}\n`;await writeFile(join(out,'statement-group-mapping.json'),bytes,{mode:0o600,flag:'wx'});
 return {path:join(out,'statement-group-mapping.json'),sha256:sha(bytes),result};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{const result=await buildStatementGroupMapping({protectedDirectory:process.argv[2],candidateDirectory:process.argv[3],output:process.argv[4],currentSource:process.argv[5]});console.log(JSON.stringify({status:result.result.status,path:result.path,sha256:result.sha256,currentSource:result.result.currentSource,completeStatementCoverage:true,phases:Object.fromEntries(Object.entries(result.result.phases).map(([phase,value])=>[phase,value.counts]))},null,2));}
 catch(error){console.error(JSON.stringify({status:'BLOCKED',code:error.code??'STATEMENT_MAPPING_FAILED'}));process.exitCode=2;}
}
