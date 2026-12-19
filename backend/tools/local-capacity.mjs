// Fixture-only scheduler/latency preparation. Does NOT accept a target URL.
import {createServer} from 'node:http';
import {once} from 'node:events';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {BoundedScheduler} from '../dist/shared/resources/bannerBudget.js';
export async function localCapacity(){
 const scheduler=new BoundedScheduler(2,2,2000);let active=0,maxActive=0,maxQueued=0;
 const server=createServer(async(req,res)=>{
  req.resume();
  try{const running=scheduler.run(async()=>{maxActive=Math.max(maxActive,++active);try{await new Promise(r=>setTimeout(r,80));res.end('fixture')}finally{active--}});maxQueued=Math.max(maxQueued,scheduler.snapshot().queued);await running}
  catch{res.statusCode=500;res.end('fixture-overload')}
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 try{
  const start=performance.now();const requests=await Promise.all(Array.from({length:50},async()=>{const at=performance.now(),response=await fetch(`http://127.0.0.1:${server.address().port}`,{method:'POST'});await response.text();return{status:response.status,ms:performance.now()-at}}));
  assert.ok(maxActive<=2&&maxQueued<=2);assert.deepEqual(scheduler.snapshot(),{active:0,queued:0});
  const times=requests.map(x=>x.ms).sort((a,b)=>a-b);
  return {status:'PASS LOCAL',scope:'scheduler fixture only, not FIFO/production capacity',requests:50,success:requests.filter(x=>x.status===200).length,rejected:requests.filter(x=>x.status===500).length,maxActive,maxQueued,p95Ms:Math.round(times[47]),elapsedMs:Math.round(performance.now()-start),productionCapacity:'NOT VERIFIED'};
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r))}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv.length!==2)throw Error('No external targets accepted');console.log(JSON.stringify(await localCapacity()));
}
