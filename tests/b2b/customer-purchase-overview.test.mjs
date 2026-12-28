import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('the existing account shows an authenticated product history instead of fixed no-purchase pilot text',()=>{
 const page=readFileSync('src/pages/[locale]/akademija/builder/index.astro','utf8');
 assert.match(page,/id="account-products"/);
 assert.doesNotMatch(page,/Keine aktiven Käufe oder kostenpflichtigen Mitgliedschaften in diesem Pilot/);
 assert.match(page,/Moje narudžbine/);
});
import {loadAccountProducts,renderAccountProducts} from '../../public/js/academy-account-products.mjs';
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222';
const row=(id,status)=>({id,status,language:'sr',createdAt:Date.UTC(2026,11,26)});
test('reads separately verified order histories, excludes unvalidated products, and keeps held credits explicit',async()=>{
 const paths=[];
 const items=await loadAccountProducts(async path=>{
  paths.push(path);
  if(path==='autocheck/config')return {enabled:true,mode:'sandbox'};
  if(path==='autocheck/orders')return {orders:[row(a,'paid'),row(b,'revoked')]};
  if(path==='rfq-credit/config')return {enabled:true,mode:'live',sku:'RFQ-10',currency:'eur',amount:1234,balance:4,refundReviewRequired:true};
  if(path==='rfq-credit/orders')return {orders:[row(a,'paid')]};
  if(path==='starter-pack/config')throw Error('not_found');
  throw Error('unexpected_request');
 });
 assert.equal(items[0].mode,'sandbox');assert.equal(items[0].orders[0].status,'paid');
 assert.equal(items[1].mode,'live');assert.equal(items[1].balance,4);assert.equal(items[1].refundReviewRequired,true);
 assert.equal(items[2].available,false);assert.equal(items[2].mode,null);
 assert.ok(!paths.includes('starter-pack/orders'));
 assert.ok(paths.every(path=>!path.includes('checkout')&&!path.includes('run')));
});
test('unverified mode, malformed UUID, forged status, duplicated or incomplete history never grants a download',async()=>{
 const cases=[
 {config:{enabled:true,mode:'live',sku:'AUTO-CHECK',currency:'eur',amount:0},rows:[row(a,'paid')]},
 {config:{enabled:true,mode:'sandbox'},rows:[row('../evil','paid')]},
 {config:{enabled:true,mode:'sandbox'},rows:[row(a,'fulfilled')]},
 {config:{enabled:true,mode:'sandbox'},rows:[row(a,'paid'),row(a,'paid')]},
 {config:{enabled:true,mode:'sandbox'},rows:[{...row(a,'paid'),createdAt:NaN}]},
 ];
 for(const item of cases){
  const [result]=await loadAccountProducts(async path=>{
   if(path==='autocheck/config')return item.config;
   if(path==='autocheck/orders')return {orders:item.rows};
   throw Error('not_found');
  });
  assert.equal(result.available,false);assert.deepEqual(result.orders,[]);
 }
});
// Minimal DOM contract to exercise the exact customer renderer without any APIs.
function element(tag){
 const el={tag,children:[],dataset:{},attrs:{},append(...nodes){this.children.push(...nodes)},replaceChildren(){this.children=[]},setAttribute(key,v){this.attrs[key]=v}};
 el.ownerDocument={createElement:element};return el;
}
function all(node,fn){return [...(fn(node)?[node]:[]),...node.children.flatMap(n=>all(n,fn))]}
test('rendered history marks test mode, exposes only protected paid file URLs and no RFQ download',async()=>{
 const items=await loadAccountProducts(async path=>{
  if(path==='autocheck/config')return {enabled:true,mode:'sandbox'};
  if(path==='autocheck/orders')return {orders:[row(a,'paid'),row(b,'revoked')]};
  if(path==='rfq-credit/config')return {enabled:true,mode:'live',sku:'RFQ-10',currency:'eur',amount:1234,balance:7,refundReviewRequired:true};
  if(path==='rfq-credit/orders')return {orders:[row(a,'paid')]};
  if(path==='starter-pack/config')return {enabled:true,mode:'live',sku:'ACADEMY-STARTER',currency:'eur',amount:2400};
  if(path==='starter-pack/orders')return {orders:[row(b,'pending')]};
 });
 for(const lang of ['de','sr']){
  const root=element('div');renderAccountProducts(root,items,lang);
  const links=all(root,n=>n.tag==='a');
  const downloads=links.filter(n=>Object.hasOwn(n.attrs,'download'));
  assert.equal(downloads.length,1);assert.equal(downloads[0].href,'/api/academy/autocheck/orders/'+a+'/download');
  assert.match(downloads[0].textContent,/Test|testni/);
  assert.equal(all(root,n=>n.dataset.mode==='sandbox').length,1);
  assert.ok(all(root,n=>n.className==='bb-purchase-credit')[0].textContent.match(/gesperrt|blokirani/));
 }
});
test('new digital packages remain individually accessible in purchased history, only for paid verified SKU',async()=>{
 const catalog={'auto-kit-sr':['AUTO-KIT-SR',990],'auto-kit-de':['AUTO-KIT-DE',1990],'digitalna-prodaja-lokacije':['DPL-SR',2900]};
 const items=await loadAccountProducts(async path=>{
  const [id,action]=path.split('/'); const entry=catalog[id]; if(!entry)throw Error('not_found');
  if(action==='config')return {enabled:true,mode:'live',sku:entry[0],amount:entry[1],currency:'eur'};
  return {orders:[row(a,id==='auto-kit-de'?'revoked':'paid')]};
 });
 for(const lang of ['de','sr']){
  const root=element('div');renderAccountProducts(root,items,lang);
  const links=all(root,n=>n.tag==='a');
  const downloads=links.filter(n=>Object.hasOwn(n.attrs,'download')).map(n=>n.href);
  assert.deepEqual(downloads,['/api/academy/auto-kit-sr/orders/'+a+'/download','/api/academy/digitalna-prodaja-lokacije/orders/'+a+'/download']);
  for(const id of Object.keys(catalog))assert.ok(links.some(n=>n.href==='/'+lang+'/wissen/produkte/'+id+'/#starter-pack-sandbox'));
 }
});
