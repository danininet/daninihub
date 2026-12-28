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
   assert.equal((html.match(/class="sector-icon"/g)||[]).length,9);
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

test('Purchase buttons on light AUTO-CHECK and Starter Pack panels retain AA contrast in all defined states',()=>{
 const css=read('src/styles/global.css');
 const root=':is(#autocheck-purchase,#autocheck-sandbox,#starter-pack-sandbox)';
 const luminance=hex=>{
  const h=hex.slice(1);const full=h.length===3?[...h].map(c=>c+c).join(''):h;
  const [r,g,b]=full.match(/../g).map(c=>parseInt(c,16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
  return 0.2126*r+0.7152*g+0.0722*b;
 };
 const ratio=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);};
 const rule=suffix=>{
  const start=css.indexOf(root+suffix+'{');assert.ok(start>=0,suffix);
  const body=css.slice(css.indexOf('{',start)+1,css.indexOf('}',start));
  return Object.fromEntries([...body.matchAll(/([a-z-]+):([^;}]+)/g)].map(m=>[m[1],m[2]]));
 };
 for(const suffix of [' :is(a.button,button.button)',' :is(a.button,button.button).secondary',' :is(a.button,button.button):hover:not(:disabled)',' button.button:disabled']){
  const d=rule(suffix);const value=ratio(d.color,d.background);
  assert.ok(value>=4.5,suffix+' contrast '+value.toFixed(2));
 }
 const focus=rule(' :is(a.button,button.button):focus-visible');
 assert.ok(ratio(focus.outline.match(/#[0-9a-f]{6}/i)[0],'#e8f2f3')>=3);
 assert.equal(rule(' :is(a.button,button.button)').opacity,'1');
});
