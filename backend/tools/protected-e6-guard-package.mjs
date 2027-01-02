// Build an offline, unapproved guard package from the recovered protected E6
// bytes. The package contains only externally protected read-only guard text;
// it is never copied into Git and this tool never connects to PostgreSQL.
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {BASE_SOURCE,GUARD_CHECK_NAMES,makeGuardBinding} from './portable-foundation-release.mjs';
import {loadProtectedGuardPackage} from './protected-release-adapter.mjs';
import {inventoryStatements,isReadOnlyStatement,splitSqlStatements} from './sql-statement-groups.mjs';

const phases=['010','020','030','040'];
const sha=value=>createHash('sha256').update(value,'utf8').digest('hex');
const commit=value=>typeof value==='string'&&/^[a-f0-9]{40}$/u.test(value);
const checkSource={bootstrap:'010','010':'010','post-010':'010','020':'020','post-020':'020','030':'030','post-030':'030','040':'040','post-040':'040',postcleanup:'postcleanup',final:'postcleanup'};
const checkPoint={bootstrap:'bootstrap-policy','010':'before-010','post-010':'after-010','020':'before-020','post-020':'after-020','030':'before-030','post-030':'after-030','040':'before-040','post-040':'after-040',postcleanup:'postcleanup',final:'independent-final-observation'};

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

export async function buildProtectedE6GuardPackage({protectedDirectory,output,promotionSource,projectRef='mvvrejbrsiqihxkgwmtd',databaseHost='aws-1-ap-northeast-2.pooler.supabase.com'}={}){
 if(!commit(promotionSource))fail('PROMOTION_SOURCE_REQUIRED');
 const base=resolve(protectedDirectory);const out=resolve(output);const loaded={};
 for(const phase of phases)loaded[phase]=await readPhase(base,phase);
 const postcleanupText=await readFile(join(base,'postcleanup.sql'),'utf8');
 const postcleanup={text:postcleanupText,inventory:inventoryStatements('postcleanup',postcleanupText),sha256:sha(postcleanupText)};
 const sourceFiles={...loaded,postcleanup};
 const readOnlyByPhase={};
 for(const [phase,item] of Object.entries(sourceFiles)){
  readOnlyByPhase[phase]=item.inventory.filter(statement=>statement.readOnly);
  if(!readOnlyByPhase[phase].length)fail(`NO_READ_ONLY_GUARDS_${phase}`);
 }
 const target={projectRef,transport:'session-pooler',tlsPolicy:'verify-full',database:'postgres',databaseHost,databasePort:'5432'};
 await mkdir(out,{recursive:true,mode:0o700});
 const checks={};const checkpoints={};const statementCoverage={};
 for(const name of GUARD_CHECK_NAMES){
  const phase=checkSource[name];const selected=readOnlyByPhase[phase];
  const sql=selected.map(statement=>sourceFiles[phase].text.slice(statement.start,statement.end)).join('');
  guardSql(name,sql);
  const fileName=`${name}.sql`;await put(join(out,fileName),sql);
  const digest=sha(sql);const hashes=selected.map(statement=>statement.sha256);
  checks[name]={checkName:name,sourcePhase:phase,checkpoint:checkPoint[name],path:fileName,sha256:digest,statementCount:selected.length,statementHashes:hashes};
  checkpoints[name]={checkName:name,sourcePhase:phase,checkpoint:checkPoint[name],hash:digest,statementHashes:hashes};
  statementCoverage[name]={sourcePhase:phase,sourceFileSha256:sourceFiles[phase].sha256,statementHashes:hashes,guardFileSha256:digest};
 }
 const checkHashes=Object.fromEntries(GUARD_CHECK_NAMES.map(name=>[name,checks[name].sha256]));
 const guardBinding=makeGuardBinding({preflightSha256:checkHashes.bootstrap,postcleanupSha256:checkHashes.postcleanup,policySha256:checkHashes['010'],realtimeSha256:checkHashes['020'],checkHashes,source:BASE_SOURCE,promotionSource,target});
 const manifest={
  format:'wms-protected-guard-package/v1',status:'PROTECTED_EXTERNAL',approvalStatus:'UNAPPROVED',releaseAuthorized:false,
  historicalSource:BASE_SOURCE,source:BASE_SOURCE,promotionSource,target,guardBinding,checks,checkpoints,
  recoveredE6:{files:{...Object.fromEntries(phases.map(phase=>[phase,loaded[phase].sha256])),postcleanup:postcleanup.sha256},sourceDirectory:'protected-external'},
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
  const protectedDirectory=process.argv[2];const output=process.argv[3];const promotionSource=process.argv[4];
  const result=await buildProtectedE6GuardPackage({protectedDirectory,output,promotionSource});
  console.log(JSON.stringify({status:'UNAPPROVED_EXTERNAL_GUARD_PACKAGE_READY',directory:result.directory,manifestSha256:result.manifestSha256,trustSha256:result.trustSha256,loaderCompatible:true,approvalStatus:result.manifest.approvalStatus,source:result.manifest.source,promotionSource:result.manifest.promotionSource,checks:Object.fromEntries(Object.entries(result.manifest.checks).map(([key,value])=>[key,{sha256:value.sha256,sourcePhase:value.sourcePhase,checkpoint:value.checkpoint,statementCount:value.statementCount}]))},null,2));
 }catch(error){console.error(JSON.stringify({status:'BLOCKED',code:error.code??'GUARD_PACKAGE_BUILD_FAILED'}));process.exitCode=2;}
}
