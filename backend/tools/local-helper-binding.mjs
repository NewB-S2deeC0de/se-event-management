// Synthetic helper definitions only; never treated as actual Hosted metadata.
import {helperBindingSql} from './hosted-policy-candidate.mjs';
import assert from 'node:assert/strict';
export async function localHelperBinding(admin,check){
 await admin.query('BEGIN');
 try{
 await admin.query("CREATE ROLE supabase_auth_admin NOLOGIN; CREATE SCHEMA auth; CREATE FUNCTION auth.email() RETURNS text LANGUAGE sql AS 'SELECT NULL::text'; CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql AS 'SELECT NULL::jsonb'; CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS 'SELECT NULL::text'; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS 'SELECT NULL::uuid'");
 for(const name of ['email','jwt','role','uid'])await admin.query(`ALTER FUNCTION auth.${name}() OWNER TO supabase_auth_admin`);
 const bindings=(await admin.query("SELECT 'auth.'||p.proname||'()' AS signature,'supabase_auth_admin'::text AS owner,encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex') AS \"definitionSha256\",(SELECT jsonb_agg(jsonb_build_object('grantee',CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,'grantor',pg_get_userbyid(a.grantor),'privilege',a.privilege_type,'grantable',a.is_grantable)) FROM aclexplode(COALESCE(p.proacl,acldefault('f',p.proowner))) a) AS acl FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='auth'")).rows;
 await admin.query(helperBindingSql(bindings));
 await admin.query('SAVEPOINT changed_body');await admin.query("CREATE OR REPLACE FUNCTION auth.email() RETURNS text LANGUAGE sql AS 'SELECT ''forged''::text'");
 await assert.rejects(admin.query(helperBindingSql(bindings)),e=>e.code==='P0001');await admin.query('ROLLBACK TO SAVEPOINT changed_body');
 await admin.query('SAVEPOINT changed_owner');await admin.query('ALTER FUNCTION auth.uid() OWNER TO postgres');
 await assert.rejects(admin.query(helperBindingSql(bindings)),e=>e.code==='P0001');await admin.query('ROLLBACK TO SAVEPOINT changed_owner');
 await admin.query('SAVEPOINT changed_acl');await admin.query('GRANT EXECUTE ON FUNCTION auth.uid() TO postgres');
 await assert.rejects(admin.query(helperBindingSql(bindings)),e=>e.code==='P0001');await admin.query('ROLLBACK TO SAVEPOINT changed_acl');
 await check('H01 synthetic SQL four-helper bindings accept exact metadata and reject changed body/owner',async()=>{});
 }finally{await admin.query('ROLLBACK')}
}
