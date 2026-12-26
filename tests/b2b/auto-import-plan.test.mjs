import test from 'node:test';
import assert from 'node:assert/strict';
import plan from '../../autodanini/staging-v12/public/import-plan.js';
const {buildPlan,renderPlanHtml,renderPlanText,categories,costKeys,documentKeys}=plan;
const input={category:'construction',item:'Mini-Bagger 1,8 t <EXAMPLE>',origin:'Duisburg, Deutschland',destination:'Novi Sad, Srbija',transport:'carrier',size:'4,0 × 1,3 × 2,4 m',weight:'1.800 kg',schedule:'15.02.2027',budget:'25000',costs:{purchase:{status:'quoted',amount:'17000',source:'Fiktives Angebot 01'},freight:{status:'estimated',amount:'800.50',source:'Fiktiver Richtwert'},insurance:{status:'unknown',amount:''},export:{status:'na',amount:''},customs:{status:'unknown',amount:''},tax:{status:'unknown',amount:''},broker:{status:'quoted',amount:'150',source:'Fiktives Angebot 02'},inspection:{status:'unknown',amount:''},handling:{status:'estimated',amount:'100'},other:{status:'quoted',amount:'0',source:'Fiktiver Nullbetrag'}},documents:{identity:'available',ownership:'available',condition:'requested',dimensions:'available',transport:'requested',customs:'unknown',compliance:'unknown',origin:'unknown'}};
test('import planning separates documented amounts, estimates, unknown and explicitly not applicable; no zero imputation or tax rates',()=>{
 const p=buildPlan(input,'de');
 assert.equal(p.confirmedCents,1715000);assert.equal(p.estimatedCents,90050);assert.equal(p.knownSubtotalCents,1805050);assert.equal(p.unallocatedCents,694950);
 assert.equal(p.openCostCount,4);assert.equal(p.costs.find(x=>x.key==='insurance').amountCents,null);
 assert.equal(p.costs.find(x=>x.key==='other').amountCents,0);assert.equal(p.costs.find(x=>x.key==='export').status,'na');
 assert.equal(p.documents.find(x=>x.key==='customs').status,'unknown');
 assert.equal(p.category,'construction');assert.match(renderPlanText(p),/Mini-Bagger/);assert.match(renderPlanText(p),/Duisburg/);assert.match(renderPlanText(p),/Novi Sad/);
 assert.match(renderPlanText(p),/Schätzung/);assert.match(renderPlanText(p),/Kein Gesamtpreis/);assert.match(renderPlanText(p),/Spedition/);
});
test('all vehicle and equipment categories produce category-specific action material in German and Serbian, not tariff advice',()=>{
 assert.equal(categories.length,9);assert.equal(costKeys.length,10);assert.equal(documentKeys.length,8);
 for(const category of categories)for(const locale of ['de','sr']){
  const p=buildPlan({...input,category},locale);
  const out=renderPlanHtml(p);
  assert.match(out,new RegExp(locale==='de'?'Lieferung':'isporuk','i'));
  assert.ok(p.categoryQuestions.length>=2);assert.ok(out.includes('Mini-Bagger'));assert.ok(!out.includes('<script'));assert.match(out,/&lt;EXAMPLE&gt;/);
  assert.doesNotMatch(out,/<EXAMPLE>|0125|20\s*%/);
 }
 assert.notDeepEqual(buildPlan({...input,category:'cars'},'de').categoryQuestions,buildPlan({...input,category:'construction'},'de').categoryQuestions);
});
test('missing quotes, malformed cent amounts and unsupported states never silently become costs; missing document evidence remains unresolved',()=>{
 for(const bad of [{purchase:{status:'quoted',amount:''}},{purchase:{status:'quoted',amount:'-1'}},{purchase:{status:'quoted',amount:'1e2'}},{purchase:{status:'estimated',amount:'2,55.3'}},{purchase:{status:'unknown',amount:'25'}},{purchase:{status:'paid',amount:'25'}}])assert.throws(()=>buildPlan({...input,costs:{...input.costs,...bad}},'sr'));
 assert.throws(()=>buildPlan({...input,category:'unsupported'},'sr'));
 assert.throws(()=>buildPlan({...input,destination:''},'sr'));
 const p=buildPlan({...input,costs:{},documents:{},budget:''},'sr');
 assert.equal(p.openCostCount,10);assert.equal(p.knownSubtotalCents,0);assert.equal(p.unallocatedCents,null);assert.ok(p.documents.every(x=>x.status==='unknown'));
});
test('extends existing legacy import release and preserves calculator alongside planning module',async()=>{
 const fs=await import('node:fs/promises'),script=await fs.readFile(new URL('../../scripts/build-autodanini-auto-release.cjs',import.meta.url),'utf8');
 assert.match(script,/AUTODANINI_IMPORT_PLAN_MISSING/);
 assert.match(script,/<script defer src="\/import-v2\.js"><\/script><script type="module" src="\/import-plan\.js"><\/script>/);
});
