import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const path='src/pages/[locale]/akademija/starter-pack/index.astro';
test('the actual DE/SR Starter Pack has a dedicated product page and buyer-result visual',()=>{
 assert.ok(existsSync(path));
 const s=readFileSync(path,'utf8');
 for(const term of ['14','8','9','offline','starter-pack','noindex','Kreirano uz AI','Mit KI erstellt'])assert.ok(s.includes(term),term);
 for(const l of ['de','sr'])assert.ok(existsSync('public/images/danini-editorial/starter-pack-'+l+'.webp'));
 assert.doesNotMatch(s,/buy\.stripe\.com|gumroad\.com|<form|\d+[,.]\d{2}\s*€/i);
});
test('existing catalogue and Academy lead buyers to the product detail, not a generic status card',()=>{
 for(const f of ['src/pages/[locale]/akademija/index.astro','src/pages/[locale]/wissen/produkte/index.astro']){
   const s=readFileSync(f,'utf8');assert.ok(s.includes('akademija/starter-pack/'),f);
 }
 const catalog=readFileSync('src/pages/[locale]/wissen/produkte/index.astro','utf8');
 assert.doesNotMatch(catalog,/<details open id="planned"/);
});
