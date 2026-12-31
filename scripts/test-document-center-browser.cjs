'use strict';
// Existing knowledge CI calls this across both languages and viewports.
const assert=require('node:assert/strict');
const fs=require('node:fs');
async function contrast(page, selectors){
 const checks=await page.evaluate(selectors=>{
  const rgb=s=>(s.match(/[0-9.]+/g)||[]).map(Number);
  const mix=(fg,bg)=>{const a=fg[3]??1;return fg.slice(0,3).map((v,i)=>v*a+bg[i]*(1-a));};
  const bg=el=>{const chain=[];for(let p=el;p;p=p.parentElement)chain.unshift(p);return chain.reduce((base,p)=>mix(rgb(getComputedStyle(p).backgroundColor),base),[255,255,255]);};
  const lum=c=>c.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
  return [...document.querySelectorAll(selectors)].filter(el=>el.getClientRects().length&&el.textContent.trim()).map(el=>{
   const back=bg(el),fore=mix(rgb(getComputedStyle(el).color),back),a=lum(back),b=lum(fore);
   return {tag:el.tagName,text:el.textContent.trim().slice(0,65),ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
  });
 },selectors);
 const bad=checks.filter(x=>x.ratio<4.5);
 assert.equal(bad.length,0,'Contrast < 4.5:1 '+JSON.stringify(bad));
 return checks.length;
}
async function testDocumentCenter(page,base,lang,width){
 const home=base+'/'+lang+'/wissen/dokumente/';
 await page.goto(home,{waitUntil:'domcontentloaded'});
 // Confirm the parent canvas and the light cards, not just computed foreground.
 let count=await contrast(page,'.document-card :is(h2,h3,p,a,small),.draft-status,.reg-wrap :is(h2,h3,p,label,a,small),.doc-ai :is(h2,p,a,button)');
 const cards=page.locator('.document-card');
 assert.equal(await cards.count(),6);
 assert.equal(new Set(await cards.locator('p').allTextContents()).size,6,'Each document needs its own purpose');
 const downloads=page.locator('[data-document-free-materials] a[download]');
 assert.equal(await downloads.count(),2,'Free existing PDF and TXT should be directly usable');
 for(let i=0;i<2;i++){
  const [dl]=await Promise.all([page.waitForEvent('download'),downloads.nth(i).click()]);
  assert.equal(await dl.failure(),null);
  const content=fs.readFileSync(await dl.path());
  if(dl.suggestedFilename().endsWith('.pdf'))assert.equal(content.subarray(0,5).toString(),'%PDF-');
  else assert.ok(content.length>50);
 }
 const urls=await cards.locator('a').evaluateAll(as=>as.map(a=>a.href));
 assert.equal(new Set(urls).size,6);
 for(const url of urls){
  const res=await page.goto(url,{waitUntil:'domcontentloaded'});
  assert.equal(res.status(),200);
  assert.match(await page.locator('meta[name=robots]').getAttribute('content'),/noindex/);
  assert.equal(await page.locator('.draft-warning').count(),1);
  count+=await contrast(page,'.contract-doc :is(h1,h2,p,a,button)');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'detail overflow');
  await page.evaluate(()=>{window.print=()=>window.__printCalled=true;});
  await page.locator('[data-document-print]').click();
  assert.ok(await page.evaluate(()=>window.__printCalled),'print button did not trigger');
  const [draftPdf]=await Promise.all([page.waitForEvent('download'),page.locator('[data-document-pdf]').click()]);
  assert.equal(await draftPdf.failure(),null);
  assert.match(draftPdf.suggestedFilename(),/\.pdf$/i);
  const downloaded=fs.readFileSync(await draftPdf.path());
  assert.equal(downloaded.subarray(0,5).toString(),'%PDF-');
  assert.ok(downloaded.length>3000,'Draft PDF is empty');
  assert.ok(await page.locator('[data-document-pdf-status] a[download]').isVisible(),'Mobile download fallback missing');
  if(width===390){await page.emulateMedia({media:'print'});assert.equal(await page.locator('header:visible,footer:visible,[data-danini-assistant]:visible').count(),0,'Print contains site chrome');assert.ok(await page.locator('.draft-warning').isVisible(),'Draft warning missing in print');const pdf=await page.pdf({format:'A4',printBackground:true});assert.equal(pdf.subarray(0,5).toString(),'%PDF-');assert.ok(pdf.length>3000);await page.emulateMedia({media:'screen'});}
 }
 console.log('PASS Documents '+lang+' '+width+': '+count+' contrast checks; 6 draft pages, 8 actual downloads, 6 print actions');
 await page.goto(home,{waitUntil:'domcontentloaded'});
}
module.exports={testDocumentCenter};
if(require.main===module)(async()=>{
 const {chromium}=require('@playwright/test');
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
 try{for(const lang of ['de','sr'])for(const width of [390,1366]){
  const page=await browser.newPage({viewport:{width,height:844},acceptDownloads:true});
  await testDocumentCenter(page,process.env.TEST_BASE||'http://127.0.0.1:4321',lang,width);
  await page.close();
 }}finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
