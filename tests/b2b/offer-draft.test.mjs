import test from 'node:test';
import assert from 'node:assert/strict';
import {offerDraft} from '../../src/lib/offer-draft.mjs';
test('offer totals and German draft',()=>{const r=offerDraft('Montage','20','45','100');assert.match(r.total,/1\.000,00/);assert.match(r.text,/Montage/);});
test('decimal comma and cent rounding',()=>{assert.match(offerDraft('Montage','1,25','10,01','0').total,/12,51/);});
test('reject invalid amounts and missing description',()=>{for(const a of [['','1','2','0'],['x','0','2','0'],['x','1','-2','0'],['x','1','Infinity','0'],['x','1','2',''],['x','1e2','2','0']])assert.equal(offerDraft(...a),null);});
