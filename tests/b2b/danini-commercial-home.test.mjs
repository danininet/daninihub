import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
test('homepage presents the real Starter Pack and catalog before the humanitarian banner and preserves donation path',()=>{
 const s=read('src/components/DaniniLanding.astro');
 const entry=s.indexOf('id="product-entry"'),banner=s.indexOf('class="d-solidarity"');
 assert.ok(entry>=0&&entry<banner,'product entry must be visible before existing humanitarian banner');
 const top=s.slice(entry,banner);
 assert.ok(top.includes('starterPack')&&top.includes('starterVisual'));
 assert.match(top,/Materijal je spreman; kupovina još nije aktivna/);
 assert.match(top,/Materialien fertig; Bestellung noch nicht möglich/);
 assert.match(s,/pomoc-baric\//);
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
 assert.match(s,/Sadržaj je završen\. Kupovina još nije dostupna/);
 assert.match(s,/Inhalte fertig\. Noch nicht bestellbar/);
 assert.doesNotMatch(s,/Kupi odmah|Jetzt kaufen/);
});
