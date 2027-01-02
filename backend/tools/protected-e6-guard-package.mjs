// Build an offline, unapproved guard package from the recovered protected E6
// bytes. The package contains only externally protected read-only guard text;
// it is never copied into Git and this tool never connects to PostgreSQL.
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {BASE_SOURCE,GUARD_CHECK_NAMES,makeGuardBinding} from './portable-foundation-release.mjs';
import {loadProtectedGuardPackage} from './protected-release-adapter.mjs';
import {inventoryStatements,splitSqlStatements} from './sql-statement-groups.mjs';

const phases=['010','020','030','040'];
const allPhases=[...phases,'postcleanup'];
const sha=value=>createHash('sha256').update(value,'utf8').digest('hex');
const commit=value=>typeof value==='string'&&/^[a-f0-9]{40}$/u.test(value);

function fail(code){throw Object.assign(new Error(code),{code});}
function guardSql(name,sql){
 if(!sql.trim())fail(`EMPTY_GUARD_${name}`);
 for(const statementItem of splitSqlStatements(sql)){
  const statement=statementItem.text;
  const clean=statement.replace(/--[^\n]*(?:\n|$)/gu,' ').replace(/\/\*[\s\S]*?\*\//gu,' ').trim();
  if(!clean)continue;
  if(/^(?:BEGIN|COMMIT|ROLLBACK|START\s+TRANSACTION)\s*;/iu.test(clean))fail(`GUARD_TRANSACTION_${name}`);
  if(/^DO\b/iu.test(clean)){if(/\bEXECUTE\s+(?:format\s*\(\s*)?['"]\s*(?:CREATE|ALTER|DROP|GRANT|REVOKE|INSERT|UPDATE|DELETE|TRUNCATE)\b/iu.test(clean))fail(`GUARD_DYNAMIC_MUTATION_${name}`);continue;}
  if(/^(?:CREATE|ALTER|DROP|GRANT|REVOKE|INSERT|UPDATE|DELETE|TRUNCATE|VACUUM|COPY)\b/iu.test(clean))fail(`GUARD_MUTATION_${name}`);
 }
 return sql;
}
async function put(path,text){await writeFile(path,text,{encoding:'utf8',mode:0o600,flag:'wx'});}
async function readPhase(base,phase){
 const path=join(base,`${phase}.sql`);const text=await readFile(path,'utf8');
 return {text,inventory:inventoryStatements(phase,text),sha256:sha(text)};
}

export function validateCheckpointMap(checkpointMap,sourceFiles){
 if(!checkpointMap||checkpointMap.format!=='wms-e6-checkpoint-map/v1'||checkpointMap.provenance!=='RECOVERED_PROTECTED_E6'||checkpointMap.completeStatementCoverage!==true||!Array.isArray(checkpointMap.entries)||checkpointMap.entries.length===0)fail('CHECKPOINT_MAPPING_REQUIRED');
 const expected=[];
 for(const [phase,file] of Object.entries(sourceFiles))for(const statement of file.inventory)if(statement.readOnly)expected.push({phase,ordinal:statement.ordinal,sha256:statement.sha256});
 const entries=checkpointMap.entries.map(entry=>{
  if(!entry||!allPhases.includes(entry.phase)||!Number.isInteger(entry.ordinal)||entry.ordinal<1||!/^[a-f0-9]{64}$/u.test(entry.sha256)||typeof entry.checkName!=='string'||!GUARD_CHECK_NAMES.includes(entry.checkName)||typeof entry.checkpoint!=='string'||typeof entry.state!=='string'||!Number.isInteger(entry.checkpointOrder)||entry.checkpointOrder<1)fail('CHECKPOINT_MAPPING_INVALID');
  const source=sourceFiles[entry.phase]?.inventory.find(statement=>statement.ordinal===entry.ordinal);if(!source||source.sha256!==entry.sha256||!source.readOnly)fail('CHECKPOINT_STATEMENT_BINDING');
  return {...entry,sourceStatementSha256:source.sha256};
 });
 const keys=entries.map(entry=>`${entry.phase}:${entry.ordinal}`);if(new Set(keys).size!==keys.length)fail('CHECKPOINT_STATEMENT_DUPLICATE');
 const expectedKeys=expected.map(entry=>`${entry.phase}:${entry.ordinal}`).sort();const actualKeys=[...keys].sort();if(JSON.stringify(actualKeys)!==JSON.stringify(expectedKeys))fail('CHECKPOINT_STATEMENT_COVERAGE');
 const order=[...entries].sort((a,b)=>a.checkpointOrder-b.checkpointOrder||a.phase.localeCompare(b.phase)||a.ordinal-b.ordinal);if(order.some((entry,index)=>entry.checkpointOrder!==index+1))fail('CHECKPOINT_ORDER_INVALID');
 const byCheck=Object.fromEntries(GUARD_CHECK_NAMES.map(name=>[name,entries.filter(entry=>entry.checkName===name).sort((a,b)=>a.checkpointOrder-b.checkpointOrder)]));
 if(Object.values(byCheck).some(list=>list.length===0))fail('CHECKPOINT_CHECK_COVERAGE');
 return {entries,byCheck};
}

export async function buildProtectedE6GuardPackage({protectedDirectory,output,promotionSource,checkpointMap,projectRef='mvvrejbrsiqihxkgwmtd',databaseHost='aws-1-ap-northeast-2.pooler.supabase.com'}={}){
 if(!commit(promotionSource))fail('PROMOTION_SOURCE_REQUIRED');
 const base=resolve(protectedDirectory);const out=resolve(output);const loaded={};
 for(const phase of phases)loaded[phase]=await readPhase(base,phase);
 const postcleanupText=await readFile(join(base,'postcleanup.sql'),'utf8');
 const postcleanup={text:postcleanupText,inventory:inventoryStatements('postcleanup',postcleanupText),sha256:sha(postcleanupText)};
 const sourceFiles={...loaded,postcleanup};
 const mapping=validateCheckpointMap(checkpointMap,sourceFiles);
 const target={projectRef,transport:'session-pooler',tlsPolicy:'verify-full',database:'postgres',databaseHost,databasePort:'5432'};
 await mkdir(out,{recursive:true,mode:0o700});
 const checks={};const checkpoints={};const statementCoverage={};
 for(const name of GUARD_CHECK_NAMES){
  const selected=mapping.byCheck[name];const phase=selected[0].phase;
  const sourceFile=sourceFiles[phase];
  const sourceOrdinals=selected.map(statement=>statement.ordinal);
  const sourceStatementHashes=selected.map(statement=>statement.sha256);
  const checkpoint=selected[0].checkpoint;const state=selected[0].state;
  if(selected.some(statement=>statement.checkpoint!==checkpoint||statement.state!==state))fail('CHECKPOINT_GROUP_MISMATCH');
  if(selected.some((statement,index)=>statement.checkpointOrder!==selected[0].checkpointOrder+index))fail('CHECKPOINT_GROUP_ORDER');
  const sql=selected.map(statement=>sourceFiles[phase].text.slice(statement.start,statement.end)).join('');
  guardSql(name,sql);
  const fileName=`${name}.sql`;await put(join(out,fileName),sql);
  const digest=sha(sql);const hashes=selected.map(statement=>statement.sha256);
  checks[name]={checkName:name,sourcePhase:phase,checkpoint, state, path:fileName,sha256:digest,statementCount:selected.length,statementHashes:hashes,sourceOrdinals,sourceStatementHashes,checkpointOrder:selected.map(statement=>statement.checkpointOrder)};
  checkpoints[name]={checkName:name,sourcePhase:phase,checkpoint,state,hash:digest,statementHashes:hashes,sourceOrdinals,checkpointOrder:selected.map(statement=>statement.checkpointOrder)};
  statementCoverage[name]={sourcePhase:phase,sourceFileSha256:sourceFile.sha256,statementHashes:hashes,sourceOrdinals,checkpoint,state,guardFileSha256:digest};
 }
 const checkHashes=Object.fromEntries(GUARD_CHECK_NAMES.map(name=>[name,checks[name].sha256]));
 const guardBinding=makeGuardBinding({preflightSha256:checkHashes.bootstrap,postcleanupSha256:checkHashes.postcleanup,policySha256:checkHashes['010'],realtimeSha256:checkHashes['020'],checkHashes,source:BASE_SOURCE,promotionSource,target});
 const manifest={
  format:'wms-protected-guard-package/v1',status:'PROTECTED_EXTERNAL',approvalStatus:'UNAPPROVED',releaseAuthorized:false,
  historicalSource:BASE_SOURCE,source:BASE_SOURCE,promotionSource,target,guardBinding,checks,checkpoints,
  recoveredE6:{files:{...Object.fromEntries(phases.map(phase=>[phase,loaded[phase].sha256])),postcleanup:postcleanup.sha256},sourceDirectory:'protected-external'},
  statementMap:{format:'wms-e6-checkpoint-map/v1',provenance:checkpointMap.provenance,completeStatementCoverage:true,entries:mapping.entries.map(entry=>({phase:entry.phase,ordinal:entry.ordinal,sha256:entry.sha256,checkName:entry.checkName,checkpoint:entry.checkpoint,state:entry.state,checkpointOrder:entry.checkpointOrder}))},
  transactionContext:Object.fromEntries(Object.entries(sourceFiles).map(([phase,file])=>{const first=file.inventory[0],search=file.inventory.find(statement=>statement.group==='session-setting'),last=file.inventory.at(-1);return [phase,{beginOrdinal:first?.ordinal,beginSha256:first?.sha256,searchPathOrdinal:search?.ordinal,searchPathSha256:search?.sha256,commitOrdinal:last?.ordinal,commitSha256:last?.sha256,executorOwnsTransaction:true,searchPath:'pg_catalog'}];})),
  statementCoverage,containsProviderDefinitions:'EXTERNAL_EXPECTED_EVIDENCE_ONLY',containsRawCatalogSnapshots:true,
  trustClaims:['OFFLINE_RECOVERED_BYTES_ONLY','NO_FRESH_TARGET_OBSERVATION','NO_HISTORICAL_AUTHORIZATION','NO_RELEASE_APPROVAL'],
 };
 const manifestBytes=`${JSON.stringify(manifest,null,2)}\n`;await put(join(out,'guard-package.json'),manifestBytes);
 const trust={format:'wms-protected-guard-trust/v1',status:'UNAPPROVED',approvalStatus:'UNAPPROVED',releaseAuthorized:false,source:BASE_SOURCE,promotionSource,target,manifestSha256:sha(manifestBytes),requiredChecks:[...GUARD_CHECK_NAMES],historicalBytesOnly:true};
 await put(join(out,'trust-anchor.json'),`${JSON.stringify(trust,null,2)}\n`);
 const loadedPackage=await loadProtectedGuardPackage({directory:out,source:BASE_SOURCE,promotionSource,target});
 return {directory:out,manifestSha256:sha(manifestBytes),trustSha256:sha(`${JSON.stringify(trust,null,2)}\n`),guardPackage:loadedPackage,manifest,sourceFiles:Object.fromEntries(Object.entries(sourceFiles).map(([key,value])=>[key,{sha256:value.sha256,statementCount:value.inventory.length,readOnlyCount:readOnlyByPhase[key].length}]))};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const protectedDirectory=process.argv[2];const output=process.argv[3];const promotionSource=process.argv[4];const checkpointMapPath=process.argv[5];
  if(!checkpointMapPath)fail('CHECKPOINT_MAPPING_REQUIRED');
  const checkpointMap=JSON.parse(await readFile(resolve(checkpointMapPath),'utf8'));
  const result=await buildProtectedE6GuardPackage({protectedDirectory,output,promotionSource,checkpointMap});
  console.log(JSON.stringify({status:'UNAPPROVED_EXTERNAL_GUARD_PACKAGE_READY',directory:result.directory,manifestSha256:result.manifestSha256,trustSha256:result.trustSha256,loaderCompatible:true,approvalStatus:result.manifest.approvalStatus,source:result.manifest.source,promotionSource:result.manifest.promotionSource,checks:Object.fromEntries(Object.entries(result.manifest.checks).map(([key,value])=>[key,{sha256:value.sha256,sourcePhase:value.sourcePhase,checkpoint:value.checkpoint,statementCount:value.statementCount}]))},null,2));
 }catch(error){console.error(JSON.stringify({status:'BLOCKED',code:error.code??'GUARD_PACKAGE_BUILD_FAILED'}));process.exitCode=2;}
}
