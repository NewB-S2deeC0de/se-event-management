import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildProtectedE6GuardPackage,deriveCheckpointMap,validateCheckpointMap} from '../tools/protected-e6-guard-package.mjs';
import {inventoryStatements} from '../tools/sql-statement-groups.mjs';

const readOnlyOrdinals={
  '010':new Set([2,3,4,5,6,7,8,9,10,11,12,13,14,21,43,48,49,50]),
  '020':new Set([2,22,23]),
  '030':new Set([2,12,13,14]),
  '040':new Set([2,13,14]),
  postcleanup:new Set([1,2,3,4,5,6,8,9,10,11,12]),
};

function fixtureSql(phase,count){
 const statements=Array.from({length:count},(_,index)=>readOnlyOrdinals[phase].has(index+1)?`DO $g$ BEGIN PERFORM ${index+1}; END $g$;\n`:`CREATE TABLE fixture_${phase}_${index+1}(id integer);\n`);
 if(phase!=='postcleanup'){statements[0]='BEGIN;\n';statements[count-1]='COMMIT;\n';}
 return statements.join('');
}

test('successful source-derived guard package binds spans and statement files',async()=>{
 const protectedDirectory=await mkdtemp(join(tmpdir(),'wms-protected-e6-success-'));
 const output=await mkdtemp(join(tmpdir(),'wms-protected-e6-package-success-'));
 try{
  const sourceFiles={};
  for(const [phase,count] of Object.entries({'010':51,'020':24,'030':15,'040':15,postcleanup:12})){const text=fixtureSql(phase,count);sourceFiles[phase]={text,inventory:inventoryStatements(phase,text),sha256:''};}
  const payloads=Object.fromEntries(Object.entries({'010':38,'020':22,'030':12,'040':12}).map(([phase,count])=>[phase,Array.from({length:count},()=>`SELECT 1;\n`).join('')]));
  const map=deriveCheckpointMap({sourceFiles,payloads});
  assert.equal(map.provenance,'SOURCE_DERIVED_RECONSTRUCTION');
  assert.equal(map.entries.length,40);
  assert.doesNotThrow(()=>validateCheckpointMap(map,sourceFiles,payloads));
  for(const [phase,data] of Object.entries(sourceFiles))await writeFile(join(protectedDirectory,`${phase}.sql`),data.text,{mode:0o600});
  const result=await buildProtectedE6GuardPackage({protectedDirectory,output,promotionSource:'a'.repeat(40),checkpointMap:map,payloads});
  assert.equal(result.guardPackage.loadedFromDisk,true);
  assert.equal(result.manifest.statementChecks.length,40);
  assert.ok(result.manifest.checks.bootstrap.sourceSpans.every(span=>Number.isInteger(span.start)&&Number.isInteger(span.end)));
  assert.equal(result.manifest.approvalStatus,'UNAPPROVED');
 }finally{
  await rm(protectedDirectory,{recursive:true,force:true});
  await rm(output,{recursive:true,force:true});
 }
});

test('source-derived map rejects a semantically reordered checkpoint',async()=>{
 const sourceFiles={};
 for(const [phase,count] of Object.entries({'010':51,'020':24,'030':15,'040':15,postcleanup:12})){const text=fixtureSql(phase,count);sourceFiles[phase]={text,inventory:inventoryStatements(phase,text),sha256:''};}
 const payloads=Object.fromEntries(Object.entries({'010':38,'020':22,'030':12,'040':12}).map(([phase,count])=>[phase,Array.from({length:count},()=>`SELECT 1;\n`).join('')]));
 const map=deriveCheckpointMap({sourceFiles,payloads});
 const swapped={...map,entries:map.entries.map((entry,index)=>index===0?{...entry,checkpointOrder:2}:index===1?{...entry,checkpointOrder:1}:entry)};
 assert.throws(()=>validateCheckpointMap(swapped,sourceFiles,payloads),error=>['CHECKPOINT_ORDER_INVALID','CHECKPOINT_ORDER_SEMANTICS'].includes(error.code));
});

test('source-derived bootstrap guards bind to the post-bootstrap pre-010 anchor',()=>{
 const sourceFiles={};
 for(const [phase,count] of Object.entries({'010':51,'020':24,'030':15,'040':15,postcleanup:12})){const text=fixtureSql(phase,count);sourceFiles[phase]={text,inventory:inventoryStatements(phase,text),sha256:''};}
 const payloads=Object.fromEntries(Object.entries({'010':38,'020':22,'030':12,'040':12}).map(([phase,count])=>[phase,Array.from({length:count},()=>`SELECT 1;\n`).join('')]));
 const map=deriveCheckpointMap({sourceFiles,payloads});
 const bootstrap=map.entries.filter(entry=>entry.checkName==='bootstrap');
 assert.equal(bootstrap.length,13);
 assert.ok(bootstrap.every(entry=>entry.execution==='pre-010'&&entry.phase==='010'));
 assert.equal(map.entries.some(entry=>entry.checkName==='bootstrap'&&entry.execution==='before-phase'),false);
 const invalid={...map,entries:map.entries.map((entry,index)=>index===0?{...entry,execution:'before-phase'}:entry)};
 assert.throws(()=>validateCheckpointMap(invalid,sourceFiles,payloads),error=>error.code==='CHECKPOINT_EXECUTION_BINDING');
});
