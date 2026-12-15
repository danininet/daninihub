import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {readFile,mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const base='http://127.0.0.1:4321';
const dir=await mkdtemp(join(tmpdir(),'rfq-pdf-'));
const browser=await chromium.launch({args:['--no-sandbox']});
try{
 for(const locale of ['de','sr']){
  const context=await browser.newContext({acceptDownloads:true,viewport:{width:390,height:820}});
  const cases=new Map();
  try{
   await context.route('**/api/academy/rfq**',async route=>{
    const req=route.request(),id=new URL(req.url()).pathname.split('/').pop();
    if(req.method()==='GET')return route.fulfill({json:{cases:[...cases.values()]}});
    if(req.method()==='PUT'){const item={id,updatedAt:Date.now(),fields:req.postDataJSON()};cases.set(id,item);return route.fulfill({json:{case:item}});}
    if(req.method()==='DELETE'){cases.delete(id);return route.fulfill({json:{deleted:true}});}
    return route.fulfill({status:405});
   });
   const page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.on('dialog',d=>d.accept());
   await page.goto(base+'/'+locale+'/business/');
   await page.locator('[data-rfq-controls]').waitFor({state:'visible'});
   await page.locator('[data-service]').fill('Čelična montaža');
   await page.locator('[data-quantity]').fill('100');
   await page.locator('[data-unit]').fill('2.50');
   await page.locator('[data-destination]').fill('Köln');
   await page.locator('[data-rfq-save]').click();
   await page.waitForFunction(()=>document.querySelector('[data-rfq-list]').value!=='');
   assert.equal(cases.size,1);
   await page.reload();
   await page.locator('[data-rfq-controls]').waitFor({state:'visible'});
   await page.locator('[data-rfq-list]').selectOption([...cases.keys()][0]);
   assert.equal(await page.locator('[data-quantity]').inputValue(),'100');
   const [download]=await Promise.all([page.waitForEvent('download'),page.locator('[data-rfq-pdf]').click()]);
   const file=join(dir,locale+'.pdf');await download.saveAs(file);
   assert.equal((await readFile(file)).subarray(0,5).toString(),'%PDF-');
   const info=execFileSync('pdfinfo',[file],{encoding:'utf8'});assert.match(info,/Page size:\s+595 x 842 pts/);
   const text=execFileSync('pdftotext',['-layout',file,'-'],{encoding:'utf8'});assert.match(text,/Čelična montaža/);assert.match(text,/Köln/);assert.match(text,/250,00/);assert.match(text,locale==='de'?/Arbeitsentwurf/:/radni nacrt/i);
   await page.locator('[data-rfq-delete]').click();
   await page.waitForFunction(()=>document.querySelector('[data-rfq-list]').options.length===1);
   assert.equal(cases.size,0);assert.deepEqual(errors,[]);
   console.log('PASS RFQ browser + real PDF download (mock API)',locale);
  }finally{await context.close();}
 }
}finally{await browser.close();}
