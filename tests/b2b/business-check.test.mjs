import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = p => readFileSync(new URL('../../'+p, import.meta.url),'utf8');

test('existing Business page and catalog point to the working diagnostic', () => {
  const page=read('src/components/BusinessLanding.astro');
  const catalog=read('src/pages/[locale]/wissen/produkte/index.astro');
  const concepts=read('src/lib/danini-catalog.mjs');
  assert.match(page, /<BusinessCheck locale=\{locale\}\s*\/>/);
  assert.match(page, /href="#business-check"/);
  assert.match(catalog, /id:"business-check"/);
  assert.match(catalog, /business\/#business-check/);
  assert.match(concepts, /'DIGI-CHECK':\['business\/#business-process-audit'/);
});

const load = () => import('../../src/lib/business-check.mjs');
const unknown = ['unknown','unknown','unknown','unknown','unknown','unknown','unknown','unknown'];
test('unverified information is never counted as a failure, success or 0% readiness', async () => {
  const { assessBusinessCheck } = await load();
  const result=assessBusinessCheck(unknown);
  assert.equal(result.coverage.known,0);
  assert.equal(result.coverage.total,13);
  assert.equal(result.confirmed,0);
  assert.equal(result.priority.length,0);
  assert.equal(result.unverified.length,13);
  assert.equal(result.independentVerification,false);
});
test('observations and supplied source yield separate evidence with actionable priorities',async()=>{
  const { assessBusinessCheck }=await load();
  const result=assessBusinessCheck(['no','yes','unknown','partial','yes','yes','no','partial'],{
    titles:0, descriptions:1,h1s:2,viewports:0,noindex:true
  });
  assert.equal(result.coverage.known,12);
  assert.equal(result.confirmed,4); // three manual, one source observation
  assert.equal(result.priority[0].id,'availability');
  assert.ok(result.priority.find(x=>x.id==='title'&&x.evidence==='supplied-source'));
  assert.ok(result.priority.find(x=>x.id==='conversion'&&x.evidence==='self-report'));
  assert.deepEqual(result.unverified.map(x=>x.id),['performance']);
  assert.ok(result.priority.every(x=>x.recommendation.de&&x.recommendation.sr));
  assert.equal(result.checks.find(x=>x.id==='indexing').status,'review');
});
test('the source inspection is not a crawl or proof that the page is indexable',async()=>{
  const { assessBusinessCheck, businessCheckReport }=await load();
  const result=assessBusinessCheck(unknown,{titles:1,descriptions:1,h1s:1,viewports:1,noindex:false});
  assert.equal(result.checks.find(x=>x.id==='indexing').status,'review');
  assert.equal(result.priority.find(x=>x.id==='indexing').evidence,'supplied-source');
  assert.match(businessCheckReport(result,'de'), /Keine Live-Prüfung/);
  assert.match(businessCheckReport(result,'sr'), /Nije izvršena provera uživo/);
  assert.match(businessCheckReport(result,'sr'), /8\/13/); // self report unknown: eight unknown
});
test('malformed, incomplete or oversized facts and invalid answers are rejected',async()=>{
  const { assessBusinessCheck }=await load();
  for(const a of [[],[...unknown,'yes'],unknown.map(()=>null),Array(8)])assert.throws(()=>assessBusinessCheck(a),TypeError);
  for(const facts of [{titles:1},{titles:-1,descriptions:1,h1s:1,viewports:1,noindex:false},{titles:1,descriptions:1,h1s:1,viewports:1,noindex:'false'}])assert.throws(()=>assessBusinessCheck(unknown,facts),TypeError);
});
test('client never requests a third-party URL or sends raw HTML; report uses inert text',()=>{
  const client=read('src/lib/business-check-client.mjs');
  assert.doesNotMatch(client,/\bfetch\s*\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage/);
  assert.match(client,/createElement\("template"\)/);
  assert.doesNotMatch(client,/append\(template|appendChild\(template|replaceChildren\(template/);
  assert.match(client,/textContent/);
  assert.match(client,/new Blob/);
});
test('new learning-card CTA remains distinct from the three existing service cards',()=>{
 const page=read('src/components/BusinessLanding.astro');
 assert.match(page,/class="b-learning-link" href="#business-check"/);
 assert.doesNotMatch(page,/class="b-service-link" href="#business-check"/);
});
