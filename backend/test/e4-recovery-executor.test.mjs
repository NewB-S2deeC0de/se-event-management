import assert from 'node:assert/strict';
import test from 'node:test';
import {runHostedPhaseExecutor} from '../tools/hosted-phase-executor.mjs';

test('E5 recovery CLI rejects a predecessor without a protected package before connecting',async()=>{
 const source='c'.repeat(40), recovery=Buffer.from('{"format":"wms-e4-commit-recovery/v1"}'), files=new Map([['a',Buffer.from('{}')],['m',Buffer.from('{}')],['p',Buffer.from('{}')],['art',Buffer.from('{}')],['e4',recovery],['env',Buffer.from('')],['ca',Buffer.from('')]]);
 let connected=false,out;
 const code=await runHostedPhaseExecutor(['--e5-observe','a','m','p','art','e4','env','ca',source,'out'],{
  load:async p=>files.get(p),nodeVersion:'24.24.0',env:{},checkout:()=>({revision:source,dirty:''}),connect:()=>{connected=true;},write:s=>{out=JSON.parse(s);},nowFn:()=>Date.parse('2026-12-29T12:00:00Z'),localFixture:true,
 });
 assert.equal(code,2);assert.equal(out.code,'RECOVERY_CONTEXT_REQUIRED');assert.equal(connected,false);
});
