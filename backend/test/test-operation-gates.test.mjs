import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {checkOperationRecord,runGateCli,stages} from '../tools/test-operation-gates.mjs';
const digest=x=>createHash('sha256').update(x).digest('hex');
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
