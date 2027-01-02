import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {BASE_SOURCE,GUARD_CHECK_NAMES,makeGuardBinding,sha256} from '../tools/portable-foundation-release.mjs';
import {classifyCatalogState,loadProtectedGuardPackage} from '../tools/protected-release-adapter.mjs';

test('catalog-derived C state requires installed effects and distinguishes unreconciled history',()=>{
 const wmsRoles=['wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_provision_owner'];
 const catalog={wms_schema:1,wms_roles:4,installed_issue3_routines:4,candidate_migrations:0};
 const detected=classifyCatalogState({catalog,candidateIds:['candidate-010','candidate-020'],wmsRoles});
 assert.deepEqual(detected,{state:'C',classification:'C_ALREADY_INSTALLED_UNRECONCILED_HISTORY',historyReconciled:false,installedEffectVerified:true});
 const reconciled=classifyCatalogState({catalog:{...catalog,candidate_migrations:2},candidateIds:['candidate-010','candidate-020'],wmsRoles});
 assert.equal(reconciled.classification,'C_ALREADY_INSTALLED_RECONCILIATION_ONLY');
 assert.equal(reconciled.historyReconciled,true);
});

test('catalog-derived partial effects remain D and fail closed',()=>{
 const wmsRoles=['wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_provision_owner'];
 const detected=classifyCatalogState({catalog:{wms_schema:1,wms_roles:4,installed_issue3_routines:3,candidate_migrations:0},candidateIds:['candidate'],wmsRoles});
 assert.deepEqual(detected,{state:'D',classification:'D_UNKNOWN_OR_PARTIAL_FAIL_CLOSED',historyReconciled:false,installedEffectVerified:false});
});

