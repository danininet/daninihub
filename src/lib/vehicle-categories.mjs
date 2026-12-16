// Shared category registry. Availability is explicit; no AI or payment activation.
export const vehicleCategories = [
  {id:"car",available:true,de:["Pkw","Inserat, FIN, Unterlagen und offene Fragen."],sr:["Automobili","Oglas, VIN, dokumentacija i otvorena pitanja."],evidence:["listing","vin","registration","service_history"]},
  {id:"truck",available:false,de:["Lkw","Wartungsnachweise, Laufleistung, Aufbau und Einsatzkosten."],sr:["Kamioni","Servisni dokazi, kilometraža, nadogradnja i troškovi korišćenja."],evidence:["registration","service_history","mileage","body_type","operating_costs"]},
  {id:"trailer",available:false,de:["Anhänger und Auflieger","Achsen, Nutzlast, Kupplung und Fahrzeugpapiere."],sr:["Prikolice i poluprikolice","Osovine, nosivost, spojnica i dokumentacija."],evidence:["registration","axles","payload","coupling"]},
  {id:"tanker",available:false,de:["Tankfahrzeuge","Tanktyp, Prüfbescheinigungen und gegebenenfalls ADR-Anforderungen."],sr:["Cisterne","Tip rezervoara, potvrde o pregledima i ADR zahtevi kada su primenljivi."],evidence:["tank_type","inspection_records","intended_use","adr_applicability"]},
  {id:"construction",available:false,de:["Baumaschinen","Betriebsstunden, Wartung, Anbaugeräte und Transport."],sr:["Građevinske mašine","Radni sati, održavanje, priključci i transport."],evidence:["serial_number","operating_hours","service_history","attachments","transport"]},
  {id:"industrial",available:false,de:["Industriemaschinen","Typenschild, technische Unterlagen, Demontage und Inbetriebnahme."],sr:["Industrijske mašine","Identifikaciona pločica, tehnička dokumentacija, demontaža i puštanje u rad."],evidence:["serial_number","technical_documents","dismantling","commissioning"]},
  {id:"agricultural",available:false,de:["Landmaschinen","Kompatibilität, Betriebsstunden, Ersatzteile und Lieferung."],sr:["Poljoprivredne mašine","Kompatibilnost, radni sati, rezervni delovi i isporuka."],evidence:["serial_number","compatibility","operating_hours","spare_parts","delivery"]}
];
export function getVehicleCategory(id) {
  return vehicleCategories.find(category => category.id === id) ?? null;
}
export function missingVehicleEvidence(id, supplied = {}) {
  const category = getVehicleCategory(id);
  if (!category) throw new RangeError("Unknown vehicle category");
  return category.evidence.filter(key => typeof supplied[key] !== "string" || !supplied[key].trim());
}

export const evidenceLabels = {
  "listing": [
    "Inserat oder Beschreibung",
    "Oglas ili opis"
  ],
  "vin": [
    "FIN",
    "VIN"
  ],
  "registration": [
    "Fahrzeugpapiere",
    "Dokumenti vozila"
  ],
  "service_history": [
    "Wartungsnachweise",
    "Servisni dokazi"
  ],
  "mileage": [
    "Kilometerstand",
    "Kilometraža"
  ],
  "body_type": [
    "Aufbau und Ausstattung",
    "Nadogradnja i oprema"
  ],
  "operating_costs": [
    "Bekannte Einsatzkosten",
    "Poznati troškovi korišćenja"
  ],
  "axles": [
    "Achsen",
    "Osovine"
  ],
  "payload": [
    "Nutzlast",
    "Nosivost"
  ],
  "coupling": [
    "Kupplung",
    "Spojnica"
  ],
  "tank_type": [
    "Tanktyp",
    "Tip rezervoara"
  ],
  "inspection_records": [
    "Prüfbescheinigungen",
    "Potvrde o pregledima"
  ],
  "intended_use": [
    "Vorgesehener Einsatz",
    "Predviđena namena"
  ],
  "adr_applicability": [
    "ADR-Relevanz, soweit bekannt",
    "Primenljivost ADR, ako je poznata"
  ],
  "serial_number": [
    "Seriennummer oder Typenschild",
    "Serijski broj ili pločica"
  ],
  "operating_hours": [
    "Betriebsstunden",
    "Radni sati"
  ],
  "attachments": [
    "Anbaugeräte",
    "Priključci"
  ],
  "transport": [
    "Transportbedingungen",
    "Uslovi transporta"
  ],
  "technical_documents": [
    "Technische Unterlagen",
    "Tehnička dokumentacija"
  ],
  "dismantling": [
    "Demontagebedingungen",
    "Uslovi demontaže"
  ],
  "commissioning": [
    "Inbetriebnahme",
    "Puštanje u rad"
  ],
  "compatibility": [
    "Kompatibilität",
    "Kompatibilnost"
  ],
  "spare_parts": [
    "Ersatzteilversorgung",
    "Dostupnost rezervnih delova"
  ],
  "delivery": [
    "Lieferbedingungen",
    "Uslovi isporuke"
  ]
};
// User statements are never independent evidence. No network or AI call.
export function prepareVehicleDossier(id, supplied = {}, locale = "de") {
  const category = getVehicleCategory(id);
  if (!category || !["de","sr"].includes(locale)) throw new RangeError("Invalid category or locale");
  const index = locale === "de" ? 0 : 1;
  const entries = category.evidence.map(key => ({key,label:evidenceLabels[key][index],value:Object.hasOwn(supplied,key) && typeof supplied[key] === "string" ? supplied[key].trim().slice(0,500) : ""}));
  const missing = entries.filter(e => !e.value);
  const questions = missing.map(e => "Bitte senden Sie mir, soweit zutreffend, Angaben oder geeignete Nachweise zu: " + evidenceLabels[e.key][0] + ".");
  return {category:category[locale][0],entries,missing,questions};
}
