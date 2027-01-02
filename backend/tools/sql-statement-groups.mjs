import {createHash} from 'node:crypto';

export const sha256=value=>createHash('sha256').update(value,'utf8').digest('hex');

// Split PostgreSQL text without treating semicolons in quoted strings,
// dollar-quoted bodies, or comments as statement boundaries. The returned
// text is the original byte sequence represented as UTF-8; no SQL is parsed or
// rewritten by this offline inventory.
export function splitSqlStatements(sql){
 if(typeof sql!=='string')throw new TypeError('SQL_TEXT_REQUIRED');
 const statements=[];let start=0;let i=0;let quote=null;let dollar=null;let lineComment=false;let blockDepth=0;
 while(i<sql.length){
  const ch=sql[i],next=sql[i+1];
  if(lineComment){if(ch==='\n')lineComment=false;i++;continue;}
  if(blockDepth){if(ch==='/'&&next==='*'){blockDepth++;i+=2;continue;}if(ch==='*'&&next==='/'){blockDepth--;i+=2;continue;}i++;continue;}
  if(dollar){if(sql.startsWith(dollar,i)){i+=dollar.length;dollar=null;}else i++;continue;}
  if(quote){if(ch===quote){if(sql[i+1]===quote){i+=2;continue;}quote=null;}i++;continue;}
  if(ch==='-'&&next==='-'){lineComment=true;i+=2;continue;}
  if(ch==='/'&&next==='*'){blockDepth=1;i+=2;continue;}
  if(ch==="'"||ch==='"'){quote=ch;i++;continue;}
  if(ch==='$'){
   const match=sql.slice(i).match(/^\$[A-Za-z_][A-Za-z0-9_]*\$|^\$\$/u);
   if(match){dollar=match[0];i+=dollar.length;continue;}
  }
  if(ch===';'){
   const text=sql.slice(start,i+1);if(text.trim())statements.push({text,start,end:i+1});start=i+1;
  }
  i++;
 }
 const tail=sql.slice(start);if(tail.trim())statements.push({text:tail,start,end:sql.length});
 return statements;
}

function withoutComments(text){return text.replace(/--[^\n]*(?:\n|$)/gu,' ').replace(/\/\*[\s\S]*?\*\//gu,' ');}

function stripSqlLiterals(text){
 let output='';let i=0;let quote=null;let dollar=null;
 while(i<text.length){
  if(dollar){if(text.startsWith(dollar,i)){i+=dollar.length;dollar=null;}else i++;continue;}
  const ch=text[i];
  if(quote){if(ch===quote){if(text[i+1]===quote){i+=2;continue;}quote=null;}i++;continue;}
  if(ch==="'"||ch==='"'){quote=ch;i++;continue;}
  if(ch==='$'){const match=text.slice(i).match(/^\$[A-Za-z_][A-Za-z0-9_]*\$|^\$\$/u);if(match){dollar=match[0];i+=dollar.length;continue;}}
  output+=ch;i++;
 }
 return output;
}

export function doContainsDynamicMutation(text){
 const clean=withoutComments(text).trim();
 if(!/^DO\b/iu.test(clean))return false;
 const opener=clean.match(/^DO\s+(\$[A-Za-z_][A-Za-z0-9_]*\$|\$\$)/iu);
 if(!opener)return false;
 const body=clean.slice(opener[0].length);const bodyEnd=body.lastIndexOf(opener[1]);
 return /\bEXECUTE\b/iu.test(stripSqlLiterals(bodyEnd>=0?body.slice(0,bodyEnd):body));
}

export function statementClass(text){
 const clean=withoutComments(text).trim();
 const first=clean.match(/^(?:SET\s+(?:LOCAL\s+)?[^;]+;|DO\s+\$[^$]*\$|CREATE\s+(?:OR\s+REPLACE\s+)?(?:FUNCTION|TRIGGER|POLICY|SCHEMA|TABLE|ROLE)|ALTER\s+[^;]+;|REVOKE\s+[^;]+;|GRANT\s+[^;]+;|DROP\s+[^;]+;|SELECT\b|WITH\b|BEGIN\s*;|COMMIT\s*;)/iu)?.[0]??clean.slice(0,40);
 if(/^SET\b/iu.test(clean))return 'session-setting';
 if(/^BEGIN\s*;/iu.test(clean)||/^COMMIT\s*;/iu.test(clean))return 'transaction-envelope';
 if(/^DO\b/iu.test(clean)){
  if(/\b(?:CREATE|ALTER|DROP|GRANT|REVOKE|INSERT|UPDATE|DELETE|TRUNCATE)\s+(?:OR\s+REPLACE\s+)?(?:ROLE|SCHEMA|FUNCTION|TRIGGER|POLICY|TABLE|TYPE|VIEW|SEQUENCE|ON|INTO|FROM|TO)\b/iu.test(clean))return 'guard-with-mutation-text';
  return 'catalog-guard';
 }
 if(/\b(?:CREATE|ALTER|DROP)\s+(?:OR\s+REPLACE\s+)?(?:ROLE|SCHEMA|FUNCTION|TRIGGER|POLICY|TABLE|TYPE|VIEW|SEQUENCE)\b/iu.test(clean)){
  if(/\b(?:FUNCTION|TRIGGER)\b/iu.test(clean))return 'wms-routine-or-trigger';
  if(/\bROLE\b/iu.test(clean))return 'role-bootstrap';
  if(/\bPOLICY\b|ROW LEVEL SECURITY/iu.test(clean))return 'rls-policy';
  return 'schema-object';
 }
 if(/^REVOKE\b/iu.test(clean)||/^GRANT\b/iu.test(clean))return 'acl-effective-deny';
 if(/\b(?:ENABLE|DISABLE)\s+ROW\s+LEVEL\s+SECURITY\b/iu.test(clean))return 'rls-policy';
 if(/^SELECT\b/iu.test(clean)||/^WITH\b/iu.test(clean))return 'catalog-query';
 return first.toLowerCase().replace(/\s+/gu,' ').slice(0,60)||'empty';
}

export function isReadOnlyStatement(text){
 const clean=withoutComments(text).trim();
 if(/^(?:BEGIN|COMMIT|ROLLBACK|START\s+TRANSACTION)\b/iu.test(clean))return false;
 if(/^(?:CREATE|ALTER|DROP|GRANT|REVOKE|INSERT|UPDATE|DELETE|TRUNCATE|VACUUM|COPY)\b/iu.test(clean))return false;
 if(/^DO\b/iu.test(clean))return !doContainsDynamicMutation(clean);
 return !/\b(?:CREATE|ALTER|DROP|GRANT|REVOKE|INSERT|UPDATE|DELETE|TRUNCATE|VACUUM|COPY)\s+(?:OR\s+REPLACE\s+)?(?:ROLE|SCHEMA|FUNCTION|TRIGGER|POLICY|TABLE|TYPE|VIEW|SEQUENCE|ON|INTO|FROM|TO|PUBLIC|ALL|DATABASE|EXTENSION|MATERIALIZED|TEMP|TEMPORARY)\b/iu.test(clean)
   && !/\b(?:ENABLE|DISABLE)\s+ROW\s+LEVEL\s+SECURITY\b/iu.test(clean);
}

export function inventoryStatements(phase,sql){
 return splitSqlStatements(sql).map((statement,index)=>({phase,index,ordinal:index+1,sha256:sha256(statement.text),bytes:Buffer.byteLength(statement.text),start:statement.start,end:statement.end,group:statementClass(statement.text),readOnly:isReadOnlyStatement(statement.text)}));
}
