import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTenderCaseMatrix } from '../../src/lib/tender-case-matrix.mjs';
const base={reference:'DE-FAKE-2026/01',title:'CNC parts',source:'https://example.invalid/tender',submissionDate:'2027-01-18',submissionTime:'10:00',zone:'Europe/Berlin',rows:[{requirement:'ISO certificate',source:'Attachment 2 §3',status:'missing',evidence:'Not in folder',responsible:'Quality',dueDate:'2027-01-12',clarification:'Which version?'},{requirement:'Price schedule',source:'Annex 1',status:'available',evidence:'Draft v2',responsible:'Sales',dueDate:'2027-01-19',clarification:''},{requirement:'References',source:'§6',status:'unknown',evidence:'',responsible:'',dueDate:'',clarification:'Which years?'}]};
test('specific tender matrix separates missing, unknown and available evidence with internal deadlines',()=>{
 const report=createTenderCaseMatrix(base,'de');
 assert.equal(report.eligibility,'unverified');assert.equal(report.counts.missing,1);assert.equal(report.counts.unknown,1);assert.equal(report.counts.available,1);assert.equal(report.counts.afterSubmission,1);
 assert.equal(report.rows[1].afterSubmission,true);assert.equal(report.rows[0].afterSubmission,false);assert.equal(report.rows[2].afterSubmission,false);
 assert.match(report.text,/DE-FAKE-2026\/01/);assert.match(report.text,/Welche|Which version/);assert.match(report.text,/nicht (?:unabhängig )?geprüft|nicht nachgewiesen/i);assert.match(report.html,/ISO certificate/);assert.match(report.html,/2027-01-19/);assert.match(report.csv,/Attachment 2 §3/);
});
test('no guessed legal classification, timezone conversion, or source verification',()=>{
 const r=createTenderCaseMatrix({...base,source:'',submissionDate:'',submissionTime:'',zone:'',rows:[{...base.rows[0],source:'',status:'unknown',dueDate:''}]},'sr');
 assert.equal(r.eligibility,'unverified');assert.equal(r.counts.afterSubmission,0);assert.match(r.text,/nije potvrđeno|nije provereno/);assert.match(r.html,/Tu[nđ]a|Uneli|Unos|Korisnik|korisnik/);
});
test('escaped HTML, neutral spreadsheet fields, reject deceptive inputs and unknown options',()=>{
 const r=createTenderCaseMatrix({...base,reference:'=1+1',rows:[{...base.rows[0],requirement:'<img src=x onerror=alert(1)>',evidence:'+1+1',responsible:'@SUM(1,2)'}]},'de');
 assert.doesNotMatch(r.html,/<img|<script|onerror=alert\(1\)>/);assert.match(r.html,/&lt;img/);assert.match(r.csv,/"'=1\+1"/);assert.match(r.csv,/"'\+1\+1"/);assert.match(r.csv,/"'@SUM/);
 for(const v of [{...base,source:'javascript:alert(1)'},{...base,submissionDate:'2027-02-29'},{...base,submissionTime:'25:00'},{...base,zone:'x'},{...base,rows:[]},{...base,rows:[{...base.rows[0],status:'eligible'}]},{...base,rows:Array(31).fill(base.rows[0])}])assert.throws(()=>createTenderCaseMatrix(v,'de'),TypeError);
 assert.throws(()=>createTenderCaseMatrix(base,'en'),TypeError);
});
test('matrix is integrated into existing Business tender area, locally generated and exported',()=>{
 const ui=readFileSync('src/components/TenderQuickAudit.astro','utf8');const js=readFileSync('src/lib/tender-case-matrix-client.mjs','utf8');
 assert.match(ui,/TenderCaseMatrix/);assert.match(js,/createTenderCaseMatrix/);assert.match(js,/new Blob/);assert.doesNotMatch(js,/\bfetch\s*\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|innerHTML|\.submit\s*\(/);
});
