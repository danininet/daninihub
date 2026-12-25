// Initial digital diagnostic based on the user's own observations and optional
// supplied public HTML. No network, AI, ranking prediction or external storage.
const l=(de,sr)=>({de,sr});
const field=(id,impact,question,recommendation)=>({id,impact,question,recommendation});
export const observations=Object.freeze([
  field('availability',1,l('Öffnet sich Ihre öffentliche Website zuverlässig über HTTPS?','Da li se javni sajt pouzdano otvara preko HTTPS-a?'),l('Startseite und wichtigste Angebotsseite auf einem zweiten Gerät öffnen; bei Fehlern Hosting, Zertifikat und Weiterleitungen prüfen.','Otvorite početnu i glavnu prodajnu stranicu na drugom uređaju; kod greške proverite hosting, sertifikat i preusmerenja.')),
  field('mobile',2,l('Sind Text, Navigation und Schaltflächen auf einem Smartphone gut bedienbar?','Da li su tekst, navigacija i dugmad upotrebljivi na telefonu?'),l('Auf einem kleinen Smartphone prüfen, ob alle Texte lesbar sind, Menüs erreichbar sind und keine horizontale Scrollbewegung nötig ist.','Na manjem telefonu proverite čitljivost, dostupnost menija i da li je potrebno horizontalno pomeranje.')),
  field('performance',2,l('Haben Sie die Ladezeit mit PageSpeed Insights geprüft und sind keine kritischen Leistungsprobleme bekannt?','Da li ste proverili brzinu pomoću PageSpeed Insights i nema poznatih kritičnih problema?'),l('PageSpeed Insights für die Hauptseite und Angebotsseite prüfen. Laborwerte und echte Nutzerdaten getrennt betrachten; große Bilder zuerst untersuchen.','Proverite početnu i prodajnu stranicu u PageSpeed Insights. Razdvojte laboratorijske i terenske podatke; prvo proverite velike slike.')),
  field('local-data',2,l('Sind Firmenname, Ort, Kontaktdaten und Öffnungszeiten (falls relevant) auf allen öffentlichen Profilen konsistent?','Da li su naziv firme, mesto, kontakt i radno vreme (ako je primenljivo) dosledni na javnim profilima?'),l('Website und bestehende Geschäftsprofile abgleichen. Nur zutreffende Kontaktdaten und Öffnungszeiten veröffentlichen.','Uporedite sajt i postojeće poslovne profile. Objavite samo tačne kontakte i radno vreme.')),
  field('visibility',2,l('Haben Sie die Indexierung Ihrer Angebotsseiten in der Search Console geprüft?','Da li ste proverili indeksiranje prodajnih stranica u Search Console?'),l('Search Console URL-Prüfung für die wichtigsten Angebotsseiten nutzen; Suchanfragen, Impressionen und Klicks auswerten.','U Search Console proverite ključne prodajne stranice; analizirajte upite, prikaze i klikove.')),
  field('contacts',1,l('Haben Sie Hauptkontakt und vorhandene Formulare selbst erfolgreich getestet?','Da li ste lično uspešno testirali glavni kontakt i postojeće obrasce?'),l('Kontakt auf Mobilgerät und Desktop prüfen; eine erlaubte Testanfrage bis zum tatsächlichen Eingang nachvollziehen.','Proverite kontakt na telefonu i računaru; pratite dozvoljeni testni upit sve do stvarnog prijema.')),
  field('conversion',1,l('Ist für einen neuen Besucher klar, was er erhält, was es kostet und wie er den nächsten Schritt startet?','Da li novi posetilac jasno vidi šta dobija, cenu gde je primenljiva i naredni korak?'),l('Auf der zentralen Angebotsseite Ergebnis, Umfang, freigegebenen Preis und erreichbare nächste Aktion klar benennen. Ungeprüfte Aussagen entfernen.','Na glavnoj prodajnoj stranici jasno navedite rezultat, obim, odobrenu cenu i funkcionalan naredni korak. Uklonite neproverene tvrdnje.')),
  field('automation',3,l('Erfassen und qualifizieren Sie wiederkehrende Kundenanfragen mit einem nachvollziehbaren Ablauf?','Da li ponovljive upite evidentirate i kvalifikujete po proverljivom postupku?'),l('Einen wiederkehrenden Anfrageprozess erfassen, Pflichtangaben festlegen und einen Antwortentwurf mit menschlicher Freigabe erproben.','Popišite jedan ponovljiv proces, odredite obavezne podatke i isprobajte nacrt odgovora uz ljudsko odobrenje.'))
]);
const sourceChecks=Object.freeze([
  field('title',2,l('HTML-Seitentitel','HTML naslov stranice'),l('Einen eindeutigen, aussagekräftigen Seitentitel mit konkretem Angebot setzen; mehrere oder leere title-Elemente prüfen.','Postavite jasan naslov sa konkretnom ponudom; proverite višestruke ili prazne title elemente.')),
  field('description',2,l('Meta-Beschreibung','Meta opis'),l('Eine passende, nicht leere Meta-Beschreibung verfassen. Sie garantiert keine Darstellung in der Suche.','Napišite odgovarajući, neprazan meta opis. Ne garantuje prikaz u pretrazi.')),
  field('h1',2,l('H1-Hauptüberschrift','Glavni H1 naslov'),l('Eine klare Hauptüberschrift und die semantische Überschriftenstruktur prüfen. Mehrere H1 allein sind kein Rankingnachweis.','Proverite jasan glavni naslov i semantičku strukturu. Više H1 naslova samo po sebi nije dokaz problema rangiranja.')),
  field('viewport',2,l('Mobiler Viewport','Mobilni viewport'),l('Viewport-Konfiguration prüfen und zusätzlich auf echtem Smartphone testen.','Proverite viewport konfiguraciju i dodatno testirajte na stvarnom telefonu.')),
  field('indexing',1,l('Robots-Meta-Hinweis','Robots meta oznaka'),l('Bei noindex prüfen, ob die Sperre beabsichtigt ist; sonst robots.txt, HTTP-Header, Canonical und Search Console separat prüfen.','Ako postoji noindex, proverite da li je nameran; zatim zasebno proverite robots.txt, HTTP zaglavlja, canonical i Search Console.'))
]);
const validAnswer=['yes','partial','no','unknown'];
const sourceKeys=['titles','descriptions','h1s','viewports'];
export const statusLabels = Object.freeze({
  yes:l('Merkmal vorhanden','Stavka postoji'),
  partial:l('Teilweise','Delimično'),
  no:l('Verbessern','Unaprediti'),
  review:l('Weiter prüfen','Dodatno proveriti'),
  unknown:l('Unbekannt','Nepoznato')
});
export const evidenceLabels = Object.freeze({
  'self-report':l('Selbstauskunft','Sopstveni odgovor'),
  'supplied-source':l('Eingefügter HTML-Quelltext','Dostavljeni HTML izvor'),
  'not-checked':l('Keine Angabe','Bez podataka')
});
export function assessBusinessCheck(answers, facts=null){
  if(!Array.isArray(answers)||answers.length!==observations.length||!Array.from(answers).every(a=>validAnswer.includes(a)))throw new TypeError('Eight valid answers required');
  if(facts!==null&&(!facts||typeof facts!=='object'||!sourceKeys.every(k=>Number.isSafeInteger(facts[k])&&facts[k]>=0&&facts[k]<=200000)||typeof facts.noindex!=='boolean'))throw new TypeError('Valid supplied source observations required');
  const manual=observations.map((q,i)=>({...q,status:answers[i],evidence:answers[i]==='unknown'?'not-checked':'self-report'}));
  const source=sourceChecks.map((q,i)=>({...q,
    status:!facts?'unknown':i===4?'review':facts[sourceKeys[i]]===1?'yes':i===2?'review':'no',
    evidence:facts?'supplied-source':'not-checked',
    detail:!facts?null:i===4?facts.noindex?'noindex':'no-noindex':facts[sourceKeys[i]]
  }));
  const checks=[...manual,...source];
  const unverified=checks.filter(q=>q.status==='unknown');
  const priority=checks.filter(q=>['no','partial','review'].includes(q.status)).sort((a,b)=>a.impact-b.impact||(['no','partial','review'].indexOf(a.status)-['no','partial','review'].indexOf(b.status)));
  return {checks,unverified,priority,coverage:{known:checks.length-unverified.length,total:checks.length},confirmed:checks.filter(q=>q.status==='yes').length,independentVerification:false};
}
export function checkDetail(check,locale){
  if(check.detail==='noindex')return locale==='de'?'noindex/none im gelieferten Meta-Tag gefunden':'noindex/none pronađen u dostavljenoj meta oznaci';
  if(check.detail==='no-noindex')return locale==='de'?'Kein noindex/none im gelieferten Meta-Tag erkannt; Indexierung bleibt ungeprüft':'Nema uočene noindex/none meta oznake; indeksiranje nije provereno';
  return typeof check.detail==='number'?(locale==='de'?'Erkannte passende Elemente: ':'Uočeni odgovarajući elementi: ')+check.detail:'';
}
export const reportLimit=l('Keine Live-Prüfung. HTTP-Status, echte Ladezeiten, Suchrankings, Formularzustellung und Indexierung werden nicht unabhängig geprüft. Kein Ranking- oder Verkaufserfolgsversprechen.','Nije izvršena provera uživo. HTTP status, stvarna brzina, pozicija u pretrazi, prijem obrazaca i indeksiranje nisu nezavisno provereni. Nema garancije rangiranja ili prodaje.');
export function businessCheckReport(result,locale){
  if(!['de','sr'].includes(locale))throw new TypeError('Unsupported locale');
  const de=locale==='de';
  const lines=[
    'DANINI Business Check',
    (de?'Selbstauskunft & optionaler Quelltext · Regelbasierte Orientierung':'Samoprocena i opcioni HTML izvor · Orijentacija po pravilima'),
    reportLimit[locale],
    (de?'Angaben vorhanden: ':'Dostupni podaci: ')+result.coverage.known+'/'+result.coverage.total,
    (de?'Unbekannt: ':'Nepoznato: ')+result.unverified.length+'/'+result.coverage.total,
    (de?'Positive Angaben/Merkmale: ':'Pozitivni odgovori/stavke: ')+result.confirmed,
    '',de?'PRIORITÄTEN':'PRIORITETI',
    ...result.priority.map(q=>q.question[locale]+' — '+statusLabels[q.status][locale]+' — '+q.recommendation[locale]),
    '',de?'NOCH ZU PRÜFEN':'JOŠ PROVERITI',
    ...result.unverified.map(q=>q.question[locale]+' — '+q.recommendation[locale]),
    '',de?'ERGEBNIS UND QUELLE':'REZULTAT I IZVOR',
    ...result.checks.map(q=>[q.question[locale],statusLabels[q.status][locale],evidenceLabels[q.evidence][locale],checkDetail(q,locale)].filter(Boolean).join(' | '))
  ];
  return lines.join('\n');
}
