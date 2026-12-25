import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assess, choices, weights } from "../../src/lib/tender-quick-audit.mjs";
test("all 1024 valid combinations are bounded and unknown answers require review",()=>{
  for(let n=0;n<1024;n++){
    const answers=Array.from({length:5},(_,i)=>choices[(n>>(2*i))&3]);
    const r=assess(answers);
    const expected=answers.reduce((s,a,i)=>s+weights[i]*({yes:1,partial:.5,no:0,unknown:0}[a]),0);
    assert.equal(r.score,expected);
    assert.ok(r.score>=0&&r.score<=100);
    assert.deepEqual(r.gaps,answers.flatMap((a,i)=>a==="yes"?[]:[i]));
    assert.equal(r.eligibility,"unverified");
    assert.equal(r.status,answers.includes("unknown")?"review":expected>=80?"initial-ready":expected>=50?"partial":"prepare");
  }
});
test("minimum, maximum, partial and malformed inputs",()=>{
  assert.equal(assess(Array(5).fill("yes")).score,100);
  assert.equal(assess(Array(5).fill("no")).score,0);
  assert.equal(assess(Array(5).fill("partial")).score,50);
  for(const input of [null,{},[],Array(5),["yes","yes","yes","yes",""],Array(6).fill("yes"),Array(5).fill("__proto__")])
    assert.throws(()=>assess(input),TypeError);
});
test("audit is mounted within Business and the local checklist never transfers or submits answers",()=>{
  const landing=readFileSync("src/components/BusinessLanding.astro","utf8");
  const component=readFileSync("src/components/TenderQuickAudit.astro","utf8");
  assert.match(component,/tender-quick-audit-client\.mjs/);
  const ui=readFileSync("src/lib/tender-quick-audit-client.mjs","utf8");
  assert.match(landing,/<TenderQuickAudit locale=\{locale\}/);
  assert.doesNotMatch(landing,/<BusinessContact\b/);
  assert.doesNotMatch(component,/data-tqa-transfer/);
  assert.doesNotMatch(ui,/data-business-enquiry|data-tqa-transfer/);
  assert.match(ui,/new Blob/);
  assert.doesNotMatch(ui,/\bfetch\s*\(|\.submit\s*\(|\.requestSubmit\s*\(|localStorage|sessionStorage|sendBeacon/);
});

test("localised tender report gives a concrete checklist, separates unknown evidence and stays a non-binding self-assessment",async()=>{
  const {createTenderReport}=await import('../../src/lib/tender-quick-audit.mjs');
  for(const locale of ['sr','de']){
    const r=createTenderReport(['yes','partial','unknown','no','yes'],locale);
    assert.equal(r.score,50);
    assert.equal(r.priorities.length,3);
    assert.equal(r.unknownCount,1);
    assert.equal(r.confirmedCount,2);
    assert.deepEqual(r.priorities.map(p=>p.answer),['partial','unknown','no']);
    assert.ok(r.priorities.every(p=>p.nextAction.length>20));
    assert.match(r.text,/50\s*\/\s*100/);
    assert.match(r.text,locale==='sr'?/nije potvrđena/:/nicht nachgewiesen/);
    assert.match(r.text,locale==='sr'?/Naredni koraci/:/Nächste Schritte/);
    assert.match(r.text,locale==='sr'?/reference/:/Referenzen/);
    assert.ok(r.text.includes(r.priorities[1].nextAction));
  }
  const full=createTenderReport(Array(5).fill('yes'),'sr');
  assert.equal(full.priorities.length,0);
  assert.equal(full.eligibility,'unverified');
  assert.match(full.text,/originalnu dokumentaciju/);
});
test('tender guide and assessment present direct working actions without advertising unavailable deep analysis',()=>{
  const component=readFileSync('src/components/TenderQuickAudit.astro','utf8');
  const guide=readFileSync('public/sr/wissen/javne-nabavke-nemacka-balkan-vodic/index.html','utf8');
  assert.match(component,/data-tqa-download/);
  assert.match(component,/data-tqa-all-checks/);
  assert.match(component,/data-tqa-steps/);
  assert.match(component,/tqa-intro/);
  assert.match(component,/Provera spremnosti firme za tender/);
  assert.match(guide,/besplatna provera spremnosti/);
  assert.doesNotMatch(guide,/Cena i rok isporuke prema potvrđenoj ponudi|Zatražite informacije o Tender Alert-u|Proverite dostupnost i način prijave/);
  assert.match(guide,/href="\/sr\/business\/#tender-quick-audit"/);
  assert.match(guide,/demo\.pdf/);
});
