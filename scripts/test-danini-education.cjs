'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../dist');
function page(p){const f=path.join(root,p);assert.ok(fs.existsSync(f),'missing rendered page '+p);return fs.readFileSync(f,'utf8')}
for(const lang of ['de','sr']){
 const home=page(lang+'/index.html');
 const academy=page(lang+'/akademija/index.html');
 const hub=page(lang+'/wissen/index.html');
 const catalog=page(lang+'/wissen/produkte/index.html');
 assert.ok(catalog.includes('/'+lang+'/akademija/'),'Academy product must be linked from catalog '+lang);
 assert.ok(catalog.indexOf('pd-education')<catalog.indexOf('pd-grid'),'Academy must be primary catalog card '+lang);
 assert.ok(home.includes('/'+lang+'/akademija/'),'academy missing as homepage CTA '+lang);
 assert.ok(home.includes('DANINI Business')&&home.includes('AUTODANINI'),'existing live examples lost '+lang);
 assert.ok(home.includes(lang==='de'?'DANINI AKADEMIE':'DANINI AKADEMIJA'),'academy not first-class '+lang);

 // Academy stays fully available, but its module status belongs on its own page.
 assert.ok(academy.includes(lang==='de'?'Sechs kostenlose Lektionen sind verfügbar':'Šest besplatnih lekcija je dostupno'),'Academy must clearly describe six available free lessons '+lang);
 assert.ok(academy.includes(lang==='de'?'Alle sechs Praxislektionen sind verfügbar':'Dostupno je svih šest praktičnih modula'),'Academy must clearly disclose six available modules '+lang);
 assert.ok(home.includes(lang==='de'?'Digitale Werkzeuge für Fahrzeugkäufe, Geschäftsanfragen und den Aufbau eines Unternehmens.':'Digitalni alati za kupovinu vozila, poslovne ponude i razvoj sopstvenog posla.'),'Product-oriented DANINI homepage heading missing '+lang);
 assert.ok(home.includes('data-home-demo="auto"')&&home.includes('data-home-demo="business"'),'demo outcomes missing '+lang);
 assert.ok(home.includes(lang==='de'?'Fiktives Inserat':'Izmišljeni oglas'),'fictional demo disclosure missing '+lang);
 assert.ok(home.includes(lang==='de'?'Fiktive Anfrage':'Izmišljeni upit'),'fictional business disclosure missing '+lang);
 if(lang==='de')assert.ok(!home.includes('DANINI AKADEMIJA / KOSTENLOSE BILDUNG'),'wrong German heading');
 assert.ok(hub.includes('/'+lang+'/akademija/'),'knowledge hub backlink missing '+lang);
 assert.ok(academy.includes('DANINI')&&academy.includes('AutoDanini'),'education examples missing '+lang);
 assert.ok(academy.includes('data-education-pdf'),'printable worksheet missing '+lang);
 assert.equal((academy.match(/class="ed-prompt"/g)||[]).length,3,'expected three AI prompts '+lang);
 const worksheetFields=(academy.match(/<textarea[^>]*maxlength=/g)||[]).filter(tag=>!tag.includes('danini-assistant-question'));
 assert.equal(worksheetFields.length,5,'expected five worksheet fields (excluding shared assistant) '+lang);
 assert.equal((academy.match(/class="ed-module ed-live"/g)||[]).length,6,'six free modules live '+lang);
 assert.equal((academy.match(/class="ed-module ed-pending"/g)||[]).length,0,'no modules remain planned '+lang);
 assert.ok(!/garantovana zarada|guaranteed income|garantiertes Einkommen/i.test(academy),'income promise forbidden '+lang);
 assert.ok(academy.includes('/'+lang+'/business/')&&academy.includes('/'+lang+'/wissen/checkliste/'),'cases not linked '+lang);
 assert.ok(home.includes('/'+lang+'/auto-check/')&&home.includes('/'+lang+'/business/'),'existing services inaccessible '+lang);
 for(const id of ['04','05','06']){
   const lesson=page(lang+'/akademija/modul-'+id+'/index.html');
   assert.ok(academy.includes('/'+lang+'/akademija/modul-'+id+'/'),'lesson link '+lang+id);
   assert.ok(lesson.includes('https://daninihub.com/'+lang+'/akademija/modul-'+id+'/'),'lesson canonical '+lang+id);
   assert.ok(!lesson.includes('noindex,follow'),'lesson indexability '+lang+id);
   assert.ok(lesson.includes('data-lesson-print')&&lesson.includes('academyl-flow'),'print and visual '+lang+id);
   assert.ok(lesson.includes(lang==='de'?'Mit KI erstellt':'Kreirano uz AI'),'AI disclosure '+lang+id);
   assert.ok(lesson.includes('https://')&&lesson.includes('academy-lesson-nav'),'sources and navigation '+lang+id);
   const asset='danini-modul'+id+'-arbeitsblatt-de-sr.csv';
   assert.ok(lesson.includes('/downloads/akademija/'+asset)&&fs.statSync(path.join(root,'downloads/akademija',asset)).size>100,'worksheet '+lang+id);
 }
 const module02=page(lang+'/akademija/modul-02/index.html');
 const module03=page(lang+'/akademija/modul-03/index.html');
 assert.ok(module03.includes('https://daninihub.com/'+lang+'/akademija/modul-03/'),'Module 03 canonical '+lang);
 assert.ok(module03.includes('data-lesson-print'),'Module 03 print '+lang);
 assert.ok(module03.includes('DANINI Business')&&module03.includes('AutoDanini'),'Module 03 examples '+lang);
 assert.ok(academy.includes('/'+lang+'/akademija/modul-03/'),'Module 03 link '+lang);
 for(const file of ['danini-modul03-ponuda-angebot.csv','danini-modul03-offer-worksheet-de-sr.md']){assert.ok(fs.statSync(path.join(root,'downloads/akademija',file)).size>100,'missing Module 03 download '+file);assert.ok(module03.includes('/downloads/akademija/'+file),'Module 03 download link '+file);}
 assert.ok(module02.includes('https://daninihub.com/'+lang+'/akademija/modul-02/'),'Module 02 canonical '+lang);
 assert.ok(!module02.includes('noindex,follow'),'Module 02 must be indexable '+lang);
 assert.ok(academy.includes('/'+lang+'/akademija/modul-02/'),'Module 02 navigation missing '+lang);
 assert.ok(module02.includes('data-lesson-print'),'Module 02 print action missing '+lang);
 for(const asset of ['danini-starter-kit-recherche.csv','danini-starter-kit-offer-de-sr.md','danini-starter-kit-checklist-de-sr.md']){
   assert.ok(academy.includes('/downloads/akademija/'+asset),'Starter kit download link missing '+asset);
   assert.ok(fs.statSync(path.join(root,'downloads/akademija',asset)).size>100,'Starter Kit download missing in built assets '+asset);
 }
 const canonical='https://daninihub.com/'+lang+'/akademija/';
 assert.ok(academy.includes(canonical),'academy SEO canonical missing '+lang);
 console.log('PASS DANINI academy',lang,'landing, six lessons, Starter Kit, prompts, worksheet, business cases');
}
const sitemap=page('sitemap.xml');
for(const lang of ['de','sr']){
 assert.ok(sitemap.includes('https://daninihub.com/'+lang+'/akademija/'),'missing sitemap '+lang);
 assert.ok(sitemap.includes('https://daninihub.com/'+lang+'/akademija/modul-02/'),'missing Module 02 sitemap '+lang);
 for(const id of ['03','04','05','06']) assert.ok(sitemap.includes('https://daninihub.com/'+lang+'/akademija/modul-'+id+'/'),'missing module sitemap '+lang+id);
}
console.log('PASS DANINI academy sitemap / de sr');

