import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,symlink,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {inspectReadinessV2} from '../tools/readiness-v2.mjs';
import {REQUIRED_EVIDENCE,REQUIRED_ROUTINES} from '../tools/readiness.mjs';
import {BASELINE_HASHES,SOURCE_PATHS} from '../tools/portable-foundation-release.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex');
const root=fileURLToPath(new URL('../../',import.meta.url));

async function fixture(dir,overrides={}){
 const commit='f'.repeat(40),project='abcdefghijklmnopqrst';
 const target={project,transport:'direct',databaseHost:`db.${project}.supabase.co`,databasePort:'5432',tlsPolicy:'verify-full'};
 const env={WMS_TEST_PROJECT_REF:project,WMS_TEST_SUPABASE_URL:`https://${project}.supabase.co`,WMS_TEST_RUNTIME_DB_URL:`postgresql://wms_app_runtime@db.${project}.supabase.co/postgres?sslmode=verify-full`,WMS_TEST_BANNER_BUCKET:'wms-issue3-test-banners'};
 const review={format:'wms-review-record/v1',id:'reviewer-local',role:'qualification-reviewer',relationship:'LOCAL_QUALIFICATION',reviewedAt:'2027-01-01T00:00:00Z',commit,target,decision:'REVIEWED'};
 const reviewBytes=`${JSON.stringify(review)}\n`;await writeFile(join(dir,'review.json'),reviewBytes,{mode:0o600});const reviewRef={id:review.id,role:review.role,relationship:review.relationship,reviewedAt:review.reviewedAt,recordPath:'review.json',recordSha256:hash(reviewBytes)};
 const phaseSourceHashes={};const phaseSourcePaths={};for(const phase of ['010','020','030','040']){const name=`phase-${phase}.sql`;const bytes=await readFile(join(root,SOURCE_PATHS[phase]));await writeFile(join(dir,name),bytes,{mode:0o600});phaseSourcePaths[phase]=name;phaseSourceHashes[phase]=hash(bytes);assert.equal(phaseSourceHashes[phase],BASELINE_HASHES[phase]);}
 const packageBytes=`${JSON.stringify({format:'wms-portable-foundation-release/v1',status:'INACTIVE_CANDIDATE',source:'f9703b251b4a8db8ac46be99207cd1043061f56b',promotionSource:commit,activeMigrationPath:false,releaseAuthorized:false,phases:Object.fromEntries(['010','020','030','040'].map((phase,index)=>[phase,{sourceSha256:phaseSourceHashes[phase]}]))})}\n`;await writeFile(join(dir,'candidate-package.json'),packageBytes,{mode:0o600});
 const sourceBinding={historicalSource:'f9703b251b4a8db8ac46be99207cd1043061f56b',currentCommit:commit,relation:'EXACT_CURRENT_SOURCE',candidatePackagePath:'candidate-package.json',candidatePackageSha256:hash(packageBytes),phaseSourcePaths,phaseSourceHashes,target};
 const make=(id,status='PASS')=>{const format=['foundation-clean','foundation-upgrade'].includes(id)?'wms-portable-qualification/v1':'wms-criterion-evidence/v1';const content={format,evidenceGroup:id,status:'PASS_LOCAL_ONLY',commit,target,observedAssertions:[`${id}: reviewed assertion`]};const bytes=`${JSON.stringify(content)}\n`;const path=`${id}.json`;const mappingContent={format:'wms-effect-mapping/v1',criterionId:id,currentSource:commit,originalSource:commit,target,relation:'EXACT_CURRENT_SOURCE',effectRelation:'LOCAL_DISPOSABLE_EFFECT_ASSERTIONS',statementGroups:[`${id}: actual fixture assertion`],assertionDigest:hash(`${id}: actual fixture assertion`)};const mappingBytes=`${JSON.stringify(mappingContent)}\n`;const mappingPath=`mapping-${id}.json`;return Promise.all([writeFile(join(dir,path),bytes,{mode:0o600}),writeFile(join(dir,mappingPath),mappingBytes,{mode:0o600})]).then(()=>({id,evidenceGroup:id,...target,status,scope:'LOCAL_ONLY',provenance:'LOCAL_DISPOSABLE_QUALIFICATION',commit,path,sha256:hash(bytes),evidenceReference:path,artifact:{path,sha256:hash(bytes),format,evidenceGroup:id},reviewer:{...reviewRef},sourceBinding:{currentCommit:commit,relation:'EXACT_CURRENT_SOURCE'},effectRelation:'LOCAL_DISPOSABLE_EFFECT_ASSERTIONS',effectMapping:{path:mappingPath,sha256:hash(mappingBytes)},requiredForRelease:true}));};
 const itemList=await Promise.all(REQUIRED_EVIDENCE.map(id=>make(id)));const items=Object.fromEntries(itemList.map(item=>[item.id,item]));
 let evidence={format:'wms-readiness/v2',version:2,environment:'isolated-test',commit,sourceBinding,runtimeRole:'wms_app_runtime',routines:REQUIRED_ROUTINES,target,provenancePolicy:{automaticInheritance:false,effectRelationRequired:true,hostedCannotBeSatisfiedByLocal:true,fixedCriteria:true,artifactContentRequired:true},inventory:{migrations:['20261127212544_init_wms','20261129194644_update_wms_schema','20261214000000_registration_request_payload','20270101151852_roles_acl_candidate'],permissions:{runtimeDirectAccess:false,browserBusinessWrite:false,ownerMembership:false,scopedRpcExecute:true,rpcScope:REQUIRED_ROUTINES,reviewedBy:'reviewer-local'},bucket:{name:env.WMS_TEST_BANNER_BUCKET,publicRead:true,serverOnlyWrite:true,reviewedBy:'reviewer-local'},providerControls:{publicSignupIsolated:true,manualLinking:false,anonymousSignIns:false,reviewedBy:'reviewer-local'}},checks:items,criteria:REQUIRED_EVIDENCE.map(id=>items[id]),releaseApproval:'NOT_GRANTED',targetAuthorization:'NOT_GRANTED'};
 evidence={...evidence,...overrides,checks:{...evidence.checks,...overrides.checks},criteria:overrides.criteria??evidence.criteria,inventory:overrides.inventory??evidence.inventory,sourceBinding:overrides.sourceBinding??evidence.sourceBinding,target:overrides.target??evidence.target};
 const file=join(dir,'readiness.json');await writeFile(file,JSON.stringify(evidence),{mode:0o600});return {file,env,commit,evidence};
}

