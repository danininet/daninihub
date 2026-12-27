'use strict';
// Run with existing Playwright dependency, against the private output directory.
const {chromium}=require('playwright');
const {processCase}=require('./process-case.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const dir=process.argv[2]&&path.resolve(process.argv[2]);
if(!dir||!fs.existsSync(path.join(dir,'sr/index.html')))throw new Error('Provide generated preview directory.');
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.webp':'image/webp','.svg':'image/svg+xml','.txt':'text/plain'};
(async()=>{
 const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1');
  const relative=url.pathname.replace(/^\/+/, '');
  const file=path.resolve(dir,relative+(url.pathname.endsWith('/')?'index.html':''));
  if(!file.startsWith(dir+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
 try{
 for(const locale of ['sr','de']){
  for(const size of [{width:1280,height:900},{width:390,height:844}]){
   const page=await browser.newPage({viewport:size});
   const errors=[],outbound=[];page.on('pageerror',e=>errors.push(String(e)));page.on('request',req=>{if(!req.url().startsWith(origin))outbound.push(req.url());});
   await page.goto(origin+'/'+locale+'/?utm_source=qa&utm_medium=test&utm_campaign=launch_validation&utm_content='+locale+'&private=ignore');
   assert.equal(await page.locator('meta[name=robots]').getAttribute('content'),'noindex,nofollow');
   assert.equal(await page.locator('h1').count(),1);
   assert.ok(await page.locator('.offer-hero .hero-primary').evaluate(el=>el.getBoundingClientRect().bottom<=window.innerHeight),'direct AUTO-CHECK action in the first viewport');
   assert.ok(await page.locator('.hero-price').evaluate(el=>el.getBoundingClientRect().bottom<=window.innerHeight),'approved price in the first viewport');
   assert.equal((await page.locator('.hero-price').innerText()).trim(),'29,00 €');
   assert.ok(await page.locator('.hero-result-card').isVisible());
   assert.match(await page.locator('#autocheck-purchase').innerText(),/29,00\s*€/);
   if(process.env.SCREENSHOTS)await page.screenshot({path:path.join(process.env.SCREENSHOTS,locale+'-'+size.width+'.png')});
   assert.equal(await page.locator('.plan').count(),3);
   assert.ok(await page.locator('#pakete').evaluate(el=>el.offsetTop<document.querySelector('#sektori').offsetTop));
   assert.ok(await page.locator('#sample-report').isVisible());
   const sampleDownload=page.waitForEvent('download');await page.locator('#download-sample').click();
   const sampleFile=await sampleDownload;const sampleBody=fs.readFileSync(await sampleFile.path(),'utf8');
   assert.ok(sampleBody.includes('VW Golf')&&sampleBody.includes('9.330 €')&&!sampleBody.includes('src="../assets/'));
   assert.ok(!sampleBody.includes('<script'));
   const direct=page.locator('.direct-product-link');
   assert.ok(await direct.isVisible());assert.equal(await direct.getAttribute('href'),'https://daninihub.com/'+locale+'/auto-check/?utm_source=autodanini&utm_medium=referral&utm_campaign=launch_validation&utm_content='+locale+'#autocheck-purchase');
   const pdfEvent=page.waitForEvent('download');await page.locator('#beispiel a[download]').click();
   const pdfBody=fs.readFileSync(await (await pdfEvent).path());assert.equal(pdfBody.subarray(0,5).toString(),'%PDF-');

   assert.ok(await page.locator('#sample-report').evaluate(el=>el.scrollWidth<=el.clientWidth));
   assert.equal(await page.locator('[data-sector]').count(),9);
   await page.locator('[data-sector=industrial]').click();assert.equal(await page.locator('#sector').inputValue(),'industrial');
   await page.locator('.form-options summary').click();await page.locator('#referral').fill('REF-QA');
   assert.equal(await page.locator('.offer-hero .hero-context-photo img').count(),1,'existing contextual product illustration');
   assert.ok(await page.locator('.hero-context-photo img').evaluate(img=>img.complete&&img.naturalWidth>0));
   assert.equal(await page.locator('.hero-primary').getAttribute('href'),await direct.getAttribute('href'));
   assert.ok(await page.locator('.brand-network a[href="https://daninihub.com/'+locale+'/akademija/builder/#account"]').isVisible());
   assert.ok(await page.locator('.network-project-links a').count()===5);
   const heroRatios=await page.evaluate(()=>{
    const luminance=color=>{const values=color.match(/[\d.]+/g).slice(0,3).map(Number).map(n=>n/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*values[0]+.7152*values[1]+.0722*values[2];};
    return Object.fromEntries(['.hero-product h1','.hero-product .lead','.hero-price','.hero-product .status','.hero-primary','.hero-product .secondary','.hero-result-card dt','.hero-result-card dd'].map(selector=>{const el=document.querySelector(selector);let bg=el;while(bg&&['rgba(0, 0, 0, 0)','transparent'].includes(getComputedStyle(bg).backgroundColor))bg=bg.parentElement;const a=luminance(getComputedStyle(el).color),b=luminance(getComputedStyle(bg).backgroundColor);return [selector,(Math.max(a,b)+.05)/(Math.min(a,b)+.05)];}));
   });
   for(const [selector,ratio] of Object.entries(heroRatios))assert.ok(ratio>=4.5,selector+' contrast '+ratio.toFixed(2));
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'layout overflow');
   assert.equal(await page.locator('a.free').getAttribute('href'),'https://daninihub.com/'+locale+'/auto-check/?utm_source=autodanini&utm_medium=referral&utm_campaign=launch_validation&utm_content='+locale);
   await page.locator('[data-plan=seller]').click();assert.equal(await page.locator('#service').inputValue(),'seller');
   await page.locator('button[type=submit]').click();assert.ok(await page.locator('#draft').isHidden());
   await page.locator('#listing').fill('javascript:alert(1234)');await page.locator('button[type=submit]').click();assert.ok(await page.locator('#draft').isHidden());
   await page.locator('#listing').fill(locale==='sr'?'Traktor: John Deere 6155R, 2019':'BMW: 320d, Baujahr 2018');await page.locator('button[type=submit]').click();assert.ok(await page.locator('#draft').isVisible());
   await page.locator('#listing').fill('https://example.com/vehicle/fictional');await page.locator('button[type=submit]').click();
   assert.ok(await page.locator('#draft').isVisible());
   assert.equal(await page.locator('#buyer-input').textContent(),'https://example.com/vehicle/fictional');
   assert.equal(await page.locator('.buyer-result ol li').count(),3);
   assert.ok(await page.locator('#buyer-q1').textContent());
   const personalDownload=page.waitForEvent('download');await page.locator('#download-list').click();
   const personal=fs.readFileSync(await (await personalDownload).path(),'utf8');
   assert.ok(personal.includes('https://example.com/vehicle/fictional')&&personal.includes('Können Sie'));
   if(process.env.SCREENSHOTS)await page.locator('.buyer-result').screenshot({path:path.join(process.env.SCREENSHOTS,locale+'-rezultat-'+size.width+'.png')});
   await page.locator('.optional-mail summary').click();
   const msg=await page.locator('#message').inputValue();assert.ok(msg.includes('https://example.com/vehicle/fictional')&&msg.includes('utm_source=qa')&&msg.includes('REF-QA')&&msg.includes(locale==='de'?'Industriemaschinen':'Industrijske mašine'));assert.ok(msg.includes(locale==='de'?'keine Bestellung':'nije narudžbina'));
   const caseDownload=page.waitForEvent('download');await page.locator('#download-case').click();
   const caseFile=await caseDownload, caseData=JSON.parse(fs.readFileSync(await caseFile.path(),'utf8'));
   assert.equal(caseData.service,'seller');assert.equal(caseData.sector,'industrial');assert.equal(caseData.payment,'not_verified');
   const work=processCase(caseData);assert.equal(work.workItems.length,4);assert.equal(work.state,'awaiting_owner_review');assert.equal(work.payment,'not_verified');
   assert.equal(work.workItems[3].state,'blocked_pending_owner_approval');assert.equal(work.reference,processCase(caseData).reference);
   assert.throws(()=>processCase({...caseData,listing:'javascript:alert(1234)'}));
   const href=await page.locator('#mail').getAttribute('href');assert.ok(href.startsWith('mailto:info@daninihub.com?subject='));
   assert.deepEqual(outbound,[]);assert.deepEqual(errors,[]);
   await page.locator('#listing').fill('Changed fictional description');assert.ok(await page.locator('#draft').isHidden());
   await page.locator('[data-sector=tyres]').click();assert.ok(await page.locator('#parts-fields').isVisible());
   await page.locator('#equipment').fill('Test truck');await page.locator('#part-spec').fill('315/70 R22.5');await page.locator('#quantity').fill('6');await page.locator('#destination').fill('Serbia');await page.locator('#condition').selectOption('used');await page.locator('#listing').fill('');
   await page.locator('button[type=submit]').click();assert.ok(await page.locator('#draft').isVisible());assert.ok((await page.locator('#message').inputValue()).includes('315/70 R22.5'));
   const fields=await page.locator('#buyer-input').textContent();assert.ok(fields.includes('Serbia')&&fields.includes(locale==='de'?'Gebraucht':'Polovno'));
   const txtDownload=page.waitForEvent('download');await page.locator('#download-list').click();
   const txtFile=await txtDownload;const txt=fs.readFileSync(await txtFile.path(),'utf8');assert.ok(txt.includes('Serbia')&&txt.includes(locale==='de'?'Gebraucht':'Polovno'));
   if(!await page.locator('#download-case').isVisible())await page.locator('.optional-mail summary').click();
   const partsDownload=page.waitForEvent('download');await page.locator('#download-case').click();const partsFile=await partsDownload;
   const partsCase=JSON.parse(fs.readFileSync(await partsFile.path(),'utf8'));assert.equal(processCase(partsCase).source.parts.quantity,6);assert.equal(partsCase.listing,'');
   await page.locator('[data-sector=cars]').click();assert.ok(await page.locator('#parts-fields').isHidden());assert.ok(await page.locator('#draft').isHidden());


   await page.locator('.langs a[lang='+ (locale==='de'?'sr':'de') +']').click();const switched=new URL(page.url());assert.equal(switched.pathname,'/'+(locale==='de'?'sr':'de')+'/');assert.equal(switched.searchParams.get('utm_source'),'qa');assert.equal(switched.searchParams.get('utm_content'),locale);assert.ok(!switched.searchParams.has('private'));await page.locator('#listing').fill('BMW: 320d, Baujahr 2018');await page.locator('button[type=submit]').click();assert.ok(await page.locator('#draft').isVisible());assert.ok((await page.locator('#message').inputValue()).includes('utm_source=qa'));
   await page.close();
   console.log('PASS '+locale+' '+size.width+'px — layout, result preview, personal TXT, sample download, category/CTA, optional email and JSON, no external requests, language switch');
  }
 }
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(err=>{console.error(err);process.exit(1);});
