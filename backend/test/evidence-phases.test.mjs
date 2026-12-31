import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {localEvidence} from './support/r2-evidence.mjs';
import {fingerprint} from '../tools/strict-manifest.mjs';
import {
 historicalSourceProvenance,
 makeLifecycle,
 validateLifecycle,
 verifyHistoricalTransitionSources,
} from '../tools/evidence-phases.mjs';

const fixture=JSON.parse(readFileSync(new URL('./fixtures/r2-local-policy.json',import.meta.url),'utf8'));
const plan={policy:'B',owner:'wms_test_owner',deployer:'wms_test_deployer',grantor:'supabase_admin',maintenanceBoundary:true,realtimeAcceptance:null};
const source='b3520cf57765a35c46e5a8489c839fcb9a7bce16';
const historicalHashes=Object.fromEntries(Object.entries(historicalSourceProvenance).map(([name,entry])=>[name,entry.sha256]));

test('historical lifecycle source bytes are explicitly Git-verified while semantic projections remain strict',()=>{
 const base=localEvidence(structuredClone(fixture.pre),structuredClone(fixture.post));
 const lifecycle=makeLifecycle(base.evidencePacket.lifecycle.e1.policy,base.evidencePacket.lifecycle.e1.observationSha256,{bootstrapPlan:plan,transitionSources:historicalHashes});
 const checked=verifyHistoricalTransitionSources(lifecycle.plan.transitionSources,{currentSource:source});
 assert.equal(checked.status,'HISTORICAL_TRANSITION_SOURCES_VERIFIED');
 assert.equal(checked.entries.length,7);
 assert.ok(checked.entries.some(entry=>entry.name==='manifest-evidence.mjs'&&entry.changed));
 validateLifecycle(lifecycle,{e1Policy:base.evidencePacket.lifecycle.e1.policy,e1RawSha:base.evidencePacket.lifecycle.e1.observationSha256,policy:'B',purpose:'E4',transitionSources:checked.recorded});

 const wrongSourceHash={...historicalHashes,'manifest-evidence.mjs':'0'.repeat(64)};
 assert.throws(()=>verifyHistoricalTransitionSources(wrongSourceHash,{currentSource:source}),/HISTORICAL_SOURCE_BYTES_MISMATCH/);

 const alteredProjection=structuredClone(lifecycle);
 alteredProjection.e4After.policy.functions[0].definition+=' altered';
 assert.throws(()=>validateLifecycle(alteredProjection,{e1Policy:base.evidencePacket.lifecycle.e1.policy,e1RawSha:base.evidencePacket.lifecycle.e1.observationSha256,policy:'B',purpose:'E4',transitionSources:checked.recorded}),/E2_PLAN_DIGEST|PHASE_PLAN_DRIFT/);

 const alteredPlan=structuredClone(lifecycle);
 alteredPlan.plan.realtimeAcceptance={tampered:true};
 alteredPlan.planSha256=fingerprint(alteredPlan.plan);
 assert.throws(()=>validateLifecycle(alteredPlan,{e1Policy:base.evidencePacket.lifecycle.e1.policy,e1RawSha:base.evidencePacket.lifecycle.e1.observationSha256,policy:'B',purpose:'E4',transitionSources:checked.recorded}),/PHASE_SOURCE_TRANSITION_OR_KIND/);
});