test('readiness v2 validates content, fixed relations, inventory and separates integrity from release eligibility',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'wms-readiness-v2-'));try{const f=await fixture(dir);const result=await inspectReadinessV2({file:f.file,expectedCommit:f.commit,env:f.env});assert.equal(result.status,'READINESS_V2_INTEGRITY_PASS');assert.equal(result.evidenceGroups,12);assert.equal(result.hostedEvidenceNotInferred,true);assert.equal(result.releaseEligible,false);assert.deepEqual(result.hostedMissingCriteria,REQUIRED_EVIDENCE.filter(id=>!['foundation-clean','foundation-upgrade'].includes(id)));
  const partial={...f.evidence,checks:{...f.evidence.checks,'foundation-clean':{...f.evidence.checks['foundation-clean'],status:'PARTIAL'}},criteria:f.evidence.criteria.map((x,i)=>i===0?{...x,status:'PARTIAL'}:x)};await writeFile(f.file,JSON.stringify(partial));const partialResult=await inspectReadinessV2({file:f.file,expectedCommit:f.commit,env:f.env});assert.equal(partialResult.releaseEligible,false);assert.deepEqual(partialResult.incompleteCriteria,['foundation-clean']);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('readiness v2 rejects substituted evidence, fabricated review metadata, local relabels, stale bindings and mismatched transports',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'wms-readiness-v2-negative-'));try{
  const base=await fixture(dir);
  const substituted=structuredClone(base.evidence);substituted.checks.poc01={...substituted.checks.poc01,path:'poc02.json',evidenceReference:'poc02.json'};await writeFile(base.file,JSON.stringify(substituted));await assert.rejects(inspectReadinessV2({file:base.file,expectedCommit:base.commit,env:base.env}),e=>e.code==='CRITERION_RELATION_INVALID'||e.code==='ARTIFACT_DESCRIPTOR_MISMATCH');
  const reviewer=structuredClone(base.evidence);reviewer.checks.poc01.reviewer={...reviewer.checks.poc01.reviewer,id:'fabricated',recordPath:'review.json'};await writeFile(base.file,JSON.stringify(reviewer));await assert.rejects(inspectReadinessV2({file:base.file,expectedCommit:base.commit,env:base.env}),e=>e.code==='REVIEW_RECORD_REQUIRED'||e.code==='REVIEW_RECORD_BINDING');
  const relabel=structuredClone(base.evidence);relabel.checks.poc01.provenance='LOCAL_DISPOSABLE_QUALIFICATION';relabel.checks.poc01.scope='HOSTED_TEST';relabel.criteria=relabel.criteria.map(x=>x.id==='poc01'?{...x,scope:'HOSTED_TEST'}:x);await writeFile(base.file,JSON.stringify(relabel));await assert.rejects(inspectReadinessV2({file:base.file,expectedCommit:base.commit,env:base.env}),e=>e.code==='LOCAL_SCOPE_MISMATCH');
  const stale=structuredClone(base.evidence);stale.sourceBinding.phaseSourceHashes['010']='a'.repeat(64);await writeFile(base.file,JSON.stringify(stale),{mode:0o600});await assert.rejects(inspectReadinessV2({file:base.file,expectedCommit:base.commit,env:base.env}),e=>e.code==='PHASE_ARTIFACT_DRIFT'||e.code==='PHASE_SOURCE_BINDING_REQUIRED');
  const pooler=structuredClone(base.evidence);pooler.target.transport='transaction-pooler';await writeFile(base.file,JSON.stringify(pooler));await assert.rejects(inspectReadinessV2({file:base.file,expectedCommit:base.commit,env:base.env}),e=>e.code==='EVIDENCE_TARGET_MISMATCH'||e.code==='TARGET_CONFIGURATION_REQUIRED');
  const symlinked=structuredClone(base.evidence);await symlink(join(dir,'poc01.json'),join(dir,'poc01-alias.json'));symlinked.checks.poc01={...symlinked.checks.poc01,path:'poc01-alias.json',evidenceReference:'poc01-alias.json',artifact:{...symlinked.checks.poc01.artifact,path:'poc01-alias.json'}};symlinked.criteria=symlinked.criteria.map(x=>x.id==='poc01'?{...x,path:'poc01-alias.json',evidenceReference:'poc01-alias.json',artifact:{...x.artifact,path:'poc01-alias.json'}}:x);await writeFile(base.file,JSON.stringify(symlinked));await assert.rejects(inspectReadinessV2({file:base.file,expectedCommit:base.commit,env:base.env}),e=>e.code==='ARTIFACT_MISSING');
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('readiness v2 rejects automatic inheritance and caller-selected criteria',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'wms-readiness-v2-inherit-'));try{const base=await fixture(dir);
  const inherited=structuredClone(base.evidence);inherited.checks.poc01={...inherited.checks.poc01,provenance:'IMMUTABLE_INHERITED',scope:'HISTORY_ONLY',commit:'e'.repeat(40),originalCommit:'e'.repeat(40),sourceBinding:{currentCommit:base.commit,relation:'REVIEWED_INHERITED_EFFECT_EQUIVALENCE'}};inherited.criteria=inherited.criteria.map(x=>x.id==='poc01'?{...inherited.checks.poc01,id:'poc01'}:x);await writeFile(base.file,JSON.stringify(inherited));await assert.rejects(inspectReadinessV2({file:base.file,expectedCommit:base.commit,env:base.env}),e=>e.code==='AUTOMATIC_INHERITANCE_REJECTED');
  const arbitrary=structuredClone(base.evidence);arbitrary.criteria=arbitrary.criteria.map((x,i)=>i===0?{...x,id:'caller-selected'}:x);await writeFile(base.file,JSON.stringify(arbitrary));await assert.rejects(inspectReadinessV2({file:base.file,expectedCommit:base.commit,env:base.env}),e=>e.code==='FIXED_CRITERIA_REQUIRED');
 }finally{await rm(dir,{recursive:true,force:true});}
});
