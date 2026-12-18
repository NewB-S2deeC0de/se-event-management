import {test} from 'node:test';
import assert from 'node:assert/strict';
import {imageWorkerEnv} from '../dist/modules/workshop-management/workerEnv.js';
test('R25-14 Windows worker env normalizes casing and excludes secret/Node loader variables',()=>{
 const env=imageWorkerEnv({Path:'fixture-path',PATH:'duplicate',sYsTeMrOoT:'C:\\Windows',windir:'C:\\Windows',temp:'C:\\Temp',Tmp:'C:\\Tmp',NODE_ENV:'test',NODE_OPTIONS:'sentinel-secret',DATABASE_URL:'sentinel-secret',SUPABASE_SERVICE_ROLE_KEY:'sentinel-secret',ACCESS_TOKEN:'sentinel-secret'},'win32');
 assert.deepEqual(Object.keys(env).sort(),['PATH','NODE_ENV','LANG','SystemRoot','WINDIR','TEMP','TMP'].sort());
 assert.equal(env.PATH,'fixture-path');assert.equal(env.SystemRoot,'C:\\Windows');assert.ok(!JSON.stringify(env).includes('sentinel-secret'));
});
test('R25-14 Linux worker allowlist stays minimal',()=>{
 assert.deepEqual(imageWorkerEnv({PATH:'/bin',SystemRoot:'ignored',TMP:'ignored',NODE_OPTIONS:'secret'},'linux'),{PATH:'/bin',NODE_ENV:'production',LANG:'C.UTF-8'});
});