// Free Builder must produce a readable offline operational package without using AI or server storage.
for(const lang of ['de','sr']){
 const builder=page(lang+'/akademija/builder/index.html');
 assert.ok(builder.includes('id="demo-print"'),'missing printable packet action '+lang);
 assert.ok(builder.includes('id="demo-text"'),'missing readable text export '+lang);
 assert.ok(builder.includes('id="demo-export"'),'existing JSON export removed '+lang);
 assert.ok(builder.includes('/js/academy-builder.js'),'existing client-only demo script missing '+lang);
}
const builderScript=fs.readFileSync(path.join(__dirname,'../public/js/academy-builder.js'),'utf8');
assert.match(builderScript,/function packageEvidence\(/,'evidence grouping missing');
assert.match(builderScript,/function packageText\(/,'readable operational text missing');
assert.match(builderScript,/window\.print\(\)/,'print action missing');
assert.match(builderScript,/text\/plain;charset=utf-8/,'offline UTF-8 download missing');
assert.match(builderScript,/DANINI nije nezavisno proverio podatke/,'SR disclosure missing');
assert.match(builderScript,/DANINI hat keine Angaben unabhängig verifiziert/,'DE disclosure missing');
console.log('PASS Academy Builder DE/SR printable offline starter pack and evidence labeling');


/* Visual regression guard: Academy 3-step diagrams, light knowledge sections,
   and measurable AA contrast. No brittle screenshot-only assertion. */
const academySource=fs.readFileSync(path.join(__dirname,'../src/pages/[locale]/akademija/index.astro'),'utf8');
const lesson03Source=fs.readFileSync(path.join(__dirname,'../src/layouts/AcademyModule03Layout.astro'),'utf8');
const knowledgeSource=fs.readFileSync(path.join(__dirname,'../src/pages/[locale]/wissen/index.astro'),'utf8');
assert.match(academySource,/class="ed-map-grid"/,'three-step graphic missing');
assert.match(academySource,/class="ed-map-caption"/,'infographic disclosure missing');
assert.match(academySource,/ed-map-grid li/,'infographic styling missing');
assert.match(lesson03Source,/class="academyl-flow"/,'Module 03 graphic missing');
assert.match(knowledgeSource,/section white kh-section-light/g,'knowledge light section styling missing');
assert.equal((knowledgeSource.match(/section white kh-section-light/g)||[]).length,2,'both knowledge light panels required');
assert.match(knowledgeSource,/\.section\.white\.kh-section-light\{background:#f4f8fb/,'knowledge background override missing');
function contrastRatio(fg,bg){
 const lum=h=>{const rgb=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
 return rgb.map((x,i)=>(x<=.04045?x/12.92:((x+.055)/1.055)**2.4)*[.2126,.7152,.0722][i]).reduce((a,b)=>a+b,0);};
 const a=lum(fg),b=lum(bg);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
}
for(const [fg,bg,label] of [
 ['#102d41','#f4f8fb','knowledge headings'],
 ['#365468','#f4f8fb','knowledge descriptions'],
 ['#75520b','#f4f8fb','gold kicker on light background'],
 ['#f5f9fb','#102c41','Academy method text'],
 ['#e2edf3','#102c41','Academy method supporting text'],
 ['#173e50','#ffffff','Module 03 diagram titles']
])assert.ok(contrastRatio(fg,bg)>=4.5,label+' WCAG AA failed: '+contrastRatio(fg,bg).toFixed(2));
console.log('PASS visual source and WCAG contrast baseline for Academy + Wissen');


/* Issue #268: guard against recurring poor contrast and icon regressions.
   Browser QA is still required for rendered gradient/photo backgrounds. */
const landingSource=fs.readFileSync(path.join(__dirname,'../src/components/DaniniLanding.astro'),'utf8');
const businessSource=fs.readFileSync(path.join(__dirname,'../src/components/BusinessLanding.astro'),'utf8');
const iconSource=fs.readFileSync(path.join(__dirname,'../src/components/DaniniIcon.astro'),'utf8');
const globalSource=fs.readFileSync(path.join(__dirname,'../src/styles/global.css'),'utf8');
for(const [name,source,icons] of [
 ['home',landingSource,['academy','business','car']],
 ['business',businessSource,['search','message','shield']],
 ['academy',academySource,['search','shield','document']]
]){
 assert.match(source,/import DaniniIcon from/,'missing shared semantic icons '+name);
 for(const icon of icons)assert.ok(source.includes(icon),'missing '+icon+' icon in '+name);
}
assert.match(iconSource,/aria-hidden="true" focusable="false"/,'decorative SVG must not duplicate adjacent labels');
assert.match(landingSource,/\.d-contact \.d-eyebrow\{color:#facc15\}/,'dark homepage contact text regressed');
assert.match(businessSource,/\.b-hero \.b-eyebrow\{color:#facc15\}/,'dark Business hero text regressed');
assert.match(globalSource,/\.bc-form :is\(p,small\)/,'missing light Business form text tokens');
assert.match(globalSource,/\.ac-form :is\(p,small\)/,'missing light Auto form text tokens');
for(const [fg,bg,label] of [
 ['#facc15','#0f172a','homepage dark contact eyebrow'],
 ['#facc15','#112236','business dark CTA eyebrow'],
 ['#40566a','#ffffff','light form text'],
 ['#102238','#ffffff','light form labels'],
 ['#075e58','#ffffff','light form links']
])assert.ok(contrastRatio(fg,bg)>=4.5,label+' contrast AA failed');
console.log('PASS issue #268 dark CTA contrast, light forms and first-party SVG icon guards');

// P0 availability regression: the FREE six-step builder is publicly active even when protected OTP storage is disabled.
const builderSource=fs.readFileSync(path.join(__dirname,'../src/pages/[locale]/akademija/builder/index.astro'),'utf8');
const builderClient=fs.readFileSync(path.join(__dirname,'../public/js/academy-builder.js'),'utf8');
const homepageSource=fs.readFileSync(path.join(__dirname,'../src/components/DaniniLanding.astro'),'utf8');
for(const lang of ['de','sr']){
 const builderHtml=page(lang+'/akademija/builder/index.html');
 const homeHtml=page(lang+'/index.html');
 const academyHtml=page(lang+'/akademija/index.html');
 assert.ok(builderHtml.includes('id="demo"'),'free Builder missing '+lang);
 assert.ok(!builderHtml.includes('noindex,follow'),'free Builder incorrectly hidden from SEO '+lang);
 assert.ok(homeHtml.includes('/'+lang+'/akademija/builder/'),'homepage free Builder CTA missing '+lang);
 assert.ok(academyHtml.includes('/'+lang+'/akademija/builder/'),'Academy free Builder CTA missing '+lang);
}
assert.ok(!builderSource.includes('geschützter Pilot')&&!builderSource.includes('zaštićeni pilot'),'obsolete pilot title');
assert.ok(!builderSource.includes('Noch nicht öffentlich freigeschaltet')&&!builderSource.includes('Još nije javno aktiviran'),'incorrect unavailable metadata');
assert.ok(!builderClient.includes('Der Business Builder wird vorbereitet')&&!builderClient.includes('AI Business Builder je u pripremi'),'incorrect runtime availability banner');
assert.match(builderClient,/Besplatni Business Builder je aktivan/,'missing SR positive availability');
assert.match(builderClient,/Der kostenlose Business Builder ist jetzt nutzbar/,'missing DE positive availability');
assert.ok(homepageSource.includes('Kostenlosen Business Builder starten'),'homepage active product CTA missing');
console.log('PASS live free Builder availability messaging, DE/SR home CTAs and indexability');
