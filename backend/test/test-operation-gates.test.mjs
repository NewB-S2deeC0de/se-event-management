import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {checkOperationRecord,checkPhaseCompletion,runGateCli,stages} from '../tools/test-operation-gates.mjs';
const digest=x=>createHash('sha256').update(x).digest('hex');
test('historical completion binds approved window, real query, actor and predecessor; fixture only',()=>{
 const {record,context}=fixture('E5');const queryBytes=Buffer.from('SELECT current_user');
 context.artifactBytes=Buffer.from(JSON.stringify({format:'wms-phase-operation/v1',stage:'E5',source:context.source,project:record.project,actor:'fixture',operator:'fixture',querySha256:digest(queryBytes),queryVersion:'catalog-policy/v1'}));record.artifactSha256=digest(context.artifactBytes);
 const approvalBytes=Buffer.from(JSON.stringify(record));
 const completion={version:1,kind:'OPERATION_COMPLETION',stage:'E5',operationReference:'fixture completion',approvalSha256:digest(approvalBytes),manifestSha256:digest(context.manifestBytes),artifactSha256:digest(context.artifactBytes),querySha256:digest(queryBytes),source:context.source,project:record.project,actor:'fixture',operator:'fixture',startedAt:'2026-12-21T07:30:00Z',completedAt:'2026-12-21T07:31:00Z',outcome:'SUCCEEDED',previousCompletionSha256:'a'.repeat(64)};
 const receipt={observedAt:'2026-12-21T08:00:00Z',querySha256:digest(queryBytes),authorizationRecordSha256:digest(approvalBytes),operationRecordSha256:'',authorizationReference:record.approvalReference,operationReference:completion.operationReference,windowStart:record.startsAt,windowEnd:record.expiresAt};
 const run=(c=completion,r=receipt)=>{const completionBytes=Buffer.from(JSON.stringify(c));return checkPhaseCompletion({...r,operationRecordSha256:digest(completionBytes)},{...context,approvalBytes,completionBytes,queryBytes,actor:'fixture',operator:'fixture',previousCompletionSha256:'a'.repeat(64),previousCompletedAt:'2026-12-21T07:29:00Z',now:Date.parse('2027-01-01T00:00:00Z')});};
 assert.equal(run().execution,'RECORDED_SUCCESS_NOT_PRIVILEGE_PROOF');
 for(const change of [{actor:'other'},{source:'b'.repeat(40)},{project:'wrong'},{manifestSha256:'0'.repeat(64)},{querySha256:'0'.repeat(64)},{previousCompletionSha256:null},{kind:'APPROVAL'},{completedAt:'2026-12-21T09:01:00Z'}])assert.throws(()=>run({...completion,...change}),/Operation gate/);
 assert.throws(()=>run(completion,{...receipt,observedAt:'2026-12-22T08:00:00Z'}),/Operation gate/);
 assert.throws(()=>run(completion,{...receipt,querySha256:digest('phase-label')}),/Operation gate/);
});
function fixture(stage='E4'){
 const source='a'.repeat(40),now=Date.parse('2026-12-21T08:00:00Z');
 const manifestBytes=Buffer.from(JSON.stringify({status:'LOCAL_CANDIDATE_PENDING_REVIEW',review:{externalApprovalRequired:true,expiresAt:'2026-12-22T08:00:00Z'}})),artifactBytes=Buffer.from('local fixture, never a live approval');
 return {context:{stage,source,manifestBytes,artifactBytes,now},record:{version:1,stage,environment:'isolated-test',project:'mvvrejbrsiqihxkgwmtd',source,manifestSha256:digest(manifestBytes),artifactSha256:digest(artifactBytes),actor:'fixture',operator:'fixture',approvedBy:'fixture',approvalReference:'unit fixture only',startsAt:'2026-12-21T07:00:00Z',expiresAt:'2026-12-21T09:00:00Z',requirements:Object.fromEntries(stages[stage].map(k=>[k,'fixture evidence ref']))}};
}
test('each stage requires exact operation-specific external records; never returns approval or execution',()=>{
 for(const stage of Object.keys(stages)){const {record,context}=fixture(stage);assert.equal(checkOperationRecord(record,context).execution,'NOT_RUN');
  for(const key of stages[stage]){const bad=structuredClone(record);delete bad.requirements[key];assert.throws(()=>checkOperationRecord(bad,context));}
 }
});
test('gate rejects drift, stale window, fake flags, partial remediation and target mismatch',()=>{
 const {record,context}=fixture();
 for(const change of [{source:'b'.repeat(40)},{manifestSha256:'b'.repeat(64)},{artifactSha256:'b'.repeat(64)},{project:'z'.repeat(20)},{environment:'production'},{expiresAt:'2026-12-21T08:00:00Z'},{startsAt:'2026-12-21T08:01:00Z'},{approved:true},{approvedBy:''}])assert.throws(()=>checkOperationRecord({...record,...change},context));
 const incomplete=Buffer.from(JSON.stringify({status:'INCOMPLETE'}));assert.throws(()=>checkOperationRecord({...record,manifestSha256:digest(incomplete)},{...context,manifestBytes:incomplete}));
});
test('CLI absent approval is sanitized and stops before any I/O to target',async()=>{
 let output;assert.equal(await runGateCli([],x=>output=JSON.parse(x)),2);assert.deepEqual(output,{status:'BLOCKED_APPROVAL',code:'OPERATION_GATE_BLOCKED',execution:'NOT_RUN'});
});
test('protected approval reader rejects public files, external paths and symlinks',async()=>{
 const {mkdtemp,writeFile,chmod,symlink,rm}=await import('node:fs/promises');
 const {join}=await import('node:path');const {tmpdir}=await import('node:os');
 const {protectedBytes}=await import('../tools/test-operation-gates.mjs');
 const root=await mkdtemp(join(tmpdir(),'wms-operation-gate-'));
 try{const file=join(root,'approval.json');await writeFile(file,'{}',{mode:0o600});assert.equal((await protectedBytes(file,root)).toString(),'{}');
  await chmod(file,0o644);await assert.rejects(protectedBytes(file,root));await chmod(file,0o600);
  await symlink(file,join(root,'link'));await assert.rejects(protectedBytes(join(root,'link'),root));await assert.rejects(protectedBytes('/etc/passwd',root));
 }finally{await rm(root,{recursive:true,force:true});}
});
