---
layout: ../../../layouts/AcademyExtendedLessonLayout.astro
module: "05"
---

**Lernziel:** Eine wiederholbare Arbeitsaufgabe mit Regeln und gezielter KI-Unterstützung sicher ausführen. **Arbeitszeit:** 75–100 Minuten (Orientierung). **Ergebnis:** Prozesskarte, Eingangsschema und fünf Testfälle.

## 1. Einen Vorgang auswählen
Wählen Sie einen wiederkehrenden Vorgang, nicht das gesamte Unternehmen. Beispiel: Ein Handwerksbetrieb erhält eine Anfrage „100 Stück bis Freitag“. Der Inhalt ist unvollständig; Material, Maße, Lieferort und exakter Termin fehlen. Die Aufgabe lautet, fehlende Angaben zu erkennen und einen Entwurf für Rückfragen vorzubereiten. Sie lautet nicht, einen Preis zu erfinden oder eine verbindliche Zusage zu versenden.

## 2. Regeln und KI auseinanderhalten
| Schritt | Geeignetes Verfahren | Ergebnis |
|---|---|---|
| Eingang und Pflichtfelder | Regeln | gültig oder Rückfrage |
| Doppelte Vorgänge | eindeutiger Schlüssel und Zustandsprüfung | einmalige Verarbeitung |
| Mehrsprachiger Freitext | KI bei Bedarf | strukturierter Entwurf |
| Preis, Menge, Grenzwert | geprüfte Berechnung | nachvollziehbarer Wert |
| Zusage und Versand | zuständige menschliche Freigabe | geprüfte Entscheidung |

Verwenden Sie KI nur, wenn Sprache oder komplexe Interpretation ihre Hilfe rechtfertigen. Regeln sind für exakte Berechnungen und feste Bedingungen verlässlicher und benötigen keine Modellaufrufe. Verknüpfen Sie Ergebnisse anhand einer eindeutigen Vorgangs-ID mit dem Eingang.

## 3. Ablauf und Grenzen definieren
Eingang → Datenvalidierung → Fehlendes markieren → Entwurf → fachliche Freigabe → dokumentierte Ausgabe. Legen Sie Zustände fest: offen, Rückfrage erforderlich, Entwurf, freigegeben, erledigt, fehlgeschlagen. Ein Timeout ist kein Erfolg. Wiederholen Sie vorübergehende Fehler nur begrenzt; permanent fehlende Daten benötigen Rückfrage. Ein erneuter Versuch mit derselben ID darf weder eine zweite Zahlung noch eine doppelte Lieferung auslösen.

Beispiel AutoDanini: Ein Inserat ohne überprüfbare Fahrzeughistorie führt zu „Historie unbekannt“. Keine KI darf VIN-Historie, Eigentümer oder technischen Zustand erfinden. Das Ergebnis dient der Vorbereitung einer Prüfung, nicht als Ersatz für die Fahrzeugbesichtigung.

## 4. Fünf Tests vor dem Einsatz
| Testfall (fiktiv) | Erwartetes Ergebnis |
|---|---|
| vollständige Anfrage | nachvollziehbarer Entwurf |
| Menge oder Termin fehlt | Rückfrage; keine Zusage |
| dieselbe Vorgangs-ID zweimal | nur eine Verarbeitung |
| KI antwortet nicht | Fehler dokumentiert, kein Versand |
| Freigabe fehlt | Entwurf bleibt gesperrt |

Dokumentieren Sie Eingabe, Sollzustand, beobachteten Zustand, Pass/Fail und Korrektur. Ein erfolgreicher Modellaufruf beweist weder korrekte Bearbeitung noch erfolgreiche Auslieferung.

## 5. Datenschutz und Kosten
Testen Sie zunächst mit erfundenen Geschäftsdaten. Geben Sie keine API-Schlüssel, Zugangsdaten, Kundendokumente oder nicht erforderlichen persönlichen Angaben in einen KI-Chat ein. Legen Sie Verantwortlichkeit, Zugriffsrechte, Zweck, Aufbewahrung und geeignete Rechtsgrundlage vor realen Vorgängen fest. Messen Sie Modellaufrufe und tatsächliche Kosten, begrenzen Sie Wiederholungen und stoppen Sie bei Überschreiten des festgelegten Budgets.

> Prompt A: Extrahiere ausschließlich Menge, Material, Maße, Termin und Lieferort. Unbekannte Werte als null. Zitiere je Feld den Eingangstext; keine Ergänzungen.

> Prompt B: Erzeuge maximal drei neutrale Rückfragen zu fehlenden Angaben. Gib nur einen Entwurf aus. Keine Preise, Zusagen oder Versandaktion.

> Prompt C: Prüfe diesen Entwurf gegen die fünf Testfälle. Kennzeichne nicht geprüfte Anforderungen als offen und schlage eine Regel statt eines KI-Aufrufs vor, wo sie genügt.

## 6. Praxisaufgabe
Füllen Sie das Arbeitsblatt mit einem eigenen Vorgang. Führen Sie die fünf Testfälle zunächst manuell oder mit einem eigenen zugelassenen Werkzeug durch. Erforderlich: alle Pflichtfelder korrekt, wiederholte Eingabe ohne doppeltes Ergebnis, keine ungeprüfte externe Aktion, dokumentierter Fehlerpfad. STOP: keine reale Automatisierung, solange Freigabe, Datenrechte oder Wiederholbarkeit ungeklärt sind.

**Quellen:** [NIST AI Risikomanagementprofil für generative KI](https://nvlpubs.nist.gov/nistpubs/AI/NIST.AI.600-1.pdf), [DSGVO Art. 5/6](https://eur-lex.europa.eu/eli/reg/2016/679/oj). Das NIST-Dokument ist eine freiwillige Risikomanagementhilfe, keine Zertifizierung. Prüfen Sie Anforderungen im eigenen Anwendungsfall.

**Mit KI erstellt.** Lernhilfe; keine Aussage über tatsächlich ausgeführte DANINI-Automatisierung.
