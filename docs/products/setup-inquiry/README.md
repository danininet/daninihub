# SETUP – Anfragen qualifizieren / Kvalifikacija upita
**Arbeitsumfang / Obim:** Ein lokaler Prozess: geprüfte Anfragedaten → Priorität → Arbeitsliste in DE/SR → menschliche Entscheidung. / Jedan lokalni tok: provereni podaci upita → prioritet → DE/SR radna lista → odluka odgovorne osobe. Kein CRM, keine automatische Kommunikation. / Bez novog CRM-a, bez automatskog slanja.

## DE – Einrichten und anwenden
1. Im bestehenden DANINI-Repository mit Node 22 die Beispieldatei `example.json` kopieren. Die Beispiele sind fiktiv. Keine Namen, E-Mails, Links, Kundendokumente oder vertraulichen Texte eintragen.
2. Batch-Kennung ändern. Für jede Anfrage eine interne Referenz und nach Prüfung Datum, Quellenart, Bedarf, Kaufabsicht, Eignung, erlaubten Kommunikationsweg und gegebenenfalls Frist eintragen. Das Datum `asOf` muss in allen Zeilen identisch sein. Werte siehe unten.
3. `node scripts/business-setup-inquiry.mjs docs/products/setup-inquiry/example.json /tmp/SETUP-test-DE-SR` ausführen. Für jeden Lauf ein neues Ausgabeverzeichnis wählen. Die CSV mit Semikolon als UTF-8 importieren; TXT ist direkt lesbar; audit.json enthält die Prüfergebnisse, Run-ID, Hash und Modellkosten.
4. Qualifizierte Fälle zuerst prüfen; widersprüchliche oder veraltete Belege erneut ansehen, abgelaufene archivieren. Die Bewertung ist kein Rechtsgrund für Werbung. Kein Versand ohne Freigabe und Rechtsgrundlage; der Auftragnehmer prüft den Vorgang.
5. Als Abnahme drei eigene anonymisierte Fälle mit korrektem Ergebnis und eine Wiederholung prüfen. Erst nach dokumentierter Freigabe und separat vereinbartem Umfang in bestehende Kundenprozesse integrieren. Keine automatische E-Mail, CRM-Anbindung, Hosting-Verpflichtung oder Kundeninstallation enthalten.

## SR – Podešavanje i korišćenje
1. U postojećem DANINI repozitorijumu uz Node 22 kopirati `example.json`. Primeri su fiktivni. Ne unositi imena, mejlove, linkove, dokumente kupaca ili poverljive tekstove.
2. Promeniti oznaku grupe. Za svaki upit uneti internu referencu i tek nakon provere datum, vrstu izvora, potrebu, nameru kupovine, podudarnost sa ponudom, dozvoljeni kanal i rok ako postoji. `asOf` mora biti isti datum u svim redovima. Dozvoljene vrednosti su ispod.
3. Pokrenuti `node scripts/business-setup-inquiry.mjs docs/products/setup-inquiry/example.json /tmp/SETUP-test-DE-SR`. Za svako pokretanje izabrati nov direktorijum. CSV uvesti kao UTF-8 sa separatorom tačka-zarez; TXT se čita direktno, a audit.json sadrži rezultat provere, ID izvršenja, heš i trošak modela.
4. Prvo proveriti kvalifikovane slučajeve, ponovo pregledati kontradiktorne ili zastarele dokaze, arhivirati istekle. Ocena nije pravni osnov za reklamiranje. Ništa ne slati bez odobrenja i odgovarajućeg pravnog osnova.
5. Za prihvatanje proveriti tri sopstvena anonimizovana slučaja, tačan rezultat i ponovljeno izvršenje. Integraciju u postojeći proces kupca obaviti tek po dokumentovanom odobrenju i dogovorenom obimu. Automatski mejl, CRM integracija, hosting i instalacija kod kupca nisu uključeni.

| Field | Allowed values / Dozvoljene vrednosti |
|---|---|
| source | TED, EEN, official_portal, community, marketplace, inbound |
| reference | internal ASCII ID, not contact details; up to 96 chars |
| asOf, published, deadline | YYYY-MM-DD, deadline may be null; published must not be after asOf |
| kind | buyer_request (Kaufanfrage / zahtev kupca), supplier_offer (Anbieterangebot / ponuda dobavljača), hypothesis (Vermutung / pretpostavka) |
| need | specific (konkretno), general (opšte), unknown (nepoznato) |
| intent | direct_paid (konkretna plaćena potreba), related_purchase (srodna kupovina), unconfirmed (nepotvrđeno) |
| fit | direct, possible, none |
| channel | official, inbound_consent, unknown, restricted |

Kriterien / Kriterijumi: Bedarf 30, Kaufabsicht 25, Eignung 20, Dringlichkeit 15, Kommunikationsweg 10. Der bestehende Core begrenzt die Bewertung und stoppt abgelaufene, widersprüchliche und unpassende Fälle. / Potreba 30, namera kupovine 25, usklađenost 20, hitnost 15, kanal 10. Postojeći Core ograničava ocenu i zaustavlja istekle, kontradiktorne i neodgovarajuće slučajeve. 1–100 Fälle pro Lauf. Keine Änderung der bestehenden Core-Regeln. Kein AI-Aufruf / bez AI poziva.
