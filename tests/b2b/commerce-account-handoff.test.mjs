import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const hub='https://daninihub.com';
const source=readFileSync('src/lib/autocheck-sandbox-client.mjs','utf8');
const helper=source.match(/export function commerceAccountLink\([\s\S]*?\n\}/)[0].replace('export ','');
const link=runInNewContext(helper+'; commerceAccountLink', {isCommerceTestPage:(origin,search)=>origin===hub&&new URLSearchParams(search).get('danini_qa')==='1'});
const builder=readFileSync('public/js/academy-builder.js','utf8');
const line=builder.split('\n').find(line=>line.includes('const purchaseReturn='));
function back(origin,search,de,publicRegistration){let target=null;const result=runInNewContext(line+';purchaseReturn()', {URLSearchParams,location:{origin,search,assign:uri=>target=uri},de,publicRegistration});return {result,target};}
test('all three products keep TEST context across the same-language shared account, without external redirects',()=>{for(const locale of ['de','sr'])for(const [sku,path,anchor] of [['autocheck','auto-check/','autocheck-sandbox'],['rfq','business/','rfq-credit-sandbox'],['academy','akademija/starter-pack/','starter-pack-sandbox']]){const url=link(locale,sku,hub,'?danini_qa=1');assert.equal(url,'/'+locale+'/akademija/builder/?purchase='+sku+'&danini_qa=1#account');assert.deepEqual(back(hub,new URL(url,hub).search,locale==='de',false),{result:true,target:'/'+locale+'/'+path+'?danini_qa=1#'+anchor});assert.equal(back(hub,'?purchase='+sku,locale==='de',false).result,false);assert.equal(back(hub,'?purchase='+sku,locale==='de',true).target,'/'+locale+'/'+path+'#'+anchor);}});
test('unrecognized products and foreign QA origins fail closed',()=>{assert.throws(()=>link('de','https://evil.invalid',hub,'?danini_qa=1'));assert.equal(back(hub,'?purchase=https://evil.invalid&danini_qa=1',true,false).result,false);assert.equal(back('https://evil.invalid','?purchase=rfq&danini_qa=1',true,false).result,false);assert.equal(link('sr','rfq','https://evil.invalid','?danini_qa=1'),'/sr/akademija/builder/?purchase=rfq#account');});
