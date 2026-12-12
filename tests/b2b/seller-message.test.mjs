import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sellerQuestions,sellerMessage} from '../../src/lib/seller-message.mjs';
test('seven original questions unchanged and one explicit origin question',()=>{const source=readFileSync(new URL('../../public/de/materialien/7-fragen-vor-der-anzahlung.txt',import.meta.url),'utf8').split('\n').filter(l=>/^[1-7]\. /.test(l));assert.equal(source.length,7);assert.deepEqual(sellerQuestions.slice(0,7).map(q=>q.question),source.map(l=>l.slice(3)));assert.match(sellerQuestions[7].question,/EUR\.1/);});
test('only selected canonical questions, no duplicates or input injection',()=>{assert.equal(sellerMessage([]),'');assert.equal(sellerMessage(['3',99]),'');const text=sellerMessage([5,3,3,99]);assert.match(text,/FIN/);assert.match(text,/Wartungsnachweise/);assert.equal(text.split('FIN').length,2);assert.doesNotMatch(text,/Anzahlung verlangt/);assert.ok(text.indexOf('FIN')<text.indexOf('Wartungsnachweise'));});
test('all seven standard questions in order; Serbia question stays optional',()=>{const text=sellerMessage([1,2,3,4,5,6,7]);for(const q of sellerQuestions.slice(0,7))assert.ok(text.includes(q.question));assert.ok(!text.includes(sellerQuestions[7].question));assert.ok(sellerMessage([8]).includes(sellerQuestions[7].question));});
