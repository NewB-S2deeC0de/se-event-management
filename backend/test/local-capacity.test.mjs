import {test} from 'node:test';
import assert from 'node:assert/strict';
import {localCapacity} from '../tools/local-capacity.mjs';
test('WP5 loopback-only 50-request scheduler harness preserves admission bounds',async()=>{
 const result=await localCapacity();assert.equal(result.status,'PASS LOCAL');assert.equal(result.success+result.rejected,50);assert.ok(result.maxActive<=2&&result.maxQueued<=2);assert.equal(result.productionCapacity,'NOT VERIFIED');
});
