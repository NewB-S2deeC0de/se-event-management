// Own disposable pinned PG17 cluster only; no URLs/ports/credentials accepted.
import {execFile as cb} from 'node:child_process';import {promisify} from 'node:util';
import {readFile,mkdir,writeFile} from 'node:fs/promises';import {randomUUID} from 'node:crypto';import pg from 'pg';import assert from 'node:assert/strict';
import {managedDeploymentCandidate} from './managed-deployment-candidate.mjs';import {managedIssue3Extension} from './local-issue3-cases.mjs';
const exec=promisify(cb),name='wms-unified-'+randomUUID(),image='postgres:17@sha256:2c8b5bd9fc09bfde001dd6a6f7cd19294a20be098d555b64c945a1de8a233a49';
const docker=(...args)=>exec('docker',['--host','unix:///var/run/docker.sock',...args]);let created=false,provider,maintenance;const evidence={status:'NOT_RUN',hosted:'NOT_RUN'};
try{
 if(process.argv.length!==2)throw Error('NO_EXTERNAL_TARGET_ALLOWED');
 await docker('run','--detach','--rm','--name',name,'--memory','512m','--cpus','2','--pids-limit','150','--tmpfs','/var/lib/postgresql/data','--publish','127.0.0.1::5432','--env','POSTGRES_USER=supabase_admin','--env','POSTGRES_DB=postgres','--env','POSTGRES_HOST_AUTH_METHOD=trust',image);created=true;
 const host=(await docker('port',name,'5432/tcp')).stdout.trim();assert.match(host,/^127\.0\.0\.1:\d+$/);
 for(let n=0;n<150;n++){provider=new pg.Client({connectionString:`postgresql://supabase_admin@${host}/postgres`});try{await provider.connect();break}catch{await provider.end().catch(()=>{});provider=undefined;await new Promise(r=>setTimeout(r,100));}}
 assert.ok(provider);evidence.version=(await provider.query('SHOW server_version')).rows[0].server_version;
 await provider.query('CREATE ROLE postgres LOGIN CREATEROLE NOINHERIT; CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN; CREATE ROLE dashboard_user NOLOGIN; CREATE ROLE authenticator NOLOGIN; CREATE ROLE supabase_auth_admin NOLOGIN; CREATE ROLE supabase_realtime_admin NOLOGIN');
 maintenance=new pg.Client({connectionString:`postgresql://postgres@${host}/postgres`});await maintenance.connect();
 for(const r of ['wms_read_owner','wms_mutation_owner','wms_provision_owner','wms_app_runtime'])await maintenance.query(`CREATE ROLE ${r} ${r==='wms_app_runtime'?'LOGIN':'NOLOGIN'} NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE`);
 const sql=path=>readFile(new URL('../../'+path,import.meta.url),'utf8');
 const result=await managedDeploymentCandidate({base:`postgresql://supabase_admin@${host}/postgres`,pg,sql,issue3Extension:managedIssue3Extension,membershipPolicy:'B'});evidence.installation=result;
 assert.equal(result.status,'PASS LOCAL CANDIDATE');
 // Retained creator ADMIN authority survives full temporary-right cleanup.
 await maintenance.query("ALTER ROLE wms_app_runtime PASSWORD 'local-fixture-old'");await maintenance.query("ALTER ROLE wms_app_runtime PASSWORD 'local-fixture-new'");
 await docker('exec',name,'sed','-i','1i host all wms_app_runtime all scram-sha-256','/var/lib/postgresql/data/pg_hba.conf');await provider.query('SELECT pg_reload_conf()');
 const login=async password=>{const c=new pg.Client({host:'127.0.0.1',port:Number(host.split(':')[1]),user:'wms_app_runtime',database:'postgres',password});try{await c.connect();return (await c.query('SELECT current_user')).rows[0].current_user;}finally{await c.end().catch(()=>{});}};
 // Reload has completed when new secret succeeds; do not infer remote session drain.
 for(let i=0;i<30;i++){try{assert.equal(await login('local-fixture-new'),'wms_app_runtime');break}catch(e){if(i===29)throw e;await new Promise(r=>setTimeout(r,30));}}
 await assert.rejects(login('local-fixture-old'),e=>e.code==='28P01');evidence.credentialRotation='OLD_NEW_CONNECTION_DENIED_NEW_ACCEPTED';evidence.status='PASS LOCAL UNIFIED';
}catch(e){evidence.status='FAIL LOCAL UNIFIED';evidence.code=e.code??e.name;evidence.message=e.message;process.exitCode=1;}
finally{await maintenance?.end().catch(()=>{});await provider?.end().catch(()=>{});if(created)await docker('rm','--force',name);console.log(JSON.stringify(evidence));}
