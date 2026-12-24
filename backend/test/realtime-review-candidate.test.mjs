import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const source=new URL('../tools/realtime-review-candidate.mjs',import.meta.url);
test('collector rejects missing explicit scope before any connection',()=>{
 const s=readFileSync(source,'utf8');
 assert.ok(s.indexOf('SCOPE_CONFIRMATION_REQUIRED') < s.indexOf('await client.connect()'));
 assert.match(s,/process.argv.length !== 3/);
});
test('bounded supplemental source preserves read-only transaction and private output',()=>{
 const s=readFileSync(source,'utf8');
 for(const expected of ['REPEATABLE READ READ ONLY','ROLLBACK','callerRoles','callerEdges','m.admin_option,m.set_option,m.inherit_option',"captureFormat:'wms-e1-7-4-raw/v2'","flag:'wx'",'executionPathsCertified:false']) assert.ok(s.includes(expected),expected);
 assert.equal((s.match(/pg_get_functiondef/g)||[]).length,2);
});

import vm from 'node:vm';
function guardRun({args=['node','collector','--owner-operator-scope-confirmed'], revision='wrong', node='24.24.0', errorCode}={}) {
 const logs=[];
 let code=readFileSync(source,'utf8').replace(/^import .*;\n/gm,'').replaceAll('import.meta.url',JSON.stringify(source.href));
 const context={process:{argv:args,versions:{node},env:{},umask(){},exitCode:0},userInfo:()=>({username:'anhnguyen'}),homedir:()=>'/protected',join:(...x)=>x.join('/'),execFileSync:()=>{if(errorCode) throw {code:errorCode,message:'SECRET'}; return revision;},console:{error:x=>logs.push(x),log:x=>logs.push(x)}};
 vm.createContext(context);
 return vm.runInContext("(async()=>{"+code+"})()",context).then(()=>({logs,exit:context.process.exitCode}));
}
test('synthetic missing scope blocks with sanitized code',async()=>{const r=await guardRun({args:[]});assert.equal(r.exit,1);assert.deepEqual(r.logs,['E1.7.4: BLOCKED (SCOPE_CONFIRMATION_REQUIRED)']);});
test('synthetic wrong node blocks before filesystem or SQL',async()=>{const r=await guardRun({node:'20.0.0'});assert.deepEqual(r.logs,['E1.7.4: BLOCKED (LOCAL_USER_OR_NODE_MISMATCH)']);});
test('synthetic source mismatch blocks before filesystem or SQL',async()=>{const r=await guardRun();assert.deepEqual(r.logs,['E1.7.4: BLOCKED (SOURCE_MISMATCH_OR_DIRTY)']);});
test('synthetic unexpected errors redact arbitrary text',async()=>{const r=await guardRun({errorCode:'password=SECRET'});assert.deepEqual(r.logs,['E1.7.4: BLOCKED (CAPTURE_FAILED)']);});
test('protected evidence path guard rejects symlink/outside root/broad modes',()=>{
 const s=readFileSync(source,'utf8').replace(/^import .*;\n/gm,'').split('async function main()')[0];
 const context={process:{getuid:()=>1000},homedir:()=>'/home/operator',join:(...x)=>x.join('/'),resolve:x=>x,relative:(base,x)=>x.startsWith(base)?x.slice(base.length+1):'../outside',dirname:x=>x.slice(0,x.lastIndexOf('/')),lstatSync:()=>({isSymbolicLink:()=>true,uid:1000,mode:0o600,isFile:()=>true,isDirectory:()=>true})};
 vm.createContext(context);
 vm.runInContext(s,context);
 assert.throws(()=>vm.runInContext("protectedPath('/outside')",context));
 assert.throws(()=>vm.runInContext("protectedPath('/home/operator/.config/wms-test/env')",context));
 context.lstatSync=()=>({isSymbolicLink:()=>false,uid:1000,mode:0o644,isFile:()=>true,isDirectory:()=>true});
 assert.throws(()=>vm.runInContext("protectedPath('/home/operator/.config/wms-test/env')",context));
});
test('scope flag plus pinned clean source still blocks before credentials without protected scope record',async()=>{
 const logs=[];let read=false;const code=readFileSync(source,'utf8').replace(/^import .*;\n/gm,'').replaceAll('import.meta.url',JSON.stringify(source.href));const {resolve,relative,dirname,join}=await import('node:path');const root='/home/operator/.config/wms-test';
 const context={process:{argv:['node','collector','--owner-operator-scope-confirmed'],versions:{node:'24.24.0'},getuid:()=>1000,env:{NODE_EXTRA_CA_CERTS:root+'/supabase-ca.crt'},umask(){},exitCode:0},userInfo:()=>({username:'anhnguyen'}),homedir:()=>'/home/operator',join,resolve,relative,dirname,lstatSync:()=>({isSymbolicLink:()=>false,uid:1000,mode:0o600,isFile:()=>true,isDirectory:()=>true}),execFileSync:(_cmd,args)=>args.includes('status')?'':'73e4877369db0295012d39854cb92f23e8227fce',readFileSync:()=>{read=true;assert.fail('No private bytes read before protected scope record');},console:{error:x=>logs.push(x),log:x=>logs.push(x)}};
 vm.createContext(context);await vm.runInContext('(async()=>{'+code+'})()',context);assert.equal(read,false);assert.deepEqual(logs,['E1.7.4: BLOCKED (PROTECTED_SCOPE_RECORD_REQUIRED)']);
});
test('collector separates historical evidenceSourceRevision from current authorizedSourceRevision',()=>{
 const s=readFileSync(source,'utf8');
 assert.ok(s.includes('d.baselineSourceRevision!==scopeBinding.evidenceSourceRevision'));
 assert.ok(s.includes('baselineSourceRevision:scopeBinding.evidenceSourceRevision,authorizedSourceRevision:scopeBinding.authorizedSourceRevision'));
 assert.ok(!s.includes('d.baselineSourceRevision!==revision'));
});
