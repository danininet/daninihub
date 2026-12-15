import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(path, 'utf8');
test('Bilingual tools expose help for sign-in, PDF and draft without sign-in', () => {
 const base = read('src/layouts/Base.astro');
 const footer = read('src/components/Footer.astro');
 const help = read('src/pages/[locale]/support.astro');
 assert.match(footer, /support\//);
 assert.match(base, /slug === "akademija\/builder" \? "login"/);
 assert.match(base, /slug === "business" \? "draft"/);
 assert.match(base, /slug === "wissen\/checkliste" \? "pdf"/);
 assert.match(help, /return \["de", "sr"\]/);
 for(const key of ["login","pdf","draft"]) assert.ok(help.includes('key:"'+key+'"'));
 assert.match(help, /mailto:info@daninihub\.com\?subject=/);
 assert.doesNotMatch(help, /[?&]body=|<form\b|\bfetch\s*\(|sendBeacon|location\.search/);
});
