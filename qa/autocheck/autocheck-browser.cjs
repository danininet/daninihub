'use strict';
// Browser acceptance against built Astro assets; all HTTP intercepted locally.
// The provider status transitions are explicitly mock fixtures, not a live payment.
const {chromium,expect}=require('@playwright/test');
const fs=require('node:fs/promises'),path=require('node:path');
const assert=require('node:assert/strict');
const stage='https://gleaming-orangered-crow-58.hostingersite.com',publicHost='https://daninihub.com';
const id='b1111111-2222-4333-8444-555555555555',session='cs_test_fixture_browser';
const dist=path.resolve('dist'),api='/api/academy/autocheck/';
const fileType=ext=>({'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2'}[ext]||'application/octet-stream');
async function run(browser,locale,width){
 const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),page=await context.newPage();
 let state='pending',configStatus=200,creates=0,checkoutCalls=0,publicApi=0,publicApiPaths=[],candidateEnabled=false,candidateCalls=0;const apiCalls=[];
 const order=()=>({id,status:state,amount:2900,currency:'eur',mode:'sandbox',language:locale});
 await context.route('**/*',async route=>{
  const u=new URL(route.request().url()),p=u.pathname;
  // Playwright intercepts only the first URL of an HTTP redirect. Use an actual
  // navigation from an isolated fixture page so the return request is intercepted too.
  if(u.origin==='https://checkout.stripe.com'){
   assert.equal(p,'/g/pay/'+session);
   const target=stage+'/'+locale+'/auto-check/?autocheck_order='+id+'&checkout=returned#autocheck-sandbox';
   return route.fulfill({status:200,contentType:'text/html; charset=utf-8',body:'<!doctype html><meta charset="utf-8"><a data-provider-return href="'+target.replaceAll('&','&amp;')+'">Return from sandbox fixture</a>'});
  }
  if(![stage,publicHost].includes(u.origin))return route.abort();
  if(p.startsWith(api)){
   if(u.origin===publicHost){publicApi++;publicApiPaths.push({path:p,method:route.request().method()});return route.fulfill({status:404})}
   apiCalls.push(p);
   if(p===api+'config')return route.fulfill({status:configStatus,json:{enabled:true,mode:'sandbox',fixtureOnly:true,...(candidateEnabled?{candidateGenerationEnabled:true}:{})}});
   if(p===api+'orders'&&route.request().method()==='GET')return route.fulfill({status:200,json:{orders:[{id,language:locale,status:state,createdAt:1766664000000}]}});
   if(p===api+'orders'&&route.request().method()==='POST'){creates++;const b=route.request().postDataJSON();assert.equal(b.input.language,locale);assert.equal(b.input.priceCents,890000);assert.equal(b.input.answers.documents,null);return route.fulfill({status:201,json:{order:order()}})}
   if(p===api+'orders/'+id+'/checkout'){checkoutCalls++;return route.fulfill({status:200,json:{sessionId:session,url:'https://checkout.stripe.com/g/pay/'+session+'#fixture'}})}
   if(p===api+'orders/'+id+'/generate-candidate'){assert.equal(state,'paid');assert.deepEqual(route.request().postDataJSON(),{});candidateCalls++;return route.fulfill({status:200,json:{state:'complete'}})}
   if(p===api+'orders/'+id)return route.fulfill({status:200,json:{order:order()}});
   return route.fulfill({status:404});
  }
  let f=path.resolve(dist,'.'+p);
  if(!f.startsWith(dist+path.sep))return route.fulfill({status:404});
  if(p.endsWith('/'))f=path.join(f,'index.html');
  if(!path.extname(f))f+='.html';
  try{return route.fulfill({status:200,body:await fs.readFile(f),contentType:fileType(path.extname(f))})}
  catch{return route.fulfill({status:404})}
 });
 const panel=page.locator('[data-autocheck-sandbox]');
 await page.goto(publicHost+'/'+locale+'/auto-check/');await expect(panel).toBeHidden();await expect(page.locator('#autocheck-purchase [data-catalog-price]')).toBeVisible();await expect(page.locator('#autocheck-purchase [data-catalog-price]')).toContainText('29,00');await expect(page.locator('#autocheck-purchase [data-offer-live]')).toBeHidden();await expect.poll(()=>publicApi).toBeGreaterThanOrEqual(1);await page.waitForLoadState('networkidle');assert.ok(publicApi>=1&&publicApi<=2,'bounded public readiness reads');assert.deepEqual(publicApiPaths,Array.from({length:publicApi},()=>({path:api+'public-config',method:'GET'})));
 configStatus=404;await page.goto(stage+'/'+locale+'/auto-check/');await expect(panel).toBeHidden();
 configStatus=401;await page.reload();await expect(panel).toBeVisible();await expect(panel.locator('[data-login]')).toBeVisible();await expect(panel.locator('form')).toBeHidden();
 configStatus=200;await page.reload();await expect(panel.locator('form')).toBeVisible();
 for(const [name,value] of Object.entries({listing:locale==='de'?'Fiktiver Golf 2017':'Fiktivni Golf 2017',sourceUrl:'https://www.mobile.de/',price:'8900',travel:'200',budget:'10000'}))await panel.locator('[name='+name+']').fill(value);
 await panel.locator('button[type=submit]').click();await expect(panel.locator('[data-order]')).toBeVisible();await expect(panel.locator('[data-download]')).toBeHidden();assert.equal(creates,1);
 await panel.locator('[data-checkout]').click();await page.waitForURL('https://checkout.stripe.com/g/pay/'+session+'#fixture');await page.locator('[data-provider-return]').click();await page.waitForURL(/checkout=returned/);await expect(panel.locator('[data-order]')).toBeVisible();await expect(panel.locator('[data-download]')).toBeHidden();assert.equal(checkoutCalls,1);assert.equal(creates,1);
 state='paid';await panel.locator('[data-refresh]').click();await expect(panel.locator('[data-download]')).toBeVisible();assert.equal(await panel.locator('[data-download]').getAttribute('href'),api+'orders/'+id+'/download');
 // Simulate reopening on another browser: no payment-return URL or sessionStorage.
 await page.evaluate(()=>sessionStorage.clear());await page.goto(stage+'/'+locale+'/auto-check/');
 await expect(panel.locator('form')).toBeVisible();await panel.locator('[data-history-load]').click();
 await expect(panel.locator('[data-history-select]')).toBeVisible();
 await expect(panel.locator('[data-history-select]')).toHaveValue(id);
 await panel.locator('[data-history-open]').click();await expect(panel.locator('[data-download]')).toBeVisible();
 assert.equal(creates,1);assert.equal(checkoutCalls,1);
 candidateEnabled=true;await page.reload();await expect(panel.locator('[data-candidate-download]')).toBeVisible();await expect(panel.locator('[data-download]')).toBeHidden();assert.equal(await panel.locator('[data-candidate-download]').getAttribute('href'),api+'orders/'+id+'/candidate-pdf');assert.equal(candidateCalls,1);
 state='revoked';await panel.locator('[data-refresh]').click();await expect(panel.locator('[data-download]')).toBeHidden();await expect(panel.locator('[data-candidate-download]')).toBeHidden();assert.equal(candidateCalls,1);
 // Test panel fits mobile width; no horizontal overflow in the panel.
 assert.equal(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
 assert.ok(apiCalls.includes(api+'orders/'+id));await context.close();console.log('PASS AUTO-CHECK sandbox UI',locale,width,'public hidden, invite, order, checkout return, paid, refund');
}
(async()=>{
 const options={headless:true,args:['--no-sandbox']};if(process.env.QA_CHROMIUM_PATH)options.executablePath=process.env.QA_CHROMIUM_PATH;
 const browser=await chromium.launch(options);try{for(const locale of ['sr','de'])for(const width of [390,1440])await run(browser,locale,width)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
