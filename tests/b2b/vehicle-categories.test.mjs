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
