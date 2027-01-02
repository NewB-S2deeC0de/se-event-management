import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {readFile} from 'node:fs/promises';
import {PROTECTED_PHASE_HASHES} from '../tools/portable-foundation-release.mjs';
import {analyzePayloadSet,compareE6Equivalence} from '../tools/e6-equivalence.mjs';

const root=resolve(new URL('../..',import.meta.url).pathname);
async function payloads(){return Object.fromEntries(await Promise.all(['010','020','030','040'].map(async phase=>[phase,await readFile(join(root,'database/promotions/issue3-foundation',`${phase}.sql`),'utf8')])));}

test('e6 equivalence reports actual candidate group hashes and complete coverage',async()=>{
 const analysis=analyzePayloadSet(await payloads());
 for(const phase of Object.values(analysis)){assert.equal(phase.coverage.complete,true);assert.equal(phase.sha256.length,64);assert.ok(Object.values(phase.groups).every(group=>group.sha256.length===64));}
});

test('e6 equivalence blocks when protected phase bytes are unavailable',async()=>{
 const result=await compareE6Equivalence({candidatePayloads:await payloads(),protectedDirectory:'/tmp/no-such-protected-e6'});
 assert.equal(result.status,'BLOCKED_PROTECTED_BYTES_MISSING');assert.equal(result.protectedBytesAvailable,false);assert.equal(result.expectedProtectedPhaseSha256['010'],PROTECTED_PHASE_HASHES['010']);
});

test('e6 equivalence rejects substituted protected bytes instead of treating them as evidence',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'e6-equivalence-negative-'));try{
  const current=await payloads();for(const phase of ['010','020','030','040'])await writeFile(join(dir,`${phase}.sql`),current[phase],{mode:0o600});
  const result=await compareE6Equivalence({candidatePayloads:current,protectedDirectory:dir});assert.equal(result.status,'BLOCKED_PROTECTED_HASH_MISMATCH');assert.equal(result.protectedBytesAvailable,false);
 }finally{await rm(dir,{recursive:true,force:true});}
});
