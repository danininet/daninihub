#!/usr/bin/env node
// Offline operator-owned adapter for SETUP. Never use as a public/auth endpoint.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createCoreTaskRunner } from '../core/danini-core-tasks.mjs';

const labels = {
  de: {title:'Anfragenprüfung – Arbeitsliste',qualified:'Qualifiziert',yes:'Ja',no:'Nein',next:'Nächster Schritt',
    key:'Referenz',score:'Punkte',action:{prepare_for_review:'Zur manuellen Prüfung vorbereiten',research_only:'Nur recherchieren',archive:'Archivieren',recheck:'Belege erneut prüfen'},
    notice:'Bewertung anhand manuell geprüfter Angaben. Kein Versand, keine Freigabe und kein Kaufnachweis.',duplicates:'Zusammengeführte Duplikate'},
  sr: {title:'Kvalifikacija upita – radna lista',qualified:'Kvalifikovano',yes:'Da',no:'Ne',next:'Sledeći korak',
    key:'Referenca',score:'Bodovi',action:{prepare_for_review:'Pripremiti za ručnu proveru',research_only:'Samo istraživanje',archive:'Arhivirati',recheck:'Ponovo proveriti dokaze'},
    notice:'Procena na osnovu ručno proverenih podataka. Nije poslato, odobreno ili potvrđeno kao kupovina.',duplicates:'Spojeni duplikati'}
};

export function prepareInquiryQueue(input) {
  if (!input || typeof input !== 'object' || Object.keys(input).sort().join(',') !== 'batch,signals' ||
      typeof input.batch !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,95}$/.test(input.batch)) throw Error('invalid_batch');
  // Local CLI only: administrator executing the command is the trust boundary;
  // no grants are taken from the input file, and no contact/credentials are accepted.
  const runner = createCoreTaskRunner();
  const result = runner({task_id:input.batch,correlation_id:input.batch,task_type:'sales.demand.qualify',input:{signals:input.signals}},
    {subject:'offline-software-operator',role:'local-operator',permissions:['core:demand:qualify']});
  if (result.status !== 'completed') throw Error(result.error || 'qualification_failed');
  const rank = {prepare_for_review:0,recheck:1,research_only:2,archive:3};
  return {...result, result:{...result.result,items:[...result.result.items].sort((a,b)=>
    Number(b.qualified)-Number(a.qualified)||rank[a.next]-rank[b.next]||b.score-a.score||a.key.localeCompare(b.key))}};
}
const cell = value => '"' + String(value).replace(/"/g,'""') + '"';
export function queueCsv(run,locale) {
  const d=labels[locale]; if (!d) throw Error('invalid_locale');
  // Core reference identifiers begin with an alphanumeric character; no spreadsheet formulas.
  return [[d.key,d.score,d.qualified,d.next],...run.result.items.map(i=>[i.key,i.score,i.qualified?d.yes:d.no,d.action[i.next]])].map(r=>r.map(cell).join(';')).join('\r\n')+'\r\n';
}
export function queueText(run,locale) {
  const d=labels[locale]; if (!d) throw Error('invalid_locale');
  return [d.title,run.task_id,d.notice,d.duplicates+': '+run.result.duplicateCount,'',
    ...run.result.items.map(i=>`${i.key} | ${d.score}: ${i.score}/100 | ${d.qualified}: ${i.qualified?d.yes:d.no} | ${d.next}: ${d.action[i.next]}`),''].join('\n');
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    if (process.argv.length!==4) throw Error('Usage: node scripts/business-setup-inquiry.mjs INPUT.json NEW_OUTPUT_DIRECTORY');
    const source=readFileSync(process.argv[2]);
    if(source.length>131072) throw Error('input_too_large');
    const run=prepareInquiryQueue(JSON.parse(source.toString('utf8')));
    // Require a new directory: prevent accidental overwrite and cross-case mixing.
    const dest=resolve(process.argv[3]); mkdirSync(dest,{mode:0o700});
    for(const language of ['de','sr']){
      writeFileSync(join(dest,`queue-${language}.csv`),'\uFEFF'+queueCsv(run,language),{mode:0o600,flag:'wx'});
      writeFileSync(join(dest,`queue-${language}.txt`),queueText(run,language),{mode:0o600,flag:'wx'});
    }
    writeFileSync(join(dest,'audit.json'),JSON.stringify(run,null,2)+'\n',{mode:0o600,flag:'wx'});
    console.log(JSON.stringify({batch:run.task_id,items:run.result.items.length,duplicates:run.result.duplicateCount,usage:run.usage}));
  } catch(e) { console.error(e.message); process.exitCode=1; }
}
