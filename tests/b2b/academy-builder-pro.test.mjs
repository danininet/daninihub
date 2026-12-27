import {test} from 'node:test';
import assert from 'node:assert/strict';
import {builderProEconomics,buildBuilderProPlan,builderProSections,builderProText,isBuilderProStage,connectBuilderProPanel} from '../../public/js/academy-builder-pro.mjs';
const input={price:'100,00',variable:'50',fixed:'1000',initial:'3000',low:'10',base:'30',high:'50',capacity:'40'};
const project={name:'Service Čačak',steps:{niche:{a:'Mali servisi',b:'Kasni odgovor',c:'Pretpostavka'},market:{a:'Izvor 2026-12-25'},offer:{a:'PDF odgovori',b:'Bez slanja',c:'Cena hipoteza'},online_presence:{a:'Odredišna stranica'},operations:{b:'Kontrola vlasnika'},validation:{a:'Tri razgovora',b:'3 odgovora do 7. dana',c:'REVIEW'}}};
test('integer-cent economics: conservative loss, base surplus, constrained high scenario, break-even and payback',()=>{
 const e=builderProEconomics(input);assert.equal(e.contributionCents,5000);assert.equal(e.breakEvenUnits,20);assert.equal(e.marginPct,50);assert.equal(e.paybackMonths,6);
 assert.deepEqual(e.scenarios.map(s=>s.surplusCents),[-50000,50000,100000]);assert.equal(e.scenarios[2].capacityShortfall,10);assert.equal(e.scenarios[2].revenueCents,400000);
 const precision=builderProEconomics({...input,price:'0.29',variable:'0,10',fixed:'1.00'});assert.equal(precision.contributionCents,19);assert.equal(precision.breakEvenUnits,6);
});
test('nonpositive margin never produces break-even/payback; invalid inputs fail closed',()=>{
 const e=builderProEconomics({...input,variable:'120'});assert.equal(e.breakEvenUnits,null);assert.equal(e.paybackMonths,null);assert.equal(e.breakEvenWithinCapacity,false);
 for(const partial of [{price:''},{price:'0'},{price:'1e2'},{price:'1.001'},{price:'1,000.00'},{fixed:'-1'},{low:'5.5'},{high:'100001'},{low:'31'},{capacity:'0'},{initial:'Infinity'},{price:'9999999'}])assert.throws(()=>builderProEconomics({...input,...partial}),{message:'invalid_financial_input'});
});
test('complete DE/SR export contains originals, calculations, conditional risks and operational tasks',()=>{
 for(const language of ['sr','de']){
  const plan=buildBuilderProPlan(project,input,language),txt=builderProText(plan),sections=builderProSections(plan);
  assert.equal(plan.actions.length,5);assert.equal(plan.project.title,project.name);assert.equal(plan.project.steps.offer.b,'Bez slanja');assert.ok(txt.includes('Mali servisi'));assert.ok(txt.includes('3 odgovora do 7. dana'));assert.ok(txt.includes('1.000,00'));assert.ok(txt.includes(language==='de'?'Gewinnschwelle':'Prag rentabilnosti'));assert.ok(txt.includes(language==='de'?'Tag 22–30':'Dan 22–30'));assert.ok(txt.includes(language==='de'?'Originalangaben':'originalni unosi'));assert.ok(txt.includes(language==='de'?'Kapazität':'kapacitet'));assert.equal(sections.length,12);assert.ok(plan.disclaimer);
 }
 assert.throws(()=>buildBuilderProPlan({name:''},input,'sr'),{message:'invalid_project'});assert.throws(()=>buildBuilderProPlan(project,input,'en'),{message:'invalid_language'});
});
test('production is fail-closed before touching DOM or loading any data',()=>{
 assert.equal(isBuilderProStage('https://daninihub.com'),false);assert.equal(isBuilderProStage('https://autodanini.de'),false);globalThis.window={location:{origin:'https://daninihub.com'}};
 const trap=new Proxy({}, {get(){throw new Error('Public code must not touch the DOM')}});
 assert.equal(connectBuilderProPanel(trap,{}),null);delete globalThis.window;
});

test('configured isolated origin works without widening the public boundary',()=>{
 const configured='https://danini-p0-test.hostingersite.com';
 assert.equal(isBuilderProStage(configured,configured),true);
 assert.equal(isBuilderProStage(configured,''),false);
 assert.equal(isBuilderProStage('https://another.hostingersite.com',configured),false);
 for(const invalid of ['https://daninihub.com','https://autodanini.de','http://danini-p0-test.hostingersite.com','https://danini-p0-test.hostingersite.com:443','https://danini-p0-test.hostingersite.com/','https://danini-p0-test.hostingersite.com.attacker.example'])assert.equal(isBuilderProStage(invalid,invalid),false);
});
