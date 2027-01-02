// Build an offline, unapproved guard package from the recovered protected E6
// bytes. The package contains only externally protected read-only guard text;
// it is never copied into Git and this tool never connects to PostgreSQL.
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {BASE_SOURCE,GUARD_CHECK_NAMES,makeGuardBinding,renderPortablePayloads} from './portable-foundation-release.mjs';
import {loadProtectedGuardPackage} from './protected-release-adapter.mjs';
import {doContainsDynamicMutation,inventoryStatements,splitSqlStatements} from './sql-statement-groups.mjs';

const phases=['010','020','030','040'];
const allPhases=[...phases,'postcleanup'];
const repoRoot=resolve(fileURLToPath(new URL('../../',import.meta.url)));
const sha=value=>createHash('sha256').update(value,'utf8').digest('hex');
const commit=value=>typeof value==='string'&&/^[a-f0-9]{40}$/u.test(value);
const FINAL_DERIVED_GUARD_SQL=`DO $final_checkpoint$ BEGIN
 IF pg_catalog.current_database() IS NULL THEN RAISE EXCEPTION 'final observer database missing'; END IF;
END $final_checkpoint$;\n`;
const CHECKPOINT_DEFINITIONS=Object.freeze({
 bootstrap:{checkpoint:'pre-010-bootstrap',state:'PRE_010_BOOTSTRAP'},
 '010':{checkpoint:'post-010-effective-deny',state:'POST_010_BASE_ACL'},
 '020':{checkpoint:'post-020-helper-acl',state:'POST_020_HELPER_ACL'},
 '030':{checkpoint:'post-030-retirement-acl',state:'POST_030_PROVISIONING'},
 '040':{checkpoint:'post-040-rpc-acl',state:'POST_040_RPC'},
 'post-010':{checkpoint:'post-010-rls-access-realtime',state:'POST_010_RLS_ACCESS_REALTIME'},
 'post-020':{checkpoint:'post-020-realtime',state:'POST_020_REALTIME'},
 'post-030':{checkpoint:'post-030-realtime',state:'POST_030_REALTIME'},
 'post-040':{checkpoint:'post-040-realtime',state:'POST_040_REALTIME'},
 postcleanup:{checkpoint:'postcleanup-recovery',state:'POSTCLEANUP_RECOVERY'},
 final:{checkpoint:'independent-final-observation',state:'FINAL_OBSERVATION'},
});

