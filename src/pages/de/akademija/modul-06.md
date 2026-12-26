---
layout: ../../../layouts/AcademyExtendedLessonLayout.astro
module: "06"
---

**Lernziel:** Einen gelieferten Auftrag nachweisen, Geschäftsergebnisse richtig messen und ein konkretes Problem verbessern. **Arbeitszeit:** 60–90 Minuten (Orientierung). **Ergebnis:** Lieferprotokoll, Kennzahlenblatt und eine nächste Testentscheidung.

## 1. Ergebnis und Abnahme
Definieren Sie vor dem Verkauf die enthaltene Datei, den Umfang, die Voraussetzungen und die erwartete Lieferweise. Ein digitales Paket sollte auf einem anderen Gerät geöffnet werden können. Prüfen Sie PDF-Seiten, Tabellen, Links und Anleitungen vor der Auslieferung. Bei einem individuellen Bericht sind unbekannte Angaben als solche zu kennzeichnen.

Beispiel: Ein fiktiver AutoDanini-Bericht enthält Verkäuferfragen, Dokumentenlücken und eine Kaufvorbereitungs-Checkliste. Er enthält keine bestätigte technische Besichtigung oder garantierte Betrugsfreiheit.

## 2. Zahlung ist nicht Lieferung
Eine gestartete Kasse, ein erfolgreicher Zahlungsvorgang und eine heruntergeladene Datei sind unterschiedliche Ereignisse. Verlassen Sie sich bei automatisierter Auslieferung auf den serverseitig verifizierten Zahlungsstatus des Zahlungsdienstleisters, nicht auf eine sichtbare Erfolgsseite. Legen Sie einen eindeutigen Auftragsbezug fest und verhindern Sie mehrfach erzeugte Ergebnisse bei erneut eintreffenden Ereignissen. Testen Sie mit der Testumgebung des Anbieters, ohne reales Geld oder echte Kundendaten.

| Ereignis | Erwartetes Verhalten |
|---|---|
| Zahlung abgelehnt | Kein Zugriff auf das bezahlte Produkt |
| Zahlung bestätigt | Lieferung an berechtigten Käufer |
| Zahlungsereignis doppelt | Keine zweite Auslieferungsbuchung |
| Lieferung fehlgeschlagen | Fehler und Wiederanlauf dokumentieren |
| Erstattung | Endzustand und Zugriff gemäß Regeln prüfen |

Richten Sie einen erreichbaren Supportkanal ein. Dokumentieren Sie Problem, Verantwortlichkeit, Antwort und Abschluss. Eine Rückerstattung ist kein Verkaufserfolg.

## 3. Kennzahlen ohne falsche Gleichsetzungen
**Fiktives Lernbeispiel** für denselben Zeitraum und Kanal, keine DANINI-Ergebnisse:

| Kennzahl | Werte | Rechnung |
|---|---|---|
| Seitenbesuche | 200 | gemessene Besuche |
| Qualifizierte Anfragen | 10 | 10 ÷ 200 = 5 % |
| Bestätigte Verkäufe | 2 | 2 ÷ 10 = 20 % |
| Umsatz vor Steuern/Erstattungen | 80 € | 2 × 40 € |
| Direkte Kosten (inkl. Gebühren angenommen) | 8 € | 2 × 4 € |
| Deckungsbeitrag vor Fixkosten und eigener Arbeit | 72 € | 80 − 8 |

Der Umsatz ist nicht der Gewinn. Eigene Arbeitszeit, Steuern, Fixkosten und Erstattungen werden gesondert erfasst. Wenn der Nenner null ist, ist die Rate nicht berechenbar. Suchimpressionen, Suchklicks, Besuche, Anfragen, Bestellungen, bestätigte Zahlungen und Lieferungen müssen getrennt bleiben. Keine personenbezogenen Daten in Analyseereignisse übernehmen.

## 4. Einen Engpass verbessern
200 Besuche und zwei Verkäufe allein zeigen nicht, wo das Problem liegt. Zehn qualifizierte Anfragen können fehlende Angebotsklarheit, unpassenden Traffic oder ein defektes Formular nahelegen. Prüfen Sie zuerst beobachtbare Fehler. Ändern Sie danach nur einen Faktor, beispielsweise die Darstellung des erwarteten Liefergegenstands. Notieren Sie vorab Zeitraum, Zielkennzahl und Stop-Regel. Bei kleiner Datenmenge bleiben Ergebnisse Hinweise, keine kausalen Beweise.

> Prompt A: Prüfe dieses anonymisierte Lieferprotokoll gegen die vereinbarten Abnahmekriterien. Liste Nachweis, Abweichung und offene Frage getrennt auf.

> Prompt B: Berechne die angegebenen Kennzahlen. Unterscheide bestätigte Zahlungen, Erstattungen, Umsatz und Deckungsbeitrag. Fehlende Nenner bleiben unbekannt.

> Prompt C: Schlage genau eine nächste Verbesserung vor, die aus den beobachteten Werten folgt. Nenne benötigte Belege, Messzeitraum und Abbruchbedingung. Keine Umsatzprognose.

## 5. Praxisaufgabe
Füllen Sie das Arbeitsblatt mit einem fiktiven oder eigenen anonymisierten Auftrag aus. Prüfen Sie den Liefergegenstand erneut von einem zweiten Gerät. Simulieren Sie Ablehnung, Doppelereignis und Lieferfehler nachvollziehbar. Berechnen Sie zwei Raten und einen Deckungsbeitrag aus eigenen oder ausdrücklich fiktiven Zahlen. Definieren Sie eine nächste Änderung. STOP: keine Skalierung, solange Zugriff, Zahlung, Erstattung oder tatsächliche Lieferfähigkeit ungeklärt sind.

**Quellen:** [Stripe Checkout-Auslieferung](https://docs.stripe.com/checkout/fulfillment), [Stripe Webhooks](https://docs.stripe.com/webhooks), [Google Search Console Leistungsbericht](https://support.google.com/webmasters/answer/7576553). Zahlungsanbieterbeispiele sind technische Lernhinweise, keine Zusage einer aktiven Integration.

**Mit KI erstellt.** Beispiele und Zahlen sind Übungen, keine erzielten Einnahmen.
