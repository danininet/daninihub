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
