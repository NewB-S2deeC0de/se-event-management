// Offline qualification decision for a protected release package.
// Qualification proves that the supplied evidence is internally consistent;
// it never changes an approval flag and can never authorize the real executor.
import {createHash} from 'node:crypto';
import {lstat,readFile,realpath,writeFile,mkdir} from 'node:fs/promises';
import {dirname,resolve,sep} from 'node:path';
import {loadProtectedGuardPackage} from './protected-release-adapter.mjs';

const sha=value=>createHash('sha256').update(value).digest('hex');
const hex=value=>typeof value==='string'&&/^[a-f0-9]{64}$/u.test(value);
const fail=code=>{throw Object.assign(new Error(code),{code})};

async function protectedJson(path){
 if(typeof path!=='string'||!path.startsWith('/')||path.includes(`${sep}.git${sep}`))fail('QUALIFICATION_EVIDENCE_PATH_REQUIRED');
 const stat=await lstat(path).catch(()=>fail('QUALIFICATION_EVIDENCE_MISSING'));
 if(stat.isSymbolicLink()||!stat.isFile()||(stat.mode&0o022)!==0||(process.getuid&&stat.uid!==process.getuid()))fail('QUALIFICATION_EVIDENCE_UNTRUSTED');
 const actual=await realpath(path);return {path:actual,bytes:await readFile(actual)};
}

export function validateQualificationDecision(decision,{source,promotionSource,guardManifestSha256,effectEvidenceSha256,qualificationReportSha256,ciEvidenceSha256}={}){
 if(!decision||decision.format!=='wms-protected-release-qualification/v1'||decision.status!=='QUALIFIED_PENDING_RELEASE_DECISION'||decision.source!==source||decision.promotionSource!==promotionSource||decision.releaseAuthorized!==false||decision.qualificationOnly!==true)fail('QUALIFICATION_DECISION_INVALID');
 for(const [actual,expected] of [[decision.guardManifestSha256,guardManifestSha256],[decision.effectEvidenceSha256,effectEvidenceSha256],[decision.qualificationReportSha256,qualificationReportSha256],[decision.ciEvidenceSha256,ciEvidenceSha256]])if(!hex(actual)||actual!==expected)fail('QUALIFICATION_DECISION_BINDING');
 return decision;
}

export async function qualifyProtectedRelease({guardDirectory,source,promotionSource,target,effectEvidence,qualificationReport,ciEvidence,artifactHashes={}}={}){
 const guard=await loadProtectedGuardPackage({directory:guardDirectory,source,promotionSource,target});
 if(guard.manifest.approvalStatus!=='UNAPPROVED'||guard.manifest.releaseAuthorized!==false||guard.trust.approvalStatus!=='UNAPPROVED'||guard.trust.releaseAuthorized!==false)fail('QUALIFICATION_GUARD_MUST_REMAIN_UNAPPROVED');
 if(!effectEvidence||effectEvidence.source!==source||effectEvidence.currentSource!==promotionSource||effectEvidence.status!=='SEMANTIC_EQUIVALENCE_QUALIFIED')fail('QUALIFICATION_EFFECT_EVIDENCE_REQUIRED');
 if(!qualificationReport||qualificationReport.source!==source||qualificationReport.status!=='PASS_LOCAL_ONLY'||qualificationReport.qualificationScope!=='LOCAL_SYNTHETIC_QUALIFICATION'||qualificationReport.hostedMutation!==false)fail('QUALIFICATION_REPORT_REQUIRED');
 if(!ciEvidence||ciEvidence.source!==promotionSource||ciEvidence.status!=='PASS'||!Array.isArray(ciEvidence.workflows)||!ciEvidence.workflows.length||ciEvidence.workflows.some(item=>item?.head!==promotionSource||item?.status!=='PASS'))fail('QUALIFICATION_CI_REQUIRED');
 for(const [path,expected] of Object.entries(artifactHashes)){if(!hex(expected))fail('QUALIFICATION_ARTIFACT_HASH_REQUIRED');const evidence=await protectedJson(path);if(sha(evidence.bytes)!==expected)fail('QUALIFICATION_ARTIFACT_HASH_MISMATCH');}
 const effectEvidenceSha256=sha(Buffer.from(JSON.stringify(effectEvidence)));const qualificationReportSha256=sha(Buffer.from(JSON.stringify(qualificationReport)));const ciEvidenceSha256=sha(Buffer.from(JSON.stringify(ciEvidence)));
 const decision={format:'wms-protected-release-qualification/v1',status:'QUALIFIED_PENDING_RELEASE_DECISION',source,promotionSource,target,guardManifestSha256:guard.manifestSha256,guardApprovalStatus:guard.manifest.approvalStatus,guardReleaseAuthorized:guard.manifest.releaseAuthorized,effectEvidenceSha256,qualificationReportSha256,ciEvidenceSha256,artifactHashes:{...artifactHashes},releaseAuthorized:false,qualificationOnly:true,technicalGates:['exact source/target binding','loader-compatible external guard package','complete statement-to-checkpoint map','semantic effect-equivalence evidence','local A/B/C/D qualification','exact-head CI'],blockedUntil:['independent release decision','approved protected guard package','protected execution authorization'],generatedAt:new Date().toISOString()};
 validateQualificationDecision(decision,{source,promotionSource,guardManifestSha256:guard.manifestSha256,effectEvidenceSha256,qualificationReportSha256,ciEvidenceSha256});
 return Object.freeze({decision,guard,decisionSha256:sha(Buffer.from(JSON.stringify(decision))) });
}

export async function writeQualificationDecision(path,decision){
 const absolute=resolve(path);await mkdir(dirname(absolute),{recursive:true,mode:0o700});await writeFile(absolute,`${JSON.stringify(decision,null,2)}\n`,{encoding:'utf8',mode:0o600,flag:'wx'});return absolute;
}
