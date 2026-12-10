import test from 'node:test';
import assert from 'node:assert/strict';
import {selectSources,sources,markets,topics} from '../../src/lib/regulatory-navigator.mjs';
import {readFileSync} from 'node:fs';
test('regulatory sources use explicit market and topic, no false fallback',()=>{assert.equal(selectSources('CH','tender').length,0);assert.equal(selectSources('bad','trade').length,0);assert.equal(selectSources('DE','bad').length,0);assert.ok(selectSources('DE','industry').length);assert.ok(selectSources('RS','tender').length);for(const m of markets)for(const t of topics)assert.ok(selectSources(m,t).every(s=>s.markets.includes(m)&&s.topic===t));});
test('source records have bilingual prompts and HTTPS links',()=>{for(const s of sources){assert.ok(s.de&&s.sr&&s.checkDe&&s.checkSr&&s.authority);assert.equal(new URL(s.url).protocol,'https:');assert.ok(s.markets.every(m=>markets.includes(m)));assert.ok(topics.includes(s.topic));}});
test('navigator integrated in existing document center and Business',()=>{const read=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');assert.match(read('src/pages/[locale]/wissen/dokumente.astro'),/<RegulatoryNavigator locale=\{locale\}/);assert.match(read('src/components/BusinessLanding.astro'),/wissen\/dokumente\/#regulatory-navigator/);assert.match(read('src/pages/[locale]/wissen/index.astro'),/wissen\/dokumente\/#regulatory-navigator/);});
