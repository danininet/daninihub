// Initial self-assessment, not legal eligibility or award probability.
export const weights = Object.freeze([25,20,20,20,15]);
export const choices = Object.freeze(["yes","partial","no","unknown"]);
export function assess(answers) {
  if (!Array.isArray(answers) || answers.length !== weights.length ||
      !Array.from(answers).every(a => choices.includes(a))) throw new TypeError("Five valid answers required");
  const score = answers.reduce((s,a,i)=>s+weights[i]*(a==="yes"?1:a==="partial"?0.5:0),0);
  const gaps = answers.flatMap((a,i)=>a==="yes"?[]:[i]);
  return {score,gaps,status:answers.includes("unknown")?"review":score>=80?"initial-ready":score>=50?"partial":"prepare",eligibility:"unverified"};
}

// Same readiness calculation; user-facing labels and checklist are separate from eligibility.
export const tenderCriteria = Object.freeze({
  de: [
    { title:"Unternehmen und Registrierung", question:"Ist Ihr Unternehmen registriert und übt es die passende Tätigkeit aus?", hint:"Zum Beispiel Handelsregisterauszug oder Gewerbeanmeldung.", nextAction:"Registrierungsnachweis und Tätigkeitsbeschreibung bereitlegen; mit den Anforderungen der Ausschreibung abgleichen." },
    { title:"Referenzen", question:"Können Sie ähnliche, bereits abgeschlossene Aufträge nachweisen?", hint:"Zum Beispiel Referenzliste mit Auftraggeber, Zeitraum und Leistungsumfang.", nextAction:"Eine Liste vergleichbarer Aufträge und verfügbare Referenznachweise zusammenstellen." },
    { title:"Personal und Kapazitäten", question:"Stehen Personal, Maschinen und Zeit für den Auftrag zur Verfügung?", hint:"Zum Beispiel eine Liste verfügbarer Fachkräfte, Ausrüstung und Termine.", nextAction:"Personal, Ausrüstung und Kapazität für den Leistungsumfang und Ausführungszeitraum prüfen." },
    { title:"Versicherungen und Nachweise", question:"Haben Sie die relevanten Versicherungen, Bescheinigungen und Zertifikate?", hint:"Welche Nachweise tatsächlich verlangt werden, steht in den Vergabeunterlagen.", nextAction:"Vorhandene Nachweise und Gültigkeit erfassen; fehlende Unterlagen anhand der Vergabeunterlagen klären." },
    { title:"Deutschsprachige Angebotsunterlagen", question:"Können Sie die geforderten Angebotsunterlagen auf Deutsch vorbereiten?", hint:"Zum Beispiel Preisblatt, Leistungsbeschreibung und geforderte Erklärungen.", nextAction:"Angebotsunterlagen, Fristen und Übersetzungsbedarf bestimmen; unklare Punkte über den erlaubten Kanal klären." }
  ],
  sr: [
    { title:"Firma i registracija", question:"Da li je firma registrovana za odgovarajuću delatnost?", hint:"Na primer, izvod iz registra ili dokaz o registraciji delatnosti.", nextAction:"Pripremite dokaz o registraciji i opis delatnosti; uporedite ih sa zahtevima konkretne nabavke." },
    { title:"Poslovne reference", question:"Da li možete da dokažete da ste već obavljali slične poslove?", hint:"Na primer, lista poslova sa naručiocem, periodom i obimom radova.", nextAction:"Sastavite listu sličnih poslova i prikupite dostupne potvrde i poslovne reference." },
    { title:"Radnici i kapaciteti", question:"Da li imate dovoljno radnika, opreme i vremena za posao?", hint:"Na primer, spisak stručnih radnika, raspoložive opreme i termina.", nextAction:"Proverite raspoloživo osoblje, opremu i kapacitet za traženi obim posla i rok izvođenja." },
    { title:"Osiguranje i dokumentacija", question:"Da li imate potrebna osiguranja, potvrde i sertifikate?", hint:"Koji su dokazi stvarno obavezni saznaćete iz tenderske dokumentacije.", nextAction:"Popišite dokaze i njihovu važnost; utvrdite šta nedostaje prema zahtevima konkretne nabavke." },
    { title:"Ponuda na nemačkom", question:"Da li možete da pripremite traženu ponudu i priloge na nemačkom jeziku?", hint:"Na primer, cenovnik, opis usluge i zahtevane izjave.", nextAction:"Utvrdite dokumenta, rokove i potrebu za prevodom; nejasnoće razjasnite putem dozvoljenog kanala." }
  ]
});
const tenderCopy = {
  de: {
    title:"DANINI – Vorbereitung auf öffentliche Ausschreibungen",
    statuses:{review:"Prüfung erforderlich – einige Angaben fehlen.", "initial-ready":"Gute Ausgangslage laut Ihren Angaben.", partial:"Teilweise vorbereitet.", prepare:"Weitere Vorbereitung erforderlich."},
    answers:{yes:"Ja",partial:"Teilweise",no:"Nein",unknown:"Nicht geprüft"},
    nextTitle:"Nächste Schritte", checksTitle:"Alle Angaben",
    limits:"Selbsteinschätzung: Die Eignung ist nicht nachgewiesen. Die Punktzahl ist kein Prozentwert für Zuschlagschancen. Ungeprüfte Antworten liefern keine Punkte; sie sind kein Beweis eines Mangels.",
    next:"Lesen Sie vor jeder Angebotsentscheidung die Originalunterlagen und prüfen Sie die Zulassung, zwingende Nachweise und Fristen separat.",
    full:"Alle fünf Bereiche sind laut Ihren Angaben vorhanden. Eine gesonderte Prüfung der Ausschreibung bleibt erforderlich."
  },
  sr: {
    title:"DANINI – Priprema za javne nabavke u Nemačkoj",
    statuses:{review:"Potrebna je dodatna provera – nedostaju podaci.", "initial-ready":"Dobra početna priprema prema vašim odgovorima.", partial:"Firma je delimično spremna.", prepare:"Potrebna je dodatna priprema."},
    answers:{yes:"Da",partial:"Delimično",no:"Ne",unknown:"Nije provereno"},
    nextTitle:"Naredni koraci", checksTitle:"Svi odgovori",
    limits:"Samoprocena: podobnost firme nije potvrđena. Broj bodova nije procenat šanse za dobijanje posla. Neprovereni odgovori ne donose bodove, ali nisu dokaz nedostatka.",
    next:"Pre odluke o predaji ponude pročitajte originalnu dokumentaciju i zasebno proverite pravo učešća, obavezne dokaze i rokove.",
    full:"Prema vašim odgovorima svih pet oblasti je pokriveno. Konkretan javni poziv ipak morate proveriti zasebno."
  }
};
export function createTenderReport(answers, locale) {
  if (!Object.hasOwn(tenderCriteria,locale)) throw new TypeError("Unsupported locale");
  const result=assess(answers), copy=tenderCopy[locale], criteria=tenderCriteria[locale];
  const format=new Intl.NumberFormat(locale==="de"?"de-DE":"sr-RS");
  const scoreLabel=format.format(result.score)+" / 100";
  const checks=criteria.map((criterion,i)=>({...criterion,answer:answers[i],answerLabel:copy.answers[answers[i]]}));
  const priorities=result.gaps.map(i=>checks[i]);
  const unknownCount=answers.filter(a=>a==="unknown").length;
  const confirmedCount=answers.filter(a=>a==="yes").length;
  const coverage=locale==="de"?`Laut Ihren Angaben vorhanden: ${confirmedCount}/5 · Nicht geprüft: ${unknownCount}/5`:`Prema vašim odgovorima spremno: ${confirmedCount}/5 · Nije provereno: ${unknownCount}/5`;
  const statusLabel=copy.statuses[result.status];
  const text=[copy.title,scoreLabel,statusLabel,coverage,"",copy.limits,"",copy.nextTitle,...(priorities.length?priorities.map((p,i)=>`${i+1}. ${p.title} — ${p.answerLabel}\n   ${p.nextAction}`):[copy.full]),copy.next,"",copy.checksTitle,...checks.map(p=>`${p.title} — ${p.answerLabel}`)].join("\n");
  return {...result,scoreLabel,statusLabel,coverage,priorities,checks,unknownCount,confirmedCount,fullMessage:copy.full,nextStep:copy.next,text};
}
