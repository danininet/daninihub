'use strict';
// The commercial catalogue uses the owner's existing 20 Dec blueprint.
// Price hypotheses are emitted only in private preview, never in release output.
const prices={online:'29 €',seller:'79 €',inspection:'149 €+'};
const commerce={
 sr:{
  menu:['Proizvodi','Primer dosijea','Kontakt'],
  hero:'Ne kupuj naslepo. Pripremi odluku pre puta i kapare.',
  lead:'Izaberi digitalni dosije, pomoć sa nemačkim prodavcem ili koordinaciju nezavisnog pregleda. Za vozila, mašine i delove iz Nemačke.',
  primary:'Pogledaj proizvode',secondary:'Pogledaj primer dosijea',
  intro:'AutoDanini proizvodi i usluge',introSub:'Od jedne ponude do dokumentovane odluke. Izaberi rezultat koji ti je potreban.',
  draft:'Privatni prodajni pregled · predložene cene, nisu aktivirane za naplatu.',
  priceAfter:'Još nije dostupno za kupovinu',first:'Za početak · jedan oglas',
  plans:[
   {id:'online',name:'Digitalni dosije',detail:'Za odluku o konkretnom oglasu pre kapare',items:['Sažetak podataka koje ste dostavili','Lista nedostajućih dokaza i otvorenih rizika','Pitanja prodavcu na nemačkom','Radni okvir ukupnih troškova i sledeća odluka'],cta:'Pripremite zahtev za dosije',note:'Nije VIN izveštaj, tehnički pregled ili potvrda tržišne vrednosti.'},
   {id:'seller',name:'Dosije + kontakt sa prodavcem',detail:'Za kupce kojima je potrebna pomoć u komunikaciji na nemačkom',items:['Sve iz digitalnog dosijea','Dogovoreni kontakt na nemačkom','Evidencija odgovora i dostupne dokumentacije','Sažetak otvorenih tačaka pre odluke'],cta:'Pripremite zahtev za ponudu',note:'Kontakt se izvršava tek kada se potvrde raspoloživost i obim.'},
   {id:'inspection',name:'Koordinacija nezavisnog pregleda',detail:'Partnerska opcija · NRW',items:['Zahtevi i pitanja za stručnog inspektora','Provera dostupnosti nezavisnog pružaoca','Priprema dogovora i sledećih koraka','Kupac ugovara pregled direktno sa pružaocem'],cta:'Pripremite zahtev za koordinaciju',note:'Cena koordinacije nije cena tehničkog pregleda; bez obećanja dostupnosti.'}
  ],
  demoLabel:'Primer rezultata · fiktivan oglas',demoTitle:'Ovako izgleda digitalni dosije',demoDesc:'Primer pokazuje strukturu rezultata, ne stvarnu proveru oglasa ili vozila.',
  exampleName:'VW Golf 1.6 TDI · 2017.',exampleSub:'Pretpostavljeni podaci: 8.900 € · 168.000 km · DE',
  facts:'Podaci iz fiktivnog oglasa',factRows:[['Cena','8.900 €'],['Kilometraža','168.000 km'],['Servis','Naveden, bez računa']],
  gap:'Dokazi koji nedostaju',gapItems:['Datumi i računi poslednjeg servisa','Izveštaj poslednjeg HU pregleda','Pisana potvrda o prijavljenim oštećenjima i uslovima prodaje'],
  questions:'Tri konkretna pitanja na nemačkom',qs:['Wann war die letzte Wartung, und liegen Rechnungen vor?','Können Sie den letzten HU-Bericht und bekannte Mängel schriftlich bestätigen?','Welche Unterlagen und Verkaufsbedingungen gelten für das Fahrzeug?'],
  calcTitle:'Radna računica (ilustracija)',calcRows:[['Cena oglasa','8.900 €'],['Put / prevoz (pretpostavka)','280 €'],['Pregled (pretpostavka)','150 €'],['Privremeni zbir','9.330 €']],calcNote:'Bez uvoznih, poreskih i drugih nepotvrđenih troškova. Nije ponuda.',
  decision:'Sledeći korak',decisionText:'Ne uplaćujte kaparu samo na osnovu oglasa. Zatražite dokumente, uporedite stvarne troškove i dogovorite stručni pregled ako su odgovori dovoljno jasni.',
  download:'Preuzmi primer dosijea',freeTitle:'Besplatna priprema',freeText:'Ako još niste spremni za digitalnu uslugu, postojeći alat pomaže da samostalno organizujete podatke o vozilu ili mašini.',
  guide:'Besplatna lista pre kapare',caseDownload:'Sačuvajte radni predmet (JSON)',caseNote:'Predmet sadrži podatke koje ste uneli i pitanja. Ne predstavlja narudžbinu, uplatu niti poslati upit.',
  caseTitle:'Pripremi konkretan zahtev',caseSub:'Izaberi proizvod i kategoriju. Dobijaš pripremljeni zahtev i radni predmet za dalju obradu. Ništa se automatski ne šalje.'
 },
 de:{
  menu:['Produkte','Beispiel-Dossier','Kontakt'],
  hero:'Erst wissen, dann kaufen. Klarheit vor Besichtigung und Anzahlung.',
  lead:'Wählen Sie ein digitales Dossier, Unterstützung beim Verkäuferkontakt oder die Koordination einer unabhängigen Prüfung. Für Fahrzeuge, Maschinen und Teile aus Deutschland.',
  primary:'Produkte ansehen',secondary:'Beispiel-Dossier ansehen',
  intro:'AutoDanini Produkte & Leistungen',introSub:'Vom einzelnen Inserat zur nachvollziehbaren Kaufentscheidung. Wählen Sie das passende Ergebnis.',
  draft:'Private Verkaufsvorschau · vorgeschlagene Preise, Zahlung nicht aktiviert.',
  priceAfter:'Noch nicht bestellbar',first:'Zum Einstieg · ein Inserat',
  plans:[
   {id:'online',name:'Digitales Kaufdossier',detail:'Für die Entscheidung zu einem Inserat vor Anzahlung',items:['Zusammenfassung Ihrer vorliegenden Angaben','Fehlende Nachweise und offene Risiken','Konkrete Fragen an den Verkäufer auf Deutsch','Arbeitsübersicht der Kosten und nächsten Schritte'],cta:'Dossier-Anfrage vorbereiten',note:'Kein FIN-Bericht, keine technische Prüfung und keine Marktwertbestätigung.'},
   {id:'seller',name:'Dossier + Verkäuferkontakt',detail:'Für Käufer, die Hilfe beim Verkäuferkontakt benötigen',items:['Alle Inhalte des digitalen Kaufdossiers','Abgestimmter Verkäuferkontakt auf Deutsch','Übersicht der Antworten und vorliegenden Unterlagen','Offene Punkte vor der Kaufentscheidung'],cta:'Anfrage für ein Angebot vorbereiten',note:'Kontakt erst nach Bestätigung von Kapazität und Umfang.'},
   {id:'inspection',name:'Koordination einer unabhängigen Prüfung',detail:'Partneroption · NRW',items:['Anforderungen für den unabhängigen Prüfdienst','Verfügbarkeit geeigneter Anbieter klären','Vereinbarung und nächste Schritte vorbereiten','Käufer beauftragt den Anbieter unmittelbar'],cta:'Koordinationsanfrage vorbereiten',note:'Koordinationspreis ist nicht der Preis der technischen Prüfung; Verfügbarkeit nicht garantiert.'}
  ],
  demoLabel:'Beispiel eines Ergebnisses · fiktives Inserat',demoTitle:'So sieht ein digitales Kaufdossier aus',demoDesc:'Das Beispiel zeigt die Ergebnisstruktur, keine tatsächliche Prüfung eines Inserats oder Fahrzeugs.',
  exampleName:'VW Golf 1.6 TDI · 2017',exampleSub:'Angenommene Inseratsdaten: 8.900 € · 168.000 km · DE',
  facts:'Angaben im fiktiven Inserat',factRows:[['Preis','8.900 €'],['Laufleistung','168.000 km'],['Wartung','Angegeben, ohne Belege']],
  gap:'Fehlende Nachweise',gapItems:['Termine und Rechnungen der letzten Wartung','Letzter HU-Bericht','Schriftliche Angaben zu bekannten Schäden und Verkaufsbedingungen'],
  questions:'Drei konkrete Verkäuferfragen',qs:['Wann war die letzte Wartung, und liegen Rechnungen vor?','Können Sie den letzten HU-Bericht und bekannte Mängel schriftlich bestätigen?','Welche Unterlagen und Verkaufsbedingungen gelten für das Fahrzeug?'],
  calcTitle:'Arbeitskalkulation (Illustration)',calcRows:[['Inseratspreis','8.900 €'],['Anfahrt / Transport (Annahme)','280 €'],['Prüfung (Annahme)','150 €'],['Vorläufige Summe','9.330 €']],calcNote:'Ohne Einfuhrabgaben, Steuern und weitere ungeklärte Kosten. Kein Angebot.',
  decision:'Nächster Schritt',decisionText:'Keine Anzahlung allein aufgrund des Inserats leisten. Unterlagen anfragen, tatsächliche Kosten vergleichen und bei ausreichender Klarheit eine Fachprüfung vereinbaren.',
  download:'Beispiel-Dossier herunterladen',freeTitle:'Kostenlose Kaufvorbereitung',freeText:'Wenn Sie noch kein digitales Dossier benötigen, können Sie die vorhandenen Fahrzeug- und Maschinenwerkzeuge selbst nutzen.',
  guide:'Kostenlose Checkliste vor Anzahlung',caseDownload:'Vorgang speichern (JSON)',caseNote:'Der Vorgang enthält Ihre Angaben und Fragen. Er ist weder Bestellung noch Zahlung oder versandte Anfrage.',
  caseTitle:'Konkrete Anfrage vorbereiten',caseSub:'Wählen Sie Produkt und Kategorie. Erstellen Sie eine vorbereitete Anfrage und einen strukturierten Vorgang zur weiteren Bearbeitung. Nichts wird automatisch versendet.'
 }
};
module.exports={commerce,prices};
