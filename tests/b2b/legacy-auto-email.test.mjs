import {readFileSync as read} from "node:fs";
import {test} from "node:test";
import assert from "node:assert/strict";
const legacy="autodanini/staging-v12/src/";
test("legacy AutoDanini drafts and guide downloads use the verified general inbox",()=>{
 const buyer=read(legacy+"buyer-journey.ts","utf8");
 const guides=read(legacy+"guides-download.ts","utf8");
 const intake=read(legacy+"intake.ts","utf8");
 for(const source of [buyer,guides,intake]) assert.doesNotMatch(source,/auto@daninihub\.com/i);
 assert.match(buyer,/mailto:info@daninihub\.com\?subject=/);
 assert.match(guides,/info@daninihub\.com/);
 assert.match(intake,/kind==='vehicle'\?'info@daninihub\.com'/);
 assert.match(intake,/contains\('rfq'\)\?'info@daninihub\.com'/);
});