test('protected guard loader requires exact checkpoint mapping and preserves unapproved status',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'wms-guard-loader-'));try{
  const promotionSource='c'.repeat(40);const target={projectRef:'local-fixture',transport:'direct',tlsPolicy:'fixture-no-tls',database:'portable'};
  const sql=`DO $g$ BEGIN PERFORM 1; END $g$;\n`;const checks={};const checkpoints={};
  for(const name of GUARD_CHECK_NAMES){const path=`${name}.sql`;await writeFile(join(dir,path),sql,{mode:0o600});const digest=sha256(sql);const order=GUARD_CHECK_NAMES.indexOf(name)+1;checks[name]={checkName:name,sourcePhase:`local-${name}`,checkpoint:name,state:'LOCAL_SYNTHETIC',path,sha256:digest,statementCount:1,statementHashes:[digest],sourceOrdinals:[1],checkpointOrder:[order]};checkpoints[name]={checkName:name,sourcePhase:checks[name].sourcePhase,checkpoint:name,state:'LOCAL_SYNTHETIC',hash:digest,sourceOrdinals:[1],checkpointOrder:[order]};}
  const hashes=Object.fromEntries(GUARD_CHECK_NAMES.map(name=>[name,checks[name].sha256]));const guardBinding=makeGuardBinding({preflightSha256:hashes.bootstrap,postcleanupSha256:hashes.postcleanup,policySha256:hashes['010'],realtimeSha256:hashes['020'],checkHashes:hashes,source:BASE_SOURCE,target});
  const statementMap={format:'wms-e6-checkpoint-map/v1',provenance:'LOCAL_SYNTHETIC_QUALIFICATION',completeStatementCoverage:false,entries:GUARD_CHECK_NAMES.map((name,index)=>({phase:checks[name].sourcePhase,ordinal:1,sha256:checks[name].sha256,checkName:name,checkpoint:checks[name].checkpoint,state:'LOCAL_SYNTHETIC',checkpointOrder:index+1}))};
  const manifest={format:'wms-protected-guard-package/v1',status:'PROTECTED_EXTERNAL',approvalStatus:'UNAPPROVED',releaseAuthorized:false,source:BASE_SOURCE,promotionSource,target,guardBinding,checks,checkpoints,statementMap};const manifestBytes=`${JSON.stringify(manifest)}\n`;await writeFile(join(dir,'guard-package.json'),manifestBytes,{mode:0o600});
  const trust={format:'wms-protected-guard-trust/v1',status:'UNAPPROVED',approvalStatus:'UNAPPROVED',releaseAuthorized:false,source:BASE_SOURCE,promotionSource,target,manifestSha256:sha256(manifestBytes),requiredChecks:[...GUARD_CHECK_NAMES]};await writeFile(join(dir,'trust-anchor.json'),`${JSON.stringify(trust)}\n`,{mode:0o600});
  const loaded=await loadProtectedGuardPackage({directory:dir,source:BASE_SOURCE,promotionSource,target});assert.equal(loaded.manifest.approvalStatus,'UNAPPROVED');
  const bad={...manifest,checks:{...checks,bootstrap:{...checks.bootstrap,checkName:'010'}}};const badBytes=`${JSON.stringify(bad)}\n`;await writeFile(join(dir,'guard-package.json'),badBytes,{mode:0o600});await writeFile(join(dir,'trust-anchor.json'),`${JSON.stringify({...trust,manifestSha256:sha256(badBytes)})}\n`,{mode:0o600});
  await assert.rejects(loadProtectedGuardPackage({directory:dir,source:BASE_SOURCE,promotionSource,target}),e=>e.code==='GUARD_HASH_REQUIRED');
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('protected guard loader rejects swapped checkpoint order',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'wms-guard-order-'));try{
  const promotionSource='d'.repeat(40);const target={projectRef:'local-fixture',transport:'direct',tlsPolicy:'fixture-no-tls',database:'portable'};const sql=`DO $g$ BEGIN PERFORM 1; END $g$;\n`;const checks={};const checkpoints={};
  for(const [index,name] of GUARD_CHECK_NAMES.entries()){const path=`${name}.sql`;await writeFile(join(dir,path),sql,{mode:0o600});const digest=sha256(sql);checks[name]={checkName:name,sourcePhase:`local-${name}`,checkpoint:name,state:'LOCAL_SYNTHETIC',path,sha256:digest,statementCount:1,statementHashes:[digest],sourceOrdinals:[1],checkpointOrder:[index+1]};checkpoints[name]={checkName:name,sourcePhase:`local-${name}`,checkpoint:name,state:'LOCAL_SYNTHETIC',hash:digest,statementHashes:[digest],sourceOrdinals:[1],checkpointOrder:[index+1]};}
  const hashes=Object.fromEntries(GUARD_CHECK_NAMES.map(name=>[name,checks[name].sha256]));const guardBinding=makeGuardBinding({preflightSha256:hashes.bootstrap,postcleanupSha256:hashes.postcleanup,policySha256:hashes['010'],realtimeSha256:hashes['020'],checkHashes:hashes,source:BASE_SOURCE,target});
  const entries=GUARD_CHECK_NAMES.map((name,index)=>({phase:`local-${name}`,ordinal:1,sha256:checks[name].sha256,checkName:name,checkpoint:name,state:'LOCAL_SYNTHETIC',checkpointOrder:index+1}));const manifest={format:'wms-protected-guard-package/v1',status:'PROTECTED_EXTERNAL',approvalStatus:'UNAPPROVED',releaseAuthorized:false,source:BASE_SOURCE,promotionSource,target,guardBinding,checks,checkpoints,statementMap:{format:'wms-e6-checkpoint-map/v1',provenance:'LOCAL_SYNTHETIC_QUALIFICATION',completeStatementCoverage:false,entries}};let bytes=`${JSON.stringify(manifest)}\n`;await writeFile(join(dir,'guard-package.json'),bytes,{mode:0o600});await writeFile(join(dir,'trust-anchor.json'),`${JSON.stringify({format:'wms-protected-guard-trust/v1',status:'UNAPPROVED',approvalStatus:'UNAPPROVED',releaseAuthorized:false,source:BASE_SOURCE,promotionSource,target,manifestSha256:sha256(bytes),requiredChecks:[...GUARD_CHECK_NAMES]})}\n`,{mode:0o600});
  await loadProtectedGuardPackage({directory:dir,source:BASE_SOURCE,promotionSource,target});
  const swapped={...manifest,statementMap:{...manifest.statementMap,entries:entries.map((entry,index)=>index<2?{...entry,checkpointOrder:index===0?2:1}:entry)}};bytes=`${JSON.stringify(swapped)}\n`;await writeFile(join(dir,'guard-package.json'),bytes,{mode:0o600});await writeFile(join(dir,'trust-anchor.json'),`${JSON.stringify({format:'wms-protected-guard-trust/v1',status:'UNAPPROVED',approvalStatus:'UNAPPROVED',releaseAuthorized:false,source:BASE_SOURCE,promotionSource,target,manifestSha256:sha256(bytes),requiredChecks:[...GUARD_CHECK_NAMES]})}\n`,{mode:0o600});
  await assert.rejects(loadProtectedGuardPackage({directory:dir,source:BASE_SOURCE,promotionSource,target}),e=>e.code==='GUARD_STATEMENT_MAP_INVALID');
 }finally{await rm(dir,{recursive:true,force:true});}
});
