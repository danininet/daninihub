'use strict';
// DANINI Academy Browser QA: actual Astro/Worker page, mocked API only.
// No real OTP emails, purchases, AI calls, secrets or public registration.
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const {readFileSync,mkdirSync,writeFileSync} = require('node:fs');
function savePdf(name,pdf){mkdirSync('outputs/academy-pdf',{recursive:true});writeFileSync('outputs/academy-pdf/'+name+'.pdf',pdf);}
const {chromium} = require('@playwright/test');
const BASE = process.env.ACADEMY_BUILDER_TEST_ORIGIN || 'http://127.0.0.1:4321';
const sleep = ms => new Promise(resolve => setTimeout(resolve,ms));

async function scenario(browser, language, width) {
  let signedIn = false, projects = new Map(), submittedOtp = 0;
  const paidOrder='11111111-1111-4111-8111-111111111111',revokedOrder='22222222-2222-4222-8222-222222222222';
  const purchase=(id,status)=>({id,status,language,createdAt:Date.UTC(2026,11,26)});
  const session = await browser.newContext({viewport:{width,height:width<700?844:900},acceptDownloads:true});
  await session.addInitScript(() => {
    // Turnstile is specifically mocked for browser E2E; backend has separate tests.
    let options, response='', generation=0;
    window.turnstile={
      render:(_selector,config)=>{options=config;response='';generation++;return 1;},
      reset:()=>{response='';generation++;},
      getResponse:()=>response
    };
    window.__daniniLoginChallenge={
      rendered:()=>!!options,
      generation:()=>generation,
      ready:()=>{response='E2E_MOCK_TURNSTILE';options?.callback?.(response);},
      rejected:()=>{response='';options?.['error-callback']?.('600010');}
    };
  });
  const page = await session.newPage();
  const consoleErrors=[]; const apiCalls=[];
  page.on('pageerror', error => consoleErrors.push(error.message));
  await page.route('**/api/academy/**', async route => {
    const req=route.request(),path=new URL(req.url()).pathname.replace('/api/academy/','');
    const method=req.method();const input=method==='GET'?{}:(req.postDataJSON?.()||{}); apiCalls.push(method+' '+path);
    let code=200,body={};
    if(path==='config'&&method==='GET')body={enabled:true,siteKey:'1x00000000000000000000AA'};
    else if(path==='session'&&method==='GET')body={authenticated:signedIn};
    else if(path==='auth/start'&&method==='POST'){
      assert.equal(input.language,language);assert.ok(input.email?.includes('@'));
      assert.equal(input.turnstileToken,'E2E_MOCK_TURNSTILE');
      body={accepted:true,challengeId:'11111111-1111-4111-8111-111111111111'};
      submittedOtp++;
    }
    else if(path==='auth/verify'&&method==='POST'){
      if(input.code==='12345678'&&input.challengeId==='11111111-1111-4111-8111-111111111111'){
        signedIn=true;body={authenticated:true,expiresInSeconds:604800};
      }else{code=401;body={error:'invalid_or_expired_code'}};
    }
    else if(path==='logout'&&method==='POST'){signedIn=false;body={loggedOut:true}}
    else if(!signedIn){code=401;body={error:'login_required'}}
    else if(path==='autocheck/config'&&method==='GET')body={enabled:true,mode:'sandbox'};
    else if(path==='autocheck/orders'&&method==='GET')body={orders:[purchase(paidOrder,'paid'),purchase(revokedOrder,'revoked')]};
    else if(path==='rfq-credit/config'&&method==='GET')body={enabled:true,mode:'live',sku:'RFQ-10',currency:'eur',amount:1234,balance:3,refundReviewRequired:true};
    else if(path==='rfq-credit/orders'&&method==='GET')body={orders:[purchase(paidOrder,'paid')]};
    else if(path==='starter-pack/config'&&method==='GET'){code=404;body={error:'not_found'}}
    else if(path==='auto-kit-sr/config'&&method==='GET')body={enabled:true,mode:'live',sku:'AUTO-KIT-SR',currency:'eur',amount:990};
    else if(path==='auto-kit-sr/orders'&&method==='GET')body={orders:[purchase(paidOrder,'paid')]};
    else if(path==='auto-kit-de/config'&&method==='GET')body={enabled:true,mode:'live',sku:'AUTO-KIT-DE',currency:'eur',amount:1990};
    else if(path==='auto-kit-de/orders'&&method==='GET')body={orders:[purchase(revokedOrder,'revoked')]};
    else if(path==='projects'&&method==='GET')body={projects:[...projects.values()].map(p=>({id:p.id,title:p.title,language:p.language,status:'draft'}))};
    else if(path==='projects'&&method==='POST'){
      const p={id:randomUUID(),title:input.title,language:input.language,steps:[]};projects.set(p.id,p);body={project:p};code=201;
    }
    else {
      const m=path.match(/^projects\/([a-f0-9-]{36})(?:\/(export|steps\/(niche|market|offer|online_presence|operations|validation)))?$/);
      const p=m&&projects.get(m[1]);
      if(!p){code=404;body={error:'not_found'}}
      else if(m[2]==='export'&&method==='GET')body={schemaVersion:1,project:p};
      else if(m[3]&&method==='PUT'){
        p.steps=p.steps.filter(s=>s.step!==m[3]);p.steps.push({step:m[3],fields:input.fields});
        body={saved:true,step:m[3]};
      }
      else if(!m[2]&&method==='GET')body={project:p};
      else if(!m[2]&&method==='DELETE'){projects.delete(p.id);body={deleted:true}}
      else {code=405;body={error:'method_not_allowed'}}
    }
    await route.fulfill({status:code,contentType:'application/json',body:JSON.stringify(body)});
  });
  const path=`/${language}/akademija/builder/`;
  const response=await page.goto(BASE+path,{waitUntil:'domcontentloaded',timeout:30000});
  assert.equal(response?.status(),200,`Builder page ${path}`);
  try { await page.locator('#signin').waitFor({state:'visible',timeout:8000}); }
  catch (e) {
    console.error('Builder initialize diagnostics', JSON.stringify({
      lang:language, viewport:width,
      notice:await page.locator('#notice').textContent().catch(()=>null),
      signinHidden:await page.locator('#signin').evaluate(el=>el.hidden).catch(()=>null),
      configRequests:apiCalls,
      pageErrors:consoleErrors,
      inlineScripts:await page.locator('script').count()
    }));
    throw e;
  }
  assert.equal(await page.locator('#demo').isVisible(),true,'Free Builder remains visible with pilot login');
  await page.waitForFunction(()=>window.__daniniLoginChallenge?.rendered());
  assert.equal(await page.locator('#login-form button[type="submit"]').isDisabled(),true,'No OTP before challenge success');
  await page.evaluate(()=>window.__daniniLoginChallenge.ready());
  await page.waitForFunction(()=>document.querySelector('#login-form button[type="submit"]')?.disabled===false);
  assert.equal(await page.locator('#login-form button[type="submit"]').isDisabled(),false,'Configured sign-in button should be enabled');
  assert.ok((await page.locator('#pilot-login-status').innerText()).includes(language==='de'?'bereit':'spremna'));
  await page.locator('#email').fill(language==='de'?'alice@beispiel.test':'ana@primer.test');
  await page.locator('#login-form button').click();
  await page.locator('#verify-form').waitFor({state:'visible'});
  assert.equal(await page.evaluate(()=>window.__daniniLoginChallenge.generation()),1,'Do not launch a second challenge after OTP is issued');
  assert.equal(await page.locator('#otp-resend').isVisible(),true,'User can explicitly request a new code');
  assert.ok((await page.locator('#pilot-login-status').innerText()).includes(language==='de'?'E-Mails':'e-mail'));
  await page.locator('#otp').fill('12345678');
  await page.locator('#verify-form button[type="submit"]').click();
  await page.locator('#dashboard').waitFor({state:'visible'});
  assert.equal(submittedOtp,1);
  assert.equal(await page.locator('#account-products a[href$="#office-membership"]').getAttribute('href'),'/'+language+'/wissen/produkte/#office-membership');
  assert.equal(await page.locator('#account-products a[href$="#team-membership"]').getAttribute('href'),'/'+language+'/wissen/produkte/#team-membership');
  assert.equal(await page.locator('#account-products a[href$="#office-membership"]').isVisible(),true);
  assert.equal(await page.locator('#account-products a[href$="#team-membership"]').isVisible(),true);
  await page.waitForFunction(()=>document.querySelectorAll('[data-account-product]').length===6);
  assert.equal(await page.locator('[data-account-product=autocheck]').getAttribute('data-mode'),'sandbox');
  assert.match(await page.locator('[data-account-product=autocheck]').innerText(),/TEST/);
  assert.equal(await page.locator('#account-products-list a[download]').count(),2);
  assert.equal(await page.locator('[data-account-product=autocheck] a[download]').getAttribute('href'),'/api/academy/autocheck/orders/'+paidOrder+'/download');
  assert.equal(await page.locator('[data-account-product=auto-kit-sr] a[download]').getAttribute('href'),'/api/academy/auto-kit-sr/orders/'+paidOrder+'/download');
  assert.equal(await page.locator('[data-account-product=auto-kit-de] a[download]').count(),0);
  assert.equal(await page.locator('[data-account-product=digitalna-prodaja-lokacije]').getAttribute('data-mode'),'unavailable');
  assert.match(await page.locator('[data-account-product=rfq-credit] .bb-purchase-credit').innerText(),/gesperrt|blokirani/);
  assert.equal(await page.locator('[data-account-product=starter-pack]').getAttribute('data-mode'),'unavailable');
  await page.locator('#project-title').fill('Moj online projekat');
  await page.locator('#new-project button').click();
  await page.locator('#editor').waitFor({state:'visible'});
  const tabs=page.locator('.bb-tab');
  assert.equal(await tabs.count(),6);
  const expected=['niche','market','offer','online_presence','operations','validation'];
  for(let n=0;n<6;n++){
    if(n>0)await tabs.nth(n).click();
    assert.equal(await tabs.nth(n).getAttribute('aria-pressed'),'true');
    await page.locator('#field-a').fill(`Original ${expected[n]} pitanje`);
    await page.locator('#field-b').fill(`Informacija ${n}`);
    await page.locator('#step-save').click();
    await page.waitForFunction(index=>document.querySelectorAll('.bb-tab')[index]?.textContent.includes('✓'),n);
    assert.equal(await tabs.nth(n).getAttribute('aria-pressed'),'true',`Save moved away from ${expected[n]}`);
  }
  assert.equal(projects.size,1);
  const finalProject=[...projects.values()][0];assert.equal(finalProject.steps.length,6);
  await page.locator('#project-list button').click();
  await page.waitForFunction(() => document.querySelector('.bb-tab[aria-pressed="true"]')?.textContent.startsWith('1.') && document.querySelector('#field-a')?.value === 'Original niche pitanje');
  assert.equal(await page.locator('#field-a').inputValue(),'Original niche pitanje');
  // The account lists both languages; the opened project's stored language must win.
  const other=language==='sr'?'de':'sr';
  await page.goto(BASE+'/'+other+'/akademija/builder/',{waitUntil:'domcontentloaded'});
  await page.locator('#project-list button').click();
  await page.waitForURL('**/'+language+'/akademija/builder/',{timeout:5000});
  await page.locator('#editor').waitFor({state:'visible'});
  assert.equal(await page.locator('#field-a').inputValue(),'Original niche pitanje');
  assert.match(await page.locator('#stage-help').innerText(),language==='sr'?/Razdvoji proverene činjenice/:/Recherchierte Fakten/);
  assert.match(await page.locator('#step-save-next').innerText(),language==='sr'?/Sačuvaj i nastavi/:/Speichern/);
  assert.equal(await page.locator('.bb-tab').count(),6);
  assert.equal(new URL(page.url()).search,'','Project identifiers must not enter the URL');
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('danini-builder-open-project-v1')),null);
  let exported;
  const downloadWait=page.waitForEvent('download');
  await page.locator('#export').click();
  const download=await downloadWait;
  assert.match(download.suggestedFilename(),/^danini-project-/);
  exported=JSON.parse(readFileSync(await download.path(),'utf8'));
  assert.equal(exported.project.steps.length,6);
  assert.equal(exported.project.steps[0].fields.a,'Original niche pitanje');
  const directPdf=page.waitForEvent('download');
  await page.locator('#editor-pdf').click();
  const projectDownload=await directPdf;
  assert.equal(projectDownload.suggestedFilename(),'DANINI-Builder-'+language.toUpperCase()+'.pdf');
  const bytes=readFileSync(await projectDownload.path());
  assert.equal(bytes.subarray(0,8).toString(),'%PDF-1.7');
  assert.ok(bytes.includes(Buffer.from('/ActualText <FEFF')));
  savePdf('registered-'+language+'-'+width,bytes);
  await page.locator('#logout').click();
  await page.locator('#signin').waitFor({state:'visible'});
  assert.equal(await page.locator('#dashboard').isVisible(),false);
  assert.equal(await page.locator('#account-products-list').locator('article').count(),0,'Private order history removed at logout');
  // A new login restores the same server-side project, even without JS state.
  await page.waitForFunction(()=>window.__daniniLoginChallenge?.rendered());
  await page.evaluate(()=>window.__daniniLoginChallenge.ready());
  await page.waitForFunction(()=>document.querySelector('#login-form button[type="submit"]')?.disabled===false);
  await page.locator('#email').fill(language==='de'?'alice@beispiel.test':'ana@primer.test');
  await page.locator('#login-form button').click();
  await page.locator('#verify-form').waitFor({state:'visible'});
  await page.locator('#otp').fill('12345678');
  await page.locator('#verify-form button[type="submit"]').click();
  await page.locator('#dashboard').waitFor({state:'visible'});
  assert.equal(await page.locator('#project-list button').count(),1);
  await page.locator('#project-list button').click();
  await page.waitForFunction(() => document.querySelector('.bb-tab[aria-pressed="true"]')?.textContent.startsWith('1.') && document.querySelector('#field-a')?.value === 'Original niche pitanje');
  assert.equal(await page.locator('#field-a').inputValue(),'Original niche pitanje');
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('#delete-project').click();
  await page.waitForFunction(()=>document.querySelector('#editor').hidden===true);
  assert.equal(projects.size,0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth+1),true,`Horizontal overflow ${language}/${width}`);
  assert.deepEqual(consoleErrors,[],`Browser JS errors for ${language}/${width}`);
  console.log(`PASS Browser Builder ${language} ${width}px: OTP mock, 6 stages, reload, export, logout, delete`);
  await session.close();
}
async function preview(browser,language,width){
 const ctx=await browser.newContext({viewport:{width,height:width<700?844:900},acceptDownloads:true});
 const page=await ctx.newPage(),errors=[],writes=[];
 const projectTitle=language==='de'?'Digitaler Büroservice – Testprojekt':'Digitalna administracija – test projekat';
 const value=i=>(language==='de'?'Erfasste Angabe ':'Napisani podatak ')+i;
 const assumption=i=>(language==='de'?'Ungeprüfte Annahme ':'Pretpostavka ')+i;
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',request=>{if(request.url().includes('/api/academy/')&&request.method()!=='GET')writes.push(request.method()+' '+request.url())});
 await page.route('**/api/academy/config',route=>route.fulfill({status:404,contentType:'application/json',body:'{"error":"not_found"}'}));
 const res=await page.goto(BASE+'/'+language+'/akademija/builder/',{waitUntil:'domcontentloaded'});
 assert.equal(res?.status(),200);
 await page.locator('#demo').waitFor({state:'visible',timeout:15000});
 await page.locator('#signin').waitFor({state:'visible',timeout:10000});
 await page.waitForFunction(()=>document.querySelector('#pilot-login-status')?.textContent?.includes("Test prijava još nije dostupna")||document.querySelector('#pilot-login-status')?.textContent?.includes("Testanmeldung ist noch nicht freigeschaltet"));
 assert.equal(await page.locator('#login-form button[type="submit"]').isDisabled(),true,'Guest sign-in must remain inactive until pilot config is available');
 assert.ok((await page.locator('#pilot-login-status').innerText()).includes(language==='de'?'nicht freigeschaltet':'nije dostupna'),'Visible pilot status missing');
 assert.equal(await page.locator('#dashboard').isVisible(),false);
 await page.locator('#demo-title').fill(projectTitle);
 for(let i=0;i<6;i++){
  assert.equal(await page.locator('.bb-beginner-intro').count(),1,'Step '+i+' beginner explanation missing');
  assert.equal(await page.locator('#demo-fields .bb-field-tip').count()>=4,true,'Short field instructions missing');
  assert.equal(await page.locator('#demo-fields .bb-field-example').count(),3,'Every field needs a beginner example');
  for(const key of ['a','b','c'])assert.ok((await page.locator('#demo-field-'+key).getAttribute('placeholder')).length>15,'Example placeholder missing '+key);
  await page.getByRole('button',{name:language==='de'?'Entwurf prüfen (ohne KI)':'Proveri nacrt (bez AI)'}).click();
  const review=await page.locator('#demo-help-feedback').innerText();
  assert.ok(review.includes(language==='de'?'Bitte ergänzen':'Dopuni'),'Missing required-fields hint');
  await page.getByRole('button',{name:language==='de'?'KI-Fragen für diesen Schritt vorbereiten':'Pripremi AI pitanja za ovaj korak'}).click();
  const prompt=await page.locator('#demo-ai-prompt').inputValue();
  assert.ok(prompt.includes(projectTitle),'AI prompt lacks personal project name');
  assert.ok(prompt.includes(language==='de'?'Erfinde keine':'Ne izmišljaj'),'AI prompt must state verification boundaries');
  assert.equal(await page.locator('#demo-ai-prompt').isVisible(),true,'Prompt panel missing');
  assert.equal(await page.locator('#demo-count').innerText(),(language==='de'?'Schritt ':'Korak ')+(i+1)+(language==='de'?' von 6':' od 6'));
  await page.locator('#demo-field-a').fill(value(i));
  await page.locator('#demo-field-b').fill(assumption(i));
  await page.locator('#demo-next').click();
  if(i<5)assert.equal(await page.evaluate(()=>document.activeElement.id),'demo-step-title','Step focus not restored');
 }
 await page.locator('#demo-result').waitFor({state:'visible'});
 assert.equal(await page.locator('#demo-result .bb-export-brand img').evaluate(img=>img.complete&&img.naturalWidth>0),true,'DANINI logo missing');
 assert.equal(await page.locator('.bb-export-badge').count(),0,'AI badge without AI use');
 assert.equal(await page.locator('.bb-dossier-title').innerText(),language==='de'?'Vorläufiges Projektdossier':'Preliminarni poslovni dosije');
 assert.equal(await page.locator('.bb-dossier-project').innerText(),projectTitle);
 assert.equal(await page.locator('#demo-summary .bb-demo-row').count(),6);
 assert.equal(await page.locator('#demo-summary .bb-dossier-field').count(),18);
 assert.equal(await page.locator('#demo-result').evaluate(el=>el.firstElementChild.classList.contains('bb-export-brand')),true,'Brand masthead must come first');
 assert.match(await page.locator('#demo-summary').innerText(),new RegExp(value(0)));
 assert.match(await page.locator('#demo-summary').innerText(),new RegExp(value(5)));
 const downloadEvent=page.waitForEvent('download');
 await page.locator('#demo-export').click();
 const download=await downloadEvent;
 const payload=JSON.parse(readFileSync(await download.path(),'utf8'));
 assert.equal(payload.project.title,projectTitle);
 assert.equal(payload.project.steps.length,6);
 assert.equal(payload.project.steps[0].fields.a,value(0));
 assert.equal(payload.project.steps[5].fields.a,value(5));
 // Verify the real new free-preview controls (not just existence of buttons).
 const expectedHeading=language==='sr'?'Moj online biznis — početni operativni paket':'Mein Online-Business – operatives Startpaket';
 const rendered=await page.locator('#demo-summary').innerText();
 assert.ok(rendered.includes(expectedHeading),'Missing localized package title');
 assert.ok(rendered.includes(language==='sr'?'Pretpostavke i otvorene hipoteze':'Annahmen und offene Hypothesen'),'Missing hypothesis section');
 assert.ok(rendered.includes(language==='sr'?'Naredni konkretni koraci za proveru':'Nächste konkrete Prüfschritte'),'Missing next-step section');
 const textEvent=page.waitForEvent('download');
 await page.locator('#demo-text').click();
 const textDownload=await textEvent;
 assert.equal(textDownload.suggestedFilename(),'danini-online-business-startpaket-'+language+'.txt');
 const textData=readFileSync(await textDownload.path(),'utf8');
 assert.ok(textData.includes(expectedHeading),'TXT lacks localized heading');
 assert.ok(textData.includes(value(0))&&textData.includes(value(5)),'TXT lost data');
 await page.evaluate(()=>{window.__academyPrintCalled=false;window.print=()=>{window.__academyPrintCalled=true}});
 await page.locator('#demo-print').click();
 assert.equal(await page.evaluate(()=>window.__academyPrintCalled),true,'Print action did not call window.print');
 await page.emulateMedia({media:'print'});
 const visibility=await page.evaluate(()=>({
  result:getComputedStyle(document.getElementById('demo-result')).visibility,
  actions:getComputedStyle(document.querySelector('#demo-result .bb-demo-actions')).display
 }));
 assert.equal(visibility.result,'visible','Dossier hidden in print');
 assert.equal(visibility.actions,'none','Interactive controls appeared in print');
 const pdf=await page.pdf({format:'A4',printBackground:true});
 savePdf(language+'-'+width+'-without-ai',pdf);
 assert.equal(pdf.subarray(0,5).toString(),'%PDF-','Invalid PDF');
 assert.ok(pdf.length>2000,'PDF unexpectedly empty');
 await page.emulateMedia({media:'screen'});
 console.log('PASS Builder '+language+' '+width+'px: DE/SR TXT, evidence labels, print action, valid Chromium PDF '+pdf.length+' bytes');
 await page.locator('#demo-edit').click();
 assert.equal(await page.locator('#demo-field-a').inputValue(),value(5));
 await page.locator('#demo-back').click();
 assert.equal(await page.locator('#demo-field-a').inputValue(),value(4));
 await page.locator('#demo-next').click(); // back to step 6
  await page.locator('#demo-next').click(); // finish dossier
 await page.locator('#demo-result').waitFor({state:'visible'});
 page.once('dialog',dialog=>dialog.accept());
 await page.locator('#demo-reset').click();
 await page.locator('#demo-title').evaluate(el=>el.scrollIntoView());
 assert.equal(await page.locator('#demo-title').inputValue(),'');
 assert.equal(await page.locator('#demo-count').innerText(),(language==='de'?'Schritt 1 von 6':'Korak 1 od 6'));
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),true,'preview horizontal overflow '+language+'/'+width);
 assert.deepEqual(errors,[],'Preview JS errors');
 assert.deepEqual(writes,[],'Preview unexpectedly sent customer data to API');
 await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('#demo').waitFor({state:'visible'});
 assert.equal(await page.locator('#demo-title').inputValue(),'','Preview persisted data after refresh');
 console.log('PASS Browser preview '+language+' '+width+'px: 6 steps, JSON, navigation, reset, private/offline');
 await ctx.close();
}
async function disabled(browser) {
  const context=await browser.newContext({viewport:{width:390,height:840}});
  const page=await context.newPage();
  await page.route('**/api/academy/config',route=>route.fulfill({status:404,contentType:'application/json',body:JSON.stringify({error:'not_found'})}));
  const response=await page.goto(BASE+'/sr/akademija/builder/',{waitUntil:'domcontentloaded'});
  assert.equal(response?.status(),200);
  await page.waitForFunction(()=>document.querySelector('#notice').textContent.includes('Besplatni Business Builder je aktivan'));
  assert.equal(await page.locator('#signin').isVisible(),true,'Invite-only sign-in stays discoverable');
  assert.equal(await page.locator('#login-form button[type="submit"]').isDisabled(),true,'OTP must remain disabled');
  assert.ok((await page.locator('#pilot-login-status').innerText()).includes('nije dostupna'),'Show clear unavailable state');
  assert.equal(await page.locator('#dashboard').isVisible(),false);
  await context.close();
  console.log('PASS disabled: sign-in info visible, OTP disabled and guest Builder usable');
}

