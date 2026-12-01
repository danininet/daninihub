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
    assert.match(await page.text(), /data-business-submit/);
  }
  for (const route of ['/api/health', '/portal/', '/operator/sandbox-checkout/', '/auto/admin.html', '/downloads/private.pdf', '/hostinger-preview.cjs']) {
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
  for (const route of ['/portal/', '/owner/', '/operator/sandbox-checkout/', '/hostinger-b2b-recovery.cjs']) {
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
