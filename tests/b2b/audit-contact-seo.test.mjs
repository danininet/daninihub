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

test('commercial metadata reflects the actual free tools in both languages and keeps distinct brand suffixes',()=>{
 const home=read('src/components/Home.astro','utf8');
 const business=read('src/components/BusinessLanding.astro','utf8');
 const original=read('src/lib/original-evergreen.ts','utf8');
 const layout=read('src/layouts/Base.astro','utf8');
 assert.ok(home.includes('Gebrauchtwagen vor der Anzahlung prüfen | AutoDanini'));
 assert.ok(home.includes('Provera auta pre kupovine i kapare | AutoDanini'));
 assert.ok(business.includes('Kundenanfragen und Angebote vorbereiten | DANINI'));
 assert.ok(business.includes('Poslovni upiti i priprema ponuda na nemačkom | DANINI Business'));
 assert.ok(business.includes('Kein automatischer Versand.'));
 assert.ok(business.includes('Ništa se automatski ne šalje.'));
 assert.ok(original.includes('"seoTitle": "EUR.1 za uvoz auta iz Nemačke u Srbiju"'));
 assert.ok(original.includes('Saznajte kada je EUR.1 potreban, kako se dokazuje poreklo vozila'));
 assert.ok(layout.includes('const fullTitle'));
 assert.match(layout,/<title>\{fullTitle\}<\/title>/);
 assert.match(layout,/property="og:title" content=\{fullTitle\}/);
});
test('free catalog metadata does not advertise unavailable paid PDF and Excel packages',()=>{
 const source=read('src/pages/[locale]/wissen/produkte/index.astro','utf8');
 const meta=source.match(/<Base[^>]*description=\{([^}]+)\}/s)[1];
 assert.doesNotMatch(meta,/PDF und Excel-Kaufvorbereitung|PDF i Excel paketi|individuelle Leistungen|individualne usluge/);
 assert.match(meta,/RFQ Manager, AI Business Starter Pack/);assert.match(meta,/Lieferumfang und Verfügbarkeit auf einen Blick/);assert.match(meta,/Pregled sadržaja paketa i dostupnosti/);assert.doesNotMatch(meta,/Jetzt kaufen|Kupi odmah|sofort bestellbar|odmah dostupni za kupovinu/); const gate=read('src/components/PublicProductOffer.astro','utf8');assert.match(gate,/<div data-offer-live hidden>/);assert.match(gate,/Online-Kauf derzeit nicht verfügbar/);assert.match(gate,/Kupovina trenutno nije dostupna/);
});
test('existing import guides link to canonical variants, and local AutoDanini links back in both languages',()=>{
 const merge=read('scripts/merge-platform-assets.cjs','utf8');
 const home=read('src/components/Home.astro','utf8');
 assert.match(merge,/const guideCanonicalAliases/);
 assert.match(merge,/href="\/auto\/import"/);
 assert.ok(home.includes('/auto/selbstimport/'));
 assert.ok(home.includes('/auto/uvoz-vodic/'));
});
test('short semicolon list entries do not become article headings',()=>{
 const source=read('src/components/OriginalEvergreen.astro','utf8');
 assert.match(source,/const heading=.*!s\.trim\(\)\.endsWith\(";"\)/);
});
test('homepage product entry loads without a hero image and self-hosted fonts avoid a late layout swap',()=>{
 const home=read('src/components/DaniniLanding.astro','utf8');
 const layout=read('src/layouts/Base.astro','utf8');
 const css=read('src/styles/global.css','utf8');
 const entry=home.slice(home.indexOf('id="product-entry"'),home.indexOf('aria-labelledby="danini-tools-title"'));
 assert.match(entry, /<h1/);
 assert.doesNotMatch(entry, /<img|fetchpriority="high"/);
 assert.match(layout,/slug === ""[^\n]*rel="preload"/);
 assert.match(layout,/body class=\{slug === "" \? "danini-home"/);
 assert.match(css,/font-family:\s*["']Inter Home["'][\s\S]*?font-display:\s*optional/);
 assert.match(css,/\.danini-home\s*\{[^}]*font-family:\s*["']Inter Home["']/);
});
