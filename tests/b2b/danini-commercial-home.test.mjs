import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
test('homepage presents the real Starter Pack and catalog before the free tool demos',()=>{
 const s=read('src/components/DaniniLanding.astro');
 const entry=s.indexOf('id="product-entry"'),hero=s.indexOf('class="d-hero"');
 const free=s.indexOf('class="wrap d-free-wrap"'),demo=s.indexOf('data-home-demo=');
 assert.ok(hero>=0&&hero<entry&&entry<free&&free<demo,'product entry must appear inside opening hero before free tools and demos');
 const top=s.slice(entry,s.indexOf("</section>",entry));
 assert.ok(top.includes('starterPack')&&top.includes('starterVisual'));
 assert.match(top,/Pogledajte sadržaj, cenu i naručivanje/);
 assert.match(top,/Paketinhalt, Preis und Bestellung ansehen/);
 const gate=read('src/components/PublicProductOffer.astro');
 assert.match(gate,/<div data-offer-live hidden>/);
 assert.match(gate,/live\.hidden=!offer/);
 assert.doesNotMatch(s,/pomoc-baric/);
 assert.doesNotMatch(top,/buy\.stripe\.com|Jetzt kaufen|Kupi odmah/);
});
test('navigation puts products and services ahead of the segment links',()=>{
 const h=read('src/components/Header.astro');
 assert.match(h,/Produkte & Leistungen" : "Proizvodi i usluge/);
 assert.ok(h.indexOf('wissen/produkte/')<h.indexOf('akademija/'));
 assert.match(h,/nav-products/);
});
test('Starter Pack page states concrete contents and transparent order status on both languages',()=>{
 const s=read('src/pages/[locale]/akademija/starter-pack/index.astro');
 assert.match(s,/2 PDF vodiča, 2 Excel radne sveske, 2 interaktivna HTML obrasca/);
 assert.match(s,/2 PDF-Leitfäden, 2 Excel-Arbeitsmappen, 2 interaktive HTML-Arbeitsblätter/);
 assert.match(s,/28 strana, 14 po jeziku/);assert.match(s,/28 Seiten, 14 je Sprache/);assert.match(s,/sku="ACADEMY-STARTER" href="#starter-pack-sandbox"/);const gate=read('src/components/PublicProductOffer.astro');assert.match(gate,/Bestellbarkeit derzeit nicht bestätigt/);assert.match(gate,/Dostupnost naručivanja trenutno nije potvrđena/);assert.match(gate,/<div data-offer-live hidden>/);assert.match(gate,/fetchPublicOffer\(sku\)/);
 assert.doesNotMatch(s,/Kupi odmah|Jetzt kaufen/);
});

test('buyer benefit precedes file formats and technical implementation; status remains truthful',()=>{
 const home=read('src/components/DaniniLanding.astro');
 const entry=home.slice(home.indexOf('id="product-entry"'),home.indexOf('</section>',home.indexOf('id="product-entry"')));
 assert.match(entry,/Proverite poslovnu ideju i isplativost ponude/);
 assert.match(entry,/Geschäftsidee prüfen, Angebot kalkulieren/);
 assert.doesNotMatch(entry,/PDF, Excel/);
 const catalog=read('src/pages/[locale]/wissen/produkte/index.astro');
 assert.match(catalog,/Pre nego što uložite novac, utvrdite kome je vaša ponuda potrebna/);
 assert.match(catalog,/Odgovorite nemačkom kupcu bez preuranjenog obećanja/);
 assert.doesNotMatch(catalog,/Dodatne planirane usluge \(nisu u prodaji\)/);
 assert.doesNotMatch(catalog,/Weitere geplante Leistungen \(nicht bestellbar\)/);
 assert.doesNotMatch(catalog,/!publishedProductIds\.has\(item\.id\)/);
 assert.match(catalog,/<PublicProductOffer\b[^>]*sku="AUTO-CHECK"/);
 const pack=read('src/pages/[locale]/akademija/starter-pack/index.astro');
 assert.match(pack,/Rezultati koje ćete imati na kraju rada/);
 assert.match(pack,/Was Sie am Ende in der Hand haben/);
 assert.match(pack,/2 PDF vodiča, 2 Excel radne sveske/);
 const business=read('src/components/BusinessLanding.astro');
 assert.match(business,/Od upita nemačkog kupca do jasne ponude/);
 assert.match(business,/Aus der Kundenanfrage schneller zu einem klaren Angebot/);
 const auto=read('docs/launch/autodanini-de/build.cjs');
 assert.match(auto,/izbegnite nepotreban put|Izbegnite nepotreban put/);
 assert.match(auto,/id="autocheck-pay" hidden/); assert.match(auto,/id="autocheck-approved-price" class="product-price"/); const autoCheckout=read('docs/launch/autodanini-de/interest.js'); assert.match(autoCheckout,/config\?\.enabled!==true\|\|config\.mode!=='live'\|\|config\.sku!=='AUTO-CHECK'/); assert.match(autoCheckout,/config\.currency!=='eur'\|\|config\.amountCents!==2900/); assert.match(autoCheckout,/pay\.hidden=true;pay\.removeAttribute\('href'\)/);
});

test('catalog opens with eight existing priced products and category filters before free tools',()=>{
 const s=read('src/pages/[locale]/wissen/produkte/index.astro');
 const grid=s.indexOf('id="shop-catalog"'),free=s.indexOf('id="digital-products"');
 assert.ok(grid>=0&&grid<free);
 const data=s.slice(s.indexOf('const shopCards = ['),s.indexOf('const groups ='));
 const expected=['AUTO-CHECK','AUTO-KIT-SR','AUTO-KIT-DE','RFQ-10','BUS-PRO','TEAM','ACADEMY-STARTER','DPL-SR'];
 assert.deepEqual([...data.matchAll(/sku:"([^"]+)"/g)].map(x=>x[1]).sort(),expected.sort());
 assert.match(s,/catalogPrice\(locale,card.sku\)/);assert.match(s,/\[data-shop-filter\]/);assert.match(s,/card.hidden=!visible/);
 assert.match(s,/#office-membership/);assert.match(s,/#team-membership/);assert.match(s,/Details & Bestellung/);assert.match(s,/Detalji i naručivanje/);
});
