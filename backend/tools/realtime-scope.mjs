import {createHash} from 'node:crypto';
import {parseStrictJson,canonicalSet,fixedKeys} from './strict-json.mjs';
export const supportSourceNames=['realtime-scope.mjs','strict-json.mjs','catalog-policy.mjs','h02-rehearsal.mjs','strict-manifest.mjs','foundation-policy-candidate.mjs','sql-quote.mjs'];
export const evidenceRevision='73e4877369db0295012d39854cb92f23e8227fce';
export const realtimeCaptureScope=Object.freeze(['EXACT_REALTIME_DEFINITION_ATTRIBUTES_ACL_DIRECT_DEPENDENCIES','FIVE_ROUTINES_EVENT_REVALIDATION','RELEVANT_SCHEMAS_EFFECTIVE_GRANTS','BOUNDED_CALLER_ROLE_MEMBERSHIPS']);
export const realtimeTarget=Object.freeze({project:'mvvrejbrsiqihxkgwmtd',host:'aws-1-ap-northeast-2.pooler.supabase.com',port:5432,database:'postgres',currentUser:'postgres',sessionUser:'postgres',versionNum:'170012',transport:'session-pooler',tlsPolicy:'verify-full'});
export const digest=x=>createHash('sha256').update(x).digest('hex');
const fail=()=>{throw Object.assign(Error('Protected external scope required'),{code:'SCOPE_RECORD_REJECTED'})};
const text=x=>typeof x==='string'&&x.trim().length>0&&!/[\x00-\x1f]/u.test(x);
const instant=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/u.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===(x.includes('.')?x:x.replace('Z','.000Z'));
export function verifyRealtimeScope(bytes,{expectedRecordSha256,collectorBytes,supportSources,sourceRevision=evidenceRevision,operator='anhnguyen',now=Date.now()}={}){
 try{
  if(!/^[a-f0-9]{64}$/u.test(expectedRecordSha256??'')||digest(bytes)!==expectedRecordSha256||!collectorBytes)fail();
  const r=parseStrictJson(Buffer.from(bytes).toString('utf8'));
  fixedKeys(r,['format','environment','operation','operator','ownerAuthorizationReference','operatorAuthorizationReference','reviewer','reviewerAccessReference','evidenceSourceRevision','authorizedSourceRevision','collectorSha256','supportSources','target','scope','restrictions','validFrom','expiresAt']);
  if(r.format!=='wms-e17-scope/v1'||r.environment!=='isolated-test'||r.operation!=='E1.7.4_BOUNDED_READ_ONLY_CAPTURE'||r.operator!==operator||r.evidenceSourceRevision!==evidenceRevision||!/^[a-f0-9]{40}$/u.test(r.authorizedSourceRevision)||sourceRevision!==r.authorizedSourceRevision||r.collectorSha256!==digest(collectorBytes)||!['ownerAuthorizationReference','operatorAuthorizationReference','reviewer','reviewerAccessReference'].every(k=>text(r[k])))fail();
  fixedKeys(r.supportSources,supportSourceNames);fixedKeys(supportSources,supportSourceNames);
  if(Object.keys(r.supportSources).some(k=>r.supportSources[k]!==digest(supportSources[k])))fail();
  fixedKeys(r.target,Object.keys(realtimeTarget));if(Object.keys(realtimeTarget).some(k=>r.target[k]!==realtimeTarget[k]))fail();
  if(!Array.isArray(r.scope)||JSON.stringify(canonicalSet(r.scope))!==JSON.stringify(canonicalSet(realtimeCaptureScope)))fail();
  fixedKeys(r.restrictions,['readOnlyTransaction','functionInvocation','additionalBodies','userData','mutations']);
  if(r.restrictions.readOnlyTransaction!==true||['functionInvocation','additionalBodies','userData','mutations'].some(k=>r.restrictions[k]!==false))fail();
  if(!instant(r.validFrom)||!instant(r.expiresAt)||Date.parse(r.validFrom)>now||Date.parse(r.expiresAt)<=now||Date.parse(r.validFrom)>=Date.parse(r.expiresAt))fail();
  return {scopeRecordSha256:expectedRecordSha256,collectorSha256:r.collectorSha256,supportSources:r.supportSources,evidenceSourceRevision:r.evidenceSourceRevision,authorizedSourceRevision:r.authorizedSourceRevision,authorization:'EXTERNAL_RECORD_MATCHED_NOT_INDEPENDENTLY_AUTHENTICATED',privateReviewComplete:false,approvedManifest:false};
 }catch{fail();}
}