async function optionalAi(browser,language){
 const context=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true});
 await context.addInitScript(()=>{
  window.turnstile={render:()=>1,reset:()=>{},getResponse:()=>'MOCK.TURNSTILE.TOKEN.LONG'};
 });
 const page=await context.newPage();
 const requests=[];
 const projectTitle=language==='de'?'Testprojekt':'Test projekat';
 const field=language==='de'?'Kleines Unternehmen in Deutschland':'Mala firma u Nemačkoj';
 const question=language==='de'?'Wer ist der erste konkrete Kunde?':'Ko je konkretan prvi kupac?';
 const assumption=language==='de'?'Die Nachfrage ist nicht bestätigt.':'Potražnja nije potvrđena';
 const nextStep=language==='de'?'Befragen Sie drei Firmen und dokumentieren Sie das Datum.':'Razgovaraj sa tri zainteresovane firme i dokumentuj datum.';
 await page.route('**/api/academy/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname;
  if(path.endsWith('/config'))return route.fulfill({status:404,contentType:'application/json',body:'{"error":"not_found"}'});
  if(path.endsWith('/ai/status'))return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({enabled:true,siteKey:'1x00000000000000000000AA'})});
  if(path.endsWith('/ai/review')){
   const data=req.postDataJSON();requests.push(data);
   assert.equal(data.language,language);assert.equal(data.step,'niche');
   assert.equal(data.projectName,projectTitle);
   assert.ok(data.fields.a===field);
   assert.ok(!Object.prototype.hasOwnProperty.call(data.fields,''),'Generated prompt leaked into submitted fields');
   return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({
    aiUsed:true,unverified:true,questions:[question],assumptions:[assumption],nextStep})});
  }
  return route.fulfill({status:404,contentType:'application/json',body:'{"error":"not_found"}'});
 });
 try{
  await page.goto(BASE+'/'+language+'/akademija/builder/',{waitUntil:'domcontentloaded'});
  await page.locator('#demo').waitFor({state:'visible',timeout:12000});
  await page.locator('#demo-ai-controls').waitFor({state:'visible',timeout:12000});
  await page.locator('#demo-title').fill(projectTitle);
  await page.locator('#demo-field-a').fill(field);
  await page.getByRole('button',{name:language==='de'?'Aktuellen Schritt mit KI prüfen':'Analiziraj ovaj korak uz AI'}).click();
  await page.locator('#demo-fields .bb-ai-result').waitFor({state:'visible',timeout:12000});
  assert.equal(requests.length,1,'AI must be explicitly requested exactly once');
  assert.ok((await page.locator('#demo-fields .bb-ai-result').innerText()).includes(assumption));
  assert.equal(await page.locator('#demo-field-a').inputValue(),field);
  for(let i=0;i<6;i++)await page.locator('#demo-next').click();
  assert.equal(await page.locator('.bb-export-badge').innerText(),language==='de'?'KI-GESTÜTZT':'AI KORIŠĆEN');
  assert.equal(await page.locator('#demo-summary .bb-demo-row').first().locator('.bb-ai-result').count(),1,'AI review must remain within its step');
  await page.emulateMedia({media:'print'});
  savePdf(language+'-with-ai',await page.pdf({format:'A4',printBackground:true}));
  await page.emulateMedia({media:'screen'});
  await page.locator('#demo-edit').click();
  for(let i=0;i<5;i++)await page.locator('#demo-back').click();
  // Editing after AI invalidates the stale previous review, before final document.
  await page.locator('#demo-field-a').fill(field+' – update');
  await page.locator('#demo-next').click();
  assert.equal(await page.locator('#demo-ai-feedback').innerText(),'','Stale AI status on next step');
  await page.locator('#demo-back').click();
  assert.equal(await page.locator('#demo-fields .bb-ai-result').count(),0,'Stale AI result must not persist after source edit');
  console.log('PASS Academy opt-in mocked AI '+language+': explicit consent, quota-safe payload, result, invalidation');
 }finally{await context.close()}
}


