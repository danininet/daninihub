import test from "node:test";
import assert from "node:assert/strict";
import {vehicleCategories,getVehicleCategory,missingVehicleEvidence} from "../../src/lib/vehicle-categories.mjs";
test("seven unique bilingual categories; only car is available",()=>{
 assert.equal(vehicleCategories.length,7);
 assert.equal(new Set(vehicleCategories.map(c=>c.id)).size,7);
 assert.deepEqual(vehicleCategories.filter(c=>c.available).map(c=>c.id),["car"]);
 for(const c of vehicleCategories){assert.equal(c.de.length,2);assert.equal(c.sr.length,2);assert.ok(c.evidence.length);}
});
test("missing evidence is not treated as verified",()=>{
 assert.ok(missingVehicleEvidence("truck",{mileage:"",registration:"provided"}).includes("mileage"));
 assert.ok(!missingVehicleEvidence("truck",{registration:"provided"}).includes("registration"));
 assert.equal(getVehicleCategory("unknown"),null);
 assert.throws(()=>missingVehicleEvidence("unknown"),RangeError);
});

import {prepareVehicleDossier,evidenceLabels} from "../../src/lib/vehicle-categories.mjs";
test("all categories generate bilingual dossiers and German questions without verification claims",()=>{
 for(const c of vehicleCategories){for(const locale of ["de","sr"]){const d=prepareVehicleDossier(c.id,{},locale);assert.equal(d.missing.length,c.evidence.length);assert.equal(d.questions.length,c.evidence.length);assert.ok(d.questions.every(q=>q.startsWith("Bitte")));assert.ok(c.evidence.every(k=>evidenceLabels[k].length===2));}}
});
test("dossier isolates categories, bounds input and distinguishes missing from supplied",()=>{
 const d=prepareVehicleDossier("truck",{mileage:" 123000 ",registration:" ",vin:"ignored",body_type:"x".repeat(900)},"sr");
 assert.equal(d.entries.find(e=>e.key==="mileage").value,"123000");assert.equal(d.entries.find(e=>e.key==="body_type").value.length,500);assert.ok(d.missing.some(e=>e.key==="registration"));assert.ok(!d.entries.some(e=>e.key==="vin"));assert.throws(()=>prepareVehicleDossier("truck",{},"en"),RangeError);
});
