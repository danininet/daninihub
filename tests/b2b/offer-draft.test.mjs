import test from 'node:test';
import assert from 'node:assert/strict';
import {offerDraft} from '../../src/lib/offer-draft.mjs';
test('offer totals and German draft',()=>{const r=offerDraft('Montage','20','45','100');assert.match(r.total,/1\.000,00/);assert.match(r.text,/Montage/);});
test('decimal comma and cent rounding',()=>{assert.match(offerDraft('Montage','1,25','10,01','0').total,/12,51/);});
test('reject invalid amounts and missing description',()=>{for(const a of [['','1','2','0'],['x','0','2','0'],['x','1','-2','0'],['x','1','Infinity','0'],['x','1','2',''],['x','1e2','2','0']])assert.equal(offerDraft(...a),null);});
test('100 units by Friday without a price asks for product and destination, not a zero offer',()=>{
  const r=offerDraft('','100','','0',{requestedDate:'Freitag'});
  assert.equal(r?.kind,'clarification');
  assert.equal(r.total,null);
  assert.match(r.text,/Artikelnummer.*Zeichnungsstand/);
  assert.match(r.text,/Lieferort/);
  assert.match(r.text,/Freitag/);
  assert.match(r.text,/Wir prüfen, ob der Termin möglich ist/);
  assert.doesNotMatch(r.text,/€|Einzelpreis|Gesamtbetrag|wir liefern/i);
});
test('does not ask again for known article, destination or requested date',()=>{
  const r=offerDraft('Rohrschelle A4','100','','0',{destination:'Köln',requestedDate:'Freitag'});
  assert.equal(r?.kind,'clarification');
  assert.doesNotMatch(r.text,/Artikelnummer|Lieferort|gewünschten Liefertermin mitzuteilen|€/);
});
test('only an explicitly entered zero produces a zero offer',()=>{
  assert.equal(offerDraft('Montage','1','0','0')?.kind,'offer');
  assert.equal(offerDraft('Montage','1','-2','0'),null);
  assert.equal(offerDraft('','','','0'),null);
});
test('priced MP-042 RFQ keeps destination and requested date without promising delivery',()=>{
 const r=offerDraft('CNC-Teil MP-042','120','8,40','32',{destination:'Dortmund',requestedDate:'22.01.2027'});
 assert.equal(r.kind,'offer');assert.match(r.total,/1\.040,00/);
 assert.match(r.text,/Lieferort \(angefragt\): Dortmund/);
 assert.match(r.text,/Gewünschter Liefertermin \(nicht bestätigt\): 22\.01\.2027/);
 assert.match(r.text,/noch abzustimmen/);
});
test('unpriced RFQ carries known article and location but never a price or promise',()=>{
 const r=offerDraft('CNC-Teil MP-042','120','','0',{destination:'Dortmund',requestedDate:'22.01.2027'});
 assert.equal(r.kind,'clarification');assert.equal(r.total,null);
 assert.match(r.text,/MP-042/);assert.match(r.text,/Zielort: Dortmund/);assert.match(r.text,/22\.01\.2027/);
 assert.doesNotMatch(r.text,/Gesamtbetrag|Einzelpreis|€|wir liefern/i);
});
