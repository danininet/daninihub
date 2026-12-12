export const sellerQuestions = [
  {
    "id": 1,
    "de": "Verfügbarkeit",
    "sr": "Dostupnost vozila",
    "question": "Ist das Fahrzeug noch verfügbar, und können wir einen Besichtigungstermin vereinbaren?"
  },
  {
    "id": 2,
    "de": "Verkaufsberechtigung",
    "sr": "Pravo prodaje",
    "question": "Verkaufen Sie als Eigentümer, Händler oder im Auftrag einer anderen Person? Wie lässt sich Ihre Verkaufsberechtigung nachvollziehen?"
  },
  {
    "id": 3,
    "de": "FIN / Fahrzeugdaten",
    "sr": "VIN / podaci vozila",
    "question": "Können Sie mir die FIN und die relevanten Fahrzeugdaten schriftlich bestätigen?"
  },
  {
    "id": 4,
    "de": "Schäden und Reparaturen",
    "sr": "Oštećenja i popravke",
    "question": "Welche Unfallschäden, Reparaturen, bekannten Mängel oder Veränderungen sind Ihnen bekannt?"
  },
  {
    "id": 5,
    "de": "Unterlagen und Wartung",
    "sr": "Dokumentacija i servis",
    "question": "Welche Zulassungsunterlagen, HU-Berichte und Wartungsnachweise liegen vor? Können wir die Originale bei der Besichtigung prüfen?"
  },
  {
    "id": 6,
    "de": "Unabhängige Prüfung",
    "sr": "Nezavisan pregled",
    "question": "Ist eine unabhängige technische Prüfung vor dem Kauf möglich?"
  },
  {
    "id": 7,
    "de": "Anzahlung und Rückzahlung",
    "sr": "Kapara i povrat",
    "question": "Wird eine Anzahlung verlangt? Wenn ja, an wen, in welcher Höhe und unter welchen schriftlichen Bedingungen einschließlich einer möglichen Rückzahlung?"
  },
  {
    "id": 8,
    "de": "Präferenzursprung für Serbien",
    "sr": "Preferencijalno poreklo za Srbiju",
    "question": "Ist für die Ausfuhr nach Serbien ein geeigneter Präferenzursprungsnachweis verfügbar, zum Beispiel eine EUR.1 oder eine zulässige Ursprungserklärung? Können Sie vor dem Kauf klären, welcher Nachweis vorgelegt werden kann?"
  }
];
export function sellerMessage(ids){
 const selected=new Set(Array.isArray(ids)?ids:[]);
 const questions=sellerQuestions.filter(q=>selected.has(q.id));
 return questions.length ? ['Guten Tag,','ich interessiere mich für Ihr Fahrzeug. Vor einer Besichtigung oder Anzahlung hätte ich folgende Fragen:',questions.map((q,i)=>(i+1)+'. '+q.question).join('\n\n'),'Vielen Dank im Voraus.\nMit freundlichen Grüßen'].join('\n\n') : '';
}
