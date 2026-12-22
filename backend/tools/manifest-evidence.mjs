// Shape, verified bounded capture provenance, and owner approval are separate gates.
import {createHash} from 'node:crypto';
import {validateManifest,fingerprint,normalizeFunction,projectH02,acl,normalizeDependencies} from './strict-manifest.mjs';
import {parseStrictJson,canonical,canonicalSet,fixedKeys} from './strict-json.mjs';
import {verifyRealtimeScope,evidenceRevision,digest} from './realtime-scope.mjs';
import {assertPolicy,normalizeCatalogContext,contextSql,targetSignatures,policyQueryText} from './catalog-policy.mjs';
export const baselineSource=evidenceRevision;
export const contextSections=['schemas','callers','roles','memberships','defaultPrivileges','effectivePrivileges','dependencies','sharedDependencies','storedOidPaths','dynamicPaths'];
const need=(b,code)=>{if(!b)throw Error(code);};
export function normalizeContext(c){fixedKeys(c,contextSections);return Object.fromEntries(contextSections.map(k=>{const s=c[k];fixedKeys(s,['status','scope','captureStage','querySha256','rows']);need(['OBSERVED','UNKNOWN'].includes(s.status)&&typeof s.scope==='string'&&s.scope.length>0&&typeof s.captureStage==='string'&&/^[a-f0-9]{64}$/u.test(s.querySha256)&&Array.isArray(s.rows),'CONTEXT_SHAPE');return [k,{...s,rows:canonicalSet(s.rows)}];}));}
export function captureReceipts(captures){need(Array.isArray(captures),'CAPTURES');const rows=captures.map(c=>{fixedKeys(c,['stage','text']);need(typeof c.stage==='string'&&typeof c.text==='string','CAPTURE');return {stage:c.stage,rawSha256:digest(c.text),canonicalSha256:fingerprint(parseStrictJson(c.text)),raw:parseStrictJson(c.text)};});need(new Set(rows.map(c=>c.stage)).size===rows.length,'DUPLICATE_STAGE');return rows;}
// Parse PostgreSQL text[] without discarding identifier quotes inside ACL items.
export function parseCatalogAcl(value){if(value===null||Array.isArray(value))return value;need(typeof value==='string'&&value.startsWith('{')&&value.endsWith('}'),'ACL_TEXT');if(value==='{}')return [];const rows=[];let token='',quoted=false,escaped=false;for(const ch of value.slice(1,-1)){if(escaped){token+=ch;escaped=false;}else if(ch==='\\')escaped=true;else if(ch==='"')quoted=!quoted;else if(ch===','&&!quoted){rows.push(token);token='';}else token+=ch;}need(!quoted&&!escaped&&token.length>0,'ACL_TEXT');rows.push(token);return rows;}
export function adaptFunction(r){if(Object.hasOwn(r,'returnType'))return normalizeFunction(r);return normalizeFunction({signature:`${r.schema_name}.${r.function_name}(${r.identity_arguments})`,returnType:r.return_type,owner:r.owner,language:r.language,kind:r.kind,securityDefiner:r.security_definer,volatility:r.volatility,parallel:r.parallel,leakproof:r.leakproof,strict:r.strict,returnsSet:r.returns_set,cost:r.cost,rows:r.estimated_rows,support:r.support_function==='-'?null:r.support_function,configuration:r.configuration,rawAcl:parseCatalogAcl(r.raw_acl),acl:r.acl,definition:r.definition});}
const observedFunctions=receipts=>canonicalSet(receipts.flatMap(c=>c.raw.functions??(c.raw.routine?[c.raw.routine]:[])).filter(r=>typeof r.definition==='string').map(adaptFunction));
export function buildFromCaptures(template,{captures,context,scopeRecordBytes,prePolicy,postPolicy}){
 const receipts=captureReceipts(captures),m=structuredClone(template);delete m.evidenceBinding;
 m.functions=observedFunctions(receipts);
 m.evidence=receipts.map(c=>({stage:c.stage,rawSha256:c.rawSha256,canonicalSha256:c.canonicalSha256,source:c.raw.baselineSourceRevision,status:'OBSERVED_NOT_APPROVED'}));
 const schemas=new Map(),edges=new Map(),deps=[];
 for(const {raw} of receipts){for(const s of raw.schemas??[])schemas.set(s.schema_name??s.name,{name:s.schema_name??s.name,owner:s.owner,acl:acl(s.acl,['USAGE','CREATE'])});for(const e of raw.callerEdges??[]){const row={role:e.role_name,member:e.member,grantor:e.grantor,admin:e.admin_option,set:e.set_option,inherit:e.inherit_option};edges.set([row.role,row.member,row.grantor].join('\0'),row);}for(const d of raw.dependencies??[])if(d.object_catalog)deps.push({catalog:d.object_catalog.replace('pg_catalog.',''),identity:d.object_identity,subid:d.objsubid,referencedCatalog:d.referenced_catalog.replace('pg_catalog.',''),referencedIdentity:d.referenced_identity,referencedSubid:d.refobjsubid,type:d.deptype});}
 m.schemas=[...schemas.values()];m.memberships=[...edges.values()];m.dependencies=canonicalSet(deps);
 const b=m.functions.find(f=>f.signature==='public.rls_auto_enable()');if(b){m.h02.before=b;m.h02.after=projectH02(b);m.h02.beforeSha256=fingerprint(b);m.h02.afterSha256=fingerprint(m.h02.after);}
 const events=receipts.flatMap(c=>c.raw.eventTriggers??[]);if(events.length)m.events=canonicalSet(events.map(e=>({name:e.event_name,owner:e.owner,signature:`${e.function_schema}.${e.function_name}(${e.function_arguments})`,event:e.event_type,enabled:e.enabled,tags:canonicalSet(e.tags)})));
 const coverage=context??Object.fromEntries(contextSections.map(k=>[k,{status:'UNKNOWN',scope:'Not captured in supplied bounded raw inputs',captureStage:'NONE',querySha256:'0'.repeat(64),rows:[]}]));
 m.evidenceBinding={contextSha256:fingerprint({coverage:normalizeContext(coverage),policy:prePolicy??null}),postContextSha256:fingerprint(postPolicy??null),captureSetSha256:fingerprint(receipts.map(({raw,...r})=>r)),scopeRecordSha256:digest(scopeRecordBytes??Buffer.alloc(0))};
 return {manifest:validateManifest(m),context:coverage,prePolicy,postPolicy,status:'PENDING_EVIDENCE_REVIEW'};
}
export function evidenceEligibility(manifest,p={}){try{
 const m=validateManifest(manifest),b=m.evidenceBinding;need(m.status!=='INCOMPLETE'&&b,'SEMANTIC_BINDING_REQUIRED');
 const {register,registerSha256,captures,context,prePolicy,postPolicy,scopeRecordBytes,scopeRecordSha256,collectorBytes,supportSources,extractorBytes}=p;
 need(register&&fingerprint(register)===registerSha256,'EXTERNAL_REGISTER_DIGEST');
 need(register.manifestSha256===fingerprint(m)&&m.baselineSource===baselineSource&&register.baselineSource===baselineSource,'SOURCE_MANIFEST_BINDING');
 need(register.extractorVersion===m.extractor.version&&digest(extractorBytes)===m.extractor.sha256&&register.extractorSha256===m.extractor.sha256,'EXTRACTOR_SOURCE');
 verifyRealtimeScope(scopeRecordBytes,{expectedRecordSha256:scopeRecordSha256,collectorBytes,supportSources});
 need(register.scopeRecordSha256===scopeRecordSha256&&b.scopeRecordSha256===scopeRecordSha256,'SCOPE_BINDING');
 const receipts=captureReceipts(captures);need(receipts.length===m.evidence.length&&register.captures.length===receipts.length,'PARTIAL_CAPTURE');
 need(fingerprint(receipts.map(({raw,...r})=>r))===b.captureSetSha256,'CAPTURE_SET');
 for(const e of m.evidence){const c=receipts.find(c=>c.stage===e.stage),r=register.captures.find(c=>c.stage===e.stage);need(c&&r&&c.rawSha256===e.rawSha256&&c.canonicalSha256===e.canonicalSha256&&r.rawSha256===e.rawSha256&&r.canonicalSha256===e.canonicalSha256&&e.source===baselineSource,'RAW_CANONICAL_SOURCE');need(c.raw.baselineSourceRevision===baselineSource&&c.raw.target?.project===m.target.project,'CAPTURE_TARGET');if(c.raw.identity)need(c.raw.identity.current_user==='postgres'&&c.raw.identity.session_user==='postgres'&&c.raw.identity.database==='postgres'&&c.raw.identity.version_num==='170012','CAPTURE_IDENTITY');}
 const rt=receipts.find(c=>c.stage==='E1.7.4');need(rt?.raw.scopeBinding?.scopeRecordSha256===scopeRecordSha256&&rt.raw.scopeBinding.collectorSha256===digest(collectorBytes)&&rt.raw.target.host==='aws-1-ap-northeast-2.pooler.supabase.com'&&rt.raw.target.port===5432&&rt.raw.target.transport==='session-pooler'&&rt.raw.target.tlsPolicy==='verify-full'&&rt.raw.mutations==='NONE','REALTIME_CAPTURE');
 // Immutable historical reference is an evidence gate, not a shape/type rule.
 if(register.provenance!=='SYNTHETIC_LOCAL')need(m.events[0]?.owner==='postgres'&&m.evidence.find(e=>e.stage==='E1.6')?.rawSha256==='436eec1c04590f050b5c1ee75fff529f27c477e2742d887092d7182d6733ae2d','E16_PIN');
 const coverage=normalizeContext(context);need(fingerprint({coverage,policy:prePolicy})===b.contextSha256&&fingerprint(postPolicy)===b.postContextSha256&&register.contextSha256===b.contextSha256&&register.postContextSha256===b.postContextSha256,'CONTEXT_IMMUTABLE_BINDING');
 for(const key of contextSections){const s=coverage[key],r=register.coverage[key];need(s.status==='OBSERVED'&&r?.querySha256===s.querySha256&&r.rowsSha256===fingerprint(s.rows)&&r.captureStage===s.captureStage&&receipts.some(c=>c.stage===s.captureStage),'UNKNOWN_OR_UNBOUND_COVERAGE');if(['schemas','callers','roles','effectivePrivileges','dependencies','dynamicPaths'].includes(key))need(s.rows.length>0,'EMPTY_REQUIRED_COVERAGE');}
 need(register.catalogQuerySha256===digest(policyQueryText(prePolicy.actors)),'QUERY_SOURCE');assertPolicy(prePolicy);assertPolicy(postPolicy);
 const capturedPolicy=receipts.find(c=>c.raw.catalogPolicy);need(capturedPolicy&&canonical(capturedPolicy.raw.catalogPolicy)===canonical(prePolicy),'POLICY_NOT_CAPTURED');
 const observed=observedFunctions(receipts);for(const f of m.functions)need(observed.some(x=>fingerprint(x)===fingerprint(f)),'FUNCTION_ATTRIBUTE_PROVENANCE');
 need(['auth','public','realtime'].every(n=>m.schemas.some(s=>s.name===n)),'SCHEMA_COVERAGE');
 need(register.privateReview?.complete===true&&register.privateReview.manifestSha256===fingerprint(m)&&typeof register.privateReview.reviewerRef==='string'&&register.privateReview.reviewerRef.length>0,'PRIVATE_REVIEW');
 return {eligible:true,status:register.provenance==='SYNTHETIC_LOCAL'?'ELIGIBLE_LOCAL_FIXTURE':'ELIGIBLE_FOR_OWNER_REVIEW',releaseAuthorized:false};
 }catch(e){return {eligible:false,status:'INELIGIBLE',reason:e.message,releaseAuthorized:false};}}
