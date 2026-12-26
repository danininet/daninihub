'use strict';
// Real Chromium layout and internal-navigation QA for DANINI knowledge conversion.
const { chromium }=require('@playwright/test');
const fs=require('node:fs');
const path=require('node:path');
(async()=>{
 const browser=await chromium.launch({headless:true});
 const base='http://127.0.0.1:4321';
 const output=path.join(__dirname,'..','outputs','b2b');
 fs.mkdirSync(output,{recursive:true});
 let checked=0;
 try{
  for(const lang of ['de','sr']){
   for(const route of ['','checkliste/','produkte/','partner/','dokumente/']){
    for(const width of [390,1366]){
     const page=await browser.newPage({viewport:{width,height:844},deviceScaleFactor:1});
     const url=base+'/'+lang+'/wissen/'+route;
     const errors=[];
     page.on('pageerror',e=>errors.push(e.message));
     const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:20000});
     if(!response||response.status()!==200)throw Error('HTTP not 200 '+url);
     await page.evaluate(()=>document.fonts.ready);
     const actual=await page.evaluate(()=>({
      scroll:document.documentElement.scrollWidth,
      view:window.innerWidth,
      h1:document.querySelector('h1')?.textContent?.trim(),
      main:!!document.querySelector('main'),
      clickable:[...document.querySelectorAll('main a')].filter(a=>a.getAttribute('href')?.startsWith('/')).length
     }));
     if(actual.scroll>actual.view+2){
      const scrollState=await page.evaluate(()=>{
       window.scrollTo(document.documentElement.scrollWidth,0);
       const x=window.scrollX;
       const clipped=['clip','hidden'].includes(getComputedStyle(document.documentElement).overflowX)
         || ['clip','hidden'].includes(getComputedStyle(document.body).overflowX);
       const visibleOffenders=[...document.querySelectorAll('main *,header *,footer *')].filter(el=>{
        const style=getComputedStyle(el),r=el.getBoundingClientRect();
        return style.visibility!=='hidden'&&style.display!=='none'&&r.width>0
          &&(r.right>window.innerWidth+3||r.left< -10);
       }).length;
       window.scrollTo(0,0);
       return {x,clipped,visibleOffenders};
      });
      if(scrollState.x===0&&(scrollState.clipped||scrollState.visibleOffenders===0)){
        console.log('PASS clipped decorative width without actual horizontal scroll',url,width);
      }else{
      const offenders=await page.evaluate(()=>[...document.querySelectorAll('*')].map(el=>{
        const r=el.getBoundingClientRect();return {tag:el.tagName,cls:el.className?.toString().slice(0,70),left:Math.round(r.left),right:Math.round(r.right),width:Math.round(r.width)};
      }).filter(x=>x.right>innerWidth+3).sort((a,b)=>b.right-a.right).slice(0,12));
      console.error('OVERFLOW OFFENDERS',url,width,JSON.stringify(offenders));
      await page.screenshot({path:path.join(output,'knowledge-overflow-'+lang+'-'+(route||'index').replace('/','')+'-'+width+'.png'),fullPage:true});
      throw Error('Horizontal overflow '+url+' '+width+' got '+actual.scroll+' actual='+scrollState.x);
      }
     }
     if(!actual.main||!actual.h1||actual.h1.length<8)throw Error('Missing semantic content '+url);
     if(actual.clickable<2)throw Error('Missing internal CTAs '+url);
     if(errors.length)throw Error('Browser error '+url+': '+errors.join('; '));
     if(route==='checkliste/'){
      const tool=page.locator('[data-seller-tool]');
      const copy=tool.locator('[data-seller-copy]');
      const draft=tool.locator('[data-seller-draft]');
      if(!await copy.isDisabled())throw Error('Empty copy must be disabled');
      await tool.locator('[data-seller-all]').click();
      if(await tool.locator('[data-seller-question]:checked').count()!==7||await tool.locator('[data-seller-question][value="8"]').isChecked())throw Error('Standard selection failed');
      if(!/7 \/ 8/.test(await tool.locator('[data-seller-count]').innerText()))throw Error('Selection counter failed');
      await tool.locator('[data-seller-clear]').click();
      if(await draft.inputValue()!=='')throw Error('Clear failed');
      await tool.locator('[data-seller-question][value="3"]').check();
      await tool.locator('[data-seller-question][value="5"]').check();
      const value=await draft.inputValue();
      if(!value.includes('FIN')||!value.includes('Wartungsnachweise')||value.includes('Anzahlung verlangt'))throw Error('Seller selection failed');
      await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__sellerCopied=text;}}}));
      await copy.click();
      await page.waitForFunction(()=>window.__sellerCopied===document.querySelector('[data-seller-draft]').value);
      await tool.locator('[data-seller-clear]').click();
      if(!await copy.isDisabled()||await draft.inputValue()!=='')throw Error('Empty reset failed');
      const home=await page.goto(base+'/'+lang+'/',{waitUntil:'domcontentloaded'});
      if(!home||home.status()!==200)throw Error('Home unavailable');
      const cta=page.locator('.d-card-auto a[href$="/wissen/checkliste/#seller-message"]');
      await cta.click();
      await page.locator('[data-seller-tool]').waitFor({state:'visible'});
      if(new URL(page.url()).hash!=='#seller-message')throw Error('Home did not open seller tool');
      console.log('PASS seller selection, counter, mocked clipboard and home CTA '+lang+' '+width);
     }
     if(route==='produkte/'){
      if(await page.locator('#catalog-status [data-offer-status]').count()!==3)throw Error('Missing clear catalog availability states');
      if(await page.locator('[data-free-product]').count()!==11)throw Error('Existing available tool cards lost');
      const order=await page.evaluate(()=>document.querySelector('#catalog-status').getBoundingClientRect().top<document.querySelector('#starter-pack').getBoundingClientRect().top&&document.querySelector('#starter-pack').getBoundingClientRect().top<document.querySelector('#available').getBoundingClientRect().top);
      if(!order)throw Error('Prepared Starter Pack not visible before long free-tool catalog');
      if(await page.locator('#planned').evaluate(d=>d.open))throw Error('Planned catalog expanded before explicit selection');
      if(await page.locator('#working-products [data-working-preview="true"]:visible').count()!==4)throw Error('Working products must be visible without expanding planned products');
      for(const area of ['auto','business','academy']){
       await page.locator('#catalog-areas a[href="#products-'+area+'"]').click();
       if(new URL(page.url()).hash!=='#products-'+area||!await page.locator('#products-'+area).isVisible())throw Error('Area CTA not reachable '+area);
      }
      await page.locator('#catalog-status [data-catalog-cta="planned"]').click();
      if(!await page.locator('#planned').evaluate(d=>d.open)||await page.locator('[data-catalog-state="planned"]:visible').count()!==15)throw Error('Planned product catalogue not revealed');
      const results=await page.evaluate(()=>{
       const rgb=s=>(s.match(/[0-9.]+/g)||[]).map(Number);
       const mix=(fg,bg)=>{const a=fg[3]??1;return fg.slice(0,3).map((v,i)=>v*a+bg[i]*(1-a));};
       const bg=el=>{const chain=[];for(let p=el;p;p=p.parentElement)chain.unshift(p);return chain.reduce((base,p)=>{const s=getComputedStyle(p);return mix(rgb(s.backgroundColor),base);},[255,255,255]);};
       const lum=c=>c.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
       const selectors=['.pd-intro h2','.pd-intro p','.pd-digital > .pd-eyebrow','.pd-digital h2','.pd-digital .pd-body h3','.pd-digital .pd-body p','.pd-digital .pd-cta','.pd-digital-note','.pd-case-link','.pd-education h2','.pd-education p','.pd-education .pd-cta','.pd-edu-scheme strong','.pd-edu-scheme span','.pd-next h2','.pd-next p','.pd-card .pd-eyebrow','.pd-card .pd-body p','.pd-card .pd-cta','.pd-hero-actions a','.pd-status-box h2','.pd-status-box p','.pd-status-box a','.pd-tag','.pd-area-nav a','.pd-quick-body p','.pd-quick-body h3','.pd-quick-links a','.pd-planned h3','.pd-planned-card h4','.pd-planned-card p','.pd-planned-card a'];
       return selectors.flatMap(sel=>{const els=[...document.querySelectorAll(sel)];if(!els.length)throw Error('Missing contrast target '+sel);return els.map(el=>{const back=bg(el),fore=mix(rgb(getComputedStyle(el).color),back);const a=lum(back),b=lum(fore);return {sel,text:el.textContent.trim().slice(0,80),ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};});});
      });
      const bad=results.filter(x=>x.ratio<4.5);
      if(bad.length)throw Error('Catalog contrast below 4.5:1 '+url+' '+width+' '+JSON.stringify(bad));
      console.log('PASS '+results.length+' catalog contrast and explicit availability/area/planned navigation '+lang+' '+width);
     }
     if(route==='dokumente/'){
 await require('./test-document-center-browser.cjs').testDocumentCenter(page,base,lang,width);
 const nav=page.locator('[data-regulatory-navigator]');await nav.locator('[data-market]').selectOption('RS');await nav.locator('[data-topic]').selectOption('tender');if(await nav.locator('[data-reg-source]:visible').count()!==1)throw Error('Navigator RS tender filter failed');await nav.locator('[data-market]').selectOption('CH');if(!await nav.locator('[data-reg-empty]').isVisible())throw Error('Navigator empty state failed');
 const doc=page.locator('[data-document-analyzer]');if(await doc.locator('[data-doc-controls]').isVisible())throw Error('Document controls exposed before authorization');
 await page.route('**/api/academy/documents/status',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({enabled:true,siteKey:'mock-test-key',mode:'invited_test_only'})}));
 await page.evaluate(()=>{window.turnstile={render(el,options){options.callback('mock-token-123');return 'mock';},reset(){},remove(){}}});
 await doc.locator('[data-doc-check]').click();await doc.locator('[data-doc-controls]').waitFor({state:'visible'});
 const excerpt='Lieferung erfolgt am 15. Januar. Der Auftragnehmer stellt technische Unterlagen bereit.';
 await doc.locator('[data-doc-file]').setInputFiles({name:'fixture.txt',mimeType:'text/plain',buffer:Buffer.from(excerpt)});
 await page.waitForFunction(value=>document.querySelector('[data-doc-text]').value===value,excerpt);
 if(await doc.locator('[data-doc-run]').isEnabled())throw Error('Missing redaction confirmation');
 await doc.locator('[data-doc-redacted]').check();
 await page.route('**/api/academy/documents/analyze',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({aiUsed:true,unverified:true,requiresHuman:true,items:[{type:'deadline',quote:'Lieferung erfolgt am 15. Januar.',note:'Test fixture only'}]})}));
 await doc.locator('[data-doc-run]').click();await doc.locator('[data-doc-result] blockquote').waitFor();if(await doc.locator('[data-doc-result] blockquote').textContent()!=='Lieferung erfolgt am 15. Januar.')throw Error('Evidence rendering failed');await doc.locator('[data-doc-clear]').click();if(await doc.locator('[data-doc-text]').inputValue()!=='')throw Error('Clear failed');
 console.log('PASS document navigator, local TXT, consent, mocked API and result '+lang+' '+width);
 }
 const key=route?route.replace('/',''):'index';
     if(route===''||route==='produkte/'||route==='checkliste/'){
      await page.screenshot({path:path.join(output,'knowledge-'+lang+'-'+key+'-'+width+'.png'),fullPage:true});
     }
     await page.close();
     console.log('PASS Chromium '+url+' width='+width+' no overflow and visible content');
     checked++;
    }
   }
  }
  for(const lang of ['de','sr'])for(const width of [390,1366]){
   const page=await browser.newPage({viewport:{width,height:844},deviceScaleFactor:1});
   const product=base+'/'+lang+'/akademija/starter-pack/';
   const response=await page.goto(product,{waitUntil:'domcontentloaded'});
   if(response?.status()!==200)throw Error('Starter Pack page unavailable '+lang);
   await page.waitForFunction(()=>document.querySelector('.sp-hero figure img')?.complete&&document.querySelector('.sp-hero figure img')?.naturalWidth>0);
   if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2))throw Error('Starter Pack horizontal overflow '+lang+' '+width);
   if(await page.locator('main h1').count()!==1||await page.locator('#paket .sp-cards article').count()!==5)throw Error('Starter Pack outcomes '+lang+' '+width);
   const archiveTypes=await page.locator('.sp-files .sp-file-type').allTextContents();
   if(archiveTypes.join(',')!=='PDF,XLSX,HTML')throw Error('Starter Pack archive formats '+lang+' '+width);
   const offer=page.locator('.sp-hero [data-product-sku="ACADEMY-STARTER"]');
   if(!await offer.locator('[data-offer-unavailable]').isVisible()||await offer.locator('[data-offer-live]').isVisible())throw Error('Starter Pack inactive checkout '+lang+' '+width);
   if(await page.locator('.sp-hero a[href="/'+lang+'/akademija/builder/"]').count()!==1)throw Error('Starter Pack primary path');
   await page.locator('.sp-faq summary').first().click();if(!await page.locator('.sp-faq details').first().evaluate(d=>d.open))throw Error('Starter Pack FAQ');
   await page.screenshot({path:path.join(output,'starter-pack-'+lang+'-'+width+'.png'),fullPage:true});
   const catalog=await page.goto(base+'/'+lang+'/wissen/produkte/',{waitUntil:'domcontentloaded'});
   if(catalog?.status()!==200||await page.locator('#planned').evaluate(d=>d.open))throw Error('Catalog product hierarchy');
   await page.locator('#starter-pack a.pd-cta').click();if(page.url()!==product)throw Error('Catalog link incorrect');
   await page.close();
   console.log('PASS Starter Pack '+lang+' '+width+' artwork, product page, FAQ and catalogue navigation');
  }
  for(const lang of ['de','sr'])for(const width of [390,1366]){
   const page=await browser.newPage({viewport:{width,height:844},acceptDownloads:true});
   const external=[];page.on('request',req=>{if(!req.url().startsWith(base+'/'))external.push(req.url());});
   const response=await page.goto(base+'/'+lang+'/pomoc-baric/',{waitUntil:'networkidle'});
   if(response?.status()!==200)throw Error('Humanitarian route missing: '+lang);
   if(await page.locator('form,iframe,input,script').count())throw Error('Unexpected collection or script on humanitarian route');
   if(external.length)throw Error('External requests before intentional click: '+external.join(', '));
   if(!await page.locator('.hero-image img').evaluate(img=>img.complete&&img.naturalWidth>0))throw Error('Missing solidarity photo');
   if(await page.locator('.hero-badges span').count()!==2)throw Error('Distinct humanitarian badges missing');
   if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2))throw Error('Horizontal overflow on humanitarian page '+lang+' '+width);
   const downloads=page.locator('main a[download]');
   if(await downloads.count()!==2)throw Error('Two direct PDF downloads required');
   for(let i=0;i<2;i++){
    const [download]=await Promise.all([page.waitForEvent('download'),downloads.nth(i).click()]);
    if(await download.failure())throw Error('PDF download failed');
    const pdf=fs.readFileSync(await download.path());
    if(pdf.subarray(0,5).toString()!=='%PDF-')throw Error('Downloaded payload is not PDF');
   }
   await page.screenshot({path:path.join(output,'danini-za-baric-'+lang+'-'+width+'.png'),fullPage:true});
   const partner=await page.goto(base+'/'+lang+'/wissen/partner/',{waitUntil:'domcontentloaded'});
   if(partner?.status()!==200)throw Error('Partner route missing');
   const a=await page.locator('#fachpartner a').getAttribute('href'),b=await page.locator('#affiliate a').getAttribute('href');
   if(!a?.startsWith('mailto:')||!b?.startsWith('mailto:')||a===b)throw Error('Distinct partner contact destinations missing');
   const imagesLoaded=async(selector)=>page.locator(selector).evaluateAll(imgs=>imgs.length>0&&imgs.every(img=>img.complete&&img.naturalWidth>0));
   await page.locator('#fachpartner img').scrollIntoViewIfNeeded();
   await page.locator('#affiliate img').scrollIntoViewIfNeeded();
   await page.waitForFunction(()=>[...document.querySelectorAll('#fachpartner img,#affiliate img')].every(img=>img.complete&&img.naturalWidth>0));
   await page.screenshot({path:path.join(output,'redesign-partner-'+lang+'-'+width+'.png'),fullPage:true});
   const home=await page.goto(base+'/'+lang+'/',{waitUntil:'domcontentloaded'});
   if(home?.status()!==200)throw Error('Homepage unavailable');
   const banner=page.locator('.d-solidarity');
   if(!await banner.isVisible()||await banner.locator('a').getAttribute('href')!=='/'+lang+'/pomoc-baric/')throw Error('Humanitarian banner link missing');
   if(await banner.locator('.d-badge-free,.d-badge-donate').count()!==2)throw Error('Distinct free material and optional donation labels missing');
   const front=page.locator('#product-entry');
   if(!await front.locator('a[href$="#autocheck-purchase"]').isVisible())throw Error('Direct AUTO-CHECK offer absent from homepage');
   if(!await banner.evaluate(el=>Boolean(document.querySelector('#product-entry').compareDocumentPosition(el)&Node.DOCUMENT_POSITION_FOLLOWING)))throw Error('Humanitarian link must follow product choices');
   for(const selector of ['.d-solidarity-photo','.d-visual-photo img','.d-business-photo','.d-academy-image','.d-partner-card img']){
    const imgs=page.locator(selector);
    for(let i=0;i<await imgs.count();i++)await imgs.nth(i).scrollIntoViewIfNeeded();
    await page.waitForFunction(sel=>Array.from(document.querySelectorAll(sel)).every(img=>img.complete&&img.naturalWidth>0),selector);
    if(!await imagesLoaded(selector))throw Error('Missing photo '+selector);
   }
   for(const kind of ['fachpartner','affiliate'])if(!await page.locator('.d-partner-card a[href$="#'+kind+'"]').isVisible())throw Error('Partner CTA missing '+kind);
   await page.screenshot({path:path.join(output,'redesign-home-'+lang+'-'+width+'.png'),fullPage:true});
   for(const [route,selector] of [['auto-check/','.auto-editorial img'],['business/','.business-editorial img'],['akademija/','.academy-editorial img']]){
     const res=await page.goto(base+'/'+lang+'/'+route,{waitUntil:'domcontentloaded'});
     if(res?.status()!==200)throw Error('Route unavailable '+route);
     await page.locator(selector).scrollIntoViewIfNeeded();
     await page.waitForFunction(sel=>{const img=document.querySelector(sel);return img&&img.complete&&img.naturalWidth>0},selector);
     if(route==='auto-check/'){
       const compare=page.locator('[data-auto-dossier-compare]');
       const a=compare.locator('[data-adc-offer="A"]'),b=compare.locator('[data-adc-offer="B"]');
       for(const [offer,name,price] of [[a,'Golf',8900],[b,'Astra',8600]]){
        await offer.locator('[name="name"]').fill(name);
        for(const [key,value] of Object.entries({price,delivery:300,tax:500.25,repair:200.1}))await offer.locator('[name="'+key+'"]').fill(String(value));
        await offer.locator('[name="accident"]').selectOption('conflicting');
       }
       await compare.locator('[data-adc-generate]').click();
       if(!await compare.locator('[data-adc-output]').isVisible()||!(await compare.locator('[data-adc-rank]').innerText()).includes('300'))throw Error('Two-offer comparison calculation absent');
       const [download]=await Promise.all([page.waitForEvent('download'),compare.locator('[data-adc-html]').click()]);
       const document=fs.readFileSync(await download.path(),'utf8');
       if(!document.includes('Golf')||!document.includes('Astra')||!document.includes('9.600,35'))throw Error('Personalized AutoDossier report incomplete');
       await b.locator('[name="tax"]').fill('');
       if(await compare.locator('[data-adc-output]').isVisible())throw Error('Stale comparison result');
       await compare.locator('[data-adc-generate]').click();
       if((await compare.locator('[data-adc-rank]').innerText()).includes('300'))throw Error('Unknown costs cannot generate a comparison rank');
       console.log('PASS AutoDossier comparison, unknown costs, report and reset '+lang+' '+width);
     }
     if(route==='business/'){
       const check=page.locator('[data-business-check]');
       await check.locator('[data-bc-evaluate]').click();
       if(!/0\/13/.test(await check.locator('[data-bc-coverage]').innerText()))throw Error('Unknowns incorrectly evaluated');
       if(await check.locator('[data-bc-priorities] li').count()!==1)throw Error('Unknown inputs incorrectly prioritized as failures');
       await check.locator('[data-bc-answer]').nth(0).selectOption('no');
       await check.locator('[data-bc-answer]').nth(1).selectOption('yes');
       if(await check.locator('[data-bc-result]').isVisible())throw Error('Stale result not invalidated');
       let externalRequest=0;
       await page.route('https://businesscheck-invalid.example/**',async route=>{externalRequest++;await route.abort()});
       const source='<html><head><title>Test</title><meta name="description" content="Test description"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"></head><body><h1>Test</h1><script>window.__bcUnexpected=true</script><img src="https://businesscheck-invalid.example/never"><iframe src="https://businesscheck-invalid.example/iframe"></iframe></body></html>';
       await check.locator('[data-bc-source]').fill(source);
       await check.locator('[data-bc-evaluate]').click();
       if(!/7\/13/.test(await check.locator('[data-bc-coverage]').innerText()))throw Error('Evidence coverage mismatch');
       if(await check.locator('[data-bc-checks] li').count()!==13)throw Error('Incomplete diagnostic report');
       if(!/noindex/.test(await check.locator('[data-bc-checks]').innerText()))throw Error('Missing robots observation');
       if(await page.evaluate(()=>window.__bcUnexpected)||externalRequest!==0)throw Error('Supplied HTML was not inert');
       const [download]=await Promise.all([page.waitForEvent('download'),check.locator('[data-bc-download]').click()]);
       const report=fs.readFileSync(await download.path(),'utf8');
       if(!report.includes('DANINI Business Check')||report.includes('<html>')||!report.includes('noindex'))throw Error('Invalid diagnostic TXT');
       await page.evaluate(()=>{window.print=()=>{window.__bcPrintTriggered=document.documentElement.classList.contains('business-check-print');window.dispatchEvent(new Event('afterprint'))}});
       await check.locator('[data-bc-print]').click();
       if(!await page.evaluate(()=>window.__bcPrintTriggered))throw Error('Business Check print gate absent');
       await page.emulateMedia({media:'print'});
       await page.evaluate(()=>document.documentElement.classList.add('business-check-print'));
       if(await page.locator('.b-hero').isVisible()||await check.locator('form').isVisible()||!await check.locator('[data-bc-result]').isVisible())throw Error('Business diagnostic print isolation failed');
       const pdf=await page.pdf({format:'A4',printBackground:false});
       if(pdf.subarray(0,5).toString()!=='%PDF-')throw Error('Business Check PDF not generated');
       await page.evaluate(()=>document.documentElement.classList.remove('business-check-print'));
       await page.emulateMedia({media:'screen'});
       await check.locator('button[type=reset]').click();
       if(await check.locator('[data-bc-result]').isVisible())throw Error('Business Check reset failed');
       await check.locator('[data-bc-source]').fill('<h1>fragment</h1>');
       await check.locator('[data-bc-evaluate]').click();
       if(await check.locator('[data-bc-result]').isVisible()||!(await check.locator('[data-bc-notice]').innerText()))throw Error('Incomplete source was not rejected');
       await check.locator('button[type=reset]').click();
       console.log('PASS Business Check local-only diagnostic, inert source, TXT, print/PDF and reset '+lang+' '+width);
       const audit=page.locator('[data-business-audit]');
       const auditRow=audit.locator('fieldset').first();
       await auditRow.locator('[name="name"]').fill('Angebote');
       for(const [key,value] of Object.entries({count:40,before:30,after:12,rate:30,monthly:25,setup:150}))await auditRow.locator('[name="'+key+'"]').fill(String(value));
       await auditRow.locator('[name="evidence"]').selectOption('estimate');
       await audit.locator('[data-audit-run]').click();
       if(!await audit.locator('[data-audit-result]').isVisible()||!(await audit.locator('[data-audit-output]').innerText()).includes('335'))throw Error('Business Audit calculation missing');
       const [csv]=await Promise.all([page.waitForEvent('download'),audit.locator('[data-audit-csv]').click()]);
       if(!fs.readFileSync(await csv.path(),'utf8').includes('335'))throw Error('Business Audit CSV incorrect');
       const [html]=await Promise.all([page.waitForEvent('download'),audit.locator('[data-audit-html]').click()]);
       if(!fs.readFileSync(await html.path(),'utf8').includes('Angebote'))throw Error('Business Audit document incorrect');
       await page.evaluate(()=>{window.print=()=>{window.__auditPrinted=document.documentElement.classList.contains('business-audit-print');window.dispatchEvent(new Event('afterprint'))}});
       await audit.locator('[data-audit-print]').click();
       if(!await page.evaluate(()=>window.__auditPrinted))throw Error('Business Audit PDF print gate absent');
       await page.emulateMedia({media:'print'});
       await page.evaluate(()=>document.documentElement.classList.add('business-audit-print'));
       if(await page.locator('.b-hero').isVisible()||await audit.locator('form').isVisible()||!await audit.locator('[data-audit-result]').isVisible())throw Error('Business Audit print isolation failed');
       const auditPdf=await page.pdf({format:'A4',printBackground:false});
       if(auditPdf.subarray(0,5).toString()!=='%PDF-')throw Error('Business Audit PDF not generated');
       await page.evaluate(()=>document.documentElement.classList.remove('business-audit-print'));
       await page.emulateMedia({media:'screen'});
       await auditRow.locator('[name="monthly"]').fill('');
       if(await audit.locator('[data-audit-result]').isVisible())throw Error('Stale Business Audit result');
       console.log('PASS Business Audit calculation, report, CSV and print PDF '+lang+' '+width);

     }
     await page.screenshot({path:path.join(output,'redesign-'+route.replace('/','')+'-'+lang+'-'+width+'.png'),fullPage:false});
   }
   console.log('PASS redesign photos, visible banner, partner entry routes '+lang+' '+width);
   await page.close();
   console.log('PASS humanitarian isolation, actual PDF downloads, responsive layout and distinct partner CTAs '+lang+' '+width);
  }
  const importPage=await browser.newPage({viewport:{width:390,height:844},acceptDownloads:true});
  const imported=await importPage.goto(base+'/auto/import/',{waitUntil:'domcontentloaded'});
  if(imported?.status()!==200)throw Error('Legacy import route unavailable');
  const importForm=importPage.locator('#import-plan form');
  await importForm.waitFor({state:'visible'});
  await importForm.locator('.ip-example').click();
  if(await importForm.locator('[name="transport"]').count()!==1||await importForm.locator('[name="transport"]').inputValue()!=='carrier'||await importForm.locator('[name="doc-transport"]').inputValue()!=='requested')throw Error('Transport method and evidence must be separate input fields');
  await importForm.locator('[name="item"]').fill('Mini-Bagger <TEST>');
  await importForm.locator('[type="submit"]').click();
  const importResult=importPage.locator('#import-plan .ip-result pre');
  if(!await importResult.isVisible()||!(await importResult.innerText()).includes('18.050,50'))throw Error('Import plan results incorrect: '+await importResult.textContent()+' / '+await importForm.locator('.ip-error').textContent());
  const [importDoc]=await Promise.all([importPage.waitForEvent('download'),importPage.locator('#import-plan .ip-html').click()]);
  if(!fs.readFileSync(await importDoc.path(),'utf8').includes('Mini-Bagger &lt;TEST&gt;'))throw Error('Personalized import document missing');
  await importPage.locator('#language').click();
  if(await importForm.locator('[name="item"]').inputValue()!=='Mini-Bagger <TEST>'||await importForm.locator('[name="transport"]').inputValue()!=='carrier'||await importForm.locator('[name="doc-transport"]').inputValue()!=='requested')throw Error('Import language lost user draft or transport evidence');
  await importForm.locator('[type="submit"]').click();
  const [importTxt]=await Promise.all([importPage.waitForEvent('download'),importPage.locator('#import-plan .ip-txt').click()]);
  if(!fs.readFileSync(await importTxt.path(),'utf8').includes('Mini-Bagger <TEST>'))throw Error('Import bilingual TXT missing');
  await importPage.close();
  console.log('PASS real legacy import route, DE/SR toggle, personalized document downloads');
  console.log('PASS '+checked+' DE/SR knowledge page/viewport combinations');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
