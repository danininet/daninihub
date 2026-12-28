import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createTeamWorkplan,isTeamPlanStage} from '../../public/js/academy-team-plan.mjs';
const task={task:'Offer',owner:'Sales',reviewer:'QA',due:'2027-01-18',status:'review',deliverable:'Three validated prices',evidence:'Quote A/B/C'};
test('specific worked plan tracks approval evidence and independent role conflicts without granting permissions',()=>{const r=createTeamWorkplan('Example business',[task,{...task,task:'Delivery',status:'done',reviewer:'sales',evidence:''},{...task,task:'Pilot',status:'blocked'}],'de');assert.equal(r.access,'owner_local_document');assert.equal(r.counts.review,1);assert.equal(r.counts.done,1);assert.equal(r.counts.blocked,1);assert.equal(r.unproven,1);assert.equal(r.sameRole,1);assert.match(r.html,/Fertig laut Eingabe/);assert.match(r.html,/Keine Team-Mitgliedschaft/);assert.match(r.csv,/Quote A\/B\/C/);assert.doesNotMatch(r.html,/userId|sessionId|owner_user_id/);});
test('DE/SR export with no false independent review; strict task and date validation',()=>{const r=createTeamWorkplan('Projekt',[{...task,owner:'Prodaja',reviewer:'Kontrola',evidence:'',deliverable:''}],'sr');assert.equal(r.unproven,1);assert.match(r.html,/nije nezavisno prihvatanje/);assert.match(r.html,/Nedostaje kriterijum/);for(const v of [[],Array(13).fill(task),[{...task,due:'2027-02-29'}],[{...task,status:'approved'}],[{...task,owner:''}]])assert.throws(()=>createTeamWorkplan('Projekt',v,'de'));assert.throws(()=>createTeamWorkplan('Projekt',[task],'en'));});
test('HTML escaping and CSV formula handling; stage-only boundary',()=>{const r=createTeamWorkplan('=1+1',[{...task,task:'<script>alert(1)</script>',owner:'@SUM(1,2)'}],'de');assert.doesNotMatch(r.html,/<script>/);assert.match(r.html,/&lt;script&gt;/);assert.match(r.csv,/"'=1\+1"/);assert.match(r.csv,/"'@SUM/);assert.equal(isTeamPlanStage('https://daninihub.com'),false);assert.equal(isTeamPlanStage('https://gleaming-orangered-crow-58.hostingersite.com'),true);});
test('only existing verified selected-project editor can expose workplan; no new API or browser persistence',()=>{const js=readFileSync('public/js/academy-builder.js','utf8'),mod=readFileSync('public/js/academy-team-plan.mjs','utf8'),page=readFileSync('src/pages/[locale]/akademija/builder/index.astro','utf8'),schema=readFileSync('hostinger-academy-db.cjs','utf8'),workspace=readFileSync('src/academy/workspace.mjs','utf8');assert.match(page,/<section id="editor"[^]*<AcademyTeamPlan locale/);assert.match(js,/getProject:\(\)=>selected&&!\$\('editor'\)\.hidden&&!\$\('dashboard'\)\.hidden/);assert.equal((js.match(/teamPlanController\?\.reset\(\)/g)||[]).length,3);assert.match(mod,/p\.id!==projectId/);assert.match(mod,/pagehide/);assert.doesNotMatch(mod,/\bfetch\s*\(|localStorage|sessionStorage|sendBeacon|XMLHttpRequest|innerHTML/);assert.match(schema,/owner_user_id CHAR\(36\) NOT NULL/);assert.match(workspace,/WHERE id=\? AND owner_user_id=\?/);});

test('configured isolated origin works without widening the public boundary',()=>{
 const configured='https://danini-p0-test.hostingersite.com';
 assert.equal(isTeamPlanStage(configured,configured),true);
 assert.equal(isTeamPlanStage(configured,''),false);
 assert.equal(isTeamPlanStage('https://another.hostingersite.com',configured),false);
 for(const invalid of ['https://daninihub.com','https://autodanini.de','http://danini-p0-test.hostingersite.com','https://danini-p0-test.hostingersite.com:443','https://danini-p0-test.hostingersite.com/','https://danini-p0-test.hostingersite.com.attacker.example'])assert.equal(isTeamPlanStage(invalid,invalid),false);
});

test('builder sync and purchase return share the configured origin boundary',()=>{
 const js=readFileSync('public/js/academy-builder.js','utf8');
 assert.match(js,/const isConfiguredBuilderStage=.*danini-test-origin/);
 assert.match(js,/stage=isConfiguredBuilderStage\(\)/);
 assert.match(js,/if\(!isConfiguredBuilderStage\(\)\|\|!\$\('builder-pro'\)/);
 assert.match(js,/if\(!isConfiguredBuilderStage\(\)\|\|!\$\('team-plan'\)/);
});
