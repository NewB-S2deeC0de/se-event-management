import {test} from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import {once,EventEmitter} from 'node:events';
import pg from 'pg';
import {createDatabase} from '../dist/config/db.js';
import {ordinaryServerError,observeConnection,trackConnection} from '../dist/config/connectionLifecycle.js';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function message(t,body){const b=Buffer.alloc(body.length+5);b.write(t);b.writeInt32BE(body.length+4,1);body.copy(b,5);return b;}
function ready(s,status='I'){s.write(message('Z',Buffer.from(status)))}
function row(s){
 const b=Buffer.alloc(28);b.writeInt16BE(1);b.write('runtime\0',2);b.writeInt32BE(16,16);b.writeInt16BE(1,20);b.writeInt32BE(-1,22);
 s.write(message('T',b));s.write(message('D',Buffer.from([0,1,0,0,0,1,116])));s.write(message('C',Buffer.from('SELECT 1\0')));ready(s);
}
async function fixture({closeDuringGuard=false}={}){
 const stats={connections:0,guards:0,rejections:0,early:0,closed:0};const sockets=new Set();
 const server=net.createServer(s=>{
  stats.connections++;sockets.add(s);s.on('close',()=>{sockets.delete(s);stats.closed++});s.on('error',()=>{});
  let buffer=Buffer.alloc(0),startup=true,recovering=false;
  s.on('data',data=>{buffer=Buffer.concat([buffer,data]);for(;;){
   if(startup){if(buffer.length<4||buffer.length<buffer.readInt32BE(0))return;buffer=buffer.subarray(buffer.readInt32BE(0));startup=false;s.write(message('R',Buffer.alloc(4)));ready(s);}
   else{if(buffer.length<5||buffer.length<buffer.readInt32BE(1)+1)return;const n=buffer.readInt32BE(1)+1,type=buffer.toString('ascii',0,1),sql=buffer.toString('utf8',5,n);buffer=buffer.subarray(n);
    if(type==='X'){s.end();return;}
    if(type!=='Q')continue;
    if(recovering)stats.early++;
    if(sql.includes('pg_catalog.pg_roles')){stats.guards++;if(closeDuringGuard&&stats.connections===1){s.destroy();return;}row(s);continue;}
    if(sql.includes('disconnect')){s.destroy();return;}
    if(sql.includes('hang'))continue;
    const match=sql.match(/reject_([0-9A-Z]{5})(?:_(FATAL|PANIC))?/);
    if(match){stats.rejections++;recovering=true;const severity=match[2]??'ERROR';s.write(message('E',Buffer.from(`S${severity}\0C${match[1]}\0Mfixture rejection\0\0`)));
      setTimeout(()=>{recovering=false;if(!s.destroyed)ready(s,sql.includes('unsafe')?'E':'I')},15);
    }else row(s);
   }
  }});
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const db=createDatabase(`postgresql://wms_app_runtime:fixture@127.0.0.1:${server.address().port}/test?sslmode=disable`,200);
 return{stats,db,async close(){await db.close();for(const s of sockets)s.destroy();await new Promise(r=>server.close(r))}};
}
test('R25-11 30 genuine business/constraint/cancel ErrorResponses reuse one connection after delayed idle ReadyForQuery',async()=>{
 const f=await fixture();try{
  for(let i=0;i<30;i++)await assert.rejects(f.db.query(`SELECT reject_${['W1001','W1013','23505','42501','57014'][i%5]}`),e=>e instanceof pg.DatabaseError);
  assert.equal((await f.db.query('SELECT healthy')).rows[0].runtime,true);
  assert.equal(f.stats.connections,1);assert.equal(f.stats.guards,1);assert.equal(f.stats.rejections,30);assert.equal(f.stats.early,0);
 }finally{await f.close()}
});
test('R25-11 fatal/class08/terminating/unsafe transaction/socket/timeout retire and replacement succeeds',async()=>{
 const f=await fixture();try{
  for(const sql of ['reject_08006','reject_08P01','reject_57P01_FATAL','reject_57P02_PANIC','reject_23505_unsafe','disconnect','hang']){
   const before=f.stats.connections;
   await assert.rejects(f.db.query(`SELECT ${sql}`));
   await f.db.query('SELECT healthy');assert.ok(f.stats.connections>before);
  }
  assert.equal(f.stats.early,0);
 }finally{await f.close()}
});
test('R25-11 SQLSTATE-shaped objects and EPIPE never imply genuine recoverable server errors',()=>{
 assert.equal(ordinaryServerError({code:'W1001',severity:'ERROR'}),false);
 for(const code of ['EPIPE','08006','57P01','ZZ999']){const e=new pg.DatabaseError('fixture',0,'error');e.code=code;e.severity='ERROR';assert.equal(ordinaryServerError(e),false)}
});
test('R25-11 pool release(true) exactly once waits actual end and removes lifecycle listeners (synthetic event ordering)',async()=>{
 const client=new EventEmitter();let releases=0;
 client.release=destroy=>{assert.equal(destroy,true);releases++;setTimeout(()=>client.emit('end'),15)};
 client.getTransactionStatus=()=>null;
 const life=observeConnection(client);let done=false;
 const retirement=life.retire().then(()=>{done=true});await wait(2);assert.equal(done,false);await retirement;life.dispose();assert.equal(releases,1);
 assert.equal(client.listenerCount('end')+client.listenerCount('error')+client.listenerCount('drain'),0);
 const already=new EventEmitter();already.release=()=>{};already.getTransactionStatus=()=>null;
 const observed=observeConnection(already);already.emit('end');await observed.retire();observed.dispose();
});

test('R25-11 connection end observed during preflight remains known before checkout observer attaches',async()=>{
 const client=new EventEmitter();let releases=0;client.release=()=>{releases++};client.getTransactionStatus=()=> 'I';
 trackConnection(client);client.emit('end');
 const observation=observeConnection(client);assert.equal(await observation.idleBefore(Date.now()+50),false);
 await observation.retire();observation.dispose();assert.equal(releases,1);assert.equal(client.listenerCount('end'),0);
});

test('R25-11 real socket failure during runtime-role preflight is handled and a fresh connection succeeds',async()=>{
 const f=await fixture({closeDuringGuard:true});try{
  await assert.rejects(f.db.query('SELECT healthy'));
  assert.equal((await f.db.query('SELECT healthy')).rows[0].runtime,true);
  assert.equal(f.stats.connections,2);
 }finally{await f.close()}
});
test('R25-11 forty concurrent expected rejections stay within default bounded pool without per-error reconnect',async()=>{
 const f=await fixture();try{
  await Promise.all(Array.from({length:40},()=>assert.rejects(f.db.query('SELECT reject_W1001'),e=>e instanceof pg.DatabaseError&&e.code==='W1001')));
  await f.db.query('SELECT healthy');
  assert.equal(f.stats.rejections,40);assert.ok(f.stats.connections<=10);assert.equal(f.stats.guards,f.stats.connections);assert.equal(f.stats.early,0);
 }finally{await f.close()}
});
