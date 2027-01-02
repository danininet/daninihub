const root=document.getElementById('builder');
if(root){
 const de=root.dataset.locale==='de';
 const $=id=>document.getElementById(id);
 const i18n=de?{
  unavailable:'Der kostenlose Business Builder ist jetzt nutzbar: sechs Schritte, persönliches Startpaket, Text-/JSON-Export und Drucken/PDF. Ohne Anmeldung; Ihre Angaben verlassen diesen Browser-Tab nicht.',ready:'Geschützter Pilot. Anmeldung per E-Mail-Code.',
  generic:'Die Aktion konnte nicht abgeschlossen werden. Bitte später erneut versuchen.',sent:'Bitte prüfen Sie Ihre E-Mails und geben Sie den einmaligen Code ein.',saved:'Arbeitsschritt gespeichert.',created:'Projekt erstellt.',deleted:'Projekt gelöscht.',
  noProjects:'Noch keine Projekte. Erstellen Sie Ihr erstes Projekt.',open:'Öffnen',confirmDelete:'Dieses Projekt samt Inhalten endgültig löschen?', noFields:'Bitte mindestens ein Feld ausfüllen.',
  labels:[['Nische','Zielgruppe','Kundenproblem','Ihre bisherigen Annahmen'],['Markt','Tatsächlich geprüfte Quelle + Datum','Alternative / Wettbewerb','Offene Belege / Unsicherheiten'],['Angebot','Konkretes Ergebnis','Leistungsumfang und Grenzen','Preishypothese (nicht veröffentlicht)'],['Online-Auftritt','Ziel der Website','Kernbotschaft und Seiten','Geplante Inhalte / Veröffentlichungsfreigabe'],['Abläufe','Wichtige Kundenanfragen','Ablauf / Verantwortliche','Datenschutz und Freigaben'],['Validierung','Kleiner Markttest','Messgröße und Termin','PASS / REVIEW / STOP Entscheidung']]
 }:{
  unavailable:'Besplatni Business Builder je aktivan: šest koraka, lični poslovni paket, TXT/JSON izvoz i štampa/PDF. Bez registracije; tvoji unosi ostaju u ovoj kartici browsera.',ready:'Zaštićeni pilot. Prijava jednokratnim e-mail kodom.',
  generic:'Radnja nije završena. Pokušaj ponovo kasnije.',sent:'Proveri e-mail i unesi jednokratni kod.',saved:'Korak je sačuvan.',created:'Projekat je kreiran.',deleted:'Projekat je obrisan.',
  noProjects:'Još nema projekata. Kreiraj svoj prvi projekat.',open:'Otvori',confirmDelete:'Trajno obrisati projekat i sav njegov sadržaj?',noFields:'Popuni bar jedno polje.',
  labels:[['Niša','Ciljna grupa','Problem kupca','Moje pretpostavke'],['Tržište','Stvarno provereni izvor i datum','Alternativa / konkurencija','Nedostajući dokazi'],['Ponuda','Konkretan rezultat','Obim i ograničenja','Cenovna hipoteza (nije objavljena)'],['Online prisustvo','Cilj sajta','Glavna poruka i stranice','Sadržaj i odobrenje za objavu'],['Operacije','Važni upiti kupaca','Proces i odgovornosti','Privatnost i odobravanja'],['Validacija','Mali tržišni test','Merilo i rok','Odluka PASS / REVIEW / STOP']]
 };

 // One Cloudflare Turnstile loader is shared by the optional AI and OTP login.
 // Previously both features could insert the same external script concurrently.
 let turnstileScriptPromise=null;
 async function ensureTurnstile(){
  if(window.turnstile?.render)return window.turnstile;
  if(!turnstileScriptPromise){
   turnstileScriptPromise=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async=true;script.dataset.daniniTurnstile='1';
    const timeout=setTimeout(()=>fail('turnstile_timeout'),12000);
    const fail=reason=>{clearTimeout(timeout);script.remove();turnstileScriptPromise=null;reject(Error(reason));};
    script.onload=()=>{
     clearTimeout(timeout);
     if(!window.turnstile?.render){fail('turnstile_not_ready');return}
     resolve(window.turnstile);
    };
    script.onerror=()=>fail('turnstile_script_blocked');
    document.head.append(script);
   });
  }
  return turnstileScriptPromise;
 }
 // Beginner guidance, authored examples and honest off-site AI prompt builder.
 // This is NOT model inference. No user content is transferred without their action.
 const beginner=de?[
  {intro:'Wer soll das Problem lösen lassen? Beschreiben Sie zuerst EINE konkrete Kundengruppe und eine alltägliche Schwierigkeit.',fields:[
   ['Zum Beispiel: kleine Handwerksbetriebe in Duisburg mit deutsch-serbischen Kundenanfragen.','Nennen Sie eine Branche, einen Ort oder Markt und eine konkrete Kundengruppe.'],
   ['Zum Beispiel: Kundenanfragen gehen zwischen E-Mail und Telefon verloren.','Schreiben Sie eine beobachtbare Schwierigkeit, nicht nur „sie brauchen KI“.'],
   ['Zum Beispiel: Ich vermute, dass Betriebe dafür bezahlen würden. Das ist noch unbewiesen.','Was glauben Sie bislang und wie könnten Sie es überprüfen?']]},
  {intro:'Recherchieren Sie Quellen selbst und notieren Sie Datum und URL. Ein KI-Ergebnis beweist keine Nachfrage.',fields:[
   ['Zum Beispiel: URL eines öffentlich zugänglichen Branchenforums; geprüft am TT.MM.JJJJ; konkrete Frage.','NUR tatsächlich gelesene Quellen nennen; sonst ausdrücklich „noch nicht geprüft“.'],
   ['Zum Beispiel: manuelle Bürohilfe, bestehende CRM-Software oder andere lokale Anbieter.','Beschreiben Sie, wie Kunden das Problem heute lösen.'],
   ['Zum Beispiel: Noch keine Gespräche mit potenziellen Kunden; Zahlungsbereitschaft unbekannt.','Welche Aussage oder Quelle fehlt noch?']]},
  {intro:'Beschreiben Sie, was der Kunde konkret erhält – und was nicht. Preise hier sind nur eine Hypothese.',fields:[
   ['Zum Beispiel: eine sortierte Liste von fünf Anfragen und zwei prüfbare Antwortentwürfe.','Nennen Sie ein konkretes Dokument oder Ergebnis statt „KI-Lösung“.'],
   ['Zum Beispiel: maximal fünf Anfragen, ein Korrekturlauf, kein automatischer Versand.','Legen Sie Grenzen, Zeit und Ausschlüsse fest.'],
   ['Zum Beispiel: Testpreis 40 EUR, noch mit keinem Kunden validiert.','Kennzeichnen Sie ausdrücklich unveröffentlichte Preisannahmen.']]},
  {intro:'Eine Startseite braucht eine Zielgruppe, einen Nutzen und eine klare nächste Handlung – nicht sofort einen neuen Shop.',fields:[
   ['Zum Beispiel: Interessenten sollen eine unverbindliche Anfrage mit drei Angaben senden.','Was soll eine Besucherin oder ein Besucher tun?'],
   ['Zum Beispiel: Startseite, Leistung, Beispiel, Kontakt und Datenschutz.','Welche wenigen Seiten braucht die erste Version?'],
   ['Zum Beispiel: ein anonymisierter Musterfall, vor Veröffentlichung menschlich geprüft.','Welche Inhalte sind vorbereitet, und wer darf sie freigeben?']]},
  {intro:'Skizzieren Sie den Weg vom Eingang einer Anfrage zur tatsächlichen Lieferung und der menschlichen Kontrolle.',fields:[
   ['Zum Beispiel: Name/Kontakt, Problembeschreibung und gewünschter Termin.','Welche Angaben sind erforderlich, welche ausdrücklich nicht?'],
   ['Zum Beispiel: Anfrage → fehlende Angaben → Entwurf → eigene Freigabe → Versand.','Wer übernimmt welche Aufgabe und kontrolliert das Ergebnis?'],
   ['Zum Beispiel: keine vertraulichen Daten an offene KI; Kundenversand erst nach Freigabe.','Beschreiben Sie Datenminimierung und eine Kontrollstelle.']]},
  {intro:'Testen Sie nur eine kleine Annahme. Ein Plan ist keine bestätigte Nachfrage oder ein echter Umsatz.',fields:[
   ['Zum Beispiel: drei unverbindliche Gespräche mit passenden Betrieben, ohne Massenwerbung.','Welcher zulässige kleine Test liefert neue Informationen?'],
   ['Zum Beispiel: bis 15.12. drei dokumentierte Rückmeldungen, davon eine konkrete Angebotsanfrage.','Tragen Sie eine Frist und eine messbare Beobachtung ein.'],
   ['Zum Beispiel: REVIEW, wenn noch Belege fehlen; STOP nach zwei Tests ohne Interesse.','Wann machen Sie weiter, prüfen erneut oder stoppen?']]}
 ]:[
  {intro:'Kome konkretno želiš da pomogneš i koji jedan problem rešavaš? Počni od čoveka i problema, a ne od AI tehnologije.',fields:[
   ['Primer: male firme u Nemačkoj koje dobijaju upite na srpskom i nemačkom.','Napiši jednu grupu kupaca, tržište i po mogućnosti mesto.'],
   ['Primer: upiti se izgube između e-maila i telefona, pa odgovor kasni.','Napiši konkretan problem koji kupac prepoznaje.'],
   ['Primer: pretpostavljam da bi firme platile pomoć. Još nemam dokaz.','Navedi šta samo pretpostavljaš i kako to možeš proveriti.']]},
  {intro:'Zapiši stvarne izvore i datume. AI odgovor sam po sebi nije dokaz potražnje.',fields:[
   ['Primer: link do stvarno pročitanog javnog upita, datum provere i opis problema.','Ako nisi istraživao, napiši „još nisam proverio“, ne izmišljaj izvore.'],
   ['Primer: firma sada odgovara ručno ili koristi postojeći CRM.','Ko rešava isti problem i kako kupci danas rade?'],
   ['Primer: nisam razgovarao sa kupcima; ne znam da li bi platili.','Koji dokaz još nedostaje?']]},
  {intro:'Definiši mali proizvod ili uslugu koju možeš stvarno da isporučiš, sa jasnim granicama.',fields:[
   ['Primer: spisak pet pristiglih upita sa dva nacrta odgovora na nemačkom.','Napiši šta tačno kupac dobija: fajl, izveštaj ili konkretnu radnju.'],
   ['Primer: do pet upita, jedna ispravka; nema slanja bez odobrenja.','Napiši šta je uključeno i šta NIJE uključeno.'],
   ['Primer: razmišljam o testnoj ceni 40 €, ali je niko nije potvrdio.','Upiši okvirnu hipotezu o ceni, ne javni cenovnik.']]},
  {intro:'Ne treba ti odmah savršen sajt. Odredi kome se obraćaš i koju radnju želiš od posetioca.',fields:[
   ['Primer: posetilac šalje besplatan upit sa tri kratka podatka.','Šta tačno korisnik treba da uradi na sajtu?'],
   ['Primer: početna, opis usluge, primer rezultata, kontakt i privatnost.','Napiši osnovne stranice i jednu rečenicu ponude.'],
   ['Primer: anonimni demo slučaj, kontrola pre objave, bez lažnih recenzija.','Koji sadržaj pripremaš i šta moraš proveriti pre objave?']]},
  {intro:'Objasni redosled rada: od upita preko provere do isporuke i odobrenja.',fields:[
   ['Primer: kontakt, vrsta problema i željeni datum, bez ličnih dokumenata.','Koje minimalne informacije treba da pošalje kupac?'],
   ['Primer: upit → pitanja → nacrt → moja provera → slanje kupcu.','Ko radi svaki korak i kako se otkriva greška?'],
   ['Primer: ne ubacujem tuđe podatke u javni AI; ručno odobravam slanje.','Kako štitiš podatke i ko odobrava konačan rezultat?']]},
  {intro:'Izaberi mali test, rok i jasnu odluku. Plan i pretpostavke nisu stvarni kupci.',fields:[
   ['Primer: tri dobrovoljna razgovora sa odgovarajućim firmama.','Kako bezbedno i zakonito možeš proveriti interesovanje?'],
   ['Primer: do 15.12. tri povratne informacije i bar jedan ozbiljan upit.','Koji merljiv signal očekuješ i do kada?'],
   ['Primer: REVIEW ako nedostaju dokazi; STOP posle dva bezuspešna testa.','Šta znači nastavi (PASS), proveri (REVIEW), ili stani (STOP)?']]}
 ];
 const helperCopy=de?{
  tip:'Was soll ich eingeben?',example:'Beispiel (nur zum Verständnis, nicht automatisch übernommen)', 
  ai:'KI-Fragen für diesen Schritt vorbereiten',aiNote:'Dieses kostenlose Formular ruft kein KI-Modell auf. Sie können den vorbereiteten Text in einen KI-Assistenten Ihrer Wahl kopieren. Prüfen Sie alle Antworten selbst; keine personenbezogenen oder vertraulichen Daten senden.',
  copy:'KI-Prompt kopieren',copied:'Kopiert – bitte im eigenen KI-Assistenten einfügen.',promptTitle:'Prüffragen zu meinem Geschäftsvorhaben',promptEnd:'Stelle höchstens drei priorisierte Rückfragen. Trenne nachweislich belegte Fakten, meine Annahmen und unbekannte Punkte. Erfinde keine Belege, Kunden, Preise oder Garantien. Nenne einen kostenlosen überprüfbaren nächsten Schritt. Keine Rechts- oder Steuerberatung.',
  localCheck:'Entwurf prüfen (ohne KI)',localResult:'Automatische Vollständigkeitsprüfung – keine KI- oder Marktanalyse',
  missing:'Noch nicht ausgefüllt',checkOk:'Es sind Angaben vorhanden. Das beweist weder Nachfrage noch Eignung.',checkSource:'Ohne echte, datierte Quelle ist die Nachfrage nicht überprüft.',checkFinish:'Vor weiteren Ausgaben die offenen Punkte mit echten Quellen prüfen.'
 }:{
  tip:'Šta treba da upišem?',example:'Primer (samo objašnjenje, ne popunjava se automatski)',
  ai:'Pripremi AI pitanja za ovaj korak',aiNote:'Ovaj besplatni formular ne poziva AI model. Pripremljeni tekst možeš kopirati u AI asistenta po svom izboru. Proveri njegove odgovore; ne šalji lične ili poverljive podatke.',
  copy:'Kopiraj AI zadatak',copied:'Kopirano — nalepi u AI asistenta.',promptTitle:'Provera moje poslovne ideje',promptEnd:'Postavi najviše tri najvažnija potpitanja. Odvoji proverene činjenice, moje pretpostavke i nepoznate informacije. Ne izmišljaj izvore, kupce, cene ni garancije. Predloži jedan besplatan način provere. Ne pružaj pravni ili poreski savet.',
  localCheck:'Proveri nacrt (bez AI)',localResult:'Automatska provera popunjenosti — nije AI ni provera tržišta',
  missing:'Još nije popunjeno',checkOk:'Podaci su uneti, ali to još ne dokazuje potražnju.',checkSource:'Bez stvarnog izvora i datuma potražnja nije proverena.',checkFinish:'Pre trošenja novca proveri pretpostavke na stvarnim izvorima.'
 };
 const ids=['niche','market','offer','online_presence','operations','validation'];
 let challenge=null,turnstileId=null,siteKey=null,selected=null,stage='niche';

 // Free no-login preview. No localStorage, cookies, external services, or API calls for user fields.
 const demoData={name:'',steps:{}};
 const aiReviews={}; // In-memory only; never persisted or sent to a third party automatically.
 let aiAvailable=false,aiSiteKey=null,aiTurnstileId=null,aiBusy=false;
 const aiText=de?{
  inProgress:'Die KI prüft nur Ihre Angaben, keine externen Quellen …',
  completed:'KI-Rückfragen erzeugt. Die Daten und Annahmen sind weiterhin ungeprüft.',
  disabled:'KI-Analyse ist nicht freigeschaltet. Nutzen Sie die lokalen Hilfen oder kopieren Sie den vorbereiteten Prompt.',
  token:'Bitte lösen Sie zuerst die Sicherheitsprüfung.',
  input:'Geben Sie zuerst einen Projektnamen und mindestens eine konkrete Aussage ein.',
  error:'Die KI-Analyse konnte nicht abgeschlossen werden. Es wurde kein Ergebnis behauptet; versuchen Sie es später erneut.',
  limit:'Das Tageslimit für KI-Analysen ist erreicht. Der kostenlose lokale Builder bleibt nutzbar.',
  questions:'KI-Rückfragen (nicht unabhängig geprüft)',
  assumptions:'Unbestätigte Hypothesen aus der KI-Prüfung',
  next:'Nächster vorgeschlagener Prüfschritt',
  disclaimer:'Die ausdrücklich angeforderte KI-Prüfung stellt Fragen und Hypothesen bereit. Sie bestätigt keine Marktinformationen oder Erfolgsaussichten.'
 }:{
  inProgress:'AI proverava samo tvoje odgovore, ne spoljne izvore …',
  completed:'AI pitanja su pripremljena. Tvoje tvrdnje i pretpostavke ostaju neproverene.',
  disabled:'AI analiza nije odobrena. Koristi lokalna uputstva ili kopiraj pripremljeni zadatak.',
  token:'Prvo završi bezbednosnu proveru.',
  input:'Prvo unesi naziv i bar jednu konkretnu tvrdnju.',
  error:'AI analiza nije završena. Ne prikazujemo izmišljene rezultate; pokušaj kasnije.',
  limit:'Dostignuta je dnevna kvota za AI. Besplatni formular i dalje radi.',
  questions:'AI pitanja (nisu nezavisno proverena)',
  assumptions:'Nepotvrđene pretpostavke iz AI pregleda',
  next:'Predloženi sledeći korak',
  disclaimer:'AI je pozvan samo na tvoj izričit zahtev. Pitanja i pretpostavke nisu potvrda tržišta, kupaca ili uspeha.'
 };
 let demoStage=0;
 const demoCopy=de?{
  count:n=>'Schritt '+(n+1)+' von 6',back:'← Zurück',next:'Weiter →',finish:'Dossier erstellen →',
  export:'Ergebnis als JSON speichern',edit:'← Angaben bearbeiten',reset:'Neu beginnen',
  resetConfirm:'Alle Angaben in diesem Tab endgültig verwerfen?',
  nameError:'Bitte geben Sie zuerst einen Projektnamen ein.'
 }:{
  count:n=>'Korak '+(n+1)+' od 6',back:'← Nazad',next:'Nastavi →',finish:'Pripremi dosije →',
  export:'Sačuvaj rezultat kao JSON',edit:'← Izmeni odgovore',reset:'Počni od početka',
  resetConfirm:'Trajno obrisati sve unete odgovore iz ove kartice?',
  nameError:'Prvo unesi naziv projekta.'
 };

 const packageCopy=de?{
  title:'Mein Online-Business – operatives Startpaket',
  disclaimer:'Arbeitsentwurf aus Ihren Eingaben. DANINI hat keine Angaben unabhängig verifiziert, keine KI-Analyse ausgeführt und keinen Markterfolg geprüft.',
  sources:'Vom Nutzer genannte Quellen (noch unabhängig zu prüfen)',
  assumptions:'Annahmen und offene Hypothesen',
  next:'Nächste konkrete Prüfschritte',
  missingSources:'Noch keine datierte Quelle angegeben. Öffentliche Quellen und deren Datum dokumentieren.',
  missingAssumptions:'Zielgruppe, Nachfrage, Nutzen und Preis sind bis zur Prüfung als Hypothesen zu behandeln.',
  missingNext:'Einen kleinen Nachfragetest festlegen, Ergebnis dokumentieren und danach entscheiden.',
  empty:'Noch nicht ausgefüllt',
  exportText:'Als lesbaren Text speichern',
  print:'Startpaket drucken / als PDF speichern'
 }:{
  title:'Moj online biznis — početni operativni paket',
  disclaimer:'Radni nacrt iz tvojih unosa. DANINI nije nezavisno proverio podatke, izvršio AI analizu niti potvrdio tržišnu potražnju.',
  sources:'Izvori koje korisnik navodi (tek treba nezavisno proveriti)',
  assumptions:'Pretpostavke i otvorene hipoteze',
  next:'Naredni konkretni koraci za proveru',
  missingSources:'Još nema navedenog izvora i datuma. Zabeleži javne izvore i datum provere.',
  missingAssumptions:'Ciljnu grupu, potražnju, korist i cenu tretiraj kao hipoteze dok se ne provere.',
  missingNext:'Odredi mali test potražnje, dokumentuj rezultat i tek onda donesi odluku.',
  empty:'Nije popunjeno',
  exportText:'Sačuvaj kao čitljiv tekst',
  print:'Odštampaj paket / sačuvaj kao PDF'
 };
 function packageEvidence(data=demoData){
  const niche=data.steps.niche||{},market=data.steps.market||{},offer=data.steps.offer||{},validation=data.steps.validation||{};
  return [
   [packageCopy.sources,market.a?.trim()?[market.a.trim()]:[packageCopy.missingSources]],
   [packageCopy.assumptions,[niche.c,offer.c].filter(v=>typeof v==='string'&&v.trim()).map(v=>v.trim()).length?[niche.c,offer.c].filter(v=>typeof v==='string'&&v.trim()).map(v=>v.trim()):[packageCopy.missingAssumptions]],
   [packageCopy.next,[market.c,validation.a,validation.b].filter(v=>typeof v==='string'&&v.trim()).map(v=>v.trim()).length?[market.c,validation.a,validation.b].filter(v=>typeof v==='string'&&v.trim()).map(v=>v.trim()):[packageCopy.missingNext]]
  ];
 }
 function aiDisclaimer(){return Object.keys(aiReviews).length?aiText.disclaimer:packageCopy.disclaimer}
 function aiTextLines(id){
  const x=aiReviews[id];if(!x)return [];
  return ['',aiText.questions,...x.questions.map(y=>'- '+y),aiText.assumptions,...x.assumptions.map(y=>'- '+y),aiText.next,x.nextStep,''];
 }
 function packageText(){
  const lines=[packageCopy.title,demoData.name,...(Object.keys(aiReviews).length?[de?'KI-GESTÜTZT':'AI KORIŠĆEN']:[]),'',aiDisclaimer(),''];
  ids.forEach((id,i)=>{
   lines.push((i+1)+'. '+i18n.labels[i][0]);
   ['a','b','c'].forEach((key,j)=>lines.push(i18n.labels[i][j+1]+': '+(demoData.steps[id]?.[key]?.trim()||packageCopy.empty)));
   lines.push(...aiTextLines(id),'');
  });
  for(const [heading,items] of packageEvidence()){lines.push(heading);for(const item of items)lines.push('- '+item);lines.push('');}
  return lines.join('\n');
 }
 function saveLocalText(filename,content){
  const url=URL.createObjectURL(new Blob([content],{type:'text/plain;charset=utf-8'}));
  const link=append('a');link.href=url;link.download=filename;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
 }

 function captureDemo(){
  const name=$('demo-title').value.trim();
  if(demoData.name!==name)for(const key of Object.keys(aiReviews))delete aiReviews[key];
  demoData.name=name;
  const values={};
  for(const field of $('demo-fields').querySelectorAll('textarea[name="a"],textarea[name="b"],textarea[name="c"]'))if(field.value.trim())values[field.name]=field.value.trim();
  const id=ids[demoStage];
  if(JSON.stringify(demoData.steps[id]||{})!==JSON.stringify(values))delete aiReviews[id];
  demoData.steps[id]=values;
 }
 function focusDemoStep(){
  const heading=$('demo-step-title');
  heading.tabIndex=-1;heading.focus({preventScroll:true});
  const scroller=document.scrollingElement||document.documentElement;
  const previous=scroller.style.overflowAnchor;
  scroller.style.overflowAnchor='none';
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
   const header=document.querySelector('header');
   const offset=Math.max(24,Math.min(160,(header?.getBoundingClientRect().bottom||0)+16));
   window.scrollTo({top:window.scrollY+heading.getBoundingClientRect().top-offset,behavior:'instant'});
   scroller.style.overflowAnchor=previous;
  }));
 }
 function renderDemo(){
  $('demo-ai-feedback').textContent=aiReviews[ids[demoStage]]?aiText.completed:'';
  $('demo-title').value=demoData.name;
  const labels=i18n.labels[demoStage];
  $('demo-count').textContent=demoCopy.count(demoStage);
  $('demo-step-title').textContent=labels[0];
  $('demo-meter-fill').style.width=((demoStage+1)/6*100)+'%';
  $('demo-back').textContent=demoCopy.back;
  $('demo-back').disabled=demoStage===0;
  $('demo-next').textContent=demoStage===5?demoCopy.finish:demoCopy.next;
  $('demo-export').textContent=demoCopy.export;
  $('demo-text').textContent=packageCopy.exportText;
  $('demo-print').textContent=packageCopy.print;
  $('demo-edit').textContent=demoCopy.edit;
  $('demo-reset').textContent=demoCopy.reset;
  const fields=$('demo-fields');fields.replaceChildren();
  const info=append('p',de?'Notieren Sie Ihre eigenen Fakten und Annahmen. Ungeprüfte Angaben bitte klar markieren.':'Odvoji svoje činjenice i pretpostavke; označi sve što još nije provereno.','bb-demo-stage');
  fields.append(info);
  const help=append('p',beginner[demoStage].intro,'bb-beginner-intro');
  fields.append(help);
  const old=demoData.steps[ids[demoStage]]||{};
  for(const [n,key] of ['a','b','c'].entries()){
   const wrap=append('div',null,'bb-field');
   const label=append('label',labels[n+1]);const textarea=append('textarea');
   textarea.id='demo-field-'+key;textarea.name=key;textarea.maxLength=1500;textarea.rows=3;textarea.value=old[key]||'';
   label.htmlFor=textarea.id;
   textarea.placeholder=beginner[demoStage].fields[n][0];
   const explanation=append('p',helperCopy.tip+' '+beginner[demoStage].fields[n][1],'bb-field-tip');
   const example=append('p',helperCopy.example+': '+beginner[demoStage].fields[n][0],'bb-field-example');
   wrap.append(label,explanation,textarea,example);fields.append(wrap);
  }
  const tools=append('div',null,'bb-helper-panel');
  const note=append('p',aiAvailable?aiText.disclaimer:helperCopy.aiNote,'bb-field-tip');
  const promptButton=append('button',helperCopy.ai,'bb-outline');promptButton.type='button';
  const checkButton=append('button',helperCopy.localCheck,'bb-outline');checkButton.type='button';
  const promptArea=append('textarea');promptArea.id='demo-ai-prompt';promptArea.readOnly=true;promptArea.hidden=true;promptArea.rows=9;promptArea.setAttribute('aria-label',helperCopy.promptTitle);
  const copyButton=append('button',helperCopy.copy,'bb-outline');copyButton.type='button';copyButton.hidden=true;
  const feedback=append('p',null,'bb-field-tip');feedback.id='demo-help-feedback';feedback.setAttribute('role','status');
  function buildPrompt(){
    captureDemo();
    const answers=demoData.steps[ids[demoStage]]||{};
    return [helperCopy.promptTitle, 'Projekt: '+demoData.name,
      'Phase: '+labels[0],
      ...['a','b','c'].map((key,n)=>labels[n+1]+': '+(answers[key]||helperCopy.missing)),
      helperCopy.promptEnd].join('\\n');
  }
  promptButton.addEventListener('click',()=>{promptArea.value=buildPrompt();promptArea.hidden=false;copyButton.hidden=false;feedback.textContent='';});
  copyButton.addEventListener('click',async()=>{promptArea.value=buildPrompt();promptArea.select();
   try{await navigator.clipboard.writeText(promptArea.value);feedback.textContent=helperCopy.copied}
   catch{feedback.textContent=de?'Text markieren und manuell kopieren.':'Označi tekst i kopiraj ručno.';}
  });
  checkButton.addEventListener('click',()=>{
    captureDemo();
    const values=demoData.steps[ids[demoStage]]||{};
    const gaps=['a','b','c'].filter(key=>!(values[key]||'').trim()).map(key=>labels[['a','b','c'].indexOf(key)+1]);
    feedback.textContent=helperCopy.localResult+': '+(gaps.length
       ?(de?'Bitte ergänzen: ':'Dopuni: ')+gaps.join(', ')
       :helperCopy.checkOk)+(demoStage===1?' '+helperCopy.checkSource:'')+' '+helperCopy.checkFinish;
  });
  tools.append(note,promptButton,checkButton,promptArea,copyButton,feedback);fields.append(tools);
  const priorReview=aiReviews[ids[demoStage]];
  if(priorReview)fields.append(renderAiReview(priorReview));
  if(aiTurnstileId!==null&&window.turnstile)window.turnstile.reset(aiTurnstileId);
 }
 function renderAiReview(x){
  const box=append('section',null,'bb-ai-result');
  const sections=[[aiText.questions,x.questions],[aiText.assumptions,x.assumptions],[aiText.next,[x.nextStep]]];
  for(const [heading,items] of sections){
   box.append(append('h5',heading));
   for(const value of items)box.append(append('p',value));
  }
  box.append(append('p',aiText.disclaimer));
  return box;
 }
 async function loadAiStatus(){
  try{
   const status=await api('ai/status');
   aiAvailable=status.enabled===true&&typeof status.siteKey==='string'&&status.siteKey.length>6;
   if(!aiAvailable)return;
   aiSiteKey=status.siteKey;
   const target=$('demo-ai-controls');
   if(!target)throw Error('ai_panel_missing');
   const widget=await ensureTurnstile();
   show('demo-ai-controls',true);
   aiTurnstileId=widget.render('#demo-ai-turnstile',{
    sitekey:aiSiteKey,action:'academy-ai',language:de?'de':'sr',theme:'auto'
   });
   // Preserve edits made while the availability request/Turnstile script loaded.
   if(!$('demo-form').hidden){captureDemo();renderDemo();}
  }catch{
   aiAvailable=false;show('demo-ai-controls',false);
  }
 }
 $('demo-ai-review').addEventListener('click',async()=>{
  if(aiBusy||!aiAvailable)return;
  captureDemo();
  const fields=demoData.steps[ids[demoStage]]||{};
  if(!demoData.name||!Object.values(fields).some(v=>v.length>8)){
   $('demo-ai-feedback').textContent=aiText.input;return;
  }
  const token=window.turnstile?.getResponse(aiTurnstileId)||'';
  if(!token){$('demo-ai-feedback').textContent=aiText.token;return}
  aiBusy=true;$('demo-ai-review').disabled=true;
  $('demo-ai-feedback').textContent=aiText.inProgress;
  const id=ids[demoStage];
  const requestName=demoData.name;
  try{
   const x=await api('ai/review','POST',{language:de?'de':'sr',step:id,projectName:demoData.name,fields,turnstileToken:token});
   if(x.aiUsed!==true||x.unverified!==true||!Array.isArray(x.questions)||typeof x.nextStep!=='string')throw Error('invalid_ai_output');
   if(!$('demo-form').hidden)captureDemo();
   if(demoData.name!==requestName||JSON.stringify(demoData.steps[id])!==JSON.stringify(fields))return;
   aiReviews[id]={questions:x.questions.slice(0,3),assumptions:(x.assumptions||[]).slice(0,3),nextStep:x.nextStep};
   if($('demo-form').hidden){showDemoResult();return;}
   if(ids[demoStage]!==id)return;
   $('demo-ai-feedback').textContent=aiText.completed;
   const prior=$('demo-fields').querySelector('.bb-ai-result');
   if(prior)prior.remove();
   $('demo-fields').append(renderAiReview(aiReviews[id]));
  }catch(error){
   if(ids[demoStage]!==id||$('demo-form').hidden)return;
   const message=String(error?.message||'');
   $('demo-ai-feedback').textContent=message==='academy_ai_daily_limit'?aiText.limit:message==='academy_ai_disabled'?aiText.disabled:aiText.error;
  }finally{
   aiBusy=false;$('demo-ai-review').disabled=false;
   if(aiTurnstileId!==null&&window.turnstile)window.turnstile.reset(aiTurnstileId);
  }
 });
 function renderDossier(result,data,reviews,evidence,disclaimer){
  result.replaceChildren();
  const masthead=append('div',null,'bb-dossier-heading');
  masthead.append(append('p','ONLINE BUSINESS BUILDER','bb-dossier-kicker'),
    append('h2',de?'Vorläufiges Projektdossier':'Preliminarni poslovni dosije','bb-dossier-title'),
    append('h3',data.name,'bb-dossier-project'),
    append('p',packageCopy.title,'bb-dossier-subtitle'));
  const meta=append('div',null,'bb-dossier-meta');
  if(Object.keys(reviews).length)meta.append(append('span',de?'KI-GESTÜTZT':'AI KORIŠĆEN','bb-export-badge'));
  meta.append(append('span',new Date().toLocaleDateString(de?'de-DE':'sr-Latn-RS'),'bb-export-date'));
  masthead.append(meta,append('p',disclaimer,'bb-evidence-note'));result.append(masthead);
  for(let i=0;i<6;i++){
    const step=append('section',null,'bb-demo-row');step.append(append('h3',String(i+1).padStart(2,'0')+'  '+i18n.labels[i][0]));
    const vals=data.steps[ids[i]]||{};
    for(let n=0;n<3;n++){
      const key=['a','b','c'][n];
      const value=(vals[key]||'').trim();
      const field=append('div',null,'bb-dossier-field');field.append(append('strong',i18n.labels[i][n+1]),append('p',value||packageCopy.empty));step.append(field);
    }
    if(reviews[ids[i]])step.append(renderAiReview(reviews[ids[i]]));
    result.append(step);
  }
  for(const [heading,items] of evidence){
   const section=append('section',null,'bb-evidence-section');
   section.append(append('h5',heading));
   for(const item of items)section.append(append('p',item));
   result.append(section);
  }
 }
 function showDemoResult(){
  renderDossier($('demo-summary'),demoData,aiReviews,packageEvidence(),aiDisclaimer());
  show('demo-form',false);show('demo-result',true);
 }
 $('demo-form').addEventListener('submit',event=>{
  event.preventDefault();
  captureDemo();
  if(!demoData.name){$('demo-title').focus();notice(demoCopy.nameError);return;}
  if(demoStage<5){demoStage++;renderDemo();focusDemoStep();}
  else showDemoResult();
 });
 $('demo-back').addEventListener('click',()=>{if(demoStage>0){captureDemo();demoStage--;renderDemo();focusDemoStep();}});
 $('demo-edit').addEventListener('click',()=>{show('demo-result',false);show('demo-form',true);renderDemo();});
 $('demo-reset').addEventListener('click',()=>{
  if(!confirm(demoCopy.resetConfirm))return;
  demoData.name='';demoData.steps={};demoStage=0;
  for(const key of Object.keys(aiReviews))delete aiReviews[key];
  show('demo-result',false);show('demo-form',true);renderDemo();
 });
 $('demo-export').addEventListener('click',()=>{
  const output={product:'DANINI Business Builder - private preview',version:1,language:de?'de':'sr',
   project:{title:demoData.name,steps:ids.map(id=>({step:id,fields:demoData.steps[id]||{},aiReview:aiReviews[id]||null}))},
   aiUsed:Object.keys(aiReviews).length>0,
   disclaimer:aiDisclaimer()};
  const url=URL.createObjectURL(new Blob([JSON.stringify(output,null,2)],{type:'application/json'}));
  const a=append('a');a.href=url;a.download='danini-builder-preview-'+(de?'de':'sr')+'.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
 });

 $('demo-text').addEventListener('click',()=>saveLocalText('danini-online-business-startpaket-'+(de?'de':'sr')+'.txt',packageText()));
 $('demo-print').addEventListener('click',()=>window.print());

 function notice(message){$('notice').textContent=message}
 function show(id,visible){$(id).hidden=!visible}
 function append(tag,content,className){const el=document.createElement(tag);if(className)el.className=className;if(content!=null)el.textContent=String(content);return el}
 async function api(path,method='GET',payload){
  const response=await fetch('/api/academy/'+path,{method,credentials:'same-origin',headers:payload?{'content-type':'application/json'}:{},body:payload?JSON.stringify(payload):undefined,cache:'no-store'});
  const body=await response.json().catch(()=>({}));if(!response.ok)throw Error(body.error||'request_failed');return body;
 }
 // The authenticated existing account owns all product orders. Clear the
 // rendered history and ignore stale responses when the account/session changes.
 let accountProductsGeneration=0;
 function clearAccountProducts(){
  accountProductsGeneration++;
  $('account-products-list').replaceChildren();$('account-products-status').textContent='';
  $('account-products-refresh').disabled=false;
 }
 async function refreshAccountProducts(){
  if($('dashboard').hidden)return;
  const generation=++accountProductsGeneration;
  $('account-products-list').replaceChildren();
  $('account-products-refresh').disabled=true;
  $('account-products-status').textContent=de?'Bestellungen werden geladen…':'Učitavam narudžbine…';
  try{
   const {loadAccountProducts,renderAccountProducts}=await import('/js/academy-account-products.mjs');
   const items=await loadAccountProducts(api);
   if(generation!==accountProductsGeneration||$('dashboard').hidden)return;
   renderAccountProducts($('account-products-list'),items,pageLanguage);
   $('account-products-status').textContent=de?'Übersicht aktualisiert. Nicht verfügbare Bereiche wurden gekennzeichnet.':'Pregled je osvežen. Nedostupne oblasti su označene.';
  }catch{
   if(generation===accountProductsGeneration)$('account-products-status').textContent=de?'Bestellungen konnten nicht geladen werden.':'Narudžbine nisu učitane.';
  }finally{if(generation===accountProductsGeneration)$('account-products-refresh').disabled=false;}
 }
 $('account-products-refresh').addEventListener('click',refreshAccountProducts);
 // The Team workspace uses the current authenticated Academy session only.
 let teamGeneration=0,teamBusy=false;
 const tmsg=(a,b)=>de?a:b;
 function clearTeam(){
  teamGeneration++;teamBusy=false;$('team-workspace').hidden=true;$('team-invite').hidden=true;$('team-invite-code').hidden=true;
  $('team-code-output').value='';$('team-token').value='';$('team-status').textContent='';
  for(const id of ['team-shared','team-shared-editor','team-members','team-own-project'])$(id).replaceChildren();
 }
 function teamCurrent(g){return g===teamGeneration&&!$('dashboard').hidden}
 function teamError(e){return e?.message==='team_seat_limit'?tmsg('Alle Team-Plätze sind belegt.','Sva timska mesta su zauzeta.'):tmsg('Die Aktion ist fehlgeschlagen oder der Zugriff ist nicht mehr verfügbar.','Radnja nije uspela ili pristup više nije dostupan.')}
 const teamRole=r=>r==='editor'?tmsg('Bearbeiten','Uređivanje'):tmsg('Lesen','Čitanje');
 async function teamMembers(g){
  const pid=$('team-own-project').value;if(!pid)return;
  $('team-members').replaceChildren();const data=await api('team/projects/'+pid+'/members');
  if(!teamCurrent(g)||$('team-own-project').value!==pid)return;
  for(const m of data.members){const row=append('p',m.memberId.slice(0,8)+' · '+teamRole(m.role)+' ');const b=append('button',tmsg('Zugriff entziehen','Ukini pristup'),'bb-outline');b.type='button';
   b.onclick=()=>teamAction(async n=>{await api('team/projects/'+pid+'/revoke','POST',{memberId:m.memberId});if(teamCurrent(n))await teamMembers(n)});row.append(b);$('team-members').append(row)}
 }
 async function teamAction(fn){
  if(teamBusy||$('dashboard').hidden)return;teamBusy=true;const g=teamGeneration;$('team-status').textContent='';
  try{await fn(g)}catch(e){if(teamCurrent(g))$('team-status').textContent=teamError(e)}finally{if(teamCurrent(g))teamBusy=false}
 }
 async function openSharedTeam(pid,g){
  const data=await api('team/projects/'+pid);if(!teamCurrent(g))return;
  const panel=$('team-shared-editor');panel.replaceChildren(append('h4',data.project.title+' · '+teamRole(data.role)));
  for(const [index,id] of ids.entries()){
   const f=document.createElement('form');f.append(append('h5',i18n.labels[index][0]));const step=data.steps.find(x=>x.step===id);
   for(const [j,key] of ['a','b','c'].entries()){const label=append('label',i18n.labels[index][j+1]);const input=document.createElement('textarea');input.name=key;input.maxLength=1500;input.value=step?.fields?.[key]||'';input.readOnly=data.role!=='editor';label.append(input);f.append(label)}
   if(data.role==='editor'){const save=append('button',tmsg('Arbeitsschritt speichern','Sačuvaj korak'),'bb-btn');save.type='submit';f.append(save);
    f.onsubmit=e=>{e.preventDefault();teamAction(async n=>{const fields=Object.fromEntries([...new FormData(f)].filter(([,v])=>v.trim()));if(!Object.keys(fields).length)throw Error('invalid_input');await api('team/projects/'+pid+'/steps/'+id,'PUT',{fields});if(teamCurrent(n))$('team-status').textContent=i18n.saved})}}
   panel.append(f);
  }
 }
 async function refreshTeamWorkspace(){
  if($('dashboard').hidden)return;clearTeam();const g=teamGeneration;
  try{
   const data=await api('team/shared');if(!teamCurrent(g))return;$('team-workspace').hidden=false;
   for(const p of data.projects){const b=append('button',p.title+' · '+teamRole(p.role),'bb-outline');b.type='button';b.onclick=()=>teamAction(n=>openSharedTeam(p.id,n));$('team-shared').append(b)}
   const c=await api('team-membership/config');if(!teamCurrent(g)||c.active!==true)return;
   const own=await api('projects');if(!teamCurrent(g))return;
   for(const p of own.projects){const o=append('option',p.title);o.value=p.id;$('team-own-project').append(o)}
   if(own.projects.length){$('team-invite').hidden=false;await teamMembers(g)}
  }catch(e){if(teamCurrent(g)&&!$('team-workspace').hidden)$('team-status').textContent=teamError(e)}
 }
 $('team-refresh').onclick=refreshTeamWorkspace;
 $('team-own-project').onchange=()=>{ $('team-code-output').value='';$('team-invite-code').hidden=true;teamAction(teamMembers)};
 $('team-accept').onsubmit=e=>{e.preventDefault();teamAction(async g=>{await api('team/accept','POST',{token:$('team-token').value.trim()});if(teamCurrent(g))await refreshTeamWorkspace()})};
 $('team-invite').onsubmit=e=>{e.preventDefault();teamAction(async g=>{const pid=$('team-own-project').value;const r=await api('team/projects/'+pid+'/invite','POST',{role:$('team-role').value});if(teamCurrent(g)&&$('team-own-project').value===pid){$('team-code-output').value=r.token;$('team-invite-code').hidden=false;$('team-status').textContent=tmsg('Einladung erstellt.','Pozivnica je kreirana.')}})};
 let loginChallengeTimer=null;
 function stopLoginChallengeTimer(){
  if(loginChallengeTimer!==null){clearTimeout(loginChallengeTimer);loginChallengeTimer=null}
 }
 function beginLoginChallenge(){
  stopLoginChallengeTimer();pilotState(pilotCopy.pending,false,false);
  loginChallengeTimer=setTimeout(()=>{
   loginChallengeTimer=null;
   if(!pilotReady&&!loginBusy){pilotState(pilotCopy.timeout,false,true)}
  },20000);
 }
 async function loadTurnstile(){
  const widget=await ensureTurnstile();
  beginLoginChallenge();
  try{
   if(turnstileId!==null){widget.reset(turnstileId);return}
   turnstileId=widget.render('#turnstile',{sitekey:siteKey,action:'academy-login',language:de?'de':'sr',theme:'auto',
    callback:token=>{if(token){stopLoginChallengeTimer();delete pilotStatus.dataset.diagnostic;pilotState(pilotCopy.ready,true,false);}},
    'expired-callback':()=>{stopLoginChallengeTimer();pilotState(pilotCopy.expired,false,true)},
    'error-callback':code=>{
     stopLoginChallengeTimer();pilotState(pilotCopy.challenge,false,true);
     pilotStatus.dataset.diagnostic=String(code||'unknown').slice(0,64);
     return true;
    },
    'timeout-callback':()=>{stopLoginChallengeTimer();pilotState(pilotCopy.expired,false,true)}
   });
  }catch(e){stopLoginChallengeTimer();throw e}
 }
 // Carry only a short-lived project pointer across the two same-origin Builder pages.
 // The target resolves it through the authenticated projects API, never through the URL.
 const projectHandoffKey='danini-builder-open-project-v1';
 const pageLanguage=de?'de':'sr';
 function consumeProjectHandoff(){
  try{
   const handoff=JSON.parse(sessionStorage.getItem(projectHandoffKey)||'null');
   if(handoff?.language!==pageLanguage)return null;
   sessionStorage.removeItem(projectHandoffKey);
   return typeof handoff.id==='string'&&/^[a-f0-9-]{36}$/i.test(handoff.id)
    && handoff.expires>Date.now()?handoff.id:null;
  }catch{return null}
 }
 async function resumeProjectHandoff(){
  const id=consumeProjectHandoff();
  if(!id)return;
  try{await openProject(id,true)}catch{notice(i18n.generic)}
 }
 const pilotStatus=$('pilot-login-status'),pilotRetry=$('pilot-login-retry');
 const pilotSubmit=$('login-form').querySelector('button[type="submit"]');
 const pilotCopy=de?{
  checking:'Die Anmeldung wird geprüft. Der kostenlose Builder bleibt ohne Konto nutzbar.',
  unavailable:'Die Testanmeldung ist noch nicht freigeschaltet. Der Builder oben funktioniert ohne Anmeldung.',
  captcha:'Cloudflare-Sicherheitsprüfung konnte nicht geladen werden. Prüfen Sie Browser-Schutz/Blocker und versuchen Sie es erneut; der kostenlose Builder bleibt verfügbar.',
  challenge:'Cloudflare hat die Sicherheitsprüfung nicht abschließen können. Bitte erneut versuchen.',
  expired:'Die Sicherheitsprüfung ist abgelaufen. Bitte erneut prüfen.',
  tokenMissing:'Bitte die Cloudflare-Sicherheitsprüfung zuerst abschließen.',
  ready:'Anmeldung bereit. Nur ausdrücklich eingeladene E-Mail-Adressen können einen Einmalcode erhalten.',
  timeout:'Die Sicherheitsprüfung hat noch keine Antwort geliefert. Bitte erneut prüfen.',
   pending:'Bitte schließen Sie die Sicherheitsprüfung ab.'
 }:{
  checking:'Proveravam prijavu. Besplatni Builder iznad radi i bez naloga.',
  unavailable:'Test prijava još nije dostupna. Besplatni Builder iznad radi bez naloga.',
  captcha:'Cloudflare bezbednosna provera nije učitana. Proveri blokiranje skripti u browseru i pokušaj ponovo; besplatni Builder radi.',
  challenge:'Cloudflare nije uspeo da završi bezbednosnu proveru. Pokušaj ponovo.',
  expired:'Bezbednosna provera je istekla. Uradi je ponovo.',
  tokenMissing:'Prvo završi Cloudflare bezbednosnu proveru.',
  ready:'Prijava je spremna. Samo pozvane e-mail adrese mogu primiti jednokratni kod.',
  timeout:'Bezbednosna provera još nije odgovorila. Pokušajte ponovo.',
   pending:'Završite bezbednosnu proveru ispod.'
 };
 let pilotLoading=false,pilotReady=false,publicRegistration=false;
 const purchaseReturn=()=>{const params=new URLSearchParams(location.search),key=params.get('purchase'),paths={team:'wissen/produkte/',office:'wissen/produkte/',academy:'akademija/starter-pack/',rfq:'business/',autocheck:'auto-check/','auto-kit-sr':'wissen/produkte/auto-kit-sr/','auto-kit-de':'wissen/produkte/auto-kit-de/','digitalna-prodaja-lokacije':'wissen/produkte/digitalna-prodaja-lokacije/'},anchors={team:'team-membership',office:'office-membership',academy:'starter-pack-sandbox',rfq:'rfq-credit-sandbox',autocheck:'autocheck-sandbox','auto-kit-sr':'starter-pack-sandbox','auto-kit-de':'starter-pack-sandbox','digitalna-prodaja-lokacije':'starter-pack-sandbox'};const ownerQA=location.origin==='https://daninihub.com'&&params.get('danini_qa')==='1',stage=location.origin==='https://gleaming-orangered-crow-58.hostingersite.com';if((publicRegistration||ownerQA||stage)&&Object.hasOwn(paths,key)){location.assign('/'+(de?'de':'sr')+'/'+paths[key]+(ownerQA?'?danini_qa=1':'')+'#'+anchors[key]);return true;}return false;};
 const purchaseProducts={academy:'AI Business Starter Pack',rfq:'RFQ-10',autocheck:'AUTO-CHECK',office:'Business Office Pro',team:'DANINI Team','auto-kit-sr':'AutoDanini Kit SR','auto-kit-de':'AutoDanini Kit DE','digitalna-prodaja-lokacije':de?'Digitale Standortvermarktung':'Digitalna prodaja lokacije'};
 const purchaseKey=new URLSearchParams(location.search).get('purchase');
 const purchaseMode=Object.hasOwn(purchaseProducts,purchaseKey);
 const accountNotice=()=>publicRegistration?(de?'Ihr DANINI-Konto ist verfügbar.':'Vaš DANINI nalog je dostupan.'):i18n.ready;
 function customerCopy(){
  if(!publicRegistration){
   $('pilot-login-heading').textContent=de?'Kostenloses Konto für eingeladene Tester':'Besplatan nalog za pozvane test korisnike';
   document.querySelector('.bb-login-link').textContent=de?'Zum kostenlosen Testkonto':'Prijava na besplatan test nalog';
   $('signin').querySelector('.bb-demo-label').textContent=de?'EINGELADENER FREE-PILOT':'POZIVNI FREE PILOT';
   const about=$('signin').querySelector('[data-pilot-access]');if(about)about.textContent=de?'Nur für ausdrücklich eingeladene Testpersonen.':'Samo za izričito pozvane test korisnike.';
   pilotCopy.ready=de?'Anmeldung bereit. Nur ausdrücklich eingeladene E-Mail-Adressen können einen Einmalcode erhalten.':'Prijava je spremna. Samo pozvane e-mail adrese mogu primiti jednokratni kod.';
   return;
  }
  $('pilot-login-heading').textContent=de?'Ihr DANINI-Konto':'Vaš DANINI nalog';
  document.querySelector('.bb-login-link').textContent=de?'Zu Mein DANINI':'Otvori Moj DANINI';
  $('signin').querySelector('.bb-demo-label').textContent=de?'KUNDENKONTO':'KORISNIČKI NALOG';
  const about=$('signin').querySelector('[data-pilot-access]');if(about)about.textContent=de?'Melden Sie sich mit Ihrer E-Mail-Adresse an.':'Prijavite se svojom e-mail adresom.';
  pilotCopy.ready=de?'Anmeldung bereit. Sie erhalten einen Einmalcode per E-Mail.':'Prijava je spremna. Dobićete jednokratni kod putem e-maila.';
 }

 function pilotState(text,ready,retry){
  pilotStatus.textContent=text;pilotReady=ready;pilotSubmit.disabled=!ready||loginBusy;pilotRetry.hidden=!retry;
 }
 async function initialize(){
  // Always expose an obvious invitation-only sign-in entry point.
  // Server allowlist, Turnstile and OTP protections remain mandatory.
  if(!purchaseMode){show('demo',true);renderDemo();loadAiStatus();const costPanel=$('cost-spec');if(costPanel&&costPanel.dataset.costSpecModule){import(costPanel.dataset.costSpecModule).then(({connectBuilderCostSpec,connectBuilderSolutions})=>{connectBuilderCostSpec(costPanel,de?'de':'sr');costPanel.hidden=false;const finder=$('solution-finder');if(finder){connectBuilderSolutions(finder,de?'de':'sr');finder.hidden=false;}}).catch(()=>{});}}
  else{
   const hero=document.querySelector('.bb-hero');if(hero)hero.hidden=true;
   const heading=$('purchase-login-context');if(heading){heading.hidden=false;heading.querySelector('strong').textContent=purchaseProducts[purchaseKey];}
   const signInLink=$('signin').querySelector('.bb-pilot-link');if(signInLink)signInLink.hidden=true;
  }
  show('signin',true);
  pilotState(pilotCopy.checking,false,false);
  await initializePilot();
 }
 async function initializePilot(){
  if(pilotLoading)return;
  pilotLoading=true;pilotState(pilotCopy.checking,false,false);
  try{
   const config=await api('config');
   if(config.enabled!==true||typeof config.siteKey!=='string'||!config.siteKey){
    pilotState(pilotCopy.unavailable,false,true);notice(i18n.unavailable);return;
   }
   siteKey=config.siteKey;publicRegistration=config.publicRegistration===true;customerCopy();
   const session=await api('session');
   if(session.authenticated){
    if(purchaseReturn())return;show('signin',false);show('dashboard',true);refreshAccountProducts();await refresh();refreshTeamWorkspace();notice(accountNotice());await resumeProjectHandoff();return;
   }
   show('signin',true);
   try{await loadTurnstile()}
   catch(e){pilotState(pilotCopy.captcha,false,true);pilotStatus.dataset.diagnostic=String(e?.message||'turnstile_setup_error').slice(0,64);notice(pilotCopy.captcha);return}
   notice(accountNotice());
  }catch{show('signin',true);pilotState(pilotCopy.unavailable,false,true);notice(i18n.unavailable)}
  finally{pilotLoading=false}
 }
 pilotRetry.addEventListener('click',initializePilot);
 async function refresh(){
  const data=await api('projects');const list=$('project-list');list.replaceChildren();
  if($('dashboard-project-count'))$('dashboard-project-count').textContent=data.projects.length+' / 3';
  if(!data.projects.length)list.append(append('p',i18n.noProjects));
  for(const project of data.projects){const button=append('button',project.title+' · '+project.language.toUpperCase(),'bb-project');button.type='button';button.onclick=()=>openProject(project.id).catch(()=>notice(i18n.generic));list.append(button)}
 }
 async function openProject(id,resuming=false){
  if(!canLeaveEditor())return;
  const {project}=await api('projects/'+id);
  if(!resuming&&(project.language==='sr'||project.language==='de')&&project.language!==pageLanguage){
   try{sessionStorage.setItem(projectHandoffKey,JSON.stringify({id,language:project.language,expires:Date.now()+120000}))}catch{}
   location.assign('/'+project.language+'/akademija/builder/');
   return;
  }
  selected=project;stage='niche';show('editor',true);renderEditor();editorFeedback('');
  if(resuming)focusEditorStage();
 }
 let savingStep=false;
 function editorFields(){const fields={};for(const el of $('step-fields').querySelectorAll('textarea'))if(el.value.trim())fields[el.name]=el.value.trim();return fields}
 function editorDirty(){if(!selected||$('editor').hidden)return false;const saved=selected.steps?.find(x=>x.step===stage)?.fields||{};const current=editorFields();return ['a','b','c'].some(k=>(saved[k]||'')!==(current[k]||''))}
 function canLeaveEditor(){return !savingStep&&(!editorDirty()||confirm(de?'Nicht gespeicherte Änderungen verwerfen?':'Odbaciti nesačuvane izmene?'))}
 function editorFeedback(message){$('step-feedback').textContent=message}
 function focusEditorStage(){
  const heading=$('stage-title');heading.tabIndex=-1;heading.focus({preventScroll:true});
  requestAnimationFrame(()=>requestAnimationFrame(()=>heading.scrollIntoView({block:'start',behavior:'instant'})));
 }
 function changeEditorStage(id){if(id===stage||!canLeaveEditor())return;stage=id;renderEditor();editorFeedback('');focusEditorStage()}
 let proController=null,proSetup=null,proProjectId=null;
 function syncBuilderPro(){
  // Additional paid-product draft remains a private test-host feature; public
  // Builder is unchanged and never loads this module or sends payment requests.
  if(location.origin!=='https://gleaming-orangered-crow-58.hostingersite.com'||!$('builder-pro')||!selected)return;
  const switched=proProjectId!==selected.id;proProjectId=selected.id;
  if(proController){proController.invalidate(switched);return;}
  if(proSetup)return;
  proSetup=import('/js/academy-builder-pro.mjs').then(({connectBuilderProPanel})=>{
   proController=connectBuilderProPanel($('builder-pro'),{getProject:savedDossier,canExport:canExportSaved,locale:de?'de':'sr'});
   if(proController)proController.invalidate(true);
  }).catch(()=>{proSetup=null;editorFeedback(i18n.generic)});
 }
 let teamPlanController=null,teamPlanSetup=null;
 function syncTeamWorkplan(){
  if(location.origin!=='https://gleaming-orangered-crow-58.hostingersite.com'||!$('team-plan')||!selected)return;
  if(teamPlanController){teamPlanController.sync(selected.id);return;}
  if(teamPlanSetup)return;
  teamPlanSetup=import('/js/academy-team-plan.mjs').then(({connectTeamWorkplan})=>{
   teamPlanController=connectTeamWorkplan($('team-plan'),{getProject:()=>selected&&!$('editor').hidden&&!$('dashboard').hidden?{id:selected.id,title:selected.title}:null,canExport:canExportSaved,locale:de?'de':'sr'});
   if(teamPlanController&&selected&&!$('editor').hidden&&!$('dashboard').hidden)teamPlanController.sync(selected.id);
  }).catch(()=>{teamPlanSetup=null;editorFeedback(i18n.generic)});
 }
 function renderEditor(){if(!selected)return;
  syncBuilderPro();syncTeamWorkplan();
  $('selected-title').textContent=selected.title;
  const tabs=$('step-tabs');tabs.replaceChildren();
  ids.forEach((id,index)=>{const done=selected.steps?.some(x=>x.step===id);
   const button=append('button',(index+1)+'. '+i18n.labels[index][0]+(done?' ✓':''),'bb-tab');button.type='button';button.setAttribute('aria-pressed',String(stage===id));button.onclick=()=>changeEditorStage(id);tabs.append(button);
  });
  const index=ids.indexOf(stage),labels=i18n.labels[index];$('stage-title').textContent=labels[0];
  $('step-progress').textContent=(de?'Gespeichert: ':'Sačuvano: ')+ids.filter(id=>selected.steps?.some(x=>x.step===id)).length+' / 6';
  $('step-prev').disabled=index===0;$('step-save-next').hidden=index===5;
  $('stage-help').textContent=de?'Strukturieren Sie die Angaben. Recherchierte Fakten und Annahmen ausdrücklich trennen.':'Zapiši podatke. Razdvoji proverene činjenice i pretpostavke.';
  const saved=selected.steps?.find(x=>x.step===stage)?.fields||{},fields=$('step-fields');fields.replaceChildren();
  ['a','b','c'].forEach((key,idx)=>{const wrap=append('div',null,'bb-field'),label=append('label',labels[idx+1]);const input=append('textarea');
   input.name=key;input.id='field-'+key;label.htmlFor=input.id;input.maxLength=1500;input.rows=3;input.value=saved[key]||'';wrap.append(label,input);fields.append(wrap)});
 }
 const loginMessages=de?{
  test_recipient_only:'Diese Adresse kann für die geschützte Testanmeldung nicht verwendet werden.',
  too_many_requests:'Zu viele Anmeldeversuche. Bitte 15 Minuten warten.',
  verification_required:'Bitte die Sicherheitsprüfung abschließen.',
  human_verification_failed:'Die Sicherheitsprüfung wurde abgelehnt. Bitte erneut prüfen.',
  human_verification_unavailable:'Die Sicherheitsprüfung ist derzeit nicht erreichbar.',
  login_delivery_unavailable:'Der Anmeldecode konnte nicht per E-Mail zugestellt werden.',
  invalid_or_expired_code:'Der Code ist falsch oder abgelaufen.',
  invalid_code:'Bitte einen achtstelligen Code eingeben.',
  invalid_input:'Bitte eine gültige E-Mail-Adresse eingeben.',
  invalid_origin:'Die Anmeldung ist nur auf daninihub.com möglich.',
  not_found:'Die Testanmeldung ist derzeit nicht verfügbar.',
  academy_service_unavailable:'Der Anmeldedienst ist derzeit nicht verfügbar.'
 }:{
  test_recipient_only:'Ova adresa ne može da se koristi za zaštićenu testnu prijavu.',
  too_many_requests:'Previše pokušaja prijave. Pokušaj ponovo nakon 15 minuta.',
  verification_required:'Završi bezbednosnu proveru.',
  human_verification_failed:'Bezbednosna provera je odbijena. Ponovi proveru.',
  human_verification_unavailable:'Bezbednosna provera trenutno nije dostupna.',
  login_delivery_unavailable:'Kod za prijavu nije mogao biti poslat e-mailom.',
  invalid_or_expired_code:'Kod je neispravan ili je istekao.',
  invalid_code:'Unesi osmocifreni kod.',
  invalid_input:'Unesi važeću e-mail adresu.',
  invalid_origin:'Prijava je moguća samo na daninihub.com.',
  not_found:'Testna prijava trenutno nije dostupna.',
  academy_service_unavailable:'Servis za prijavu trenutno nije dostupan.'
 };
 function loginFeedback(error){
  const key=String(error?.message||'');
  const known=Object.prototype.hasOwnProperty.call(loginMessages,key);
  const message=known?loginMessages[key]:i18n.generic;
  pilotStatus.dataset.diagnostic=known?key:'request_failed';
  pilotStatus.textContent=message;
  $('login-feedback').textContent=message;
  notice(message);
 }
 let loginBusy=false;
 $('login-form').addEventListener('submit',async event=>{
  event.preventDefault();if(loginBusy)return;
  if(!pilotReady){pilotStatus.textContent=pilotCopy.pending;$('login-feedback').textContent=pilotCopy.pending;return}
  const email=$('email').value.trim(),token=window.turnstile?.getResponse(turnstileId)||'';
  if(!token){pilotState(pilotCopy.tokenMissing,false,true);$('login-feedback').textContent=pilotCopy.tokenMissing;return}
  loginBusy=true;pilotSubmit.disabled=true;delete pilotStatus.dataset.diagnostic;
  $('login-feedback').textContent=de?'Anmeldecode wird angefordert…':'Zahtev za kod je u toku…';
  let codeSent=false;
  try{
   const d=await api('auth/start','POST',{email,language:de?'de':'sr',turnstileToken:token});
   challenge=d.challengeId;codeSent=true;stopLoginChallengeTimer();show('verify-form',true);$('login-feedback').textContent=i18n.sent;pilotState(i18n.sent,false,false);notice(i18n.sent);$('otp').focus();
  }catch(error){loginFeedback(error)}
  finally{loginBusy=false;if(!codeSent){beginLoginChallenge();try{window.turnstile?.reset(turnstileId)}catch{stopLoginChallengeTimer();pilotState(pilotCopy.challenge,false,true)}}}
 });
 $('otp-resend')?.addEventListener('click',async()=>{if(loginBusy)return;challenge=null;show('verify-form',false);$('otp').value='';$('verify-feedback').textContent='';$('login-feedback').textContent='';await initializePilot();});
 $('verify-form').addEventListener('submit',async event=>{
  event.preventDefault();if(loginBusy)return;
  loginBusy=true;const button=$('verify-form').querySelector('button[type="submit"]');button.disabled=true;
  try{
   await api('auth/verify','POST',{challengeId:challenge,code:$('otp').value.trim()});if(purchaseReturn())return;show('signin',false);show('dashboard',true);refreshAccountProducts();await refresh();refreshTeamWorkspace();notice(accountNotice());await resumeProjectHandoff();
  }catch(error){loginFeedback(error);$('verify-feedback').textContent=$('login-feedback').textContent}
  finally{loginBusy=false;button.disabled=false}
 });
 $('new-project').addEventListener('submit',async event=>{event.preventDefault();if(!canLeaveEditor())return;try{
  const r=await api('projects','POST',{title:$('project-title').value.trim(),language:de?'de':'sr'});$('project-title').value='';await refresh();refreshTeamWorkspace();await openProject(r.project.id);notice(i18n.created);
 }catch{notice(i18n.generic)}});
 $('step-prev').addEventListener('click',()=>{const index=ids.indexOf(stage);if(index>0)changeEditorStage(ids[index-1])});
 $('step-form').addEventListener('submit',async event=>{event.preventDefault();if(!selected||savingStep)return;
  const fields=editorFields();if(!Object.keys(fields).length){editorFeedback(i18n.noFields);return}
  const keepStage=stage,projectId=selected.id,advance=event.submitter?.id==='step-save-next';
  savingStep=true;
  const controls=[$('step-save'),$('step-save-next'),$('step-prev'),...$('step-tabs').querySelectorAll('button'),...$('step-fields').querySelectorAll('textarea')];
  controls.forEach(x=>x.disabled=true);editorFeedback(de?'Speichern…':'Čuvanje…');
  try{
   await api('projects/'+projectId+'/steps/'+keepStage,'PUT',{fields});
   const data=await api('projects/'+projectId);selected=data.project;
   const index=ids.indexOf(keepStage);stage=advance&&index<5?ids[index+1]:keepStage;
   renderEditor();editorFeedback(i18n.saved);notice(i18n.saved);
   if(advance)focusEditorStage();
  }catch{editorFeedback(i18n.generic)}
  finally{savingStep=false;controls.forEach(x=>x.disabled=false);$('step-prev').disabled=ids.indexOf(stage)===0}
 });
 function savedDossier(){
  return {name:selected.title,steps:Object.fromEntries((selected.steps||[]).map(x=>[x.step,x.fields||{}]))};
 }
 function canExportSaved(){
  if(!selected||savingStep)return false;
  if(editorDirty()){editorFeedback(de?'Bitte speichern Sie Ihre Änderungen vor dem Export.':'Sačuvaj izmene pre izvoza.');return false}
  return true;
 }
 $('editor-text').addEventListener('click',()=>{
  if(!canExportSaved())return;
  const data=savedDossier(),lines=[packageCopy.title,data.name,packageCopy.disclaimer,''];
  ids.forEach((id,i)=>{lines.push((i+1)+'. '+i18n.labels[i][0]);['a','b','c'].forEach((key,j)=>lines.push(i18n.labels[i][j+1]+': '+(data.steps[id]?.[key]||packageCopy.empty)));lines.push('')});
  for(const [heading,items] of packageEvidence(data)){lines.push(heading,...items,'')}
  saveLocalText('danini-project-'+selected.id+'.txt',lines.join('\n'));
 });
 $('editor-pdf').addEventListener('click',async()=>{
  if(!canExportSaved())return;
  const button=$('editor-pdf'),status=$('pdf-status'),filename='DANINI-Builder-'+(de?'DE':'SR')+'.pdf';
  button.disabled=true;status.textContent=de?'PDF wird erstellt…':'Pripremam PDF…';
  try{
   const {makeDaniniPdf,offerDaniniPdf}=await import('/js/danini-pdf-v1.js');
   const data=savedDossier();
   const pdf=await makeDaniniPdf({
    logo:document.querySelector('#editor-dossier .bb-export-brand img'),title:data.name,
    brand:'ONLINE BUSINESS BUILDER',de,disclaimer:packageCopy.disclaimer,
    sections:ids.map((id,i)=>({
     heading:i18n.labels[i][0],
     fields:['a','b','c'].map((key,j)=>({label:i18n.labels[i][j+1],value:data.steps[id]?.[key]}))
    }))
   });
   offerDaniniPdf(pdf,{filename,status,de});
  }catch{status.textContent=de?'PDF konnte nicht erstellt werden. Bitte verwenden Sie die Druckfunktion.':'PDF nije napravljen. Pokušaj preko štampe.'}
  finally{button.disabled=false}
 });
 $('editor-print').addEventListener('click',()=>{
  if(!canExportSaved())return;
  const data=savedDossier();
  renderDossier($('editor-dossier-summary'),data,{},packageEvidence(data),packageCopy.disclaimer);
  show('editor-dossier',true);document.body.classList.add('bb-print-saved-project');
  const cleanup=()=>{show('editor-dossier',false);document.body.classList.remove('bb-print-saved-project');window.removeEventListener('afterprint',cleanup)};
  window.addEventListener('afterprint',cleanup,{once:true});
  try{window.print()}catch{cleanup();editorFeedback(i18n.generic)}
 });
 $('export').addEventListener('click',async()=>{if(!canExportSaved())return;try{const data=await api('projects/'+selected.id+'/export');
  const href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const link=append('a');link.href=href;link.download='danini-project-'+selected.id+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(href),1000);
 }catch{notice(i18n.generic)}});
 $('delete-project').addEventListener('click',async()=>{if(savingStep||!selected||!confirm(i18n.confirmDelete))return;try{
  await api('projects/'+selected.id,'DELETE');teamPlanController?.reset();proController?.invalidate(true);proProjectId=null;selected=null;show('editor',false);await refresh();refreshTeamWorkspace();notice(i18n.deleted);
 }catch{notice(i18n.generic)}});
 $('logout').addEventListener('click',async()=>{if(!canLeaveEditor())return;try{await api('logout','POST',{});teamPlanController?.reset();proController?.invalidate(true);proProjectId=null;selected=null;clearAccountProducts();clearTeam();show('dashboard',false);show('editor',false);show('signin',true);show('verify-form',false);await initializePilot()}catch{notice(i18n.generic)}});
 $('delete-account').addEventListener('click',async()=>{
  const message=de?'Konto und alle gespeicherten Projekte unwiderruflich löschen? Exportieren Sie vorher Ihre Daten.':'Trajno obrisati nalog i sve sačuvane projekte? Prvo izvezi potrebne podatke.';
  if(!confirm(message))return;
  // Second, typed confirmation avoids accidental irreversible deletion.
  const phrase=prompt(de?'Zum Löschen DELETE eingeben:':'Za brisanje upiši DELETE:');
  if(phrase!=='DELETE')return;
  try{await api('account','DELETE',{confirm:'DELETE'});teamPlanController?.reset();proController?.invalidate(true);proProjectId=null;selected=null;clearAccountProducts();clearTeam();show('dashboard',false);show('editor',false);show('signin',true);show('verify-form',false);await loadTurnstile();notice(de?'Konto und Projekte gelöscht.':'Nalog i projekti su obrisani.')}
  catch{notice(i18n.generic)}
 });
 initialize();
}
