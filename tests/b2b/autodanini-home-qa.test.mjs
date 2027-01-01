import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const home=readFileSync('src/components/Home.astro','utf8');
const advisor=readFileSync('src/pages/[locale]/ai-savetnik.astro','utf8');
const client=readFileSync('public/danini-advisor-client.js','utf8');
const nav=readFileSync('src/components/Header.astro','utf8');

test('SR/DE automotive hero and universal source input',()=>{
 assert.match(home,/Našao si auto u Nemačkoj?/);
 assert.match(home,/Auto in Deutschland gefunden?/);
 assert.match(home,/<textarea id="vehicle-source"/);
 assert.match(home,/maxlength="6000"/);
 assert.match(home,/podaci stvarno dostupni/);
 assert.match(home,/prepoznaje izvor oglasa/);
});
test('Balkan-first copy and sample deliverables are labeled fictional in DE/SR',()=>{
 const brand=readFileSync('src/components/DaniniLanding.astro','utf8');
 const business=readFileSync('src/components/BusinessLanding.astro','utf8');
 assert.match(brand,/Za firme sa Balkana/);
 assert.match(business,/DANINI pomaže u oba smera/);
 assert.match(business,/Aus der Kundenanfrage schneller zu einem klaren Angebot/);
 assert.match(business,/Od upita nemačkog kupca do jasne ponude/);
 assert.match(business,/DEMO · NIJE STVARNI KLIJENT/);
 assert.match(business,/DEMO · KEIN KUNDENPROJEKT/);
 assert.match(home,/DEMO · NIJE STVARNO VOZILO/);
 assert.match(home,/DEMO · KEIN ECHTES FAHRZEUG/);
 assert.match(home,/Transport, Prüfung und weitere Abgaben nicht ermittelt/);
 assert.doesNotMatch(home,/KI-Berater und Fahrzeugprüfung/);
});

