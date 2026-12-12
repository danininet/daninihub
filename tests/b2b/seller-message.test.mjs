import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sellerQuestions,sellerMessage} from '../../src/lib/seller-message.mjs';
test('seven original questions unchanged and one explicit origin question',()=>{const source=readFileSync(new URL('../../public/de/materialien/7-fragen-vor-der-anzahlung.txt',import.meta.url),'utf8').split('\n').filter(l=>/^[1-7]\\. /.test(l));assert.deepEqual(sellerQuestions.slice(0,7).map(q=>q.question),source.map(l=>l.slice(3)));assert.match(sellerQuestions[7].question,/EUR\\.1/);});
test('only selected canonical questions, no duplicates or input injection',()=>{assert.equal(sellerMessage([]),'');assert.equal(sellerMessage(['3',99]),'');const text=sellerMessage([5,3,3,99]);assert.match(text,/FIN/);assert.match(text,/Wartungsnachweise/);assert.equal(text.split('FIN').length,2);assert.doesNotMatch(text,/Anzahlung verlangt/);assert.ok(text.indexOf('FIN')<text.indexOf('Wartungsnachweise'));});