async function turnstileRacing(browser,language){
 const context=await browser.newContext({viewport:{width:390,height:844}});
 const page=await context.newPage(),errors=[];let scriptRequests=0;
 page.on('pageerror',err=>errors.push(err.message));
 await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',async route=>{
  scriptRequests++;
  await route.fulfill({status:200,contentType:'application/javascript',body:`
   window.turnstile={render:function(target,config){const box=document.querySelector(target);if(!box)throw Error('missing target');
      if(config.callback)setTimeout(()=>config.callback('MOCK_TEST_TOKEN_LONG'),0);
      return target.includes('demo')?5:7;},reset:function(){},getResponse:function(){return 'MOCK_TEST_TOKEN_LONG'}};
  `});
 });
 await page.route('**/api/academy/**',route=>{
  const p=new URL(route.request().url()).pathname;
  if(p.endsWith('/config'))return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({enabled:true,siteKey:'1x00000000000000000000AA'})});
  if(p.endsWith('/session'))return route.fulfill({status:200,contentType:'application/json',body:'{"authenticated":false}'});
  if(p.endsWith('/ai/status'))return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({enabled:true,siteKey:'1x00000000000000000000AA'})});
  return route.fulfill({status:404,contentType:'application/json',body:'{"error":"not_found"}'});
 });
 try{
  const res=await page.goto(BASE+'/'+language+'/akademija/builder/',{waitUntil:'domcontentloaded'});
  assert.equal(res.status(),200);
  await page.waitForFunction(()=>document.querySelector('#pilot-login-status')?.textContent?.includes(
   document.documentElement.lang==='de'?'Anmeldung bereit':'Prijava je spremna'),null,{timeout:15000});
  assert.equal(scriptRequests,1,'Turnstile script must be loaded only once even when Academy AI and OTP boot simultaneously');
  assert.equal(await page.locator('#login-form button[type="submit"]').isEnabled(),true);
  assert.equal(await page.locator('#demo-ai-controls').isVisible(),true,'Academy AI should share the loaded widget script');
  assert.deepEqual(errors,[],'Race-condition browser errors');
  console.log('PASS '+language+' Academy AI and OTP use ONE Turnstile script, both widgets initialize');
 }finally{await context.close()}
}
async function turnstileFailure(browser,language){
 const context=await browser.newContext({viewport:{width:390,height:844}});
 const page=await context.newPage();let scriptAttempts=0;
 await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',route=>{
  scriptAttempts++;return route.abort('failed');
 });
 await page.route('**/api/academy/**',route=>{
  const p=new URL(route.request().url()).pathname;
  if(p.endsWith('/config'))return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({enabled:true,siteKey:'1x00000000000000000000AA'})});
  if(p.endsWith('/session'))return route.fulfill({status:200,contentType:'application/json',body:'{"authenticated":false}'});
  if(p.endsWith('/ai/status'))return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({enabled:true,siteKey:'1x00000000000000000000AA'})});
  return route.fulfill({status:404,contentType:'application/json',body:'{"error":"not_found"}'});
 });
 try{
  const res=await page.goto(BASE+'/'+language+'/akademija/builder/',{waitUntil:'domcontentloaded'});
  assert.equal(res.status(),200);
  await page.locator('#pilot-login-retry').waitFor({state:'visible',timeout:15000});
  assert.equal(await page.locator('#login-form button[type="submit"]').isEnabled(),false);
  assert.equal(await page.locator('#demo').isVisible(),true,'Guest Builder remains functional when Turnstile script is blocked');
  const status=await page.locator('#pilot-login-status').innerText();
  assert.ok(status.includes(language==='de'?'Sicherheitsprüfung':'bezbednosna provera'));
  await page.locator('#pilot-login-retry').click();
  await page.waitForFunction(()=>document.querySelector('#pilot-login-retry')?.hidden===false);
  assert.ok(scriptAttempts>=2,'Retry must actually attempt a new Turnstile script download');
  console.log('PASS '+language+' blocked Turnstile explains failure, fails closed and retries without enabling OTP');
 }finally{await context.close()}
}

