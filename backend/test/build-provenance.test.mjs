import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,cp,symlink,writeFile,readFile,rm,access} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const exec=promisify(execFile),backend=fileURLToPath(new URL('..',import.meta.url));
const npmCli=process.env.npm_execpath??resolve(dirname(process.execPath),process.platform==='win32'?'node_modules/npm/bin/npm-cli.js':'../lib/node_modules/npm/bin/npm-cli.js');
test('U28-03 portable ordinary build and explicit clean verified build retain fail-closed PoC provenance',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'wms-build-isolated-')),copy=join(dir,'backend'),receipt=join(copy,'dist/.wms-build-provenance.json');
 const run=(...args)=>exec(process.execPath,[npmCli,'run',...args],{cwd:copy,timeout:60000});
 const git=(...args)=>exec('git',['-C',dir,...args],{timeout:10000});
 try{
  for(const name of ['src','tools','test/support','package.json','package-lock.json','tsconfig.json'])await cp(join(backend,name),join(copy,name),{recursive:true});
  await symlink(join(backend,'node_modules'),join(copy,'node_modules'),process.platform==='win32'?'junction':'dir');
  await t.test('ordinary archive build requires no Git metadata and removes stale outputs/receipt',async()=>{
   await assert.rejects(access(join(dir,'.git')));
   await run('build');await writeFile(receipt,'stale receipt');await writeFile(join(copy,'dist/stale.js'),'obsolete');
   await run('build');await assert.rejects(access(receipt));await assert.rejects(access(join(copy,'dist/stale.js')));await access(join(copy,'dist/server.js'));
  });
  await writeFile(join(dir,'.gitignore'),'backend/node_modules/\nbackend/dist/\n');
  await git('init');await git('add','.gitignore','backend');await git('-c','user.name=Local Fixture','-c','user.email=fixture@example.invalid','commit','-m','isolated source fixture');
  const provenance=await import(pathToFileURL(join(copy,'tools/build-provenance.mjs')).href);
  let original;
  await t.test('clean Git checkout produces valid provenance; missing/stale/tampered/dirty builds reject',async()=>{
   assert.throws(()=>provenance.executionProvenance(),e=>e.code==='BUILD_PROVENANCE_UNAVAILABLE');
   await run('build:verified');original=await readFile(receipt,'utf8');
   assert.equal(provenance.executionProvenance().sourceRevision,(await git('rev-parse','HEAD')).stdout.trim());
   for(const field of ['sourceRevision','sourceDigest','buildDigest']){
    await writeFile(receipt,JSON.stringify({...JSON.parse(original),[field]:'0'.repeat(64)}));
    assert.throws(()=>provenance.executionProvenance(),e=>e.code==='BUILD_PROVENANCE_MISMATCH');
   }
   await writeFile(receipt,original);const extra=join(copy,'dist/changed.txt');await writeFile(extra,'changed actual build');
   assert.throws(()=>provenance.executionProvenance(),e=>e.code==='BUILD_PROVENANCE_MISMATCH');await rm(extra);
   const source=join(copy,'src/server.ts'),text=await readFile(source,'utf8');await writeFile(source,text+'\n// dirty fixture\n');
   assert.throws(()=>provenance.executionProvenance(),e=>e.code==='BUILD_PROVENANCE_MISMATCH');
   await assert.rejects(exec(process.execPath,['tools/build-provenance.mjs','--record'],{cwd:copy}));await assert.rejects(access(receipt));
   await writeFile(source,text);await writeFile(receipt,original);assert.ok(provenance.executionProvenance());
  });
  await t.test('invalid provenance blocks actual read-only CLI before any DB/Auth transport',async()=>{
   const project='abcdefghijklmnopqrst',actors={student:'11111111-1111-4111-8111-111111111111',organizer:'22222222-2222-4222-8222-222222222222'};
   const approval={version:1,environment:'isolated-test',approvedReadOnly:true,operator:'unit-only',foundationEvidenceRef:'unit-only',commit:provenance.checkoutRevision(),deployedDatabaseRevision:'b'.repeat(40),deployedDatabaseReviewedBy:'unit-only',actors,project,transport:'direct',databaseHost:`db.${project}.supabase.co`,databasePort:'5432',tlsPolicy:'verify-full'};
   const file=join(dir,'approval.json'),guard=join(dir,'transport-guard.mjs'),attempt=join(dir,'transport-attempt');
   await writeFile(file,JSON.stringify(approval));
   await writeFile(guard,`import net from 'node:net';import {writeFileSync} from 'node:fs';const deny=()=>{writeFileSync(${JSON.stringify(attempt)},'attempt');throw new Error('TEST_TRANSPORT_FORBIDDEN')};net.Socket.prototype.connect=deny;globalThis.fetch=deny;`);
   const env={...process.env,WMS_TEST_PROJECT_REF:project,WMS_TEST_RUNTIME_DB_URL:`postgresql://wms_app_runtime:fixture@db.${project}.supabase.co/postgres?sslmode=verify-full`,WMS_TEST_SUPABASE_URL:`https://${project}.supabase.co`,WMS_TEST_SUPABASE_ANON_KEY:'fixture',WMS_TEST_STUDENT_TOKEN:'fixture',WMS_TEST_ORGANIZER_TOKEN:'fixture',WMS_TEST_STUDENT_ID:actors.student,WMS_TEST_ORGANIZER_ID:actors.organizer};
   for(const value of [null,{...JSON.parse(original),sourceRevision:'0'.repeat(40)},{...JSON.parse(original),buildDigest:'0'.repeat(64)}]){
    if(value)await writeFile(receipt,JSON.stringify(value));else await rm(receipt,{force:true});
    await assert.rejects(exec(process.execPath,['--import',pathToFileURL(guard).href,'tools/poc-readonly.mjs',file],{cwd:copy,env,timeout:10000}),e=>e.code===2&&['BUILD_PROVENANCE_UNAVAILABLE','BUILD_PROVENANCE_MISMATCH'].includes(JSON.parse(e.stdout.trim()).code));
    await assert.rejects(access(attempt));
   }
   await writeFile(receipt,original);await run('build');await assert.rejects(access(receipt));
   assert.throws(()=>provenance.executionProvenance(),e=>e.code==='BUILD_PROVENANCE_UNAVAILABLE');
  });
 }finally{await rm(dir,{recursive:true,force:true})}
});
