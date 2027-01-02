'use strict';
// Serve the Hostinger visual preview or functional frontend.
const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const {resolveAssets, readRedirects, publicDomainEnabled} = require('./hostinger-assets.cjs');
const {createStagingHealth} = require('./hostinger-staging-health.cjs');
const app = express();
const assets = resolveAssets();
const dist = assets?.directory;
const redirects = assets ? readRedirects(dist) : new Map();
const functionalFrontend = assets?.mode === 'production';
if (functionalFrontend) require('./hostinger-runtime-env.cjs').loadRuntimeEnv(__dirname);
const runtime = functionalFrontend ? 'hostinger-frontend' : 'hostinger-preview';
const mode = functionalFrontend ? 'functional-frontend' : 'visual-preview';
const robots = 'noindex, nofollow, noarchive';
const publicHost = req => publicDomainEnabled(process.env, functionalFrontend, req.hostname);
const frontendCsp = "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self' https://challenges.cloudflare.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";

app.disable('x-powered-by');
// Exact-host isolation must run before ANY Hub-specific API, portal or static routes.
app.use(require('./hostinger-autodanini-de.cjs').createAutoDaniniDomain({directory: dist, production: functionalFrontend}));
// Mount only exact Gmail endpoints. All other preview backend guards stay intact.
if (functionalFrontend) {
  const gmail = require('./hostinger-native-gmail.cjs').createNativeGmail();
  app.get('/portal/finance', require('./hostinger-owner-finance.cjs').createOwnerFinance());
  app.get('/portal/core', require('./hostinger-owner-core.cjs').createOwnerCorePage());
  app.post('/portal/core/execute', express.json({limit:65536,strict:true}), require('./hostinger-owner-core.cjs').createOwnerCoreDispatch({stagingConfigured:()=>b2bStagingConfigured?.()===true}));
  app.get('/portal/gmail-intake', gmail);
  app.post('/portal/gmail-intake/poll', express.json({limit:1000,strict:true}), gmail);
}
// Keep the listener alive on a bad release so health reports the actual failure.
// Log only release metadata, never environment values, secrets, or requests.
console.log(JSON.stringify({event:'hostinger_start',mode,node:process.versions.node,assets:assets?.layout || 'missing'}));
app.use((req,res,next)=>{
  res.set({'X-DANINI-Runtime':runtime,'X-Robots-Tag':robots,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Permissions-Policy':'camera=(), microphone=(), geolocation=()','Referrer-Policy':functionalFrontend ? 'strict-origin-when-cross-origin' : 'no-referrer'});
  if (publicHost(req) && ['GET','HEAD'].includes(req.method) && /^(?:\/$|\/(?:de|sr|auto)(?:\/|$)|\/sitemap\.xml$|\/robots\.txt$)/.test(req.path) && !/(?:^|\/)(?:api|portal|owner|operator|admin|nalog|private)(?:\/|\.|$)/i.test(req.path)) {
    // Remove only the staging-wide tag after a successful public response; private routes keep their own protection.
    const writeHead = res.writeHead;
    res.writeHead = function(status, ...args) {
      if (status >= 200 && status < 400 && res.getHeader('X-Robots-Tag') === robots) res.removeHeader('X-Robots-Tag');
      return writeHead.call(this, status, ...args);
    };
  }
  if (!functionalFrontend) res.set('Content-Security-Policy',"form-action 'none'; connect-src 'self'; frame-ancestors 'none'");
  next();
});
app.use((req,res,next)=>{
  if (req.hostname!=='www.daninihub.com'||!publicDomainEnabled(process.env,functionalFrontend,'daninihub.com')) return next();
  if (!['GET','HEAD'].includes(req.method)) return res.sendStatus(405);
  if (!req.originalUrl.startsWith('/')||req.originalUrl.startsWith('//')||/[\\\x00-\x20]/.test(req.originalUrl)) return res.sendStatus(400);
  return res.redirect(301,'https://daninihub.com'+req.originalUrl);
});
const b2bStagingConfigured = functionalFrontend
  ? require('./hostinger-b2b-runtime.cjs').mountHostingerB2B(app, express)
  : undefined;
const stagingHealth = createStagingHealth({enabled:process.env.DANINI_STAGING_HEALTH === 'true',configured:b2bStagingConfigured});
if (functionalFrontend) require('./hostinger-business.cjs').mountHostingerBusiness(app, express);
if (functionalFrontend) require('./hostinger-academy.cjs').mountHostingerAcademy(app, express);
if (functionalFrontend) require('./hostinger-ai-runtime.cjs').mountHostingerAI(app, express);
if (functionalFrontend) require('./hostinger-native-digital.cjs').mountHostingerDigital(app, express, dist);
app.use((req,res,next)=>{
  if (!['GET','HEAD'].includes(req.method)) return res.status(405).json({error:'frontend_read_only'});
  let decoded;
  try { decoded = decodeURIComponent(req.path); } catch { return res.sendStatus(400); }
  if (/[%\\\x00-\x1f]/.test(decoded) || decoded.startsWith('//') || decoded.split('/').some(part => part === '.' || part === '..')) return res.sendStatus(400);
  if (/^\/(api|portal|owner|operator)(\/|\.|$)/i.test(decoded)) return res.status(functionalFrontend ? 404 : 503).json({error:'frontend_backend_disabled'});
  if (/(^|\/)(admin|nalog|private)(\.html|\/|$)/i.test(decoded) || decoded.split('/').some(part=>part.startsWith('.')) || /^\/_(headers|redirects)$/.test(decoded) || (/^\/downloads(?:\/|$)/i.test(decoded) && !decoded.startsWith('/downloads/akademija/')) || /\.cjs$/i.test(decoded)) return res.sendStatus(404);
  if (functionalFrontend && /^\/(de|sr)(\/|$)/.test(decoded)) res.set('Content-Security-Policy',frontendCsp);
  next();
});
app.get('/health',(_req,res)=>res.status(assets?200:503).json({ok:!!assets,mode,backend:false,assets:assets?.layout || 'missing'}));
app.get('/health/staging',(req,res)=>{
  if (req.originalUrl !== '/health/staging') return res.sendStatus(400);
  const result = stagingHealth();
  res.status(result.ok?200:503).json(result);
});
app.get('/robots.txt',(req,res)=>{
  if (publicHost(req)) return res.type('text/plain').send('User-agent: *\nDisallow: /api/\nDisallow: /portal\nDisallow: /operator\nDisallow: /owner\nSitemap: https://daninihub.com/sitemap.xml\n');
  return res.type('text/plain').send('User-agent: *\nDisallow: /\n');
});
if (!functionalFrontend) app.get('/',(_req,res)=>res.redirect(302,'/de/'));
app.use((req,res,next)=>{
  if (!assets) return res.status(503).json({error:'preview_assets_missing'});
  const redirect = redirects.get(req.path);
  if (redirect) return res.redirect(301, redirect + (req.url.includes('?')?req.url.slice(req.url.indexOf('?')):''));
  // Keep the historical /auto/name/ URL contract for exported name.html pages.
  if (/^\/auto\/[a-z0-9-]+\/$/.test(req.path)) {
    const file=path.join(dist,req.path.slice(0,-1)+'.html');
    if(fs.existsSync(file))return res.sendFile(file);
  }
  next();
});
if (assets) app.use(express.static(dist,{index:'index.html',extensions:['html'],dotfiles:'deny'}));
app.use((_req,res)=>res.sendStatus(404));
const port=Number(process.env.PORT||4242);
if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Invalid PORT');
app.listen(port,'0.0.0.0',()=>{
  if (functionalFrontend && process.env.DANINI_GMAIL_STAGING_CHECK === 'true') {
    const {checkNativeGmailStaging} = require('./hostinger-native-gmail.cjs');
    void checkNativeGmailStaging().then(result=>console.log(JSON.stringify(result)),()=>{
      console.log(JSON.stringify({event:'gmail_staging_check', gmail:'unavailable'}));
    });
  }
});

