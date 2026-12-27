'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const net = require('node:net');
const {request} = require('node:http');
const {spawn} = require('node:child_process');

test('the packaged Hostinger entry serves the functional frontend in isolation', async t => {
  const release = fs.mkdtempSync(path.join(os.tmpdir(), 'danini-hostinger-release-'));
  fs.cpSync('hostinger-release', release, {recursive: true});
  const port = await new Promise((resolve, reject) => {
    const server = net.createServer().on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const value = server.address().port;
      server.close(() => resolve(value));
    });
  });
  const child = spawn(process.execPath, [path.join(release, 'hostinger-preview.cjs')], {
    cwd: os.tmpdir(), env: {...process.env, PORT: String(port), HOSTINGER_PUBLIC_DOMAIN_ENABLED: 'true'}, stdio: 'inherit',
  });
  t.after(() => { child.kill(); fs.rmSync(release, {recursive: true, force: true}); });
  const base = 'http://127.0.0.1:' + port;
  let health;
  for (let attempt = 0; attempt < 100; attempt++) {
    try { health = await fetch(base + '/health'); break; } catch {}
    if (child.exitCode !== null) break;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  assert.ok(health?.ok, 'the isolated runtime must start');
  assert.equal((await health.json()).assets, 'release-root');
  assert.equal(health.headers.get('x-danini-runtime'), 'hostinger-frontend');
  assert.match(health.headers.get('x-robots-tag'), /noindex/);
  const marker = await (await fetch(base + '/_danini/build.json')).json();
  assert.equal(marker.mode, 'production');
  assert.equal((await fetch(base + '/', {redirect: 'manual'})).status, 200);
  for (const lang of ['de', 'sr']) {
    const page = await fetch(base + '/' + lang + '/business/');
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-security-policy'), /form-action 'self'/);
    assert.match(page.headers.get('content-security-policy'), /https:\/\/challenges\.cloudflare\.com/);
    const html = await page.text();
    assert.doesNotMatch(html, /data-business-submit/);
    assert.match(html, /mailto:info@daninihub\.com\?subject=DANINI%20Business%20Produktfrage/);
    assert.match(html,/data-product-sku="RFQ-10"/);assert.match(html,/<div[^>]*data-offer-live[^>]*hidden/);assert.ok(html.includes(lang==='de'?'Online-Kauf derzeit nicht verfügbar':'Kupovina trenutno nije dostupna'));
    assert.ok(html.includes(lang === 'de' ? 'KI-GESTÜTZT' : 'AI KORIŠĆEN'), 'explicit AI disclosure');
  }
  for (const route of ['/api/health', '/portal/', '/operator/sandbox-checkout/', '/auto/admin.html', '/downloads/private.pdf', '/hostinger-preview.cjs',
    '/sr/pomoc-baric/', '/de/pomoc-baric/', '/materiali/danini-za-baric/vodic-sr.pdf',
    '/materiali/danini-za-baric/akademija-sr-de.pdf', '/materiali/danini-za-baric/kartica.webp']) {
    assert.equal((await fetch(base + route)).status, 404, route);
  }
  assert.equal((await fetch(base + '/api/intake', {method: 'POST'})).status, 405);
  const onHost = (host, route, method = 'GET') => new Promise((resolve, reject) => {
    const req = request(base + route, {method, headers: {host}}, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve({status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString()}));
      res.on('error', reject);
    });
    req.on('error', reject);
    req.end();
  });
  // The actual packaged artifact (not a /tmp-only CI build) serves AutoDanini
  // on exact hostnames without ever calling Hub routes or making it indexable.
  const autoHost = 'autodanini.de';
  const autoRoot = await onHost(autoHost, '/');
  assert.equal(autoRoot.status, 200);
  assert.match(autoRoot.text, /<h1>Angebot prüfen, bevor Sie anzahlen\.<\/h1>/);
  assert.match(autoRoot.text, /class="hero-price">29,00 €<\/strong>/);
  assert.match(autoRoot.text, /class="hero-result-card"/);
  assert.match(autoRoot.text, /href="sr\/" lang="sr"[^>]*>SR<\/a>/);
  assert.match(autoRoot.text, /id="sample-report"/);
  assert.match(autoRoot.text, /id="download-sample"/);
  assert.match(autoRoot.text, /id="download-list"/);
  assert.match(autoRoot.headers['x-robots-tag'], /noindex/);
  for (const locale of ['de', 'sr']) {
    const autoPage = await onHost(autoHost, '/' + locale + '/');
    assert.equal(autoPage.status, 200);
    assert.equal((autoPage.text.match(/data-sector=/g)||[]).length, 9);
    assert.match(autoPage.text, /noindex,nofollow/);
    assert.match(autoPage.text, /id="download-list"/);
    assert.match(autoPage.text, /id="download-sample"/);
    assert.match(autoPage.text, /class="hero-price">29,00 €<\/strong>/);
    assert.ok(autoPage.text.includes('href="../assets/autocheck-example-'+locale+'.pdf" download'));
    const pdf = await onHost(autoHost, '/assets/autocheck-example-'+locale+'.pdf');
    assert.equal(pdf.status, 200);
    assert.match(pdf.headers['content-type'], /^application\/pdf/i);
    assert.ok(pdf.text.startsWith('%PDF-'));
    assert.match(autoPage.headers['x-robots-tag'], /noindex/);
    assert.match(autoPage.headers['content-security-policy'], /form-action 'none'/);assert.match(autoPage.headers['content-security-policy'],/connect-src 'self' https:\/\/daninihub\.com;/);
    assert.equal((await onHost('www.autodanini.de', '/' + locale + '/')).status, 200);
  }
  assert.equal((await onHost(autoHost, '/sr?utm_source=qa')).headers.location, '/sr/?utm_source=qa');
  for (const name of ['style.css', 'interest.js', 'hero.webp', 'mark.svg', 'categories.webp', 'autocheck-preview-de.webp', 'autocheck-preview-sr.webp']) {
    assert.equal((await onHost(autoHost, '/assets/' + name)).status, 200, name);
  }
  assert.match((await onHost(autoHost, '/robots.txt')).text, /Disallow: \//);
  assert.match((await onHost(autoHost, '/sitemap.xml')).text, /https:\/\/autodanini\.de\/de\//);
  assert.equal(JSON.parse((await onHost(autoHost, '/_danini/build.json')).text).revision, marker.revision);
  for (const route of ['/api/health', '/portal/finance', '/de/business/', '/.autodanini-de/de/index.html', '/assets/not-a-real-file.js']) {
    assert.equal((await onHost(autoHost, route)).status, 404, route);
  }
  assert.equal((await onHost(autoHost, '/sr/', 'POST')).status, 405);
  for (const host of ['daninihub.com', 'localhost', 'autodanini.de.example.test']) {
    assert.equal((await onHost(host, '/.autodanini-de/de/index.html')).status, 404, host);
    assert.equal((await onHost(host, '/%2eautodanini-de/de/index.html')).status, 404, host);
  }
  const primary = 'daninihub.com';
  const www = 'www.daninihub.com';
  const redirect = await onHost(www, '/de/business/?source=test');
  assert.equal(redirect.status, 301);
  assert.equal(redirect.headers.location, 'https://daninihub.com/de/business/?source=test');
  assert.equal((await onHost(www, '/api/intake', 'POST')).status, 405);
  const robots = await onHost(primary, '/robots.txt');
  assert.match(robots.text, /Sitemap: https:\/\/daninihub\.com\/sitemap\.xml/);
  assert.match(robots.text, /^Disallow: \/portal$/m);
  assert.equal(robots.headers['x-robots-tag'], undefined);
  const sitemap = await onHost(primary, '/sitemap.xml');
  assert.equal(sitemap.status, 200);
  assert.match(sitemap.text, /https:\/\/daninihub\.com\/de\//);
  assert.match(sitemap.text, /https:\/\/daninihub\.com\/sr\//);
  assert.doesNotMatch(sitemap.text, /<loc>[^<]+\/(?:portal|operator|owner)\b/);
  for (const route of ['/de/business/', '/sr/business/', '/auto/']) {
    assert.equal((await onHost(primary, route)).status, 200, route);
  }
  // DEMO: verify the packaged first-party materials and public entry points.
  for (const lang of ['de', 'sr']) {
    const prefix = '/' + lang + '/';
    const material = lang === 'de' ? '/de/materialien/7-fragen-vor-der-anzahlung.txt' : '/sr/materiali/7-pitanja-pre-kapare.txt';
    const disclosure = lang === 'de' ? 'KI-GESTÜTZT' : 'AI KORIŠĆEN';
    const handout = await onHost(primary, material);
    assert.equal(handout.status, 200, material);
    assert.match(handout.headers['content-type'], /^text\/plain/i);
    assert.equal((handout.text.match(/^[1-7]\. /gm) || []).length, 7);
    assert.ok(handout.text.includes(lang === 'de' ? disclosure : 'izrađeno uz podršku AI'), 'handout AI disclosure');
    for (const slug of ['auto-check/', 'wissen/produkte/']) {
      const page = await onHost(primary, prefix + slug);
      assert.equal(page.status, 200);
      assert.ok(page.text.includes(material), 'first-party download link');
      assert.doesNotMatch(page.text, /danininet\.gumroad\.com/i);
    }
    const checklist = await onHost(primary, prefix + 'wissen/checkliste/');
    assert.equal(checklist.status, 200);
    assert.match(checklist.text, /class="cl-ai-note"/);
    assert.ok(checklist.text.includes(disclosure));
    const home = await onHost(primary, prefix);
    assert.equal(home.status, 200);
    assert.ok(home.text.includes(lang === 'de' ? 'derzeit ist keine Bestellung kostenpflichtiger Produkte möglich' : 'kupovina plaćenih proizvoda trenutno nije dostupna'));
    for (const slug of ['impressum/', 'datenschutz/', 'agb/', 'ai-transparenz/']) {
      assert.equal((await onHost(primary, prefix + slug)).status, 200, prefix + slug);
    }
  }
  for (const route of ['/admin.html', '/nalog.html', '/portal/', '/owner/', '/operator/sandbox-checkout/', '/hostinger-b2b-recovery.cjs']) {
    const privateRoute = await onHost(primary, route);
    assert.equal(privateRoute.status, 404, route);
    assert.match(privateRoute.headers['x-robots-tag'], /noindex/);
  }
  assert.ok(fs.existsSync(path.join(release, 'hostinger-b2b-recovery.cjs')));
  const operator = path.join(release, 'operator');
  assert.deepEqual(fs.readdirSync(operator), ['sandbox-checkout']);
  assert.deepEqual(fs.readdirSync(path.join(operator, 'sandbox-checkout')), ['index.html']);
  assert.match(fs.readFileSync(path.join(operator, 'sandbox-checkout', 'index.html'), 'utf8'), /noindex/);
});


test('production Academy OTP requires its own opt-in, not global outbound mail', () => {
  const {academyContext} = require('../hostinger-academy.cjs');
  const env = {
    HOSTINGER_PUBLIC_DOMAIN_ENABLED: 'true',
    HOSTINGER_ACADEMY_PUBLIC_ENABLED: 'true',
    HOSTINGER_ACADEMY_PUBLIC_SECRET: 'p'.repeat(48),
    ACADEMY_AUTH_SECRET: 's'.repeat(48),
    HOSTINGER_ACADEMY_PUBLIC_INVITES: 'owner@example.test',
    BREVO_API_KEY: 'synthetic-key-not-for-network',
    HOSTINGER_OUTBOUND_MAIL_APPROVED: 'false',
    MAIL_TEST_RECIPIENT: 'qa@example.test',
    HOSTINGER_ACADEMY_TEST_ENABLED: 'true',
  };
  const host = 'daninihub.com';
  assert.equal(academyContext(env, host).env.BREVO_API_KEY, undefined);
  assert.equal(academyContext({...env, HOSTINGER_OUTBOUND_MAIL_APPROVED: 'true'}, host).env.BREVO_API_KEY, undefined);
  const approved = {...env, HOSTINGER_ACADEMY_OTP_APPROVED: 'true'};
  const context = academyContext(approved, host);
  assert.equal(context.env.BREVO_API_KEY, env.BREVO_API_KEY);
  assert.equal(context.env.ACADEMY_AUTH_ENABLED, 'true');
  assert.equal(context.env.ACADEMY_INVITE_ONLY, 'true');
  assert.equal(context.env.MAIL_TEST_RECIPIENTS, 'owner@example.test');
  assert.equal(academyContext({...approved, HOSTINGER_ACADEMY_PUBLIC_INVITES: ''}, host).env.ACADEMY_AUTH_ENABLED, 'false');
  assert.equal(academyContext({...approved, HOSTINGER_PUBLIC_DOMAIN_ENABLED: 'false'}, host), null);
  assert.equal(academyContext(approved, 'www.daninihub.com'), null);
  assert.equal(academyContext(env, 'gleaming-orangered-crow-58.hostingersite.com').env.MAIL_TEST_RECIPIENTS, 'qa@example.test');
  const {businessContext} = require('../hostinger-business.cjs');
  assert.equal(businessContext(approved, host).env.BREVO_API_KEY, undefined);
});
