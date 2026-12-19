import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import net from 'node:net';
import {once} from 'node:events';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
test('WP5 real default-off server process drains healthy request and exits on SIGTERM without credentials',async()=>{
 const reservation=net.createServer();reservation.listen(0,'127.0.0.1');await once(reservation,'listening');const port=reservation.address().port;await new Promise(r=>reservation.close(r));
 const child=spawn(process.execPath,['dist/server.js'],{cwd:new URL('../',import.meta.url),env:{PATH:process.env.PATH,PORT:String(port),WMS_ISSUE3_ENABLED:'false'},stdio:['ignore','pipe','pipe']});
 const exit=once(child,'exit');let log='';child.stdout.on('data',x=>log+=x);child.stderr.on('data',x=>log+=x);
 const deadline=setTimeout(()=>child.kill('SIGKILL'),15000);
 try{
  let healthy=false;for(let i=0;i<100;i++){try{const response=await fetch(`http://127.0.0.1:${port}/health`,{signal:AbortSignal.timeout(200)});if(response.status===200){healthy=true;await response.text();break}}catch{}await wait(50)}
  assert.equal(healthy,true);child.kill('SIGTERM');const [code,signal]=await exit;assert.equal(code,0);assert.equal(signal,null);assert.ok(!/postgresql:|Bearer|service.role/i.test(log));
 }finally{clearTimeout(deadline);if(child.exitCode===null&&child.signalCode===null){child.kill('SIGKILL');await exit}}
});
