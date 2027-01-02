import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as builder from '../../public/js/academy-builder-pro.mjs';
const inputs={price:'100',variable:'20',fixed:'200',initial:'400',low:'2',base:'5',high:'9',capacity:'8',taxRate:'19',source:'Eigenes Angebot, 02.01.2027'};
test('anonymous cost specification uses existing economics and separates indicative tax',()=>{
 const r=builder.builderCostSpec(inputs,'2027-01-02');
 assert.equal(r.economics.contributionCents,8000);
 assert.equal(r.economics.breakEvenUnits,3);
 assert.equal(r.economics.scenarios[1].surplusCents,20000);
 assert.equal(r.economics.scenarios[2].feasibleUnits,8);
 assert.equal(r.taxCents,1900);
 assert.equal(r.grossUnitCents,11900);
 assert.equal(r.asOf,'2027-01-02');
 assert.equal(r.source,inputs.source);
 assert.equal(r.sourceVerified,false);
});
test('unknown tax remains unknown and does not enter profit',()=>{
 const r=builder.builderCostSpec({...inputs,taxRate:'',source:''},'2027-01-02');
 assert.equal(r.taxCents,null);
 assert.equal(r.grossUnitCents,null);
 assert.equal(r.economics.breakEvenUnits,3);
});
test('invalid tax and unsafe input rejected',()=>{
 for(const v of ['-1','101','1e2','NaN'])assert.throws(()=>builder.builderCostSpec({...inputs,taxRate:v},'2027-01-02'));
 assert.throws(()=>builder.builderCostSpec({...inputs,price:'0'},'2027-01-02'));
});
