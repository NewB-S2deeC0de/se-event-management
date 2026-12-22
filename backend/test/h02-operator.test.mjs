import test from 'node:test';
import assert from 'node:assert/strict';
import {runH02Operator} from '../tools/h02-operator.mjs';
test('default operator adapter does not load or connect',async()=>{assert.equal(await runH02Operator([],{load:()=>assert.fail(),connect:()=>assert.fail(),write:()=>{}}),0);});
test('missing gate inputs fail before connection',async()=>{assert.equal(await runH02Operator(['--rehearse'],{load:()=>assert.fail(),connect:()=>assert.fail(),write:()=>{}}),2);});
test('invalid protected approval fails before connection with sanitized output',async()=>{let output;assert.equal(await runH02Operator(['--rehearse','a','b','c','d','e','f'],{load:async()=>Buffer.from('{"secret":"do not print"}'),connect:()=>assert.fail(),write:x=>output=x}),2);assert.ok(!output.includes('do not print'));});
test('source drift blocks before protected input load or network',async()=>{let loaded=false;const result=await runH02Operator(['--rehearse','a','b','c','d','e','a'.repeat(40)],{checkout:()=>({revision:'b'.repeat(40),dirty:''}),load:()=>{loaded=true;assert.fail();},connect:()=>assert.fail(),write:()=>{}});assert.equal(result,2);assert.equal(loaded,false);});
test('dirty source blocks before protected input load or network',async()=>{const result=await runH02Operator(['--rehearse','a','b','c','d','e','a'.repeat(40)],{checkout:()=>({revision:'a'.repeat(40),dirty:' M source'}),load:()=>assert.fail(),connect:()=>assert.fail(),write:()=>{}});assert.equal(result,2);});
import {fixture} from './support/manifest-fixtures.mjs';
import {validateManifest,fingerprint,normalizeFunction} from '../tools/strict-manifest.mjs';
import {createHash} from 'node:crypto';
import {snapshotSql} from '../tools/h02-rehearsal.mjs';
function packet(mutator=()=>{}){
 const m=fixture();m.status='LOCAL_CANDIDATE_PENDING_REVIEW';m.review.expiresAt='2099-01-01T00:00:00Z';
 m.evidence=['B5','E1.2','E1.3','E1.4','E1.5','E1.6','E1.7.4'].map(stage=>({stage,rawSha256:stage==='E1.6'?'436eec1c04590f050b5c1ee75fff529f27c477e2742d887092d7182d6733ae2d':'a'.repeat(64),canonicalSha256:'a'.repeat(64),source:'a'.repeat(40),status:'OBSERVED_NOT_APPROVED'}));
 for(const [name,returnType] of Object.entries({email:'text',jwt:'jsonb',role:'text',uid:'uuid'}))m.functions.push(normalizeFunction({...m.h02.before,signature:`auth.${name}()`,returnType,owner:'supabase_auth_admin',language:'sql',securityDefiner:false,rawAcl:null,acl:[{grantee:'supabase_auth_admin',grantor:'supabase_auth_admin',privilege:'EXECUTE',grantable:false},{grantee:'PUBLIC',grantor:'supabase_auth_admin',privilege:'EXECUTE',grantable:false}]}));
 m.functions.push(normalizeFunction({...m.h02.before,signature:'realtime.apply_rls(wal jsonb, max_record_bytes integer)',owner:'supabase_realtime_admin',securityDefiner:false,rawAcl:null,acl:[{grantee:'supabase_realtime_admin',grantor:'supabase_realtime_admin',privilege:'EXECUTE',grantable:false},{grantee:'PUBLIC',grantor:'supabase_realtime_admin',privilege:'EXECUTE',grantable:false}]}));
 m.events=[{name:'ensure_rls',owner:'postgres',signature:'public.rls_auto_enable()',event:'ddl_command_end',enabled:'O',tags:['CREATE TABLE','CREATE TABLE AS','SELECT INTO']}];
 const manifest=validateManifest(m),mb=Buffer.from(JSON.stringify(manifest));
 const snap=fn=>({identity:fn.signature,owner:fn.owner,definition:fn.definition,config:fn.configuration,securityDefiner:fn.securityDefiner,acl:fn.acl,...Object.fromEntries(['returnType','language','kind','volatility','parallel','leakproof','strict','returnsSet','cost','rows','support','rawAcl'].map(k=>[k,fn[k]])),events:manifest.events,dependencies:[],sharedDependencies:[]});
 const artifact={version:1,operation:'H02_REVOKE_ROLLBACK_REHEARSAL_ONLY',project:'mvvrejbrsiqihxkgwmtd',manifestCanonicalSha256:fingerprint(manifest),before:snap(manifest.h02.before),after:snap(manifest.h02.after)};mutator(artifact);
 const ab=Buffer.from(JSON.stringify(artifact)),sha=b=>createHash('sha256').update(b).digest('hex');
 const approval={version:1,stage:'E4',environment:'isolated-test',project:artifact.project,source:'a'.repeat(40),manifestSha256:sha(mb),artifactSha256:sha(ab),actor:'postgres',operator:'fixture',approvedBy:'synthetic-test-only',approvalReference:'fixture-not-owner-approval',startsAt:'2020-01-01T00:00:00Z',expiresAt:'2099-01-01T00:00:00Z',requirements:Object.fromEntries(['E2','H02_RESTORE','EXCLUSIVE_WINDOW','LATER_GATES_READY'].map(k=>[k,'synthetic fixture only']))};
 return {artifact,files:{a:Buffer.from(JSON.stringify(approval)),b:mb,c:ab,d:Buffer.from('WMS_TEST_PROJECT_REF=mvvrejbrsiqihxkgwmtd\nWMS_TEST_DB_URL=postgresql://postgres.mvvrejbrsiqihxkgwmtd:fixture@aws-1-ap-northeast-2.pooler.supabase.com:5432/postgres'),e:Buffer.from('fixture-ca')}};
}
test('synthetic complete valid adapter rehearses and closes without COMMIT',async()=>{
 const p=packet();const calls=[];let captures=0,closed=false;
 const result=await runH02Operator(['--rehearse','a','b','c','d','e','a'.repeat(40)],{checkout:()=>({revision:'a'.repeat(40),dirty:''}),load:async x=>p.files[x],write:()=>{},connect:async()=>({connection:{stream:{encrypted:true,authorized:true}},end:async()=>{closed=true;},query:async sql=>{calls.push(sql);if(sql===snapshotSql)return {rows:[{snapshot:++captures===2?p.artifact.after:p.artifact.before}]};if(sql.startsWith('SELECT current_user'))return {rows:[{current_user:'postgres',session_user:'postgres',database:'postgres',version:'170012'}]};return {rows:[]};}})});
 assert.equal(result,0);assert.equal(calls.at(-1),'ROLLBACK');assert.ok(!calls.includes('COMMIT'));assert.ok(closed);
});
test('digest-bound artifact with unrelated body fails before connection',async()=>{const p=packet(a=>a.before.definition+='unexpected');const result=await runH02Operator(['--rehearse','a','b','c','d','e','a'.repeat(40)],{checkout:()=>({revision:'a'.repeat(40),dirty:''}),load:async x=>p.files[x],write:()=>{},connect:()=>assert.fail()});assert.equal(result,2);});
