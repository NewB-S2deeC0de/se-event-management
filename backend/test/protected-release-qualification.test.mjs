import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateQualificationDecision} from '../tools/protected-release-qualification.mjs';

test('qualification decision is source-bound and cannot become release authorization by flag change',()=>{
 const hashes={guardManifestSha256:'a'.repeat(64),effectEvidenceSha256:'b'.repeat(64),qualificationReportSha256:'c'.repeat(64),ciEvidenceSha256:'d'.repeat(64)};
 const decision={format:'wms-protected-release-qualification/v1',status:'QUALIFIED_PENDING_RELEASE_DECISION',source:'a'.repeat(40),promotionSource:'b'.repeat(40),releaseAuthorized:false,qualificationOnly:true,...hashes};
 assert.equal(validateQualificationDecision(decision,{source:decision.source,promotionSource:decision.promotionSource,...hashes}),decision);
 assert.throws(()=>validateQualificationDecision({...decision,releaseAuthorized:true},{source:decision.source,promotionSource:decision.promotionSource,...hashes}),/QUALIFICATION_DECISION_INVALID/);
 assert.throws(()=>validateQualificationDecision({...decision,effectEvidenceSha256:'0'.repeat(64)},{source:decision.source,promotionSource:decision.promotionSource,...hashes}),/QUALIFICATION_DECISION_BINDING/);
});
