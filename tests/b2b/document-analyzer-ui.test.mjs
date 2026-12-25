import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';const read=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
test('document analyzer integrated with existing document center and closed by default',()=>{const page=read('src/pages/[locale]/wissen/dokumente.astro');const ui=read('src/components/DocumentAnalyzer.astro');assert.match(page,/<DocumentAnalyzer locale=\{locale\}/);assert.match(ui,/data-doc-controls hidden/);assert.match(ui,/data-doc-run disabled/);assert.match(ui,/akademija\/builder/);});
test('client uses existing authenticated routes, explicit test mode and safe text rendering',()=>{const c=read('src/lib/document-analyzer-client.mjs');assert.ok(c.includes('/api/academy/documents/status'));assert.ok(c.includes('/api/academy/documents/analyze'));assert.ok(c.includes('invited_test_only'));assert.ok(c.includes('textContent'));assert.ok(!c.includes('innerHTML'));assert.ok(!c.includes('localStorage'));assert.ok(c.includes('response.status===429'));assert.ok(c.includes("action:'danini-document'"));});
test('document center visibly separates free materials and legal drafts with explicit light surface',()=>{
 const page=read('src/pages/[locale]/wissen/dokumente.astro');
 const details=read('src/pages/[locale]/wissen/dokumente/[document].astro');
 const css=read('src/styles/global.css');
 assert.match(page,/class="section white document-center"/);
 assert.match(page,/data-document-free-materials/);
 assert.match(page,/DANINI-Arbeitsblatt-DE\.pdf/);
 assert.match(page,/DANINI-Radni-list-SR\.pdf/);
 assert.match(page,/7-fragen-vor-der-anzahlung\.txt/);
 assert.match(page,/7-pitanja-pre-kapare\.txt/);
 assert.match(details,/noindex=\{true\}/);
 assert.match(details,/window\.print\(\)/);
 // CSP script-src 'self' blocks inline event attributes, even on a native button.
 assert.doesNotMatch(details,/onclick=/);
 assert.match(details,/data-document-print/);
 assert.match(details,/addEventListener\("click",\(\)=>window\.print\(\)\)/);
 assert.match(css,/\.document-center[\s\S]{0,350}--danini-muted:\s*var\(--danini-muted-light\)/);
});
