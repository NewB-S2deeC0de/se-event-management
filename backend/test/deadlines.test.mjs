import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { once } from 'node:events';
import express from 'express';
import { withBannerInput } from '../dist/modules/workshop-management/banner.js';
import { bannerRequestBudget } from '../dist/shared/resources/bannerBudget.js';
import { createSupabaseServices } from '../dist/config/supabase.js';
import { createBannerStorage } from '../dist/modules/workshop-management/storage.js';
import { createWorkshopService } from '../dist/modules/workshop-management/service.js';
import { MutationFailure } from '../dist/modules/workshop-management/repository.js';
import { ApiError } from '../dist/middleware/errorHandler.js';
import { createDatabase } from '../dist/config/db.js';
import { abortActiveTransports } from '../dist/shared/transport/fetch.js';
import { readBoundedBody } from '../dist/shared/transport/body.js';
import { milliseconds } from '../dist/config/deadlines.js';
import fixtures from './fixtures/banner-images.json' with {type:'json'};
const wait = ms => new Promise(r=>setTimeout(r,ms));
async function until(fn) {for(let i=0;i<100;i++){if(fn())return;await wait(10)}assert.fail('transport did not settle');}
async function listen(server) {server.listen(0,'127.0.0.1');await once(server,'listening');return `http://127.0.0.1:${server.address().port}`;}
async function stop(server) {server.closeAllConnections?.();await new Promise(r=>server.close(r));}
const file={bytes:Buffer.from(fixtures.png,'base64'),mime:'image/png',extension:'png'};

test('R25-07 real multipart idle/total deadlines and disconnect stop work; scheduler recovers', async()=>{
  const app=express();let calls=0;
  app.post('/',withBannerInput(async(_req,res)=>{calls++;res.json({ok:true})},{total:180,idle:70}));
  app.use((e,_req,res,_next)=>{if(!res.destroyed)res.status(e.status??500).json({error:{code:e.code??'INTERNAL_ERROR'}})});
  const server=http.createServer(app),base=await listen(server);
  function partial(trickle=false,disconnect=false){return new Promise(resolve=>{
    const req=http.request(base,{method:'POST',headers:{'content-type':'multipart/form-data; boundary=x'}},res=>{res.resume();res.on('end',()=>resolve(res.statusCode))});
    const finish=()=>{clearInterval(timer);resolve('closed')};req.on('error',finish);req.on('close',finish);
    req.write('--x\r\nContent-Disposition: form-data; name="file"; filename="a.png"\r\nContent-Type: image/png\r\n\r\n');
    const timer=trickle?setInterval(()=>req.write('a'),20):undefined;
    if(disconnect)setTimeout(()=>req.destroy(),20);
  })}
  try {
    await Promise.all([partial(),partial(true)]);
    await until(()=>bannerRequestBudget.snapshot().active===0);
    assert.equal(calls,0);
    await partial(false,true);await until(()=>bannerRequestBudget.snapshot().active===0);
    const form=new FormData();form.append('file',new Blob([file.bytes],{type:file.mime}),'ok.png');
    const response=await fetch(base,{method:'POST',body:form});assert.equal(response.status,200);
    await response.text();assert.equal(calls,1);
    assert.deepEqual(bannerRequestBudget.snapshot(),{active:0,queued:0});
  } finally {await stop(server)}
});