function fail(code){throw Object.assign(new Error(code),{code});}
function guardSql(name,sql){
 if(!sql.trim())fail(`EMPTY_GUARD_${name}`);
 for(const statementItem of splitSqlStatements(sql)){
  const statement=statementItem.text;
  const clean=statement.replace(/--[^\n]*(?:\n|$)/gu,' ').replace(/\/\*[\s\S]*?\*\//gu,' ').trim();
  if(!clean)continue;
  if(/^(?:BEGIN|COMMIT|ROLLBACK|START\s+TRANSACTION)\s*;/iu.test(clean))fail(`GUARD_TRANSACTION_${name}`);
  if(/^DO\b/iu.test(clean)){if(doContainsDynamicMutation(clean))fail(`GUARD_DYNAMIC_MUTATION_${name}`);continue;}
  if(/^(?:CREATE|ALTER|DROP|GRANT|REVOKE|INSERT|UPDATE|DELETE|TRUNCATE|VACUUM|COPY)\b/iu.test(clean))fail(`GUARD_MUTATION_${name}`);
 }
 return sql;
}
async function put(path,text){await writeFile(path,text,{encoding:'utf8',mode:0o600,flag:'wx'});}
async function readPhase(base,phase){
 const path=join(base,`${phase}.sql`);const text=await readFile(path,'utf8');
 return {text,inventory:inventoryStatements(phase,text),sha256:sha(text)};
}

export function validateCheckpointMap(checkpointMap,sourceFiles,payloads={}){
 if(!checkpointMap||checkpointMap.format!=='wms-e6-checkpoint-map/v1'||checkpointMap.provenance!=='SOURCE_DERIVED_RECONSTRUCTION'||checkpointMap.completeStatementCoverage!==true||!Array.isArray(checkpointMap.entries)||checkpointMap.entries.length===0)fail('CHECKPOINT_MAPPING_REQUIRED');
 const expected=[];
 for(const [phase,file] of Object.entries(sourceFiles))for(const statement of file.inventory)if(statement.readOnly)expected.push({phase,ordinal:statement.ordinal,sha256:statement.sha256});
 const entries=checkpointMap.entries.map(entry=>{
  if(!entry||typeof entry.checkName!=='string'||!GUARD_CHECK_NAMES.includes(entry.checkName)||typeof entry.checkpoint!=='string'||typeof entry.state!=='string'||!Number.isInteger(entry.checkpointOrder)||entry.checkpointOrder<1)fail('CHECKPOINT_MAPPING_INVALID');
  const definition=CHECKPOINT_DEFINITIONS[entry.checkName];
  if(entry.checkpoint!==definition.checkpoint||entry.state!==definition.state)fail('CHECKPOINT_STATE_INVALID');
  if(entry.derived===true){
   if(entry.checkName!=='final'||entry.phase!=='derived-final'||entry.ordinal!==0||typeof entry.sql!=='string'||sha(entry.sql)!==entry.sha256||entry.start!==0||entry.end!==entry.sql.length||entry.execution!=='final-observation')fail('CHECKPOINT_DERIVED_BINDING');
   return {...entry,sourceStatementSha256:entry.sha256};
  }
  if(!allPhases.includes(entry.phase)||!Number.isInteger(entry.ordinal)||entry.ordinal<1||!/^[a-f0-9]{64}$/u.test(entry.sha256)||!Number.isInteger(entry.start)||!Number.isInteger(entry.end)||entry.start<0||entry.end<=entry.start)fail('CHECKPOINT_MAPPING_INVALID');
  const source=sourceFiles[entry.phase]?.inventory.find(statement=>statement.ordinal===entry.ordinal);if(!source||source.sha256!==entry.sha256||!source.readOnly||source.start!==entry.start||source.end!==entry.end)fail('CHECKPOINT_STATEMENT_BINDING');
  if(!['pre-010','before-phase','after-payload','after-postcleanup'].includes(entry.execution))fail('CHECKPOINT_EXECUTION_BINDING');
  if(entry.checkName==='bootstrap'&&entry.execution!=='pre-010')fail('CHECKPOINT_EXECUTION_BINDING');
  if(entry.execution==='pre-010'&&(entry.checkName!=='bootstrap'||entry.phase!=='010'||entry.currentPhase!==undefined||entry.currentAfterOrdinal!==undefined))fail('CHECKPOINT_EXECUTION_BINDING');
  if(entry.execution==='after-payload'&&(!Number.isInteger(entry.currentAfterOrdinal)||entry.currentAfterOrdinal<1))fail('CHECKPOINT_EXECUTION_BINDING');
  if(entry.execution==='before-phase'&&entry.currentAfterOrdinal!==undefined)fail('CHECKPOINT_EXECUTION_BINDING');
  if(entry.execution==='after-postcleanup'&&entry.phase!=='postcleanup')fail('CHECKPOINT_EXECUTION_BINDING');
  if(entry.execution==='after-payload'){
   const current=payloads[entry.currentPhase??entry.phase];
   if(typeof current!=='string'||entry.currentPayloadSha256!==sha(current)||!Number.isInteger(entry.currentPayloadStatementCount)||entry.currentAfterOrdinal>inventoryStatements(entry.currentPhase??entry.phase,current).length)fail('CHECKPOINT_PAYLOAD_BINDING');
  }
  return {...entry,sourceStatementSha256:source.sha256};
 });
 const historicalEntries=entries.filter(entry=>entry.derived!==true);
 const keys=historicalEntries.map(entry=>`${entry.phase}:${entry.ordinal}`);if(new Set(keys).size!==keys.length)fail('CHECKPOINT_STATEMENT_DUPLICATE');
 const expectedKeys=expected.map(entry=>`${entry.phase}:${entry.ordinal}`).sort();const actualKeys=[...keys].sort();if(JSON.stringify(actualKeys)!==JSON.stringify(expectedKeys))fail('CHECKPOINT_STATEMENT_COVERAGE');
 const order=[...entries].sort((a,b)=>a.checkpointOrder-b.checkpointOrder||a.phase.localeCompare(b.phase)||a.ordinal-b.ordinal);if(order.some((entry,index)=>entry.checkpointOrder!==index+1))fail('CHECKPOINT_ORDER_INVALID');
 const phaseRank={...Object.fromEntries(allPhases.map((phase,index)=>[phase,index])), 'derived-final':allPhases.length};let lastRank=-1;let lastOrdinal=-1;
 for(const entry of order){const rank=phaseRank[entry.phase];if(rank===undefined||rank<lastRank||(rank===lastRank&&entry.ordinal<lastOrdinal))fail('CHECKPOINT_ORDER_SEMANTICS');lastRank=rank;lastOrdinal=entry.ordinal;}
 const byCheck=Object.fromEntries(GUARD_CHECK_NAMES.map(name=>[name,entries.filter(entry=>entry.checkName===name).sort((a,b)=>a.checkpointOrder-b.checkpointOrder)]));
 if(Object.values(byCheck).some(list=>list.length===0))fail('CHECKPOINT_CHECK_COVERAGE');
 return {entries,byCheck};
}

export function deriveCheckpointMap({sourceFiles,payloads}={}){
 if(!sourceFiles||!payloads)fail('CHECKPOINT_DERIVATION_INPUT_REQUIRED');
 const payloadInfo=Object.fromEntries(phases.map(phase=>{const text=payloads[phase];if(typeof text!=='string')fail(`CHECKPOINT_PAYLOAD_${phase}`);return [phase,{sha256:sha(text),count:inventoryStatements(phase,text).length}];}));
 const entries=[];let checkpointOrder=0;
 const add=(phase,ordinal,checkName,execution,currentAfterOrdinal)=>{
  const source=sourceFiles[phase]?.inventory.find(item=>item.ordinal===ordinal);if(!source)fail(`CHECKPOINT_SOURCE_ORDINAL_${phase}_${ordinal}`);
  const definition=CHECKPOINT_DEFINITIONS[checkName];const currentPhase=execution==='after-payload'?phase:undefined;
  entries.push({phase,ordinal,sha256:source.sha256,start:source.start,end:source.end,checkName,checkpoint:definition.checkpoint,state:definition.state,checkpointOrder:++checkpointOrder,execution,...(currentPhase?{currentPhase,currentPayloadSha256:payloadInfo[currentPhase].sha256,currentPayloadStatementCount:payloadInfo[currentPhase].count}:{}),...(currentAfterOrdinal===undefined?{}:{currentAfterOrdinal})});
 };
 const addFinal=()=>{const d=CHECKPOINT_DEFINITIONS.final;entries.push({phase:'derived-final',ordinal:0,sha256:sha(FINAL_DERIVED_GUARD_SQL),start:0,end:FINAL_DERIVED_GUARD_SQL.length,checkName:'final',checkpoint:d.checkpoint,state:d.state,checkpointOrder:++checkpointOrder,execution:'final-observation',derived:true,sql:FINAL_DERIVED_GUARD_SQL});};
 for(const ordinal of [2,3,4,5,6,7,8,9,10,11,12,13,14])add('010',ordinal,'bootstrap','pre-010');
 add('010',21,'010','after-payload',20);
 add('010',43,'post-010','after-payload',33);
 add('010',48,'post-010','after-payload',36);
 add('010',49,'post-010','after-payload',37);
 add('010',50,'post-010','after-payload',38);
 add('020',2,'020','before-phase');
 add('020',22,'020','after-payload',22);
 add('020',23,'post-020','after-payload',22);
 add('030',2,'030','before-phase');
 add('030',12,'030','after-payload',12);
 add('030',13,'030','after-payload',12);
 add('030',14,'post-030','after-payload',12);
 add('040',2,'040','before-phase');
 add('040',13,'040','after-payload',12);
 add('040',14,'post-040','after-payload',12);
 for(const item of sourceFiles.postcleanup.inventory.filter(item=>item.readOnly))add('postcleanup',item.ordinal,'postcleanup','after-postcleanup');
 addFinal();
 return {format:'wms-e6-checkpoint-map/v1',version:1,provenance:'SOURCE_DERIVED_RECONSTRUCTION',completeStatementCoverage:true,derivation:{method:'exact-protected-bytes-plus-original-materializer-and-executor-lifecycle',historicalRuntimeObservation:false,sourceStatementSpans:true},entries};
}

export async function buildProtectedE6GuardPackage({protectedDirectory,output,promotionSource,checkpointMap,payloads,projectRef='mvvrejbrsiqihxkgwmtd',databaseHost='aws-1-ap-northeast-2.pooler.supabase.com'}={}){
 if(!commit(promotionSource))fail('PROMOTION_SOURCE_REQUIRED');
 const base=resolve(protectedDirectory);const out=resolve(output);const loaded={};
 for(const phase of phases)loaded[phase]=await readPhase(base,phase);
 const postcleanupText=await readFile(join(base,'postcleanup.sql'),'utf8');
 const postcleanup={text:postcleanupText,inventory:inventoryStatements('postcleanup',postcleanupText),sha256:sha(postcleanupText)};
 const sourceFiles={...loaded,postcleanup};
 if(!payloads){const currentSources={
  '010':await readFile(join(repoRoot,'database/drafts/foundation/010_roles_acl.sql'),'utf8'),
  '020':await readFile(join(repoRoot,'database/drafts/foundation/020_shared_helpers.sql'),'utf8'),
  '030':await readFile(join(repoRoot,'database/drafts/foundation/030_provisioning.sql'),'utf8'),
  '040':await readFile(join(repoRoot,'database/drafts/issue3/040_routines.sql'),'utf8'),
 };payloads=renderPortablePayloads(currentSources).payloads;}
 const mapping=validateCheckpointMap(checkpointMap,sourceFiles,payloads);
 const target={projectRef,transport:'session-pooler',tlsPolicy:'verify-full',database:'postgres',databaseHost,databasePort:'5432'};
 await mkdir(out,{recursive:true,mode:0o700});
 const statementDir=join(out,'statements');await mkdir(statementDir,{recursive:true,mode:0o700});
 const checks={};const checkpoints={};const statementCoverage={};const statementChecks=[];
 for(const name of GUARD_CHECK_NAMES){
  const selected=mapping.byCheck[name];const phase=selected[0].phase;
  const sourceFile=sourceFiles[phase];
  const sourceOrdinals=selected.map(statement=>statement.ordinal);
  const sourceStatementHashes=selected.map(statement=>statement.sha256);
  const checkpoint=selected[0].checkpoint;const state=selected[0].state;
  if(selected.some(statement=>statement.checkpoint!==checkpoint||statement.state!==state))fail('CHECKPOINT_GROUP_MISMATCH');
  if(selected.some((statement,index)=>statement.checkpointOrder!==selected[0].checkpointOrder+index))fail('CHECKPOINT_GROUP_ORDER');
  const sql=selected.map(statement=>statement.derived?statement.sql:sourceFiles[statement.phase].text.slice(statement.start,statement.end)).join('');
  guardSql(name,sql);
  const fileName=`${name}.sql`;await put(join(out,fileName),sql);
  for(const statement of selected){
   const statementText=statement.derived?statement.sql:sourceFiles[statement.phase].text.slice(statement.start,statement.end);guardSql(`${name}-${statement.checkpointOrder}`,statementText);
   const statementFileName=`${statement.checkpointOrder}-${name}.sql`;await put(join(statementDir,statementFileName),statementText);
   statementChecks.push({statementId:`${statement.phase}:${statement.ordinal}`,phase:statement.phase,ordinal:statement.ordinal,checkName:name,checkpoint:statement.checkpoint,state:statement.state,checkpointOrder:statement.checkpointOrder,execution:statement.execution,currentPhase:statement.currentPhase,currentAfterOrdinal:statement.currentAfterOrdinal,derived:statement.derived===true,start:statement.start,end:statement.end,path:`statements/${statementFileName}`,sha256:sha(statementText)});
  }
  const digest=sha(sql);const hashes=selected.map(statement=>statement.sha256);
  checks[name]={checkName:name,sourcePhase:phase,checkpoint, state, path:fileName,sha256:digest,statementCount:selected.length,statementHashes:hashes,sourceOrdinals,sourceStatementHashes,checkpointOrder:selected.map(statement=>statement.checkpointOrder),sourceSpans:selected.map(statement=>({phase:statement.phase,ordinal:statement.ordinal,start:statement.start,end:statement.end,sha256:statement.sha256})),executionModes:selected.map(statement=>statement.execution)};
  checkpoints[name]={checkName:name,sourcePhase:phase,checkpoint,state,hash:digest,statementHashes:hashes,sourceOrdinals,checkpointOrder:selected.map(statement=>statement.checkpointOrder)};
  statementCoverage[name]={sourcePhase:phase,sourceFileSha256:sourceFile?.sha256??null,statementHashes:hashes,sourceOrdinals,checkpoint,state,guardFileSha256:digest,statementSpans:selected.map(statement=>({ordinal:statement.ordinal,start:statement.start,end:statement.end,sha256:statement.sha256,execution:statement.execution,currentAfterOrdinal:statement.currentAfterOrdinal}))};
 }
 const checkHashes=Object.fromEntries(GUARD_CHECK_NAMES.map(name=>[name,checks[name].sha256]));
 const guardBinding=makeGuardBinding({preflightSha256:checkHashes.bootstrap,postcleanupSha256:checkHashes.postcleanup,policySha256:checkHashes['010'],realtimeSha256:checkHashes['020'],checkHashes,source:BASE_SOURCE,promotionSource,target});
 const manifest={
  format:'wms-protected-guard-package/v1',status:'PROTECTED_EXTERNAL',approvalStatus:'UNAPPROVED',releaseAuthorized:false,
  historicalSource:BASE_SOURCE,source:BASE_SOURCE,promotionSource,target,guardBinding,checks,checkpoints,
  recoveredE6:{files:{...Object.fromEntries(phases.map(phase=>[phase,loaded[phase].sha256])),postcleanup:postcleanup.sha256},sourceDirectory:'protected-external'},
  statementMap:{...checkpointMap,entries:mapping.entries.map(entry=>({phase:entry.phase,ordinal:entry.ordinal,sha256:entry.sha256,start:entry.start,end:entry.end,checkName:entry.checkName,checkpoint:entry.checkpoint,state:entry.state,checkpointOrder:entry.checkpointOrder,execution:entry.execution,currentPhase:entry.currentPhase,currentAfterOrdinal:entry.currentAfterOrdinal,currentPayloadSha256:entry.currentPayloadSha256,currentPayloadStatementCount:entry.currentPayloadStatementCount,derived:entry.derived===true,path:statementChecks.find(item=>item.statementId===`${entry.phase}:${entry.ordinal}`)?.path,guardFileSha256:statementChecks.find(item=>item.statementId===`${entry.phase}:${entry.ordinal}`)?.sha256}))},
  statementChecks,
  transactionContext:Object.fromEntries(Object.entries(sourceFiles).map(([phase,file])=>{const first=file.inventory[0],search=file.inventory.find(statement=>statement.group==='session-setting'),last=file.inventory.at(-1);return [phase,{beginOrdinal:first?.ordinal,beginSha256:first?.sha256,searchPathOrdinal:search?.ordinal,searchPathSha256:search?.sha256,commitOrdinal:last?.ordinal,commitSha256:last?.sha256,executorOwnsTransaction:true,searchPath:'pg_catalog'}];})),
  statementCoverage,containsProviderDefinitions:'EXTERNAL_EXPECTED_EVIDENCE_ONLY',containsRawCatalogSnapshots:true,
  trustClaims:['OFFLINE_RECOVERED_BYTES_ONLY','NO_FRESH_TARGET_OBSERVATION','NO_HISTORICAL_AUTHORIZATION','NO_RELEASE_APPROVAL'],
 };
 const manifestBytes=`${JSON.stringify(manifest,null,2)}\n`;await put(join(out,'guard-package.json'),manifestBytes);
 const trust={format:'wms-protected-guard-trust/v1',status:'UNAPPROVED',approvalStatus:'UNAPPROVED',releaseAuthorized:false,source:BASE_SOURCE,promotionSource,target,manifestSha256:sha(manifestBytes),requiredChecks:[...GUARD_CHECK_NAMES],historicalBytesOnly:true};
 await put(join(out,'trust-anchor.json'),`${JSON.stringify(trust,null,2)}\n`);
 const loadedPackage=await loadProtectedGuardPackage({directory:out,source:BASE_SOURCE,promotionSource,target});
 return {directory:out,manifestSha256:sha(manifestBytes),trustSha256:sha(`${JSON.stringify(trust,null,2)}\n`),guardPackage:loadedPackage,manifest,sourceFiles:Object.fromEntries(Object.entries(sourceFiles).map(([key,value])=>[key,{sha256:value.sha256,statementCount:value.inventory.length,readOnlyCount:value.inventory.filter(item=>item.readOnly).length}]))};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const protectedDirectory=process.argv[2];const output=process.argv[3];const promotionSource=process.argv[4];const checkpointMapPath=process.argv[5];
  if(!checkpointMapPath)fail('CHECKPOINT_MAPPING_REQUIRED');
  if(checkpointMapPath==='--derive-map'){
   const mapOutput=process.argv[6];if(!mapOutput)fail('CHECKPOINT_MAP_OUTPUT_REQUIRED');
   const loaded={};for(const phase of phases)loaded[phase]=await readPhase(resolve(protectedDirectory),phase);const postcleanupText=await readFile(join(resolve(protectedDirectory),'postcleanup.sql'),'utf8');loaded.postcleanup={text:postcleanupText,inventory:inventoryStatements('postcleanup',postcleanupText),sha256:sha(postcleanupText)};
   const currentSources={'010':await readFile(join(repoRoot,'database/drafts/foundation/010_roles_acl.sql'),'utf8'),'020':await readFile(join(repoRoot,'database/drafts/foundation/020_shared_helpers.sql'),'utf8'),'030':await readFile(join(repoRoot,'database/drafts/foundation/030_provisioning.sql'),'utf8'),'040':await readFile(join(repoRoot,'database/drafts/issue3/040_routines.sql'),'utf8')};
   const map=deriveCheckpointMap({sourceFiles:loaded,payloads:renderPortablePayloads(currentSources).payloads});await writeFile(resolve(mapOutput),`${JSON.stringify(map,null,2)}\n`,{encoding:'utf8',mode:0o600,flag:'wx'});console.log(JSON.stringify({status:'SOURCE_DERIVED_CHECKPOINT_MAP_READY',path:resolve(mapOutput),sha256:sha(`${JSON.stringify(map,null,2)}\n`),entries:map.entries.length},null,2));process.exit(0);
  }
  const checkpointMap=JSON.parse(await readFile(resolve(checkpointMapPath),'utf8'));
  const result=await buildProtectedE6GuardPackage({protectedDirectory,output,promotionSource,checkpointMap});
  console.log(JSON.stringify({status:'UNAPPROVED_EXTERNAL_GUARD_PACKAGE_READY',directory:result.directory,manifestSha256:result.manifestSha256,trustSha256:result.trustSha256,loaderCompatible:true,approvalStatus:result.manifest.approvalStatus,source:result.manifest.source,promotionSource:result.manifest.promotionSource,checks:Object.fromEntries(Object.entries(result.manifest.checks).map(([key,value])=>[key,{sha256:value.sha256,sourcePhase:value.sourcePhase,checkpoint:value.checkpoint,statementCount:value.statementCount}]))},null,2));
 }catch(error){console.error(JSON.stringify({status:'BLOCKED',code:error.code??'GUARD_PACKAGE_BUILD_FAILED'}));process.exitCode=2;}
}
