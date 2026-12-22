import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseStrictJson,canonical,canonicalSet,fixedKeys} from '../tools/strict-json.mjs';
test('reject duplicate keys including escaped aliases and nested objects',()=>{for(const s of ['{"a":1,"a":2}','{"a":1,"\\u0061":2}','[{"a":1,"a":2}]']) assert.throws(()=>parseStrictJson(s));});
test('valid JSON preserves strings, ordered arrays and Unicode',()=>{for(const value of [{a:'é \\ "',b:[null,true,1e6]},[],{}])assert.deepEqual(parseStrictJson(JSON.stringify(value)),value);});
test('invalid/trailing JSON rejected',()=>{for(const s of ['', '01','{}x','{"a":}','[1,]'])assert.throws(()=>parseStrictJson(s));});
test('fixed keys and deterministic tuple sets',()=>{assert.throws(()=>fixedKeys({a:1,b:2},['a']));assert.throws(()=>fixedKeys({},['a']));assert.deepEqual(canonicalSet([{b:2},{a:1}]),canonicalSet([{a:1},{b:2}]));assert.throws(()=>canonicalSet([{a:1},{a:1}]));assert.equal(canonical({b:2,a:1}),'{"a":1,"b":2}');assert.throws(()=>canonical(Infinity));});
