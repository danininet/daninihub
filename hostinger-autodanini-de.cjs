'use strict';
// A separate, read-only release candidate. Never fall through to Hub APIs on
// the AutoDanini hostname, and never expose its internal bundle via Hub URLs.
const fs = require('node:fs');
const path = require('node:path');
const AUTO_RELEASE_DIR = '.autodanini-de';
const HOSTS = new Set(['autodanini.de', 'www.autodanini.de']);
const FILES = new Map([
  ['/', 'index.html'], ['/de/', 'de/index.html'], ['/sr/', 'sr/index.html'],
  ['/assets/hero.webp', 'assets/hero.webp'], ['/assets/mark.svg', 'assets/mark.svg'],
  ['/assets/style.css', 'assets/style.css'], ['/assets/interest.js', 'assets/interest.js'],
  ['/assets/autocheck-example-de.pdf', 'assets/autocheck-example-de.pdf'],
  ['/assets/autocheck-example-sr.pdf', 'assets/autocheck-example-sr.pdf'],
  ['/assets/categories.webp', 'assets/categories.webp'],
  ['/assets/autocheck-preview-de.webp', 'assets/autocheck-preview-de.webp'],
  ['/assets/autocheck-preview-sr.webp', 'assets/autocheck-preview-sr.webp'],
  ['/robots.txt', 'robots.txt'], ['/sitemap.xml', 'sitemap.xml'],
  ['/_danini/build.json', '_danini/build.json'],
]);
function createAutoDaniniDomain({directory, production}) {
  const bundle = directory && path.join(directory, AUTO_RELEASE_DIR);
  return function autoDaniniDomain(req, res, next) {
    if (!HOSTS.has(String(req.hostname || '').toLowerCase())) return next();
    res.set({
      'X-DANINI-Runtime': 'autodanini-de-release-candidate',
      'X-Robots-Tag': 'noindex, nofollow, noarchive',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self' https://daninihub.com; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    });
    if (!['GET', 'HEAD'].includes(req.method)) return res.sendStatus(405);
    if (!production || !bundle) return res.sendStatus(503);
    if (req.path === '/de' || req.path === '/sr') {
      const queryIndex = req.originalUrl.indexOf('?');
      const query = queryIndex < 0 ? '' : req.originalUrl.slice(queryIndex);
      if (/[\x00-\x20\\]/.test(query)) return res.sendStatus(400);
      return res.redirect(308, req.path + '/' + query);
    }
    const file = FILES.get(req.path);
    if (!file) return res.sendStatus(404);
    if (!fs.existsSync(path.join(bundle, file))) return res.sendStatus(503);
    return res.sendFile(file, {root: bundle, dotfiles: 'allow', cacheControl: false}, err => {
      if (!err) return;
      if (res.headersSent) return res.end();
      return res.sendStatus(err.status === 404 ? 503 : 500);
    });
  };
}
module.exports = {AUTO_RELEASE_DIR, createAutoDaniniDomain};
