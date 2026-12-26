'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),vm=require('node:vm');
const sectors=require('./sectors.cjs');
const dir=process.argv[2];if(!dir)throw Error('Provide generated output directory');
const release=process.argv[3]==='--release-candidate';
for(const locale of ['sr','de']){
 const page=fs.readFileSync(path.join(dir,locale,'index.html'),'utf8');
 assert.equal((page.match(/<h1>/g)||[]).length,1);assert.ok(page.includes('class="ready-offer"'));assert.ok(page.indexOf('id="pakete"')<page.indexOf('id="start"'));assert.ok(page.includes('href="#pakete" class="nav-products"'));assert.equal((page.match(/data-plan=/g)||[]).length,3);assert.equal((page.match(/data-sector=/g)||[]).length,9);
 assert.ok(page.includes('noindex,nofollow')&&page.includes('href="../'+(locale==='sr'?'de':'sr')+'/"'));
 assert.ok(page.includes(locale==='de'?'kein Warenverkauf, kein Lager':'nema prodaje robe ni lagera'));if(release)assert.ok(!page.match(/(?:29|79|149)\s*€/));else for(const price of ['29 €','79 €','149 €+'])assert.ok(page.includes(price));assert.ok(page.indexOf('id="pakete"')<page.indexOf('id="sektori"'));assert.ok(page.includes('id="sample-report"')&&page.includes('id="download-case"'));assert.ok(page.includes('utm_source=autodanini')&&page.includes('https://daninihub.com/'+locale+'/auto-check/'));
 if(release){assert.ok(page.includes('rel="canonical" href="https://autodanini.de/'+locale+'/'));for(const lang of ['de','sr-Latn','x-default'])assert.ok(page.includes('hreflang="'+lang+'"'));}
 else assert.ok(!page.includes('rel="canonical"'));
 for(const asset of ['hero.webp','mark.svg','style.css','interest.js'])assert.ok(fs.statSync(path.join(dir,'assets',asset)).size>0);
 const handlers={}, elements={};
 function elem(id){return elements[id]||=( {dataset:{},hidden:false,value:'',selectedOptions:[{textContent:'Test package'}],addEventListener:(evt,cb)=>handlers[id+':'+evt]=cb,focus(){},select(){}});}
 elem('#draft').hidden=true;elem('#service').value='online';elem('#result').dataset={invalid:'invalid',copied:'copied'};
 const ctas=['online','seller','inspection'].map(id=>{let el=elem(id);el.dataset.plan=id;return el;});
 const campaignLinks=['../sr/','../de/'].map(href=>({href,getAttribute:()=>href}));
 const sectorCtas=sectors.map(a=>{let el=elem(a.id);el.dataset.sector=a.id;return el;});
 const select=elem('#sector');select.value='cars';Object.defineProperty(select,'selectedOptions',{get(){const a=sectors.find(s=>s.id===select.value);return [{textContent:a[locale][0],dataset:{question:a[locale][2],questionDe:a.de[2]}}]}});
 vm.runInNewContext(fs.readFileSync(path.join(dir,'assets','interest.js'),'utf8'),{document:{body:{dataset:{locale}},querySelector:elem,querySelectorAll:s=>s==='[data-plan]'?ctas:s==='[data-campaign-link]'?campaignLinks:sectorCtas},URL,URLSearchParams,location:{search:'?utm_source=qa&utm_medium=test&utm_campaign=launch_validation&utm_content='+locale+'&unsafe=secret&bad_parameter=x'},navigator:{}});
 for(const a of campaignLinks){assert.ok(a.href.includes('utm_source=qa'));assert.ok(!a.href.includes('unsafe')&&!a.href.includes('bad_parameter'));}
 const submit=()=>handlers['#interest:submit']({preventDefault(){}});
 handlers['seller:click']();assert.equal(elem('#service').value,'seller');
 for(const bad of ['', 'short','javascript:alert(1234)','https://user:pass@example.com/vehicle','javascript: alert(1234)','ftp://example.com/vehicle','https:example.com']){elem('#listing').value=bad;submit();assert.equal(elem('#draft').hidden,true);}
 elem('#listing').value='https://example.com/vehicle/fictional';
 elem('#referral').value='bad code';submit();assert.equal(elem('#draft').hidden,true);
 elem('#referral').value='REF-TEST';
 for(const sample of ['Traktor: John Deere 6155R, 2019','BMW: 320d, Baujahr 2018']){elem('#listing').value=sample;submit();assert.equal(elem('#draft').hidden,false);assert.ok(elem('#message').value.includes(sample));}
 elem('#listing').value='https://example.com/vehicle/fictional';
 elem('#equipment').value='Test tractor';elem('#part-spec').value='OEM-FAKE-123';elem('#quantity').value='4';elem('#condition').value='new';elem('#destination').value='Serbia';
 for(const a of sectors){
  handlers[a.id+':click']();assert.equal(select.value,a.id);assert.equal(elem('#sector-question').textContent,a[locale][2]);assert.equal(elem('#draft').hidden,true);
  submit();assert.equal(elem('#draft').hidden,false);
  const msg=elem('#message').value;
  assert.ok(msg.includes('utm_source=qa')&&msg.includes('example.com/vehicle')&&msg.includes(a[locale][0])&&msg.includes(a.de[2])&&msg.includes('REF-TEST'));
  assert.ok(elem('#mail').href.startsWith('mailto:info@daninihub.com?subject='));
  const part=['parts','tyres'].includes(a.id);assert.equal(elem('#parts-fields').hidden,!part);assert.equal(msg.includes('OEM-FAKE-123'),part);
  if(part){elem('#listing').value='';submit();assert.equal(elem('#draft').hidden,false);assert.ok(elem('#message').value.includes('OEM-FAKE-123')&&elem('#message').value.includes('Serbia'));assert.ok(elem('#buyer-input').textContent.includes('Serbia'),'personal checklist must preserve destination');assert.ok(elem('#buyer-input').textContent.includes(locale==='de'?'Neu':'Novo'),'personal checklist must preserve condition');elem('#quantity').value='0';submit();assert.equal(elem('#draft').hidden,true);elem('#quantity').value='4';elem('#listing').value='https://example.com/vehicle/fictional';}
 }
 handlers['inspection:click']();assert.ok(elem('#draft').hidden);assert.equal(elem('#service').value,'inspection');assert.equal(elem('#message').value,'');
 console.log('PASS '+locale+' — 9 categories, local questions, CTA, invalid input, email draft, UTM/referral, draft reset, metadata, inactive prices');
}
assert.ok(fs.readFileSync(path.join(dir,'robots.txt'),'utf8').includes('Disallow: /'));
if(release){const xml=fs.readFileSync(path.join(dir,'sitemap.xml'),'utf8');for(const p of ['','de/','sr/'])assert.ok(xml.includes('<loc>https://autodanini.de/'+p+'</loc>'));}
console.log('PASS root robots and assets; release metadata '+(release?'present':'not exposed'));
