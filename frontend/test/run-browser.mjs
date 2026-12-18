// Secret-free local/CI orchestration. Never attaches to an existing browser/server.
import {spawn,execFileSync} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import net from 'node:net';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../',import.meta.url));
assert.equal(Number(process.versions.node.split('.')[0]),24,'Node24 required');
assert.equal(process.platform,'linux','Chromium harness currently verified on Linux');
const directory=await mkdtemp(join(tmpdir(),'wms-browser-'));
const children=[],log=[];
let stopping=false;
const stop=()=>{stopping=true;for(const child of children)if(child.exitCode===null&&child.signalCode===null)try{process.kill(-child.pid,'SIGTERM')}catch{}};
process.on('SIGTERM',stop);process.on('SIGINT',stop);
const globalTimer=setTimeout(stop,10*60*1000);
const env={PATH:process.env.PATH,HOME:process.env.HOME,LANG:'C.UTF-8',VITE_API_BASE_URL:'http://localhost:3000/api/v1',VITE_SUPABASE_URL:'https://auth.wms.test',VITE_SUPABASE_ANON_KEY:'fixture-only'};
function start(label,command,args,extra={}){
 const child=spawn(command,args,{cwd:root,env:{...env,...extra},detached:true,stdio:['ignore','pipe','pipe']});children.push(child);
 child.on('error',()=>{stopping=true});
 for(const stream of [child.stdout,child.stderr])stream.on('data',data=>{log.push(`${label}: ${data}`);if(log.join('').length>256000)log.shift()});
 return child;
}
function completed(child,ms=120000){return new Promise((resolve,reject)=>{
 const timer=setTimeout(()=>{try{process.kill(-child.pid,'SIGKILL')}catch{};reject(Error('Fixture command deadline'))},ms);
 child.once('error',error=>{clearTimeout(timer);reject(error)});
 child.once('close',code=>{clearTimeout(timer);code===0?resolve():reject(Error(`Fixture command exited ${code}`))});
})}
async function free(port){await new Promise((resolve,reject)=>{
 const server=net.createServer();server.once('error',()=>reject(Error(`Fixture port ${port} already occupied`)));server.listen(port,'127.0.0.1',()=>server.close(resolve));
})}
async function ready(url){for(let i=0;i<300;i++){if(stopping)throw Error("Fixture interrupted");try{const response=await fetch(url,{signal:AbortSignal.timeout(500)});if(response.ok)return}catch{}await new Promise(r=>setTimeout(r,100))}throw Error(`Fixture not ready: ${url}`)}
try{
 for(const port of [5174,5175,5176,5177,5178,5179,9223])await free(port);
 const vite=join(root,'node_modules/vite/bin/vite.js'),config='test/vite-fixture.config.ts';
 await completed(start('production negative build',process.execPath,[vite,'build','--config',config,'--outDir',join(directory,'dist'),'--emptyOutDir'],{VITE_WMS_ISSUE3_ENABLED:'false',VITE_USE_MOCK:'true',VITE_WMS_DEV_PREVIEW_ROLE:'organizer'}));
 for(const [port,gate,mock,role] of [[5174,'true','false',''],[5175,'false','false',''],[5176,'false','true',''],[5177,'false','true','organizer'],[5178,'false','true','student']])
  start(`vite ${port}`,process.execPath,[vite,'--config',config,'--host','127.0.0.1','--port',String(port),'--strictPort'],{VITE_WMS_ISSUE3_ENABLED:gate,VITE_USE_MOCK:mock,VITE_WMS_DEV_PREVIEW_ROLE:role});
 start('production preview',process.execPath,[vite,'preview','--config',config,'--host','127.0.0.1','--port','5179','--strictPort','--outDir',join(directory,'dist')]);
 const chrome=['chromium','chromium-browser','google-chrome','google-chrome-stable'].find(name=>{try{execFileSync('which',[name],{stdio:'ignore'});return true}catch{return false}});
 assert.ok(chrome,'A local Chromium executable is required; no silent skip');
 start('chromium',chrome,['--headless','--no-sandbox','--disable-gpu','--disable-background-networking','--disable-component-update','--disable-sync','--no-first-run','--remote-debugging-address=127.0.0.1','--remote-debugging-port=9223',`--user-data-dir=${join(directory,'profile')}`,'about:blank']);
 await Promise.all([5174,5175,5176,5177,5178,5179].map(port=>ready(`http://127.0.0.1:${port}`)));await ready('http://127.0.0.1:9223/json/version');
 for(const suite of ['browser-auth.mjs','browser-review.mjs','browser-integration.mjs','browser-wp0.mjs']){
  const child=start(suite,process.execPath,[`test/${suite}`]);child.stdout.on('data',chunk=>process.stdout.write(chunk));await completed(child,180000);
 }
 if(stopping)throw Error('Fixture interrupted');
 console.log(JSON.stringify({status:'PASS',scope:'four isolated Chromium suites; no remote runtime acceptance'}));
}catch(error){console.error(error.message);console.error(log.join('').slice(-20000));process.exitCode=1}
finally{
 for(const child of children.reverse())if(child.exitCode===null&&child.signalCode===null){
  await new Promise(resolve=>{const timer=setTimeout(()=>{try{process.kill(-child.pid,'SIGKILL')}catch{}},5000);child.once('close',()=>{clearTimeout(timer);resolve()});try{process.kill(-child.pid,'SIGTERM')}catch{clearTimeout(timer);resolve()}});
 }
 clearTimeout(globalTimer);process.off('SIGTERM',stop);process.off('SIGINT',stop);
 await rm(directory,{recursive:true,force:true});
}
