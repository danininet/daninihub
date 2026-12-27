import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const read=p=>readFileSync(p,'utf8');
test('DANINI Hub links to the independent AutoDanini offering and retains local free tools',()=>{
 const h=read('src/components/Header.astro'),home=read('src/components/DaniniLanding.astro'),catalog=read('src/pages/[locale]/wissen/produkte/index.astro');
 assert.match(h,/https:\/\/autodanini\.de\/\$\{locale\}\/\#pakete/);
 assert.match(h,/home \+ "auto-check\/"/);
 assert.match(home,/https:\/\/autodanini\.de\/\$\{locale\}\/\#pakete/);
 assert.match(catalog,/https:\/\/autodanini\.de\/\$\{locale\}\/\#pakete/);
 assert.ok(catalog.indexOf('id="commercial-overview"')<catalog.indexOf('id="digital-products"'),'priority product lines before free tools');
 assert.match(catalog,/class="pd-plan-cover"/);
});
test('AutoDanini build shows same-language DANINI Hub, Business, Academy and meaningful illustrated cards with approved catalog price and inactive purchase',()=>{
 const temp=mkdtempSync(join(tmpdir(),'brand-bridge-')),out=join(temp,'release');
 try{
  execFileSync(process.execPath,['docs/launch/autodanini-de/build.cjs',out,'--release-candidate']);
  for(const locale of ['sr','de']){
   const html=read(join(out,locale,'index.html'));
   assert.ok(html.includes('class="brand-network"'));
   for(const target of ['','business/','akademija/','wissen/produkte/'])assert.ok(html.includes('href="https://daninihub.com/'+locale+'/'+target+'"'),target);
   assert.ok(html.includes('href="https://daninihub.com/'+locale+'/auto-check/#auto-dossier-compare"'));
   assert.ok(html.includes('href="https://daninihub.com/auto/import/#import-plan"'));
   assert.equal((html.match(/class="product-preview"/g)||[]).length,2);assert.equal((html.match(/class="product-symbol"/g)||[]).length,3);assert.ok(html.includes('id="autocheck-pay" hidden')&&html.includes('id="autocheck-approved-price" class="product-price">29,00 €'));
   const categoryPhotos=[...html.matchAll(/class="sector-photo sector-photo-([a-z0-9-]+)"/g)].map(m=>m[1]);
   assert.equal(categoryPhotos.length,9); assert.equal(new Set(categoryPhotos).size,9);
   assert.ok(readFileSync(join(out,"assets","categories.webp")).length>1000);
   assert.match(read(join(out,"assets","style.css")),/categories\.webp/);
   assert.ok(html.includes('noindex,nofollow'));
   assert.doesNotMatch(html,/(?:79|149)\s*€/);
  }
 }finally{rmSync(temp,{recursive:true,force:true});}
});
test('AutoDanini prioritizes its commercial flagship before free tools and local account link',()=>{
 const temp=mkdtempSync(join(tmpdir(),'auto-sales-priority-')),out=join(temp,'release');
 try{
  execFileSync(process.execPath,['docs/launch/autodanini-de/build.cjs',out,'--release-candidate']);
  for(const locale of ['de','sr']){
   const html=read(join(out,locale,'index.html'));
   assert.ok(html.indexOf('id="autocheck-purchase"')<html.indexOf('id="kauf-checkliste"'));
   assert.ok(html.includes('href="https://daninihub.com/'+locale+'/wissen/produkte/#membership"'));
   assert.ok(html.includes(locale==='de'?'Geschützter PDF-Bericht':'Zaštićen PDF izveštaj'));
   assert.ok(html.includes(locale==='de'?'Einmalzahlung, kein Abonnement':'Jednokratno plaćanje, bez pretplate'));
   assert.doesNotMatch(html,/(?:79|149)\s*€/);
  }
 }finally{rmSync(temp,{recursive:true,force:true});}
});
