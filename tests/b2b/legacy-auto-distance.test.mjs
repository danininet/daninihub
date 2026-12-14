import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { roundTripDistance } from "../../autodanini/staging-v12/src/round-trip-distance.mjs";
test("the public travel worksheet doubles distance without quoting or booking",()=>{
 for(const [input,expected] of [["15",30],["50",100],["100",200],["200",400],["0",0],["5000",10000],["",null],["-1",null],["5001",null],["1.5",null],["bogus",null]]) assert.equal(roundTripDistance(input),expected,input);
 const html=readFileSync("autodanini/staging-v12/live.html","utf8");
 assert.doesNotMatch(html,/80–120|0,40|Zatraži termin|Zatražite ponudu/);
 assert.equal((html.match(/data-live-checklist/g)||[]).length,3);
 assert.match(html,/id="liveout" role="status"/);
 const main=readFileSync("autodanini/staging-v12/src/main.ts","utf8");
 assert.match(main,/roundTripDistance\(km.value\)/);
});
