import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {checkoutRevision,executionProvenance} from '../tools/build-provenance.mjs';
test('U28-02 executing clean checkout and actual build bytes must match recorded provenance',()=>{
 const receipt=new URL('../dist/.wms-build-provenance.json',import.meta.url),extra=new URL('../dist/provenance-unit-fixture.txt',import.meta.url);
 const original=readFileSync(receipt,'utf8');
 // On development dirty trees the production runner correctly fails closed.
 if(JSON.parse(original).dirty){assert.throws(()=>executionProvenance(),e=>e.code==='BUILD_PROVENANCE_MISMATCH');return}
 assert.equal(executionProvenance().sourceRevision,checkoutRevision());
 try{
  for(const field of ['sourceRevision','sourceDigest','buildDigest']){
   writeFileSync(receipt,JSON.stringify({...JSON.parse(original),[field]:'0'.repeat(64)}));
   assert.throws(()=>executionProvenance(),e=>e.code==='BUILD_PROVENANCE_MISMATCH');
  }
  writeFileSync(receipt,original);writeFileSync(extra,'changed actual executing build');
  assert.throws(()=>executionProvenance(),e=>e.code==='BUILD_PROVENANCE_MISMATCH');
 }finally{writeFileSync(receipt,original);try{unlinkSync(extra)}catch{}}
 assert.equal(executionProvenance().sourceRevision,checkoutRevision());
});
