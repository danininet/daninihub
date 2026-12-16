import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const base = 'http://127.0.0.1:4321';
const examples = [
  { key:'market', value:'https://www.kleinanzeigen.de/s-anzeige/auto-angebot/1234567890-216-1234' },
  { key:'vin', value:'WVWZZZ1JZXW000001' },
  { key:'text', value:'Privatverkauf VW Golf Baujahr 2019, 98000 km, Preis 12900 EUR. Serviceheft und Fahrzeugpapiere bitte prüfen. Keine Anzahlung vor der Besichtigung.' },
];
const viewports = [
  {name:'desktop',width:1440,height:900},
  {name:'mobile',width:390,height:844},
];
mkdirSync('qa-screenshots',{recursive:true});
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
let passed=0;
try {
 for (const locale of ['de','sr']) {
  for (const viewport of viewports) {
   const context=await browser.newContext({viewport:{width:viewport.width,height:viewport.height}});
   const page=await context.newPage();
   const errors=[];
   page.on('pageerror',error=>errors.push(error.message));
   const brandResponse=await page.goto(base+'/'+locale+'/',{waitUntil:'networkidle'});
   assert.equal(brandResponse.status(),200);
   assert.equal(await page.locator('main#main h1').count(),1);
   assert.equal(await page.locator('.d-card').count(),2);
   assert.equal(await page.locator('a[href="/'+locale+'/business/"]').count()>0,true);
   assert.equal(await page.locator('body').evaluate(el=>el.scrollWidth<=window.innerWidth+2),true,locale+' '+viewport.name+' brand overflow');
   // Interactive homepage samples use the existing deterministic tools, not an AI API.
   const seller=page.locator('#home-seller-preview');
   const sellerOptions=page.locator('[data-home-seller-question]');
   const offer=page.locator('#home-offer-preview');
   const offerChoice=page.locator('#home-offer-case');
   const writes=[];
   const monitor=request=>{if(!['GET','HEAD','OPTIONS'].includes(request.method()))writes.push(request.url());};
   page.on('request',monitor);
   try {
    assert.equal(await sellerOptions.count(),3);
    assert.match(await seller.inputValue(),/Wartungsnachweise/);
    assert.match(await seller.inputValue(),/Anzahlung verlangt/);
    await sellerOptions.first().check();
    assert.match(await seller.inputValue(),/FIN und die relevanten Fahrzeugdaten/);
    for(const box of await sellerOptions.all())await box.uncheck();
    assert.equal(await seller.inputValue(),'');
    await sellerOptions.nth(1).check();
    await sellerOptions.nth(2).check();
    assert.match(await seller.inputValue(),/Wartungsnachweise/);
    assert.match(await offer.inputValue(),/Artikelnummer/);
    assert.match(await offer.inputValue(),/Lieferort/);
    assert.doesNotMatch(await offer.inputValue(),/€|Gesamtbetrag/);
    await offerChoice.selectOption('offer');
    assert.match(await offer.inputValue(),/1\.000,00/);
    assert.match(await page.locator('[data-home-offer-status]').textContent(),/1\.000,00/);
    await offerChoice.selectOption('clarification');
    assert.doesNotMatch(await offer.inputValue(),/€|Gesamtbetrag/);
    assert.equal(await page.locator('body').evaluate(el=>el.scrollWidth<=window.innerWidth+2),true);
    assert.deepEqual(writes,[], 'Homepage demo must not send data');
    await page.screenshot({path:'qa-screenshots/'+locale+'-'+viewport.name+'-homepage-demo.png',fullPage:true});
   } finally { page.off('request',monitor); }
   for(const example of examples) {
    const response=await page.goto(base+'/'+locale+'/auto-check/',{waitUntil:'networkidle'});
    assert.equal(response.status(),200);
    const h1=await page.locator('.auto-hero h1').textContent();
    assert.match(h1,locale==='de'?/Auto in Deutschland gefunden/:/Našao si auto u Nemačkoj/);
    assert.equal(await page.locator('#vehicle-source').count(),1);
    const freeButton=page.locator('#auto-digital-products .button.secondary');
    assert.equal(await freeButton.count(),1);
    assert.ok(await freeButton.isVisible());
    const material=locale==='de'?'/de/materialien/7-fragen-vor-der-anzahlung.txt':'/sr/materiali/7-pitanja-pre-kapare.txt';
    assert.equal(await freeButton.getAttribute('href'),material);
    const downloadPromise=page.waitForEvent('download');
    await freeButton.click();
    const download=await downloadPromise;
    assert.equal(download.suggestedFilename(),material.split('/').pop());
    assert.equal(await download.failure(),null);
    const file=await context.request.get(base+material);
    assert.equal(file.status(),200);
    const contents=await file.text();
    assert.equal((contents.match(/^[1-7]\. /gm)||[]).length,7);
    assert.ok(contents.includes(locale==='de'?'KI-GESTÜTZT':'izrađeno uz podršku AI'));
    assert.equal(await page.locator('#auto-digital-products a[href*="gumroad.com"]').count(),0);
    const contrast=()=>freeButton.evaluate(el=>{
      const css=getComputedStyle(el);
      const rgb=s=>s.match(/\d+(?:\.\d+)?/g).slice(0,3).map(Number);
      const luminance=s=>rgb(s).map(v=>{v/=255;return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4;}).reduce((a,v,i)=>a+v*[0.2126,0.7152,0.0722][i],0);
      const fg=luminance(css.color),bg=luminance(css.backgroundColor);
      return (Math.max(fg,bg)+0.05)/(Math.min(fg,bg)+0.05);
    });
    assert.ok(await contrast()>=4.5,locale+' '+viewport.name+' free button contrast');
    await freeButton.hover();
    assert.ok(await contrast()>=4.5,locale+' '+viewport.name+' free button hover contrast');
    // Visibility regression: white-on-light text passed earlier DOM-only QA.
    // Check computed colors on actual rendered elements, not merely HTML existence.
    const pageContrast=await page.evaluate(()=>{
      const rgb=(selector)=>{
        const el=document.querySelector(selector);
        if(!el)throw Error('Missing contrast probe '+selector);
        const m=getComputedStyle(el).color.match(/\d+(?:\.\d+)?/g);
        return m?.slice(0,3).map(Number) || [];
      };
      return {
        lightHeading:rgb('.auto-hero h1'),
        advisorHeading:rgb('.auto-advisor-box h2'),
        stepHeading:rgb('.auto-steps h3'),
        darkPanelText:rgb('.auto-hero-panel strong')
      };
    });
    for(const key of ['lightHeading','advisorHeading','stepHeading']){
      assert.ok(Math.max(...pageContrast[key])<170,
        locale+' '+viewport.name+' '+key+' is pale on a light surface: '+JSON.stringify(pageContrast[key]));
    }
    assert.ok(Math.min(...pageContrast.darkPanelText)>170,
      locale+' '+viewport.name+' dark panel text is unreadable');

    assert.equal(await page.locator('body').evaluate(el=>el.scrollWidth<=window.innerWidth+2),true,locale+' '+viewport.name+' homepage overflow');
    if(example.key==='market')await page.screenshot({path:'qa-screenshots/'+locale+'-'+viewport.name+'-home.png',fullPage:true});
    if(example.key==='market'){
      const forms=page.locator('form[data-vehicle-dossier]');
      assert.equal(await forms.count(),7);
      const writes=[];
      const monitor=request=>{if(!['GET','HEAD','OPTIONS'].includes(request.method()))writes.push(request.url());};
      page.on('request',monitor);
      try{
        for(const form of await forms.all()){
          const id=await form.getAttribute('data-vehicle-dossier');
          await form.locator('xpath=..').locator('summary').click();
          const fields=form.locator('textarea[name]');
          const count=await fields.count();
          assert.ok(count>=4);
          await fields.first().fill('DANINI QA 123');
          await form.locator('button[type="submit"]').click();
          assert.equal(await form.locator('[data-dossier-result]').isVisible(),true);
          const output=await form.locator('[data-dossier-output]').inputValue();
          assert.match(output,/DANINI QA 123/);
          assert.match(output,/Bitte senden Sie mir/);
          assert.match(output,locale==='de'?/nicht unabhängig geprüft/:/nisu nezavisno provereni/);
          assert.match(await form.locator('[data-dossier-status]').textContent(),new RegExp(': '+(count-1)+'
    await page.locator('#universal-advisor-form button[type=submit]').click();
    await page.waitForURL('**/'+locale+'/ai-savetnik/',{timeout:10000});
    assert.equal(await page.locator('#listing').inputValue(),example.value,'source handoff lost data');
    const nextLinks=page.locator('#advisor-next-steps a[data-next]');
    assert.equal(await nextLinks.count(),3);
    const expected=[material,'/'+locale+'/wissen/checkliste/'];
    for(let i=0;i<2;i++){
      const link=nextLinks.nth(i);
      assert.ok(await link.isVisible());
      const url=new URL(await link.getAttribute('href'),base);
      assert.equal(url.origin,base);
      assert.equal(url.pathname,expected[i]);
      assert.equal(url.searchParams.get('utm_medium'),'advisor');
      assert.equal(url.searchParams.get('utm_campaign'),'auto_next_'+locale);
    }
    assert.equal(await nextLinks.nth(2).getAttribute('href'),'/'+locale+'/auto-check/');
    assert.equal(await page.locator('#advisor-next-steps a[href*="gumroad.com"]').count(),0);
    for(let i=0;i<3;i++){
      const link=nextLinks.nth(i);
      const ratio=()=>link.evaluate(el=>{
        const css=getComputedStyle(el);
        const lum=s=>s.match(/\d+(?:\.\d+)?/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4;}).reduce((a,v,i)=>a+v*[0.2126,0.7152,0.0722][i],0);
        const fg=lum(css.color),bg=lum(css.backgroundColor);return (Math.max(fg,bg)+0.05)/(Math.min(fg,bg)+0.05);
      });
      assert.ok(await ratio()>=4.5,locale+' '+viewport.name+' next action contrast');
      await link.hover();
      assert.ok(await ratio()>=4.5,locale+' '+viewport.name+' next action hover contrast');
    }
    const advisorContrast=await page.evaluate(()=>{
      return ['.advisor-page h1','.advisor-panel h2','.advisor-question h3'].map(sel=>{
        const m=getComputedStyle(document.querySelector(sel)).color.match(/\d+(?:\.\d+)?/g);
        return m?.slice(0,3).map(Number)||[];
      });
    });
    for(const color of advisorContrast){
      assert.ok(Math.max(...color)<170,locale+' '+viewport.name+' pale advisor text on white: '+JSON.stringify(color));
    }

    assert.equal(await page.locator('#vehicle-identifier').textContent(),example.value.slice(0,180));
    assert.equal(await page.locator('[data-question]').count(),3);
    assert.equal(await page.locator('[data-risk-row]').count(),3);
    assert.equal(await page.locator('body').evaluate(el=>el.scrollWidth<=window.innerWidth+2),true,locale+' '+viewport.name+' advisor overflow');
    await page.locator('.advisor-advanced').evaluate(el=>el.open=true);
    for(let i=0;i<3;i++)await page.locator('[data-question]').nth(i).locator('button[data-answer]').first().click();
    assert.match(await page.locator('#advisor-status').textContent(),locale==='de'?/Alle drei Antworten/:/Sva tri odgovora/);
    await page.locator('.advisor-panel details').evaluate(el=>el.open=true);
    // An empty category is unknown; explicit zero counts as a known amount.
    const completeness=page.locator('#cost-completeness');
    const budgetResult=page.locator('#cost-budget-result');
    const costWrites=[];
    const costMonitor=request=>{if(!['GET','HEAD','OPTIONS'].includes(request.method()))costWrites.push(request.url());};
    page.on('request',costMonitor);
    await page.locator('#cost-budget').fill('12500');
    assert.match(await completeness.textContent(),locale==='de'?/0 von 4/:/0 od 4/);
    assert.match(await budgetResult.textContent(),locale==='de'?/mindestens einen/:/najmanje jedan/);
    await page.locator('#cost-price').fill('12000');
    assert.match(await completeness.textContent(),locale==='de'?/1 von 4.*Steuern/:/1 od 4.*porezi/);
    assert.match(await budgetResult.textContent(),/500,00/);
    await page.locator('#cost-fees').fill('0');
    assert.match(await completeness.textContent(),locale==='de'?/2 von 4/:/2 od 4/);
    assert.doesNotMatch(await completeness.textContent(),locale==='de'?/Steuern/:/porezi/);
    await page.locator('#cost-fees').fill('-1');
    assert.match(await page.locator('#cost-total').textContent(),locale==='de'?/Ungültig/:/Neispravan/);
    assert.equal(await budgetResult.getAttribute('data-state'),'invalid');
    await page.locator('#cost-fees').fill('');

    await page.locator('#cost-transport').fill('250');
    await page.locator('#cost-fees').fill('90');
    await page.locator('#cost-check').fill('120');
    assert.match(await page.locator('#cost-total').textContent(),/12[.\s\u00a0]?460,00|12[,.]460/);
    assert.match(await completeness.textContent(),locale==='de'?/4 von 4.*Weitere Kosten/:/4 od 4.*drugi troškovi/);
    assert.match(await budgetResult.textContent(),/40,00/);
    await page.locator('#cost-budget').fill('12000');
    assert.equal(await budgetResult.getAttribute('data-state'),'over');
    assert.match(await budgetResult.textContent(),/460,00/);
    await page.locator('#cost-budget').fill('12460');
    assert.equal(await budgetResult.getAttribute('data-state'),'within');
    assert.match(await budgetResult.textContent(),/0,00/);
    await page.locator('#cost-budget').fill('');
    assert.equal(await budgetResult.getAttribute('data-state'),'');
    assert.deepEqual(costWrites,[],'Cost calculator must not submit data');
    page.off('request',costMonitor);
    if(example.key==='market')await page.screenshot({path:'qa-screenshots/'+locale+'-'+viewport.name+'-advisor.png',fullPage:true});
    passed++;
   }
   assert.deepEqual(errors,[],locale+' '+viewport.name+' runtime errors');
   await context.close();
  }
 }
} finally {await browser.close();}
console.log('PASS: '+passed+' E2E journeys (DE/SR × desktop/mobile × Kleinanzeigen/VIN/copied text), zero runtime errors');
));
          const pending=page.waitForEvent('download');
          await form.locator('[data-dossier-download]').click();
          const download=await pending;
          assert.equal(download.suggestedFilename(),'danini-'+id+'.txt');
          assert.equal(await download.failure(),null);
          await fields.first().fill('Changed');
          assert.equal(await form.locator('[data-dossier-result]').isVisible(),false);
          await form.locator('xpath=..').locator('summary').click();
        }
        assert.deepEqual(writes,[],'Local dossiers must not submit data');
      }finally{page.off('request',monitor);}
      await page.locator('[data-dossier-ai="tanker"]').click();
      assert.equal(await page.locator('#danini-assistant-panel').isVisible(),true);
      assert.match(await page.locator('#danini-assistant-question').inputValue(),locale==='de'?/Tankfahrzeuge/:/cisterne/);
      assert.doesNotMatch(await page.locator('#danini-assistant-question').inputValue(),/DANINI QA|Changed/);
      await page.locator('#danini-assistant-close').click();
    }
    await page.locator('#vehicle-source').fill(example.value);
    await page.locator('#universal-advisor-form button[type=submit]').click();
    await page.waitForURL('**/'+locale+'/ai-savetnik/',{timeout:10000});
    assert.equal(await page.locator('#listing').inputValue(),example.value,'source handoff lost data');
    const nextLinks=page.locator('#advisor-next-steps a[data-next]');
    assert.equal(await nextLinks.count(),3);
    const expected=[material,'/'+locale+'/wissen/checkliste/'];
    for(let i=0;i<2;i++){
      const link=nextLinks.nth(i);
      assert.ok(await link.isVisible());
      const url=new URL(await link.getAttribute('href'),base);
      assert.equal(url.origin,base);
      assert.equal(url.pathname,expected[i]);
      assert.equal(url.searchParams.get('utm_medium'),'advisor');
      assert.equal(url.searchParams.get('utm_campaign'),'auto_next_'+locale);
    }
    assert.equal(await nextLinks.nth(2).getAttribute('href'),'/'+locale+'/auto-check/');
    assert.equal(await page.locator('#advisor-next-steps a[href*="gumroad.com"]').count(),0);
    for(let i=0;i<3;i++){
      const link=nextLinks.nth(i);
      const ratio=()=>link.evaluate(el=>{
        const css=getComputedStyle(el);
        const lum=s=>s.match(/\d+(?:\.\d+)?/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4;}).reduce((a,v,i)=>a+v*[0.2126,0.7152,0.0722][i],0);
        const fg=lum(css.color),bg=lum(css.backgroundColor);return (Math.max(fg,bg)+0.05)/(Math.min(fg,bg)+0.05);
      });
      assert.ok(await ratio()>=4.5,locale+' '+viewport.name+' next action contrast');
      await link.hover();
      assert.ok(await ratio()>=4.5,locale+' '+viewport.name+' next action hover contrast');
    }
    const advisorContrast=await page.evaluate(()=>{
      return ['.advisor-page h1','.advisor-panel h2','.advisor-question h3'].map(sel=>{
        const m=getComputedStyle(document.querySelector(sel)).color.match(/\d+(?:\.\d+)?/g);
        return m?.slice(0,3).map(Number)||[];
      });
    });
    for(const color of advisorContrast){
      assert.ok(Math.max(...color)<170,locale+' '+viewport.name+' pale advisor text on white: '+JSON.stringify(color));
    }

    assert.equal(await page.locator('#vehicle-identifier').textContent(),example.value.slice(0,180));
    assert.equal(await page.locator('[data-question]').count(),3);
    assert.equal(await page.locator('[data-risk-row]').count(),3);
    assert.equal(await page.locator('body').evaluate(el=>el.scrollWidth<=window.innerWidth+2),true,locale+' '+viewport.name+' advisor overflow');
    await page.locator('.advisor-advanced').evaluate(el=>el.open=true);
    for(let i=0;i<3;i++)await page.locator('[data-question]').nth(i).locator('button[data-answer]').first().click();
    assert.match(await page.locator('#advisor-status').textContent(),locale==='de'?/Alle drei Antworten/:/Sva tri odgovora/);
    await page.locator('.advisor-panel details').evaluate(el=>el.open=true);
    // An empty category is unknown; explicit zero counts as a known amount.
    const completeness=page.locator('#cost-completeness');
    const budgetResult=page.locator('#cost-budget-result');
    const costWrites=[];
    const costMonitor=request=>{if(!['GET','HEAD','OPTIONS'].includes(request.method()))costWrites.push(request.url());};
    page.on('request',costMonitor);
    await page.locator('#cost-budget').fill('12500');
    assert.match(await completeness.textContent(),locale==='de'?/0 von 4/:/0 od 4/);
    assert.match(await budgetResult.textContent(),locale==='de'?/mindestens einen/:/najmanje jedan/);
    await page.locator('#cost-price').fill('12000');
    assert.match(await completeness.textContent(),locale==='de'?/1 von 4.*Steuern/:/1 od 4.*porezi/);
    assert.match(await budgetResult.textContent(),/500,00/);
    await page.locator('#cost-fees').fill('0');
    assert.match(await completeness.textContent(),locale==='de'?/2 von 4/:/2 od 4/);
    assert.doesNotMatch(await completeness.textContent(),locale==='de'?/Steuern/:/porezi/);
    await page.locator('#cost-fees').fill('-1');
    assert.match(await page.locator('#cost-total').textContent(),locale==='de'?/Ungültig/:/Neispravan/);
    assert.equal(await budgetResult.getAttribute('data-state'),'invalid');
    await page.locator('#cost-fees').fill('');

    await page.locator('#cost-transport').fill('250');
    await page.locator('#cost-fees').fill('90');
    await page.locator('#cost-check').fill('120');
    assert.match(await page.locator('#cost-total').textContent(),/12[.\s\u00a0]?460,00|12[,.]460/);
    assert.match(await completeness.textContent(),locale==='de'?/4 von 4.*Weitere Kosten/:/4 od 4.*drugi troškovi/);
    assert.match(await budgetResult.textContent(),/40,00/);
    await page.locator('#cost-budget').fill('12000');
    assert.equal(await budgetResult.getAttribute('data-state'),'over');
    assert.match(await budgetResult.textContent(),/460,00/);
    await page.locator('#cost-budget').fill('12460');
    assert.equal(await budgetResult.getAttribute('data-state'),'within');
    assert.match(await budgetResult.textContent(),/0,00/);
    await page.locator('#cost-budget').fill('');
    assert.equal(await budgetResult.getAttribute('data-state'),'');
    assert.deepEqual(costWrites,[],'Cost calculator must not submit data');
    page.off('request',costMonitor);
    if(example.key==='market')await page.screenshot({path:'qa-screenshots/'+locale+'-'+viewport.name+'-advisor.png',fullPage:true});
    passed++;
   }
   assert.deepEqual(errors,[],locale+' '+viewport.name+' runtime errors');
   await context.close();
  }
 }
} finally {await browser.close();}
console.log('PASS: '+passed+' E2E journeys (DE/SR × desktop/mobile × Kleinanzeigen/VIN/copied text), zero runtime errors');
