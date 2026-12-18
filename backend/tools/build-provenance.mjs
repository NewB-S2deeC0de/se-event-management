// Source/build provenance only. Never proves the deployed database revision.
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,readdirSync,statSync,rmSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url));
const receipt=resolve(root,'backend/dist/.wms-build-provenance.json');
const paths=['backend/src','backend/tools','backend/test/support','backend/package.json','backend/package-lock.json','backend/tsconfig.json'];
const reject=code=>{throw Object.assign(new Error('Verified source/build provenance required.'),{code})};
const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
export function checkoutRevision(){try{const sha=git('rev-parse','HEAD');if(!/^[a-f0-9]{40}$/.test(sha))reject('SOURCE_REVISION_UNAVAILABLE');return sha}catch{reject('SOURCE_REVISION_UNAVAILABLE')}}
function source(){
 const hash=createHash('sha256');
 for(const file of git('ls-files','--',...paths).split('\n').filter(Boolean).sort())hash.update(file+'\0').update(readFileSync(resolve(root,file)));
 return {sourceRevision:checkoutRevision(),sourceDigest:hash.digest('hex'),dirty:git('status','--porcelain','--untracked-files=all','--',...paths)!==''};
}
function buildDigest(){
 const hash=createHash('sha256');
 const walk=dir=>{for(const name of readdirSync(dir).sort()){const p=resolve(dir,name);if(p===receipt)continue;if(statSync(p).isDirectory())walk(p);else hash.update(relative(root,p)+'\0').update(readFileSync(p))}};
 walk(resolve(root,'backend/dist'));return hash.digest('hex');
}
export function executionProvenance(){
 try{
  const actual={...source(),buildDigest:buildDigest()},saved=JSON.parse(readFileSync(receipt,'utf8'));
  if(actual.dirty||saved.dirty||saved.version!==1||['sourceRevision','sourceDigest','buildDigest'].some(k=>saved[k]!==actual[k]))reject('BUILD_PROVENANCE_MISMATCH');
  return {sourceRevision:actual.sourceRevision,buildDigest:actual.buildDigest};
 }catch(error){if(error.code==='BUILD_PROVENANCE_MISMATCH')throw error;reject('BUILD_PROVENANCE_UNAVAILABLE')}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv[2]!=='--record')reject('BUILD_RECORD_COMMAND_REQUIRED');
 // Explicit verified build only. Never preserve an old receipt if recording fails.
 rmSync(receipt,{force:true});
 const actual=source();if(actual.dirty)reject('BUILD_PROVENANCE_MISMATCH');
 writeFileSync(receipt,JSON.stringify({version:1,...actual,buildDigest:buildDigest()}));
}
