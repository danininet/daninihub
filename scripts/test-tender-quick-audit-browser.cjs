'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
async function auditTenderQuickAudit(browser,base){
 base=base.replace(/\/$/,'');
 for(const locale of ['de','sr']){
  for(const width of [390,1366]){
   const page=await browser.newPage({viewport:{width,height:844},acceptDownloads:true});
   let writes=0;
   try{
    await page.route('**/*',route=>{
      const req=route.request();
      if(!['GET','HEAD'].includes(req.method())){writes++;return route.abort();}
      if(!req.url().startsWith(base+'/'))return route.abort();
      return route.continue();
    });
    const response=await page.goto(base+'/'+locale+'/business/#tender-quick-audit',{waitUntil:'domcontentloaded'});
    assert.equal(response.status(),200);
    const audit=page.locator('[data-tender-audit]'), evaluate=audit.locator('[data-tqa-evaluate]'), reset=audit.locator('[data-tqa-reset]'), download=audit.locator('[data-tqa-download]');
    await reset.waitFor({state:'visible'});
    await page.waitForFunction(()=>!document.querySelector('[data-tqa-reset]').disabled);
    assert.ok(await evaluate.isDisabled());
    for(const [i,value] of ['yes','partial','unknown','no','yes'].entries()) await audit.locator('[data-tqa-question]').nth(i).locator('input[value="'+value+'"]').check();
    await evaluate.click();
    assert.match(await audit.locator('[data-tqa-score]').innerText(),/50\s*\/\s*100/);
    assert.match(await audit.locator('[data-tqa-status]').innerText(),locale==='de'?/Prüfung erforderlich/:/Potrebna je dodatna provera/);
    assert.match(await audit.locator('[data-tqa-coverage]').innerText(),/2\/5.*1\/5/);
    assert.equal(await audit.locator('[data-tqa-gaps] li').count(),3);
    assert.equal(await audit.locator('[data-tqa-gaps] li span').count(),3);
    assert.equal(await audit.locator('[data-tqa-all-checks] li').count(),5);
    assert.ok(await download.isEnabled());
    const [file]=await Promise.all([page.waitForEvent('download'),download.click()]);
    assert.equal(file.suggestedFilename(),'DANINI-Tender-Check-'+locale.toUpperCase()+'.txt');
    const text=await fs.readFile(await file.path(),'utf8');
    assert.match(text,/50\s*\/\s*100/);
    assert.match(text,locale==='de'?/Nächste Schritte/:/Naredni koraci/);
    assert.match(text,locale==='de'?/nicht nachgewiesen/:/nije potvrđena/);
    const contrast=await page.locator('#tender-quick-audit').evaluate(el=>{
      const lum=s=>{const v=s.match(/[\d.]+/g).slice(0,3).map(Number).map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4);return v[0]*.2126+v[1]*.7152+v[2]*.0722;};
      return [...el.querySelectorAll('h2,h3,h4,p,legend,label,strong,li,summary,a,button,[data-tqa-gaps] span')].filter(e=>e.getClientRects().length).map(e=>{
        let b=e;while(b&&getComputedStyle(b).backgroundColor==='rgba(0, 0, 0, 0)')b=b.parentElement;
        const a=lum(getComputedStyle(e).color),c=lum(getComputedStyle(b).backgroundColor); return{text:e.textContent.slice(0,70),ratio:(Math.max(a,c)+.05)/(Math.min(a,c)+.05)};
      });
    });
    assert.ok(contrast.every(x=>x.ratio>=4.5),JSON.stringify(contrast));
    assert.equal(await page.locator('#tender-quick-audit').evaluate(el=>el.scrollWidth>el.clientWidth+2),false,'Tender overflow');
    assert.equal(await page.locator('head meta[property="og:image"]').count(),1);
    assert.equal(await page.locator('head meta[name="twitter:image"]').count(),1);
    assert.equal(await page.locator('form[data-business-enquiry]').count(),0,'No commercial inquiry form on the current live flow');
    assert.equal(await page.locator('[data-tender-demo-entry] img').count(),1);
    const guide='/sr/wissen/javne-nabavke-nemacka-balkan-vodic/';
    for(const href of [guide,guide+'demo.pdf']) {
      assert.equal(await page.locator('#tender-quick-audit a[href="'+href+'"]').count(),1);
      const asset=await page.request.get(base+href);
      assert.equal(asset.status(),200);
      if(href.endsWith('.pdf'))assert.equal((await asset.body()).subarray(0,5).toString(),'%PDF-');
    }
    await audit.locator('[data-tqa-question]').nth(2).locator('input[value="yes"]').check();
    assert.ok(await audit.locator('[data-tqa-result]').isHidden());
    assert.ok(await download.isDisabled());
    for(const i of [1,3])await audit.locator('[data-tqa-question]').nth(i).locator('input[value="yes"]').check();
    await evaluate.click();
    assert.match(await audit.locator('[data-tqa-score]').innerText(),/100\s*\/\s*100/);
    assert.equal(await audit.locator('[data-tqa-gaps] li').count(),0);
    assert.ok(await audit.locator('[data-tqa-full]').isVisible());
    await reset.click();
    assert.ok(await evaluate.isDisabled());
    assert.ok(await audit.locator('[data-tqa-result]').isHidden());
    assert.equal(writes,0,'Audit must not submit or transmit anything');
    console.log('TENDER_QUICK_AUDIT_BROWSER_PASS '+locale+' '+width+' actual TXT, contrast, guide/PDF, unknown, reset');
   }finally{await page.close();}
  }
 }
}
module.exports={auditTenderQuickAudit};