test('AutoDanini support and protected product ordering retain separate inquiry safeguards',()=>{
 const contact=readFileSync('src/components/AutoContact.astro','utf8');
 assert.doesNotMatch(home,/<AutoContact\b/);
 assert.match(home,/id="contact"/);
 assert.match(home,/mailto:info@daninihub\.com\?subject=DANINI%20-%20AUTO-CHECK/);
 assert.match(home,/Bitte senden Sie keine vertraulichen Unterlagen oder personenbezogenen Daten Dritter/);
 assert.match(home,/Molimo vas da ne šaljete poverljiva dokumenta ni lične podatke drugih osoba/);
 assert.match(home,/<PublicProductOffer\b[^>]*sku="AUTO-CHECK"/);
 const offer=readFileSync('src/components/PublicProductOffer.astro','utf8');
 assert.match(offer,/<div data-offer-live hidden>/);
 assert.match(offer,/fetchPublicOffer\(sku\)/);
 assert.match(offer,/live\.hidden=!offer/);
 assert.match(contact,/id="contact"/);
 assert.match(contact,/data-auto-enquiry data-locale=\{locale\}/);
 assert.match(contact,/fetch\("\/api\/lead\/status"/);
 assert.match(contact,/fetch\("\/api\/lead"/);
 assert.match(contact,/kind:"vehicle"/);
 assert.match(contact,/language:de\?"de":"sr"/);
 assert.match(contact,/data-auto-captcha/);
 assert.match(contact,/turnstileToken:token/);
 assert.match(contact,/response\.status!==202/);
 assert.match(contact,/mailto:info@daninihub\.com/);
 assert.match(contact,/href=\{"\/"\+locale\+"\/datenschutz\/"\}/);
});

test('client side handoff does not expose source in query or network',()=>{
 assert.match(home,/sessionStorage\.setItem\("danini-advisor-source-v1"/);
 assert.match(home,/window\.location\.assign/);
 assert.doesNotMatch(home,/URLSearchParams|encodeURIComponent\(value\)/);
 assert.match(client,/sessionStorage\.getItem\('danini-advisor-source-v1'\)/);
 assert.match(client,/sessionStorage\.removeItem\('danini-advisor-source-v1'\)/);
});
test('PR207 three questions and risk UI wired in both locales',()=>{
 assert.match(advisor,/data-advisor data-locale=\{locale\}/);
 assert.match(advisor,/data-question=\{i\}/);
 assert.match(advisor,/data-risk-row=\{i\}/);
 assert.match(advisor,/id="listing"/);
 assert.match(advisor,/id="advisor-contact"/);
 assert.doesNotMatch(advisor,/id="advisor-cta"/);
 assert.match(advisor,/danini-advisor-client\.js/);
 assert.match(client,/fetch\('\/api\/lead\/status'/);
 assert.match(client,/fetch\('\/api\/ai-intake'/);
 assert.match(advisor,/Kostenübersicht/);
 assert.match(advisor,/Pregled troškova/);
});
test('DANINI navigation keeps both commercial lines and languages',()=>{
 for(const label of ['Startseite','Početna','DANINI Akademie','DANINI Akademija','DANINI Business','AutoDanini','Unsere Methode','Naša metoda','Kontakt']) assert.ok(nav.includes(label),label);
 const brand=readFileSync('src/components/DaniniLanding.astro','utf8');
 const business=readFileSync('src/components/BusinessLanding.astro','utf8');
 const route=readFileSync('src/pages/[locale]/auto-check.astro','utf8');
 const rootPage=readFileSync('src/pages/index.astro','utf8');
 assert.match(rootPage,/DaniniLanding/);
 assert.match(brand,/Nauči kako da uz AI izgradiš sopstveno online preduzeće/);
 assert.match(brand,/Mit KI ein eigenes Online-Business entwickeln/);
 assert.match(business,/DANINI Anfragebüro/);
 assert.match(route,/slug="auto-check"/);
});

test('DANINI homepage opens one existing tool per visitor goal in DE and SR',()=>{
 const landing=readFileSync('src/components/DaniniLanding.astro','utf8');
 assert.match(landing,/Digitale Werkzeuge für Fahrzeugkäufe, Geschäftsanfragen und den Aufbau eines Unternehmens\./);
 assert.match(landing,/Digitalni alati za kupovinu vozila, poslovne ponude i razvoj sopstvenog posla\./);
 assert.match(landing,/const sellerTool = "\/" \+ locale \+ "\/wissen\/checkliste\/#seller-message";/);
 assert.match(landing,/<a href=\{sellerTool\}>/);
  assert.match(landing,/id="pilot-auto-beispiel"/);
 assert.ok(landing.includes('href={business + "#offer-draft"}'));
  assert.match(landing,/id="pilot-business-beispiel"/);
 const start=landing.indexOf('<div class="wrap d-free-wrap">');
 assert.ok(start>landing.indexOf('id="product-entry"'));
 const top=landing.slice(start,landing.indexOf('</section>',start));
 const actions=[...top.matchAll(/<a class="d-visual-service" ([^>\n]+)>([\s\S]*?)<\/a>/g)];
 assert.equal(actions.length,3);
 for (const [i,[href,de,sr]] of [["href={checklist}","Gebrauchtwagen vor der Anzahlung prüfen","Proverite auto pre kapare"],["href={business + \"#offer-draft\"}","Antwort auf eine Kundenanfrage vorbereiten","Pripremite odgovor nemačkom kupcu"],["href={builder}","Geschäftsidee prüfen","Proverite poslovnu ideju"]].entries()){
  assert.equal(actions[i][1],href);
  assert.ok(actions[i][2].includes(de));
  assert.ok(actions[i][2].includes(sr));
 }
 assert.ok(landing.includes('const checklist = "/" + locale + "/wissen/checkliste/";'));
 assert.ok(landing.includes('const builder = academy + "builder/";'));
 assert.match(landing,/Kaufdossier und Bestellung ansehen/);
 assert.match(landing,/Pogledajte dosije i naručivanje/);
 assert.match(landing,/class="d-card d-card-auto"/);
 assert.match(landing,/class="d-card d-card-business"/);
 assert.match(landing,/data-home-demo="auto"/);
 assert.match(landing,/data-home-demo="business"/);
 assert.match(landing,/DANINI AKADEMIE \/ KOSTENLOSE BILDUNG/);
 assert.match(landing,/DANINI AKADEMIJA \/ BESPLATNA EDUKACIJA/);
 assert.doesNotMatch(landing,/DANINI KENNENLERNEN · KOSTENLOS/);
 assert.doesNotMatch(landing,/HAUPTPRODUKT|GLAVNI PROIZVOD/);
});

test('AutoDanini free resources preserve locale without external checkout',()=>{
 const section=home.split('id="auto-digital-products"')[1].split('</section>')[0];
 for(const file of ['/de/materialien/7-fragen-vor-der-anzahlung.txt','/sr/materiali/7-pitanja-pre-kapare.txt']){
  assert.ok(section.includes(file),file);
  const text=readFileSync('public'+file,'utf8');
  assert.equal((text.match(/^[1-7]\. /gm)||[]).length,7);
  assert.match(text,/KI-GESTÜTZT|AI KORIŠĆEN|izrađeno uz podršku AI/);
 }
 assert.match(section,/wissen\/checkliste\//);
 assert.match(section,/download href=/);
 assert.doesNotMatch(section,/gumroad\.com|19,90 €|9,90 €|<form|<script|\/api\//);
 assert.match(home,/slug === "auto-check"/);
});

 test('Čalije is a practical DANINI Academy case with Business process, not an external main division',()=>{
 const academy=readFileSync('src/pages/[locale]/akademija/index.astro','utf8');
 const business=readFileSync('src/components/BusinessLanding.astro','utf8');
 const header=readFileSync('src/components/Header.astro','utf8');
 assert.match(academy,/id="calije-praxis"/);
 assert.ok(academy.includes('business/#calije-business'));
 assert.match(business,/id="calije-business"/);
 assert.ok(business.includes('akademija/#calije-praxis'));
 assert.ok(header.includes('akademija/#calije-praxis'));
 assert.ok(!header.includes('https://calije.daninihub.com/'));
 assert.match(academy,/profitabilnost/);
 });
