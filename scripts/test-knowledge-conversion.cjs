'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const dist=path.join(__dirname,'..','dist');
function read(relative){
  const p=path.join(dist,relative);
  assert.ok(fs.existsSync(p),'Missing output: '+relative);
  const data=fs.readFileSync(p,'utf8');
  assert.ok(data.length>1000,'Unexpectedly empty: '+relative);
  return data;
}
function linkPresent(html,locale,slug){
  const route='/'+locale+'/wissen/'+slug+'/';
  assert.ok(html.includes(route),'Missing link to '+route);
}
for(const lang of ['de','sr']){
  const root=lang+'/wissen/';
  const hub=read(root+'index.html');
  const checklist=read(root+'checkliste/index.html');
  const products=read(root+'produkte/index.html');
  const partner=read(root+'partner/index.html');
  for(const slug of ['checkliste','produkte','partner'])linkPresent(hub,lang,slug);
  for(const p of [hub,checklist,products,partner]){
    assert.match(p,/<html lang="(?:de|sr)"/i,'Language attribute missing');
    assert.match(p,/<meta name="description"/i,'SEO description missing');
    assert.ok(!/Subscribe now|Buy now|Erfolgsquote 100%/i.test(p),'Misleading claim');
  }
  assert.match(hub,/AutoDanini/);
  assert.match(hub,/DANINI Business/);
  assert.match(hub,/DANINI_Kartica_01_Salon_Auto_Bez_Osobe\.jpg/,'Owned visual not used');
  assert.match(checklist,/data-checklist-pdf(?:[=>\s])/,'Direct PDF download action absent');
  assert.match(checklist,/cl-square/,'Actual checkbox design absent');
  const count=(checklist.match(/class="cl-square"/g)||[]).length;
  assert.equal(count,12,'Must have exactly 12 checklist items in '+lang);
  assert.match(checklist,/class="cl-ai-note"/);
  assert.ok(checklist.includes('/'+lang+'/auto-check/'),'Learning path missing');
  assert.ok(products.includes('id="digital-products"'),'Digital products section missing');
  const material=lang==='de'?'/de/materialien/7-fragen-vor-der-anzahlung.txt':'/sr/materiali/7-pitanja-pre-kapare.txt';
  assert.ok(products.includes(material),'Free first-party product missing');
  assert.doesNotMatch(products,/danininet\.gumroad\.com/);
  // Approved first-party Stripe catalog prices, not legacy Gumroad checkout.
  for(const [slug,amount] of [['auto-kit-sr','9,90'],['auto-kit-de','19,90']]){
    const card=[...products.matchAll(/<article\b[^>]*>[\s\S]*?<\/article>/g)].map(m=>m[0]).find(x=>x.includes('/wissen/produkte/'+slug+'/'));
    assert.ok(card,'Missing approved first-party digital product '+slug);
    const normalized=card.replace(/&nbsp;|&#160;|&#xA0;/gi,' ').replace(/\u00a0/g,' ');
    assert.match(normalized,new RegExp('(?:^|[^0-9])'+amount+' €'),'Missing approved digital price '+amount);
  }
  const handout=fs.readFileSync(path.join(dist,material),'utf8');
  assert.equal((handout.match(/^[1-7]\. /gm)||[]).length,7);
  assert.ok(handout.includes(lang==='de'?'KI-GESTÜTZT':'izrađeno uz podršku AI'));
  linkPresent(products,lang,'auto-praxisfall-anzahlung');
  assert.ok(products.includes('/'+lang+'/akademija/builder/'),'Active free Builder missing from catalog');
  assert.ok(!products.includes('Öffentlicher Verkauf deaktiviert')&&!products.includes('Javna prodaja isključena'),'Inactive paid purchase presented as active catalog item');
  assert.ok(!products.includes('149 €'),'Unreleased software package advertised on active catalog');
  assert.ok(products.includes('/'+lang+'/auto-check/')&&products.includes('/'+lang+'/business/'),'Active inquiry services missing');
  assert.ok(partner.includes('mailto:info@daninihub.com'),'Partner enquiry missing');
  assert.ok(partner.includes(lang==='de'?'Provisionsprogramm':'provizijskog programa'),'Must not imply active affiliate program');
  for(const slug of ['gebrauchtwagen-anzahlung','fahrzeugpapiere','auto-deutschland-serbien','kundenanfragen','email-formular-crm','ki-buero']){
    const article=read(root+slug+'/index.html');
    linkPresent(article,lang,'produkte');
    assert.match(article,/application\/ld\+json/,'Article schema missing');
  }
  linkPresent(hub,lang,'auto-praxisfall-anzahlung');
  const caseHtml=read(root+'auto-praxisfall-anzahlung/index.html');
  assert.match(caseHtml,/application\/ld\+json/);
  assert.ok(caseHtml.includes('7.700 €'));
  assert.ok(caseHtml.includes(material+'?'));
  assert.ok(caseHtml.includes('/'+lang+'/wissen/checkliste/?'));
  assert.doesNotMatch(caseHtml,/danininet\.gumroad\.com/);
  assert.ok(caseHtml.includes('/'+lang+'/ai-savetnik/'));
  assert.ok(caseHtml.includes('/'+lang+'/auto-check/'));
  assert.ok(caseHtml.includes('utm_medium=article'));
  assert.ok(caseHtml.includes('case001_'+lang));
  console.log('PASS '+lang+' anonymized case and conversion links');
  console.log('PASS '+lang+' knowledge hub, 12-point checklist, catalog, partner page, six guide CTAs');
}
const sitemap=read('sitemap.xml');
for(const lang of ['de','sr'])for(const slug of ['checkliste','produkte','partner','auto-praxisfall-anzahlung'])
 assert.ok(sitemap.includes('https://daninihub.com/'+lang+'/wissen/'+slug+'/'),'Sitemap route absent');
for(const legacy of ['de/wissen/anfragemanagement-kleine-unternehmen','sr/wissen/fahrzeugbrief-fahrzeugschein-coc-hu'])
 assert.ok(sitemap.includes(legacy),'Existing indexable SEO article lost: '+legacy);
console.log('PASS all six new sitemap URLs; existing SEO kept');

for(const lang of ['de','sr']){
  const home=read(lang+'/index.html');
  const partner=read(lang+'/wissen/partner/index.html');
  assert.ok(!fs.existsSync(path.join(dist,lang,'pomoc-baric','index.html')),'Retired page in production build');
  assert.doesNotMatch(home,/pomoc-baric|danini-za-baric/);
  assert.doesNotMatch(sitemap,/pomoc-baric/);
  assert.match(partner,/id="fachpartner"/);
  assert.match(partner,/id="affiliate"/);
  const links=[...partner.matchAll(/href="(mailto:info@daninihub\.com\?subject=[^"]+)"/g)].map(m=>m[1]);
  assert.ok(links.some(l=>decodeURIComponent(l).includes(lang==='de'?'Fachpartnerschaft':'Stručna saradnja')));
  assert.ok(links.some(l=>decodeURIComponent(l).includes(lang==='de'?'Werbepartnerschaft':'Promotivna saradnja')));
}
assert.ok(!fs.existsSync(path.join(dist,'materiali','danini-za-baric')),'Retired campaign files in production build');
for(const lang of ['de','sr']){
 const home=read(lang+'/index.html');
 for(const name of ['auto','business','academy','field','creator'])
  assert.ok(home.includes('/images/danini-editorial/'+name+'.webp'),'Missing home photo '+name);
 for(const kind of ['fachpartner','affiliate'])assert.ok(home.includes('/'+lang+'/wissen/partner/#'+kind));
 for(const [route,name] of [['auto-check','auto'],['business','business'],['akademija','academy']]){
  assert.ok(read(lang+'/'+route+'/index.html').includes('/images/danini-editorial/'+name+'.webp'));
 }
}
console.log('PASS retired campaign removed, homepage images and partner entry paths preserved DE/SR');

// Rendered catalog regression: public free tools and planned concepts are separate.
for(const lang of ['de','sr']){
  const home=read(lang+'/index.html'), products=read(lang+'/wissen/produkte/index.html'), builder=read(lang+'/akademija/builder/index.html');
  for(const [route,label] of [['wissen/produkte/','catalog'],['wissen/partner/','partner'],['akademija/builder/#account','account']]){
    assert.ok(home.includes('href="/'+lang+'/'+route+'"'),'homepage navigation missing '+label+' '+lang);
  }
  assert.ok(products.includes('id="available"')&&products.includes('id="planned"'));
  for(const name of ['academy','auto','business'])assert.ok(products.includes('/images/danini-editorial/'+name+'.webp'));
  const toolIds=['AUTO-DOSSIER','AUTO-IMPORT','TENDER','DIGI-CHECK'];
  const plannedIds=['COMM-DOSSIER','MACHINE-DOSSIER','BUILDER-PRO','SETUP'];
  const published={'AUTO-KIT-SR':'data-product-sku="AUTO-KIT-SR"','AUTO-KIT-DE':'data-product-sku="AUTO-KIT-DE"','AUTO-CHECK':'data-product-sku="AUTO-CHECK"','RFQ-10':'data-product-sku="RFQ-10"','BUS-PRO':'id="office-membership"','TEAM':'id="team-membership"','PARTNER-PRO':'href="/'+lang+'/wissen/partner/"'};
  const exposed=[...products.matchAll(/data-catalog-id="([^"]+)"/g)].map(m=>m[1]);
  assert.deepEqual(exposed.sort(),[...toolIds,...plannedIds].sort(),'nonduplicated tool and planned catalog IDs '+lang);
  for(const [id,marker] of Object.entries(published))assert.ok(products.includes(marker),'published concept lacks actual destination '+id+' '+lang);
  for(const sku of ['ACADEMY-STARTER','DPL-SR'])assert.ok(products.includes('data-product-sku="'+sku+'"'),'additional actual package '+sku);
  assert.ok(products.includes(lang==='de'?'In Vorbereitung · nicht bestellbar':'U pripremi · nije u prodaji'));
  assert.ok(builder.includes('id="account"')&&builder.includes('href="#account"'));
  assert.ok(builder.indexOf('id="account"')<builder.indexOf('id="signin"'));
  console.log('PASS '+lang+' catalog navigation, 15 concepts across distinct actual destinations, stable account anchor');
}

// Commercial intent: real free products are shown before collapsed unreleased ideas.
// Every free card identifies its output, includes a product visual and direct functional route.
for(const lang of ['de','sr']){
 const html=read(lang+'/wissen/produkte/index.html');
 const ids=[...html.matchAll(/data-free-product="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(ids.length,11,'Eleven concrete free tools/materials');
 assert.equal(new Set(ids).size,11);
 assert.ok(html.indexOf('id="working-products"')<html.indexOf('data-free-product='));
 assert.equal((html.match(/data-working-preview="true"/g)||[]).length,4);
 assert.equal((html.match(/data-working-preview="false"/g)||[]).length,4);
 assert.match(html,/<details[^>]*id="planned"/);
 const liveHome=read(lang+'/index.html');
 assert.ok(liveHome.includes('href="/'+lang+'/wissen/produkte/#digital-products"'),'Home should link directly to real products');
 assert.ok(liveHome.includes('href="/'+lang+'/wissen/dokumente/"'),'Home should link directly to documents');
 for(const id of ids){
  const card=html.match(new RegExp('<article[^>]*data-free-product="'+id+'"[^>]*>([\\s\\S]*?)</article>'))?.[1];
  assert.ok(card&&card.includes('pd-product-visual')&&card.includes('pd-product-output')&&card.includes('pd-cta'),'Missing result, visual or action: '+id);
 }
 for(const href of ['/'+lang+'/auto-check/#vehicle-categories','/'+lang+'/wissen/checkliste/#seller-message','/'+lang+'/business/#business-check','/'+lang+'/business/#offer-draft','/'+lang+'/business/#tender-quick-audit','/'+lang+'/wissen/dokumente/'])assert.ok(html.includes('href="'+href+'"'),'Missing direct tool '+href);
}
console.log('PASS distinct free tools, published product offers and unreleased concepts');
for(const lang of ['de','sr']){
 const html=read(lang+'/wissen/produkte/index.html');
 assert.doesNotMatch(html,/<details[^>]*\bopen\b[^>]*id="planned"/);
 const cards=[...html.matchAll(/<article[^>]*data-catalog-id="([^"]+)"[^>]*>([\s\S]*?)<\/article>/g)];assert.equal(cards.length,8);
 for(const [,id,card] of cards){
  assert.ok(card.includes('pd-commercial-result'),'missing product result '+id);
  const href=card.match(/href="(\/[^"#]+)(?:#([^"]+))?"/);assert.ok(href,'missing preview '+id);
  if(id==='AUTO-IMPORT'){
   assert.equal(href[1],'/auto/import/');
   assert.equal(href[2],'import-plan');
   const target=read('auto/import.html');
   assert.match(target,/<script type="module" src="\/import-plan\.js"/);
   assert.match(read('import-plan.js'),/root\.id='import-plan'/);
  }else{
   const target=read(href[1].slice(1)+'index.html');
   if(href[2])assert.ok(target.includes('id="'+href[2]+'"'),'missing target anchor '+id+' '+href[2]);
  }
 }
}
console.log('PASS all 16 unreleased/working tool preview destinations and declared anchors');

for(const lang of ['de','sr']){
 const route='/'+lang+'/akademija/starter-pack/';
 const product=read(route.slice(1)+'index.html');
 const catalog=read(lang+'/wissen/produkte/index.html');
 const academy=read(lang+'/akademija/index.html');
 assert.ok(catalog.includes('href="'+route+'"')&&academy.includes('href="'+route+'"'));
 assert.ok(product.includes('content="noindex,follow"')&&product.includes('rel="canonical" href="https://daninihub.com'+route+'"'));
 assert.ok(product.includes('href="/'+lang+'/akademija/builder/"'));
 const visual='/images/danini-editorial/starter-pack-'+lang+'.webp';
 assert.ok(product.includes(visual)&&fs.existsSync(path.join(dist,visual)));
 assert.doesNotMatch(product,/buy\.stripe\.com|danininet\.gumroad\.com/);
 assert.ok(!sitemap.includes('https://daninihub.com'+route));
}
console.log('PASS real bilingual Starter Pack product pages, owned previews, gated indexing, functional CTA and catalogue links');
