import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { legal } from '../../src/lib/legal.ts';

test('existing DE/SR legal routes preserved and three paired legal pages added', () => {
  const keys=['impressum','datenschutz','agb','ai-transparenz','vertrauen','verbraucherinformationen','cookies'];
  for (const locale of ['de','sr']) {
    assert.deepEqual(Object.keys(legal[locale]).sort(), [...keys].sort());
    for (const key of keys) {
      const page=legal[locale][key];
      assert.ok(page.title && page.sections.length >= 4);
      for (const section of page.sections) assert.ok(section.length===2 && section.every(x=>typeof x==='string' && x.trim()));
    }
  }
  const route=readFileSync('src/pages/[locale]/[legal].astro','utf8');
  assert.match(route,/Object\.keys\(legal\.de\)/);
  const footer=readFileSync('src/components/Footer.astro','utf8');
  for (const key of keys) assert.ok(footer.includes('/'+key+'/'));
});
test('consumer and trust content do not enable paid transactions or invent guarantees', () => {
  const de=JSON.stringify(legal.de.verbraucherinformationen);
  const sr=JSON.stringify(legal.sr.verbraucherinformationen);
  assert.match(de,/keine kostenpflichtigen Bestellungen/);
  assert.match(sr,/ne prihvataju plaćene narudžbine/);
  assert.match(JSON.stringify(legal.de.vertrauen),/keine.*Geld-zurück-Garantie/);
  assert.match(JSON.stringify(legal.sr.vertrauen),/ne nudimo dodatnu komercijalnu garanciju/);
  assert.doesNotMatch(JSON.stringify(legal.de['ai-transparenz']),/Generative KI wird erst/);
  assert.doesNotMatch(JSON.stringify(legal.sr['ai-transparenz']),/Generativni AI je isključen/);
});
