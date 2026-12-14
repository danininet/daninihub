import {readFileSync as read} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
test('all vertical pages target the actual bilingual homepage contact section',()=>{
  const vertical=read('src/pages/[locale]/[vertical].astro','utf8');
  const landing=read('src/components/DaniniLanding.astro','utf8');
  assert.match(landing,/id="kontakt"/);
  assert.ok(vertical.includes('/#kontakt'));
  assert.ok(!vertical.includes('/#contact'));
});
test('retired public prices use permanent redirects to the free hub',()=>{
  const redirects=new Map(read('public/_redirects','utf8').trim().split(/\n/).map(line=>{const [from,to,status]=line.trim().split(/\s+/);return [from,[to,status]];}));
  for (const old of ['/cenovnik','/cenovnik/','/cenovnik.html','/auto/cenovnik','/auto/cenovnik/','/auto/cenovnik.html']) assert.deepEqual(redirects.get(old),['/sr/wissen/produkte/','301'],old);
  const merge=read('scripts/merge-platform-assets.cjs','utf8');
  assert.ok(merge.includes('"cenovnik.html"'));
  assert.ok(merge.includes('Free tools') || merge.includes('Besplatni alati'));
});
test('only canonical German homepage plus both Builder URLs go into the sitemap',()=>{
  const sitemap=read('src/pages/sitemap.xml.ts','utf8');
  assert.ok(!sitemap.includes('"https://daninihub.com/"'));
  assert.ok(sitemap.includes('"akademija/builder"'));
});
test('language signals omit non-indexable duplicates and pair only verified B2B guides',()=>{
  const generic=read('src/pages/[locale]/wissen/[guide].astro','utf8');
  const originals=read('src/components/OriginalEvergreen.astro','utf8');
  const layout=read('src/lib/editorial-language-pairs.ts','utf8');
  assert.match(generic,/alternateLocales=\{!\["kundenanfragen","fahrzeugpapiere"\]\.includes\(guide.slug\)\}/);
  assert.match(originals,/alternateLocales=\{article.index && pairedOriginal\}/);
  assert.match(layout,/upravljanje-upitima-malih-firmi/);
  assert.match(layout,/ai-priprema-poslovne-ponude/);
});
test('EUR.1 and import content connect to relevant tools with direct links',()=>{
  const generic=read('src/pages/[locale]/wissen/[guide].astro','utf8');
  const originals=read('src/components/OriginalEvergreen.astro','utf8');
  assert.match(generic,/href="\/sr\/wissen\/eur1-poreklo-vozila-uvoz-nemacka-srbija\//);
  assert.match(originals,/href="\/sr\/wissen\/auto-deutschland-serbien\//);
  assert.match(originals,/href="\/auto\/import\//);
  assert.match(originals,/a.key.startsWith\("auto"\)===article.key.startsWith\("auto"\)/);
});
