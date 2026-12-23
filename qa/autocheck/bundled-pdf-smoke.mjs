import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {prepareAutoCheckMock,prepareMockOrder,applyVerifiedMockEvent} from '../../core/autocheck-sandbox.mjs';
import {privateMockPdf} from '../../core/autocheck-private-pdf.mjs';
import {daniniBrandLogo} from '../../src/lib/danini-brand-logo.ts';
import assert from 'node:assert/strict';
async function main(){
const u={authenticated:true,userId:'a1111111-2222-4333-8444-555555555555'};
const cfg={mode:'MOCK',account:'acct_fixture_danini',priceId:'price_fixture_auto'};
const assets={regular:readFileSync('private/autocheck-assets/DejaVuSans.ttf'),bold:readFileSync('private/autocheck-assets/DejaVuSans-Bold.ttf'),logo:Buffer.from(daniniBrandLogo.split(',')[1],'base64')};
mkdirSync('outputs/autocheck',{recursive:true});
for(const language of ['sr','de']){
 const r=prepareAutoCheckMock(u,{language,listing:language==='sr'?'FIKTIVNI Golf čćžšđ':'FIKTIVER Mercedes äöüß',sourceUrl:'https://www.mobile.de/',priceCents:890000,travelCents:20000,budgetCents:1500000,answers:{documents:null,seller:null,condition:null,costs:null}},{mode:'MOCK',language,questions:[{field:'documents',text:language==='sr'?'Da li je dostupan važeći tehnički izveštaj?':'Ist ein gültiger HU-Bericht vorhanden?'}]});
 const o=prepareMockOrder(u,r,cfg),e={mode:'MOCK_VERIFIED',id:'evt_fixture_'+o.orderId,type:'succeeded',account:o.account,orderId:o.orderId,ownerId:o.ownerId,sku:o.sku,priceId:o.priceId,amount:2900,currency:'eur',intent:'pi_fixture_123'};
 const p=await privateMockPdf(u,applyVerifiedMockEvent(o,e),assets);assert.equal(p.body.subarray(0,5).toString(),'%PDF-');assert.match(p.cacheControl,/private.*no-store/);
 writeFileSync('outputs/autocheck/bundled-'+language+'.pdf',p.body);
}

}
main().catch(e=>{console.error(e);process.exitCode=1;});
