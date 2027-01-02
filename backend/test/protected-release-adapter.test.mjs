import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {BASE_SOURCE,GUARD_CHECK_NAMES,makeGuardBinding,sha256} from '../tools/portable-foundation-release.mjs';
import {loadProtectedGuardPackage} from '../tools/protected-release-adapter.mjs';

test('protected guard loader requires exact checkpoint mapping and preserves unapproved status',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'wms-guard-loader-'));try{
  const promotionSource='c'.repeat(40);const target={projectRef:'local-fixture',transport:'direct',tlsPolicy:'fixture-no-tls',database:'portable'};
  const sql=`DO $g$ BEGIN PERFORM 1; END $g$;\n`;const checks={};const checkpoints={};
  for(const name of GUARD_CHECK_NAMES){const path=`${name}.sql`;await writeFile(join(dir,path),sql,{mode:0o600});const digest=sha256(sql);checks[name]={checkName:name,sourcePhase:name.startsWith('post-')?'010':name,checkpoint:name,path,sha256:digest,statementCount:1,statementHashes:[digest]};checkpoints[name]={checkName:name,sourcePhase:checks[name].sourcePhase,checkpoint:name,hash:digest};}
  const hashes=Object.fromEntries(GUARD_CHECK_NAMES.map(name=>[name,checks[name].sha256]));const guardBinding=makeGuardBinding({preflightSha256:hashes.bootstrap,postcleanupSha256:hashes.postcleanup,policySha256:hashes['010'],realtimeSha256:hashes['020'],checkHashes:hashes,source:BASE_SOURCE,target});
  const manifest={format:'wms-protected-guard-package/v1',status:'PROTECTED_EXTERNAL',approvalStatus:'UNAPPROVED',releaseAuthorized:false,source:BASE_SOURCE,promotionSource,target,guardBinding,checks,checkpoints};const manifestBytes=`${JSON.stringify(manifest)}\n`;await writeFile(join(dir,'guard-package.json'),manifestBytes,{mode:0o600});
  const trust={format:'wms-protected-guard-trust/v1',status:'UNAPPROVED',approvalStatus:'UNAPPROVED',releaseAuthorized:false,source:BASE_SOURCE,promotionSource,target,manifestSha256:sha256(manifestBytes),requiredChecks:[...GUARD_CHECK_NAMES]};await writeFile(join(dir,'trust-anchor.json'),`${JSON.stringify(trust)}\n`,{mode:0o600});
  const loaded=await loadProtectedGuardPackage({directory:dir,source:BASE_SOURCE,promotionSource,target});assert.equal(loaded.manifest.approvalStatus,'UNAPPROVED');
  const bad={...manifest,checks:{...checks,bootstrap:{...checks.bootstrap,checkName:'010'}}};const badBytes=`${JSON.stringify(bad)}\n`;await writeFile(join(dir,'guard-package.json'),badBytes,{mode:0o600});await writeFile(join(dir,'trust-anchor.json'),`${JSON.stringify({...trust,manifestSha256:sha256(badBytes)})}\n`,{mode:0o600});
  await assert.rejects(loadProtectedGuardPackage({directory:dir,source:BASE_SOURCE,promotionSource,target}),e=>e.code==='GUARD_HASH_REQUIRED');
 }finally{await rm(dir,{recursive:true,force:true});}
});
