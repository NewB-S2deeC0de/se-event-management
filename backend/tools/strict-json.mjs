// Duplicate keys must be rejected before JSON.parse loses their identity.
export function parseStrictJson(text) {
  if (typeof text !== 'string') throw Error('JSON text required');
  let i=0;
  const ws=()=>{while (/\s/u.test(text[i] ?? '') && i<text.length) i++;};
  const string=()=>{const start=i++; while(i<text.length){if(text[i]==='\\'){i+=2;continue;} if(text[i++]==='"') return JSON.parse(text.slice(start,i));} throw Error('unterminated string');};
  function value(){ws();if(text[i]==='{'){i++;ws();const seen=new Set();if(text[i]==='}'){i++;return;}while(true){ws();if(text[i]!=='"')throw Error('object key required');const k=string();if(seen.has(k))throw Error('duplicate JSON key');seen.add(k);ws();if(text[i++]!==':')throw Error('colon required');value();ws();const c=text[i++];if(c==='}')return;if(c!==',')throw Error('comma required');}}
    else if(text[i]==='['){i++;ws();if(text[i]===']'){i++;return;}while(true){value();ws();const c=text[i++];if(c===']')return;if(c!==',')throw Error('comma required');}}
    else if(text[i]==='"')string();else{const m=/^(?:true|false|null|-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?)/u.exec(text.slice(i));if(!m)throw Error('invalid value');i+=m[0].length;}}
  value();ws();if(i!==text.length)throw Error('trailing JSON');return JSON.parse(text);
}
export function fixedKeys(object, keys){if(!object||Array.isArray(object)||typeof object!=='object'||Object.keys(object).sort().join('\0')!==[...keys].sort().join('\0'))throw Error('unexpected or missing fields');}
export function canonical(value){if(value===null||typeof value==='boolean'||typeof value==='string')return JSON.stringify(value);if(typeof value==='number'&&Number.isFinite(value))return JSON.stringify(value);if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';throw Error('invalid canonical value');}
export function canonicalSet(rows){const result=rows.map(canonical).sort();if(new Set(result).size!==result.length)throw Error('duplicate tuple');return result.map(JSON.parse);}
