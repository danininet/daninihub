// Static orientation only: no inference, legal determination, or network calls.
export const markets = Object.freeze(['DE','AT','CH','RS','EU']);
export const topics = Object.freeze(['contracts','trade','tender','industry','services','digital','business']);
export const sources = [
  {
    "topic": "contracts",
    "markets": [
      "DE",
      "EU",
      "RS",
      "AT",
      "CH"
    ],
    "de": "Internationaler Warenkauf und Verträge",
    "sr": "Međunarodna kupoprodaja i ugovori",
    "authority": "UNCITRAL · CISG",
    "url": "https://uncitral.un.org/en/texts/salegoods/conventions/sale_of_goods/cisg",
    "checkDe": "Vertragsparteien, Warenbeschreibung, Liefer- und Zahlungsbedingungen, Rechtswahl und Streitbeilegung klären.",
    "checkSr": "Razjasniti ugovorne strane, opis robe, isporuku, plaćanje, merodavno pravo i rešavanje sporova."
  },
  {
    "topic": "trade",
    "markets": [
      "DE",
      "EU",
      "RS",
      "AT",
      "CH"
    ],
    "de": "Zoll, Ursprung und Marktzugang",
    "sr": "Carina, poreklo i pristup tržištu",
    "authority": "EU Access2Markets",
    "url": "https://trade.ec.europa.eu/access-to-markets/",
    "checkDe": "Warennummer, Herkunft, Bestimmungsland und vorhandene Ursprungsnachweise prüfen.",
    "checkSr": "Proveriti tarifni broj, poreklo, odredište i dostupne dokaze o poreklu."
  },
  {
    "topic": "trade",
    "markets": [
      "DE",
      "EU",
      "RS",
      "AT",
      "CH"
    ],
    "de": "Lieferbedingungen",
    "sr": "Uslovi isporuke",
    "authority": "ICC · Incoterms",
    "url": "https://iccwbo.org/business-solutions/incoterms-rules/",
    "checkDe": "Vereinbarte Regel, Ausgabe und benannten Ort dokumentieren.",
    "checkSr": "Evidentirati ugovoreno pravilo, izdanje i imenovano mesto."
  },
  {
    "topic": "tender",
    "markets": [
      "DE",
      "EU",
      "AT"
    ],
    "de": "Öffentliche Ausschreibungen",
    "sr": "Javne nabavke",
    "authority": "TED",
    "url": "https://ted.europa.eu/en/",
    "checkDe": "Bekanntmachung, Frist, Leistungsbeschreibung und Nachweise aus der konkreten Ausschreibung erfassen.",
    "checkSr": "Evidentirati objavu, rok, tehnički opis i dokaze iz konkretnog tendera."
  },
  {
    "topic": "tender",
    "markets": [
      "RS"
    ],
    "de": "Öffentliche Beschaffung in Serbien",
    "sr": "Javne nabavke u Srbiji",
    "authority": "Portal javnih nabavki",
    "url": "https://jnportal.ujn.gov.rs/",
    "checkDe": "Verfahrensunterlagen und aktuelle Fristen beim Auftraggeber prüfen.",
    "checkSr": "Proveriti dokumentaciju postupka i rokove kod naručioca."
  },
  {
    "topic": "industry",
    "markets": [
      "DE",
      "EU",
      "AT"
    ],
    "de": "Maschinen und technische Unterlagen",
    "sr": "Mašine i tehnička dokumentacija",
    "authority": "EUR-Lex",
    "url": "https://eur-lex.europa.eu/eli/reg/2023/1230/oj",
    "checkDe": "Maschinentyp, Baujahr, Einsatzort, Inverkehrbringen und vorhandene Konformitätsunterlagen erfassen; anwendbare Fassung und Übergangsregeln prüfen.",
    "checkSr": "Evidentirati tip mašine, godište, mesto upotrebe, stavljanje na tržište i dokumente o usaglašenosti; proveriti primenljivu verziju i prelazna pravila."
  },
  {
    "topic": "services",
    "markets": [
      "DE"
    ],
    "de": "Grenzüberschreitende Dienstleistungen",
    "sr": "Prekogranične usluge",
    "authority": "Gesetze im Internet · AEntG",
    "url": "https://www.gesetze-im-internet.de/aentg_2009/",
    "checkDe": "Tätigkeit, Einsatzort, Arbeitgeber, Personal und Einsatzdauer klären.",
    "checkSr": "Razjasniti delatnost, mesto rada, poslodavca, osoblje i trajanje angažovanja."
  },
  {
    "topic": "services",
    "markets": [
      "AT"
    ],
    "de": "Entsendung nach Österreich",
    "sr": "Upućivanje radnika u Austriju",
    "authority": "BMF · ZKO",
    "url": "https://www.bmf.gv.at/themen/betrugsbekaempfung/zentrale-koordinationsstelle.html",
    "checkDe": "Meldepflicht und erforderliche Unterlagen bei der zuständigen Stelle prüfen.",
    "checkSr": "Proveriti obavezu prijave i potrebne dokumente kod nadležnog organa."
  },
  {
    "topic": "services",
    "markets": [
      "CH"
    ],
    "de": "Dienstleistungen in der Schweiz",
    "sr": "Usluge u Švajcarskoj",
    "authority": "SEM",
    "url": "https://www.sem.admin.ch/de/meldeverfahren",
    "checkDe": "Aufenthalts- und Meldevoraussetzungen für den konkreten Einsatz prüfen.",
    "checkSr": "Proveriti uslove boravka i prijave za konkretan angažman."
  },
  {
    "topic": "digital",
    "markets": [
      "DE",
      "EU",
      "AT"
    ],
    "de": "Datenschutz und KI",
    "sr": "Zaštita podataka i AI",
    "authority": "EUR-Lex",
    "url": "https://eur-lex.europa.eu/",
    "checkDe": "Verarbeitungszweck, Datenarten, Rollen, Anbieter und anwendbare Vorschriften ermitteln.",
    "checkSr": "Utvrditi svrhu obrade, vrste podataka, uloge, pružaoce i primenljive propise."
  },
  {
    "topic": "business",
    "markets": [
      "DE"
    ],
    "de": "Unternehmensrecht und Verwaltung",
    "sr": "Poslovno pravo i administracija",
    "authority": "Gesetze im Internet",
    "url": "https://www.gesetze-im-internet.de/",
    "checkDe": "Rechtsform, Tätigkeit und zuständige Behörden klären.",
    "checkSr": "Razjasniti pravnu formu, delatnost i nadležne organe."
  },
  {
    "topic": "business",
    "markets": [
      "RS"
    ],
    "de": "Unternehmensregistrierung",
    "sr": "Registracija poslovanja",
    "authority": "APR",
    "url": "https://www.apr.gov.rs/",
    "checkDe": "Registrierung, Tätigkeit und zuständige Stellen prüfen.",
    "checkSr": "Proveriti registraciju, delatnost i nadležne organe."
  },
  {
    "topic": "trade",
    "markets": [
      "DE",
      "EU",
      "AT"
    ],
    "de": "CBAM und Einfuhranforderungen",
    "sr": "CBAM i uvozni zahtevi",
    "authority": "Europäische Kommission",
    "url": "https://taxation-customs.ec.europa.eu/carbon-border-adjustment-mechanism_en",
    "checkDe": "Produkt, Zolltarifnummer, Menge und Importeur erfassen; aktuelle Anforderungen prüfen.",
    "checkSr": "Evidentirati proizvod, tarifni broj, količinu i uvoznika; proveriti aktuelne zahteve."
  }
];
export function selectSources(market,topic){
 if(!markets.includes(market)||!topics.includes(topic))return [];
 return sources.filter(s=>s.topic===topic&&s.markets.includes(market));
}
