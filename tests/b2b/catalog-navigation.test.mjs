import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { plannedCatalog } from '../../src/lib/danini-catalog.mjs';
const read=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
const header=read('src/components/Header.astro');
const catalog=read('src/pages/[locale]/wissen/produkte/index.astro');
const builder=read('src/pages/[locale]/akademija/builder/index.astro');
const home=read('src/components/DaniniLanding.astro');
const ids=['AUTO-KIT-SR','AUTO-KIT-DE','AUTO-CHECK','AUTO-DOSSIER','AUTO-IMPORT','COMM-DOSSIER','MACHINE-DOSSIER','RFQ-10','BUS-PRO','BUILDER-PRO','TENDER','DIGI-CHECK','TEAM','SETUP','PARTNER-PRO'];
test('all 15 concepts from the existing internal catalog, exactly once',()=>{
 assert.deepEqual(plannedCatalog.map(item=>item.id),ids);
 assert.equal(new Set(plannedCatalog.map(item=>item.id)).size,15);
});
test('planned concepts contain no public prices, payment or order destinations',()=>{
 for(const item of plannedCatalog){
  assert.equal(item.state,'planned');
  assert.deepEqual(Object.keys(item).sort(),['description','group','id','state','title']);
  assert.doesNotMatch(JSON.stringify(item),/€|https?:|checkout|gumroad|paypal|stripe/i);
 }
});
test('all planned concepts have meaningful SR and DE descriptions',()=>{
 for(const item of plannedCatalog)for(const locale of ['sr','de']){
  assert.ok(item.title[locale].length>5);
  assert.ok(item.description[locale].length>25);
 }
});
test('all four catalog groups have concepts',()=>{
 assert.deepEqual(Object.fromEntries(['auto','business','academy','partner'].map(g=>[g,plannedCatalog.filter(x=>x.group===g).length])),{auto:7,business:6,academy:1,partner:1});
});
test('primary menu exposes catalog, partner page and stable account entry',()=>{
 for(const route of ['wissen/produkte/','wissen/partner/','akademija/builder/#account'])assert.ok(header.includes('home + "'+route+'"'));
 assert.match(header,/const secondaryItems =/);
 assert.match(header,/<details class="nav-more">/);
 for(const route of ['danini-methode/','danini-metoda/','ueber-danini/','o-danini/','#kontakt'])assert.ok(header.includes('"'+route+'"'));
 assert.match(header,/!\["wissen\/produkte", "wissen\/partner"\]\.includes\(slug\)/);
});
test('account anchor is outside the login and logged-in dashboard state',()=>{
 assert.equal((builder.match(/id="account"/g)||[]).length,1);
 assert.ok(builder.indexOf('id="account"')<builder.indexOf('id="signin"'));
 assert.ok(builder.indexOf('id="signin"')<builder.indexOf('id="dashboard"'));
 assert.match(builder,/class="bb-login-link" href="#account"/);
 assert.match(builder,/<section id="dashboard" hidden/);
 assert.match(builder,/id="demo"/);
});
test('free tool cards, original download and educational routes remain accessible',()=>{
 for(const x of ['id="available"','id="digital-products"','data-product="free" download','7-pitanja-pre-kapare.txt','7-fragen-vor-der-anzahlung.txt','akademija/builder/','wissen/checkliste/','auto-check/','business/','wissen/auto-praxisfall-anzahlung/','id="planned"'])assert.ok(catalog.includes(x),x);
 assert.ok(catalog.indexOf('id="available"')<catalog.indexOf('id="planned"'));
 assert.match(catalog,/U pripremi · nije u prodaji/);
 assert.match(catalog,/In Vorbereitung · nicht bestellbar/);
 const planned=catalog.slice(catalog.indexOf('<details id="planned"'),catalog.indexOf('</details>',catalog.indexOf('<details id="planned"')));
 assert.doesNotMatch(planned,/<form|<button|<input|checkout|gumroad|stripe|paypal/i);
 assert.ok(home.includes('"/"+locale+"/wissen/produkte/"'));
});
test('published catalog and navigation do not introduce third-party checkout',()=>{
 for(const s of [catalog,header])assert.doesNotMatch(s,/gumroad\.com|paypal\.com|buy\.stripe\.com|\b\d{1,4}[,.]\d{2}\s*€/i);
});

test('new owner decision: commercial products have explicit DE/SR outputs and functional preview links',async()=>{
 const {commercialCatalog}=await import('../../src/lib/danini-catalog.mjs');
 assert.ok(Array.isArray(commercialCatalog));assert.equal(commercialCatalog.length,15);
 for(const row of commercialCatalog){assert.ok(row.previewPath&&/^[a-z0-9/#-]+$/.test(row.previewPath));for(const lang of ['de','sr'])assert.ok(row.deliverable[lang].length>20);assert.equal(row.state,'planned');}
 assert.equal(commercialCatalog.find(p=>p.id==='RFQ-10').units,10);
 assert.equal(commercialCatalog.find(p=>p.id==='BUILDER-PRO').group,'academy');
 assert.doesNotMatch(home,/DANINI je besplatna edukativna i demonstraciona platforma/);
 assert.match(home,/Proizvodi i usluge/);assert.match(home,/Pogledajte sadržaj, cenu i naručivanje/);assert.match(catalog,/commercialCatalog/);
});

test('catalog places actual product and availability summary above free-tool navigation',()=>{
 assert.match(catalog,/id="catalog-status"/);
 assert.match(catalog,/data-offer-status="prepared"/);
 assert.match(catalog,/data-offer-status="available"/);
 assert.match(catalog,/data-offer-status="planned"/);
 assert.ok(catalog.indexOf('id="catalog-status"')<catalog.indexOf('id="starter-pack"'));
 assert.ok(catalog.indexOf('id="starter-pack"')<catalog.indexOf('id="available"'));
 assert.match(catalog,/id="catalog-areas"/);
 for(const a of ['#products-auto','#products-business','#products-academy','#planned'])assert.ok(catalog.includes('href="'+a+'"'),a);
 assert.match(catalog,/publishedProductIds\.has\(item\.id\)/);assert.match(catalog,/id="planned" data-offer-status="planned"/);
 assert.match(catalog,/location\.hash\s*===\s*"#planned"/);
});

test('four usable product versions have precise destinations without changing commerce gate',async()=>{const {commercialCatalog}=await import('../../src/lib/danini-catalog.mjs');assert.deepEqual(commercialCatalog.filter(p=>p.workingPreview).map(p=>p.id),['AUTO-DOSSIER','AUTO-IMPORT','TENDER','DIGI-CHECK']);assert.equal(commercialCatalog.find(p=>p.id==='AUTO-IMPORT').previewPath,'/auto/import/#import-plan');assert.equal(commercialCatalog.find(p=>p.id==='DIGI-CHECK').previewPath,'business/#business-process-audit');assert.match(catalog,/item\.previewPath\.startsWith/);assert.match(catalog,/Besplatno dostupno · bez naručivanja/);});
test('working product versions appear above all long free and unavailable catalog sections',()=>{
 assert.ok(catalog.includes('id="working-products"'));
 assert.ok(catalog.indexOf('id="working-products"')<catalog.indexOf('id="available"'));
 assert.match(catalog,/commercialCatalog\.filter\(item=>item\.workingPreview\)/);
 assert.match(catalog,/item\.group===group\.id&&!item\.workingPreview/);
 assert.doesNotMatch(catalog,/Module 01–03 kostenlos verfügbar|Moduli 01–03 besplatno dostupni/);
});
