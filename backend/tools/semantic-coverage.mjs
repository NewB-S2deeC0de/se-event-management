// Coverage is derived from the bounded E1 receipt, never from caller-supplied row hashes.
import {canonical,canonicalSet,fixedKeys} from './strict-json.mjs';
import {digest} from './realtime-scope.mjs';
import {policyQueryText,normalizeCatalogContext} from './catalog-policy.mjs';
export const coverageScope='E1 bounded provider catalog; static paths reviewed, not exhaustive';
export const sectionNames=['schemas','callers','roles','memberships','defaultPrivileges','effectivePrivileges','dependencies','sharedDependencies','storedOidPaths','dynamicPaths'];
const need=(b,s)=>{if(!b)throw Error(s);};
const mandatory=['postgres','supabase_admin','anon','authenticated','service_role','dashboard_user','authenticator','supabase_auth_admin','supabase_realtime_admin'];
export function dependencyRows(p){return canonicalSet([...new Map(p.functions.flatMap(f=>f.dependencies).map(d=>[canonical(d),d])).values()]);}
export function manifestDependencies(p){return canonicalSet(dependencyRows(p).map(d=>({catalog:d.class,identity:d.identity,subid:d.subid,referencedCatalog:d.referencedClass,referencedIdentity:d.referencedIdentity,referencedSubid:d.referencedSubid,type:d.type})));}
export function coverageRows(p,{reviewerRef}={}){
 const c=normalizeCatalogContext(p.context);need(mandatory.every(n=>c.roles.some(r=>r.name===n)),'CALLER_COVERAGE');
 // Include the mandatory callers and their membership closure (the query captures that closure).
 const names=new Set(mandatory);let changed=true;while(changed){changed=false;for(const e of c.memberships)if(names.has(e.member)&&!names.has(e.role)){names.add(e.role);changed=true;}}
 const dependencies=dependencyRows(p),sharedDependencies=canonicalSet(p.functions.flatMap(f=>f.sharedDependencies.map(d=>({signature:f.identity,...d}))));
 const identity=x=>x.replace(/^function /u,'').replace(/wal jsonb,\s*max_record_bytes integer/u,'jsonb,integer').replace(/\s/gu,'');
 const storedOidPaths=dependencies.filter(d=>d.referencedClass==='pg_proc'&&p.functions.some(f=>identity(d.referencedIdentity)===identity(f.identity)));
 const dynamicPaths=canonicalSet(p.functions.map(f=>({signature:f.identity,definitionSha256:digest(f.definition),reviewerRef,assessment:'BOUNDED_STATIC_REVIEW_NOT_EXHAUSTIVE'})));
 return {...c,callers:canonicalSet(c.roles.filter(r=>names.has(r.name))),dependencies,sharedDependencies,storedOidPaths,dynamicPaths};
}
export function makeCoverage(p,reviewerRef){const rows=coverageRows(p,{reviewerRef});return Object.fromEntries(sectionNames.map(k=>[k,{status:k==='dynamicPaths'?'REVIEWED_BOUNDED':'OBSERVED',scope:coverageScope,captureStage:'E1.7.4',querySha256:digest(k==='dynamicPaths'?'BOUNDED_STATIC_REVIEW/v1\n'+canonical(rows[k]):policyQueryText(p.actors)),rows:rows[k]}]));}
export function validateCoverage(c,p,register,reviewerRef){
 fixedKeys(c,sectionNames);fixedKeys(register,sectionNames);
 const refs=c.dynamicPaths.rows.map(r=>r.reviewerRef);need(refs.length===6&&new Set(refs).size===1&&typeof refs[0]==='string'&&refs[0].length>0&&!/unknown/iu.test(refs[0])&&refs[0]===reviewerRef,'STATIC_REVIEW_REFERENCE');
 const expected=makeCoverage(p,refs[0]);
 for(const k of sectionNames){fixedKeys(c[k],['status','scope','captureStage','querySha256','rows']);need(canonical({...c[k],rows:canonicalSet(c[k].rows)})===canonical(expected[k]),'SEMANTIC_COVERAGE:'+k);fixedKeys(register[k],['querySha256','captureStage','rowsSha256']);}
 return expected;
}
