# DANINI ontology core — v1.0

Status: CODE, pending CI and integration. Not a live verification service.

## Shared vocabulary
Entity, Claim, Evidence, Verification, Risk, Decision, Task, Permission.
Statuses: VERIFIED, CLAIMED, UNKNOWN, CONFLICT, NOT_APPLICABLE.
A structurally complete review record is not proof of authenticity. Only authorized reviewers may establish trusted verification states; public submissions and AI output must remain claims until independently reviewed.

## Existing domain mapping
- AutoDanini: vehicle, seller, buyer, listing, document, deposit; initial pre-deposit rule evaluator.
- Business: company, inquiry, process, document, offer, obligation.
- Academy: learner, lesson, skill, exercise, assessment.
- Wissen: topic, concept, definition, article, source, reference.
- Commerce: product, customer, order, payment, delivery.
- Marketing: audience, problem, content, channel, campaign, conversion.
- Operations: task, permission, tool, execution, review, result.

Only AutoDanini has executable domain rules in this change. Other domain vocabularies are initial definitions.

## AutoDanini Germany
Five required checks: seller identity, authority to sell, VIN consistency, documents, payment recipient. Contradictions or credible fraud warnings yield STOP; unconfirmed required checks yield HOLD; completed preliminary checks yield VISIT; a documented inspection yields HUMAN_REVIEW. No branch authorizes payment. Up to three localized questions per HOLD.

## Academy exercise (SR)
Cilj: kupovina polovnog vozila u Nemačkoj pre puta i kapare. Razvrstaj podatke iz oglasa na tvrdnje, dokaze, nepoznanice i kontradikcije. Modeluj odnose prodavac–oglas–vozilo–dokument. Primeni pravila na sintetički slučaj, navedi tri naredna pitanja i objasni ograničenja. Ne unositi stvarne lične podatke.

## Akademie-Übung (DE)
Ziel: Gebrauchtwagenkauf in Deutschland vor Anreise und Anzahlung. Unterscheide Aussagen, Belege, offene Punkte und Widersprüche. Modelliere die Beziehungen zwischen Verkäufer, Inserat, Fahrzeug und Dokument. Wende die Regeln auf einen fiktiven Fall an, formuliere höchstens drei Rückfragen und erläutere die Grenzen. Keine echten personenbezogenen Daten eingeben.

## Integration boundary
No API route, database schema, AI spending, payment, mail, public deployment or configuration changes. Do not feed untrusted user verification flags into the evaluator as authoritative review. Next integration requires review of existing intake contracts and authenticated evidence workflow. This is a lightweight domain model, not a formal OWL/SHACL reasoner.

Standards for further education: https://www.w3.org/TR/rdf11-concepts/ ; https://www.w3.org/TR/owl2-overview/ ; https://www.w3.org/TR/shacl/ .