test('R25-08 locked Storage SDK uses real abort for upload/partial response/cleanup; uncertain objects retained',async()=>{
  let uploads=0,deletes=0,closed=0,mode='upload-hang';
  const server=http.createServer((req,res)=>{
    req.resume();req.on('end',()=>{
      res.on('close',()=>{if(!res.writableFinished)closed++});
      if(req.method==='DELETE'){deletes++;res.writeHead(200,{'content-type':'application/json'});res.write('[');return;}
      uploads++;
      res.writeHead(200,{'content-type':'application/json'});
      if(mode==='upload-hang')res.write('{'); // object may already be stored, response body stalls
      else res.end(JSON.stringify({Key:'b/path',Id:'fixture'}));
    });
  });
  const base=await listen(server);
  const storage=createBannerStorage(createSupabaseServices({url:base,serverKey:'fixture-only',bannerBucket:'b',transportBounds:{upload:100,cleanup:60,auth:100}}));
  const notices=[];let dbCalls=0;
  const repo={setBanner:async()=>{dbCalls++;throw new MutationFailure(new ApiError(403,'FORBIDDEN','denied'),true)}};
  const service=createWorkshopService(repo,storage,n=>notices.push(n));
  try {
    await assert.rejects(bannerRequestBudget.run(()=>service.banner('actor','1',file)),e=>e.status===500);
    await until(()=>closed===1);assert.equal(uploads,1);assert.equal(dbCalls,0);assert.equal(deletes,0);
    assert.equal(notices.at(-1).reason,'upload-uncertain');
    mode='ok';await assert.rejects(service.banner('actor','1',file),e=>e.status===403);
    await until(()=>closed===2);assert.equal(deletes,1);assert.equal(notices.at(-1).reason,'cleanup-failed');
    assert.deepEqual(bannerRequestBudget.snapshot(),{active:0,queued:0});
    // Abort/disconnect before or during upload must not begin the DB stage.
    const controller=new AbortController();mode='upload-hang';
    const pending=service.banner('actor','1',file,controller.signal);
    await until(()=>uploads===3);controller.abort();await assert.rejects(pending);
    assert.equal(dbCalls,1);
    const last=service.banner('actor','1',file);
    await until(()=>uploads===4);abortActiveTransports();await assert.rejects(last);
    assert.equal(dbCalls,1);assert.equal(deletes,1);
  } finally {await stop(server)}
});

test('R25-08 HTTP disconnect aborts live SDK upload and retains permit until transport settles',async()=>{
  let started=0,closed=0,dbCalls=0;
  const provider=http.createServer((req,res)=>{req.resume();req.on('end',()=>{
    started++;res.on('close',()=>closed++);res.writeHead(200,{'content-type':'application/json'});res.write('{');
  })});
  const url=await listen(provider);
  const notices=[];
  const storage=createBannerStorage(createSupabaseServices({url,serverKey:'fixture-only',bannerBucket:'b',transportBounds:{upload:2000,cleanup:100,auth:100}}));
  const service=createWorkshopService({setBanner:async()=>{dbCalls++;throw Error('must not execute')}},storage,n=>notices.push(n));
  const app=express();
  app.post('/',withBannerInput(async(_req,res)=>{
    await service.banner('actor','1',res.locals.banner,res.locals.bannerSignal);
    res.end();
  }));
  app.use((_e,_req,res,_next)=>{if(!res.destroyed)res.status(500).end()});
  const server=http.createServer(app),base=await listen(server);
  try {
    const form=new FormData();form.append('file',new Blob([file.bytes],{type:file.mime}),'ok.png');
    const body=new Request(base,{method:'POST',body:form});
    const req=http.request(base,{method:'POST',headers:Object.fromEntries(body.headers)});
    req.on('error',()=>{});req.end(Buffer.from(await body.arrayBuffer()));
    await until(()=>started===1);assert.equal(bannerRequestBudget.snapshot().active,1);
    req.destroy();await until(()=>closed===1&&bannerRequestBudget.snapshot().active===0);
    assert.equal(dbCalls,0);assert.equal(notices.at(-1).reason,'upload-uncertain');
  }finally{await stop(server);await stop(provider)}
});
test('R25-08 disconnect during RPC does not abandon confirmed-rollback cleanup',async()=>{
  let rejectRpc,cleaned=0;
  const notices=[];
  const service=createWorkshopService({setBanner:()=>new Promise((_r,reject)=>{rejectRpc=reject})},{
    upload:async()=>{},remove:async()=>{cleaned++},publicUrl:()=>null,
  },n=>notices.push(n));
  const signal=new AbortController();
  const pending=bannerRequestBudget.run(()=>service.banner('actor','1',file,signal.signal));
  await until(()=>!!rejectRpc);signal.abort();assert.equal(bannerRequestBudget.snapshot().active,1);
  rejectRpc(new MutationFailure(new ApiError(403,'FORBIDDEN','denied'),true));
  await assert.rejects(pending,e=>e.status===403);assert.equal(cleaned,1);assert.deepEqual(notices,[]);
  assert.equal(bannerRequestBudget.snapshot().active,0);
});

