import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
test('homepage leads with all three products and keeps the humanitarian link after the product content',()=>{
 const s=read('src/components/DaniniLanding.astro');
 const entry=s.indexOf('id="product-entry"'),end=s.indexOf('class="d-hero"',entry);
 const top=s.slice(entry,end);
 assert.ok(entry>=0&&end<s.indexOf('class="d-community"'));
 assert.match(top,/<h2>AUTO-CHECK<\/h2>/);assert.match(top,/<h2>RFQ Manager · 10<\/h2>/);
 assert.match(top,/<h2>AI Business Starter Pack<\/h2>/);
 assert.match(top,/href=\{rfq\}/);assert.match(top,/href=\{starterPack\}/);assert.match(top,/href=\{autoCheckOffer\}/);
 assert.match(top,/Besplatni alati · 0 €/);assert.doesNotMatch(top,/<img|buy\.stripe\.com|Jetzt kaufen|Kupi odmah/);
 assert.match(s,/pomoc-baric\//);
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
 assert.match(s,/28 strana, 14 po jeziku/);assert.match(s,/28 Seiten, 14 je Sprache/);assert.match(s,/sku="ACADEMY-STARTER" href="#starter-pack-sandbox"/);const gate=read('src/components/PublicProductOffer.astro');assert.match(gate,/Online-Kauf derzeit nicht verfügbar/);assert.match(gate,/Kupovina trenutno nije dostupna/);assert.match(gate,/<div data-offer-live hidden>/);assert.match(gate,/fetchPublicOffer\(sku\)/);
 assert.doesNotMatch(s,/Kupi odmah|Jetzt kaufen/);
});

test('buyer benefit precedes file formats and technical implementation; status remains truthful',()=>{
 const home=read('src/components/DaniniLanding.astro');
 const entry=home.slice(home.indexOf('id="product-entry"'),home.indexOf('class="d-hero"'));
 assert.match(entry,/Proverite poslovnu ideju i isplativost ponude/);
 assert.match(entry,/Geschäftsidee prüfen, Angebot kalkulieren/);
 assert.doesNotMatch(entry,/PDF, Excel/);
 const catalog=read('src/pages/[locale]/wissen/produkte/index.astro');
 assert.match(catalog,/Pre nego što uložite novac, utvrdite kome je vaša ponuda potrebna/);
 assert.match(catalog,/Odgovorite nemačkom kupcu bez preuranjenog obećanja/);
 assert.match(catalog,/Još nije u prodaji|JOŠ NIJE U PRODAJI/);
 const pack=read('src/pages/[locale]/akademija/starter-pack/index.astro');
 assert.match(pack,/Rezultati koje ćete imati na kraju rada/);
 assert.match(pack,/Was Sie am Ende in der Hand haben/);
 assert.match(pack,/2 PDF vodiča, 2 Excel radne sveske/);
 const business=read('src/components/BusinessLanding.astro');
 assert.match(business,/Od upita nemačkog kupca do jasne ponude/);
 assert.match(business,/Aus der Kundenanfrage schneller zu einem klaren Angebot/);
 const auto=read('docs/launch/autodanini-de/build.cjs');
 assert.match(auto,/izbegnite nepotreban put|Izbegnite nepotreban put/);
 assert.match(auto,/id="autocheck-pay" hidden/); assert.match(auto,/id="autocheck-approved-price" class="product-price" hidden/); const autoCheckout=read('docs/launch/autodanini-de/interest.js'); assert.match(autoCheckout,/config\?\.enabled!==true\|\|config\.mode!=='live'\|\|config\.sku!=='AUTO-CHECK'/); assert.match(autoCheckout,/config\.currency!=='eur'\|\|config\.amountCents!==2900/); assert.match(autoCheckout,/pay\.hidden=true;pay\.removeAttribute\('href'\)/);
});
