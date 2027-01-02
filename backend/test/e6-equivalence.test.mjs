import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {readFile} from 'node:fs/promises';
import {PROTECTED_PHASE_HASHES} from '../tools/portable-foundation-release.mjs';
import {analyzePayloadSet,compareE6Equivalence,evaluateEffectEquivalence} from '../tools/e6-equivalence.mjs';
import {sha256 as sqlSha} from '../tools/sql-statement-groups.mjs';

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

test('criterion evaluator requires executor context and exact external guard binding',()=>{
 const protectedPayloads=Object.fromEntries(['010','020','030','040'].map(phase=>[phase,'BEGIN;\nSET search_path = public, auth, extensions;\nSELECT 1;\nCOMMIT;\n']));
 const candidatePayloads=Object.fromEntries(['010','020','030','040'].map(phase=>[phase,'SET LOCAL search_path=pg_catalog;\nSELECT 1;\n']));
 const statementChecks=[];for(const phase of ['010','020','030','040']){const sourceHash=sqlSha('SELECT 1;');statementChecks.push({phase,ordinal:3,sha256:sourceHash,checkName:phase,checkpoint:`post-${phase}`,checkpointOrder:1,execution:'after-payload'});}
 const guardPackage={manifest:{statementMap:{completeStatementCoverage:true},transactionContext:Object.fromEntries(['010','020','030','040'].map(phase=>[phase,{executorOwnsTransaction:true,searchPath:'pg_catalog'}]))},statementChecks};
 const qualified=evaluateEffectEquivalence({protectedPayloads,candidatePayloads,protectedPostcleanup:'SELECT 1;\n',candidatePostcleanup:'SELECT 1;\n',guardPackage});assert.equal(qualified.status,'SEMANTIC_EQUIVALENCE_QUALIFIED');assert.equal(qualified.securityCriteria.allHistoricalStatementsMapped,true);assert.equal(qualified.securityCriteria.transactionBoundariesVerified,true);
 const blocked=evaluateEffectEquivalence({protectedPayloads,candidatePayloads,protectedPostcleanup:'SELECT 1;\n',candidatePostcleanup:'SELECT 2;\n',guardPackage:{...guardPackage,manifest:{...guardPackage.manifest,transactionContext:{}}}});assert.equal(blocked.status,'EFFECT_EQUIVALENCE_BLOCKED');assert.ok(blocked.unresolved.some(item=>item.reason.includes('transaction')));
});
