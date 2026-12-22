// Explicit test-only protected records. Never live authorization or network.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {loadProtectedPhaseContext,verifyProtectedPhaseObservations} from '../tools/manifest-evidence.mjs';
import {policyQueryText} from '../tools/catalog-policy.mjs';
import {digest} from '../tools/realtime-scope.mjs';
import {stages} from '../tools/test-operation-gates.mjs';
test('actual consumer accepts E2 without future records; requires protected context for observations',()=>{
 assert.equal(verifyProtectedPhaseObservations({}, {phaseCaptures:[]}).releaseAuthorized,false);
 assert.throws(()=>verifyProtectedPhaseObservations({}, {},[{stage:'E5_OBSERVED_AFTER',raw:{}}]),/PROTECTED_PHASE_CONTEXT_REQUIRED/);
});
test('protected loader and real query verify historical current-phase evidence and reject semantic tampering',async()=>{
 const root=await mkdtemp(join(tmpdir(),'wms-phase-test-'));
 try{
 const source='a'.repeat(40),project='mvvrejbrsiqihxkgwmtd',phase='E5_OBSERVED_AFTER';
 const manifest={status:'LOCAL_CANDIDATE_PENDING_REVIEW',review:{externalApprovalRequired:true,expiresAt:'2026-12-23T00:00:00Z'}};
 const manifestBytes=Buffer.from(JSON.stringify(manifest)),queryBytes=Buffer.from(policyQueryText([]));
 const predecessor={kind:'OPERATION_COMPLETION',stage:'E4',outcome:'SUCCEEDED',source,manifestSha256:digest(manifestBytes),completedAt:'2026-12-21T07:00:00Z'};
 const predecessorBytes=Buffer.from(JSON.stringify(predecessor));
 const artifact={format:'wms-phase-operation/v1',stage:'E5',source,project,actor:'fixture',operator:'fixture',querySha256:digest(queryBytes),queryVersion:'catalog-policy/v1'};
 const artifactBytes=Buffer.from(JSON.stringify(artifact));
 const approval={version:1,stage:'E5',environment:'isolated-test',project,source,manifestSha256:digest(manifestBytes),artifactSha256:digest(artifactBytes),actor:'fixture',operator:'fixture',approvedBy:'TEST_ONLY',approvalReference:'TEST_ONLY_APPROVAL',startsAt:'2026-12-21T07:00:00Z',expiresAt:'2026-12-21T09:00:00Z',requirements:Object.fromEntries(stages.E5.map(k=>[k,'TEST_ONLY']))};
 const approvalBytes=Buffer.from(JSON.stringify(approval));
 const completion={version:1,kind:'OPERATION_COMPLETION',stage:'E5',operationReference:'TEST_ONLY_COMPLETION',approvalSha256:digest(approvalBytes),manifestSha256:digest(manifestBytes),artifactSha256:digest(artifactBytes),querySha256:digest(queryBytes),source,project,actor:'fixture',operator:'fixture',startedAt:'2026-12-21T07:30:00Z',completedAt:'2026-12-21T07:31:00Z',outcome:'SUCCEEDED',previousCompletionSha256:digest(predecessorBytes)};
 const receipt={observedAt:'2026-12-21T08:00:00Z',catalogPolicy:{actors:[]},querySha256:digest(queryBytes),authorizationRecordSha256:digest(approvalBytes),authorizationReference:approval.approvalReference,operationReference:completion.operationReference,windowStart:approval.startsAt,windowEnd:approval.expiresAt};
 const run=async(change={},observation={})=>{
  const completionBytes=Buffer.from(JSON.stringify({...completion,...change}));
  const entry={source,actor:'fixture',operator:'fixture'};
  for(const [key,bytes] of Object.entries({approval:approvalBytes,completion:completionBytes,manifest:manifestBytes,artifact:artifactBytes,query:queryBytes,predecessor:predecessorBytes})){
   entry[key+'Path']=join(root,key);entry[key+'Sha256']=digest(bytes);await writeFile(entry[key+'Path'],bytes,{mode:0o600});
  }
  const path=join(root,'index.json');await writeFile(path,JSON.stringify({[phase]:entry}),{mode:0o600});
  const packet={phaseCaptures:[]};await loadProtectedPhaseContext(packet,path,{root});
  return verifyProtectedPhaseObservations(manifest,packet,[{stage:phase,raw:{...receipt,operationRecordSha256:digest(completionBytes),...observation}}]);
 };
 assert.equal((await run()).releaseAuthorized,false);
 for(const change of [{actor:'other'},{project:'wrong'},{source:'b'.repeat(40)},{manifestSha256:'0'.repeat(64)},{querySha256:'0'.repeat(64)},{operationReference:'wrong'},{previousCompletionSha256:'0'.repeat(64)},{kind:'APPROVAL'}])await assert.rejects(run(change),/Operation gate/);
 await assert.rejects(run({},{observedAt:'2026-12-22T08:00:00Z'}),/Operation gate/);
 await assert.rejects(run({},{querySha256:digest('phase-label')}),/Operation gate/);
 }finally{await rm(root,{recursive:true,force:true});}
});