async function focusedPurchase(browser,language){
 const context=await browser.newContext({viewport:{width:390,height:844}});
 const page=await context.newPage();let aiCalls=0,widgets=[];
 await context.addInitScript(()=>{window.__daniniPurchaseWidgets=[];window.turnstile={render:(_target,options)=>{window.__daniniPurchaseWidgets.push(options.action);setTimeout(()=>options.callback?.('MOCK_ONLY'),0);return 1},reset:()=>{},getResponse:()=> 'MOCK_ONLY'}});
 await page.route('**/api/academy/**',route=>{
  const p=new URL(route.request().url()).pathname;
  if(p.endsWith('/config'))return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({enabled:true,publicRegistration:true,siteKey:'1x00000000000000000000AA'})});
  if(p.endsWith('/session'))return route.fulfill({status:200,contentType:'application/json',body:'{"authenticated":false}'});
  if(p.endsWith('/ai/status'))aiCalls++;
  return route.fulfill({status:404,contentType:'application/json',body:'{"error":"not_found"}'});
 });
 try{
  const res=await page.goto(BASE+'/'+language+'/akademija/builder/?purchase=academy#account',{waitUntil:'domcontentloaded'});
  assert.equal(res.status(),200);
  await page.waitForFunction(()=>document.querySelector('#login-form button[type="submit"]')?.disabled===false);
  assert.equal(await page.locator('#demo').isVisible(),false);
  assert.equal(await page.locator('.bb-hero').isVisible(),false);
  assert.match(await page.locator('#purchase-login-context').innerText(),/AI Business Starter Pack/);
  widgets=await page.evaluate(()=>window.__daniniPurchaseWidgets);
  assert.deepEqual(widgets,['academy-login']);assert.equal(aiCalls,0);
  console.log('PASS '+language+' purchase entry has a single login challenge and a focused product context');
 }finally{await context.close()}
}

(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH || undefined,args:['--no-sandbox']});
 try{
  for(const lang of ['sr','de'])for(const width of [390,1440])await scenario(browser,lang,width);
  await disabled(browser);
  for(const lang of ['sr','de'])for(const width of [390,1440])await preview(browser,lang,width);
  for(const lang of ['sr','de'])await optionalAi(browser,lang);
  for(const lang of ['sr','de'])await turnstileRacing(browser,lang);
  for(const lang of ['sr','de'])await turnstileFailure(browser,lang);
  for(const lang of ['sr','de'])await focusedPurchase(browser,lang);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});