// A controlled PostgreSQL wire peer exercises the real node-postgres socket,
// not SQL/Foundation or real database/pooler cancellation/rollback semantics.
function message(type,body){const b=Buffer.alloc(5+body.length);b.write(type);b.writeInt32BE(body.length+4,1);body.copy(b,5);return b;}
function ready(socket){socket.write(message('Z',Buffer.from('I')))}
function runtimeRow(socket){
  const desc=Buffer.alloc(2+8+18);desc.writeInt16BE(1);desc.write('runtime\0',2);desc.writeInt32BE(16,16);desc.writeInt16BE(1,20);desc.writeInt32BE(-1,22);
  socket.write(message('T',desc));socket.write(message('D',Buffer.from([0,1,0,0,0,1,116])));
  socket.write(message('C',Buffer.from('SELECT 1\0')));ready(socket);
}
test('R25-08 pg query deadline retires actual socket and never reuses uncertain connection',async()=>{
  let connections=0,closed=0,hangs=0;
  const sockets=new Set();
  const server=net.createServer(socket=>{
    connections++;sockets.add(socket);socket.on('close',()=>{closed++;sockets.delete(socket)});
    let pending=Buffer.alloc(0),startup=true;
    socket.on('data',chunk=>{
      pending=Buffer.concat([pending,chunk]);
      for(;;){
        if(startup){if(pending.length<4||pending.length<pending.readInt32BE(0))return;
          pending=pending.subarray(pending.readInt32BE(0));startup=false;socket.write(message('R',Buffer.alloc(4)));ready(socket);
        }else{
          if(pending.length<5||pending.length<pending.readInt32BE(1)+1)return;
          const length=pending.readInt32BE(1)+1,kind=pending.toString('ascii',0,1),body=pending.subarray(5,length);pending=pending.subarray(length);
          if(kind==='X'){socket.end();return;}
          if(kind==='Q'){if(body.toString().includes('hung'))hangs++;else runtimeRow(socket);}
        }
      }
    });
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const db=createDatabase(`postgresql://wms_app_runtime:fixture@127.0.0.1:${server.address().port}/test?sslmode=disable`,100);
  try {
    await assert.rejects(db.query('SELECT hung_possible_commit'),/timeout/i);
    await until(()=>closed===1);assert.equal(hangs,1);
    const result=await db.query('SELECT healthy');assert.equal(result.rows[0].runtime,true);assert.equal(connections,2);
  } finally {await db.close();for(const s of sockets)s.destroy();await new Promise(r=>server.close(r))}
});
test('R25-07/08 deadline configuration rejects zero, infinite, negative and out-of-range budgets',()=>{
  for(const n of [0,-1,Infinity,NaN,120001,''])assert.throws(()=>milliseconds(n,1));
  assert.equal(milliseconds(undefined,15000),15000);
});


test('T28-02 multipart overflow discard is byte/time bounded and retains admission until actual close',async()=>{
 const app=express();let calls=0;
 app.post('/',async(req,res,next)=>{try{await bannerRequestBudget.run(()=>readBoundedBody(req,res,64,{total:180,idle:70}));calls++;res.json({ok:true})}catch(e){next(e)}});
 app.use((e,_req,res,_next)=>{if(!res.destroyed)res.status(e.status??500).json({error:{code:e.code??'INTERNAL_ERROR'}})});
 const server=http.createServer(app),base=await listen(server);
 try{
  const full=await fetch(base,{method:'POST',body:Buffer.alloc(96)});assert.equal(full.status,413);assert.equal((await full.json()).error.code,'FILE_TOO_LARGE');
  // Beyond the finite discard cap is explicitly a transport abort, no promised HTTP status.
  const closed=new Promise(resolve=>{
   const req=http.request(base,{method:'POST'},res=>{res.resume();res.once('end',()=>resolve('response'))});
   req.on('error',e=>resolve(e.code));req.end(Buffer.alloc(200));
  });
  assert.notEqual(await closed,'response');await until(()=>bannerRequestBudget.snapshot().active===0);
  let request;const stalled=new Promise(resolve=>{
   request=http.request(base,{method:'POST'},res=>{res.resume();res.once('end',()=>resolve('response'))});request.on('error',e=>resolve(e.code));request.on('close',()=>resolve('closed'));request.write(Buffer.alloc(65));
  });
  await until(()=>bannerRequestBudget.snapshot().active===1);assert.equal(calls,0);
  assert.notEqual(await stalled,'response');await until(()=>bannerRequestBudget.snapshot().active===0);request.destroy();
  assert.equal(calls,0);assert.deepEqual(bannerRequestBudget.snapshot(),{active:0,queued:0});
 }finally{await stop(server)}
});
