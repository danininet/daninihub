'use strict';

const { createImportOSStore } = require('./importos-store.js');
const { initializeAcademy } = require('./hostinger-academy-db.cjs');
const { sandboxLedger, initializeSandboxLedger } = require('./hostinger-sandbox-credit-ledger.cjs');
const { initializeSandboxCreditOrders } = require('./hostinger-sandbox-credit-orders.cjs');
const { createRfqSandboxCommerce } = require('./hostinger-rfq-sandbox-commerce.cjs');
const creditPath='/api/academy/rfq/credits';
const checkoutPath='/api/academy/rfq/checkout';
const capturePath='/api/academy/rfq/capture';
const commercePaths=new Set([creditPath,checkoutPath,capturePath]);
const HOST = 'gleaming-orangered-crow-58.hostingersite.com';
const ORIGIN = 'https://' + HOST;

const { publicDomainEnabled } = require('./hostinger-assets.cjs');
const validEmail = value => typeof value === 'string' && value.length <= 254 && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(value);

function academyContext(env, hostname) {
  const staging = hostname === HOST;
  if (!staging && !publicDomainEnabled(env, true, hostname)) return null;
  const origin = staging ? ORIGIN : 'https://daninihub.com';
  const recipients = String(staging ? env.MAIL_TEST_RECIPIENT || '' : env.HOSTINGER_ACADEMY_PUBLIC_INVITES || '').split(',').map(v=>v.trim().toLowerCase()).filter(validEmail);
  const secret = staging ? env.ACADEMY_AUTH_SECRET : env.HOSTINGER_ACADEMY_PUBLIC_SECRET;
  const enabled = (staging ? env.HOSTINGER_ACADEMY_TEST_ENABLED : env.HOSTINGER_ACADEMY_PUBLIC_ENABLED) === 'true' &&
    recipients.length > 0 && typeof secret === 'string' && secret.length >= 48 &&
    (staging || secret !== env.ACADEMY_AUTH_SECRET);
  return {production: !staging, origin, env: {
    ACADEMY_AUTH_ENABLED: enabled ? 'true' : 'false',
    // RFQ remains off unless separately approved; staging and live are independent.
    ACADEMY_RFQ_ENABLED: (staging ? env.HOSTINGER_RFQ_TEST_ENABLED : env.HOSTINGER_RFQ_PUBLIC_ENABLED) === 'true' ? 'true' : 'false',
    ACADEMY_INVITE_ONLY: 'true',
    ACADEMY_AUTH_SECRET: secret,
    MAIL_TEST_RECIPIENTS: recipients.join(','),
    SITE_ORIGIN: origin,
    // OTP delivery is invite-only, request-triggered, and independent of Business/B2B mail.
    BREVO_API_KEY: staging || env.HOSTINGER_ACADEMY_OTP_APPROVED === 'true' ? env.BREVO_API_KEY : undefined,
    DANINI_BREVO_SENDER: env.DANINI_BREVO_SENDER,
    DANINI_TURNSTILE_SITEKEY: env.DANINI_TURNSTILE_SITEKEY,
    DANINI_TURNSTILE_SECRET: env.DANINI_TURNSTILE_SECRET
  }};
}

// Separate initialization: a balance read never needs a provider or order table.
function createSandboxSchemaInitializer(pool) {
  let ledgerReady,ordersReady;
  function ledger() {
    return ledgerReady??=(async()=>initializeSandboxLedger(pool))().catch(error=>{ledgerReady=undefined;throw error;});
  }
  async function checkout() {
    await ledger();
    return ordersReady??=(async()=>initializeSandboxCreditOrders(pool))().catch(error=>{ordersReady=undefined;throw error;});
  }
  return {ledger,checkout};
}
function mountHostingerAcademy(app, express, env = process.env) {
  const { connectionOptions } = createImportOSStore({ env });
  async function connect(production) {
    const pool = require('mysql2/promise').createPool({
      ...connectionOptions, connectTimeout: 5000, connectionLimit: 5, queueLimit: 20
    });
    try {
      return { db: await initializeAcademy(pool, production), pool };
    } catch (error) {
      await pool.end().catch(() => {});
      throw error;
    }
  }
  const databases = new Map();
  const schemas=new WeakMap();
  function schemaFor(pool){
    if(!schemas.has(pool))schemas.set(pool,createSandboxSchemaInitializer(pool));
    return schemas.get(pool);
  }
  const parseBody = express.raw({ type: 'application/json', limit: 15000, inflate: false });
  const send = async (req, res) => {
    const ctx = academyContext(env, req.hostname);
    if (!ctx) return res.sendStatus(404);
    const academyEnv = ctx.env;
    try {
      const { academyRoute } = await import('./src/academy/routes.mjs');
      const { isConfigured } = await import('./src/academy/auth.mjs');
      if (!connectionOptions || !isConfigured({ ...academyEnv, DANINI_DB: true })) {
        return res.status(404).json({ error: 'not_found' });
      }
      const headers = new Headers();
      for (const name of ['origin', 'content-type', 'content-length', 'cookie']) {
        const value = req.get(name);
        if (value) headers.set(name, value);
      }
      const method = req.method === 'HEAD' ? 'GET' : req.method;
      const request = new Request(ctx.origin + req.path, { method, headers, ...(['GET','HEAD'].includes(method) ? {} : {body: req.body}) });
      if (!databases.has(ctx.production)) databases.set(ctx.production, connect(ctx.production).catch(error => { databases.delete(ctx.production); throw error; }));
      const { db, pool } = await databases.get(ctx.production);
      if (commercePaths.has(req.path)) {
        const { authenticate } = await import('./src/academy/auth.mjs');
        const actor = await authenticate(request, { ...academyEnv, DANINI_DB: db });
        // Never initialize payment tables or call a provider before session authentication.
        if (req.path === creditPath) {
          // The optional checkout panel is visible only with the explicit staging switch.
          const checkoutEnabled=env.HOSTINGER_RFQ_CHECKOUT_TEST_ENABLED==='true';
          await schemaFor(pool).ledger();
          if(checkoutEnabled) {
            createRfqSandboxCommerce({pool,env});
            await schemaFor(pool).checkout();
          }
          const balance = await sandboxLedger(pool, {enabled:true}).balance(actor);
          return res.set('Cache-Control','no-store').json({mode:'sandbox',balance,checkoutEnabled});
        }
        let body;
        try { body=JSON.parse(Buffer.isBuffer(req.body)?req.body.toString('utf8'):''); } catch { return res.status(400).json({error:'invalid_input'}); }
        if (!body||typeof body!=='object'||Array.isArray(body)) return res.status(400).json({error:'invalid_input'});
        const keys=Object.keys(body);
        if (req.path===checkoutPath ? keys.length!==0 : keys.length!==1||typeof body.reference!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.reference)) return res.status(400).json({error:'invalid_input'});
        const commerce=createRfqSandboxCommerce({pool,env});
        await schemaFor(pool).checkout();
        const result=req.path===checkoutPath?await commerce.createOrder(actor):await commerce.capture(actor,body.reference);
        return res.json({mode:'sandbox',...result});
      }
      const response = await academyRoute(request, { ...academyEnv, DANINI_DB: db });
      res.set(Object.fromEntries(response.headers));
      return res.status(response.status).send(await response.text());
    } catch (error) {
      if (commercePaths.has(req.path)) {
        res.set('Cache-Control','no-store');
        if (error.status===401) return res.status(401).json({error:'login_required'});
        if (error.message==='order_not_found') return res.status(404).json({error:'not_found'});
        if (['order_not_approved','invalid_order_state','payment_not_verified','capture_already_used','order_changed'].includes(error.message)) return res.status(409).json({error:'payment_not_confirmed'});
      }
      return res.status(503).json({ error: 'academy_service_unavailable' });
    }
  };
  app.all(/^\/api\/academy\/(?:config|auth\/(?:start|verify)|session|logout|account|rfq(?:\/(?:[0-9a-f-]{36}|credits|checkout|capture))?|projects(?:\/[0-9a-f-]{36}(?:\/export|\/steps\/[a-z_]+)?)?)$/, (req, res, next) => {
    const ctx = academyContext(env, req.hostname);
    if (!ctx) return res.sendStatus(404);
    if (commercePaths.has(req.path)) {
      res.set('Cache-Control','no-store');
      if (ctx.production || ctx.env.ACADEMY_RFQ_ENABLED !== 'true' || env.PAYPAL_ENV !== 'sandbox' || env.HOSTINGER_CREDIT_PAYMENT_TEST_ENABLED !== 'true' || env.HOSTINGER_RFQ_COMMERCE_TEST_ENABLED !== 'true') return res.sendStatus(404);
      if (req.path===creditPath) {
        if (!['GET','HEAD'].includes(req.method)) return res.sendStatus(405);
      } else {
        // Additional opt-in for provider calls; no production host can reach this branch.
        if (env.HOSTINGER_RFQ_CHECKOUT_TEST_ENABLED!=='true') return res.sendStatus(404);
        if (req.method!=='POST') return res.sendStatus(405);
        if (!/^application\/json(?:;|$)/i.test(req.get('content-type')||'')) return res.sendStatus(415);
      }
    }
    if (!['GET', 'HEAD', 'POST', 'PUT', 'DELETE'].includes(req.method)) return res.sendStatus(405);
    if (!['GET', 'HEAD'].includes(req.method) && req.get('origin') !== ctx.origin) {
      return res.status(403).json({ error: 'invalid_origin' });
    }
    return parseBody(req, res, error => {
      if (!error) return next();
      return res.status(error.status === 413 ? 413 : 400).json({
        error: error.status === 413 ? 'too_large' : 'invalid_body'
      });
    });
  }, send);
}

module.exports = { mountHostingerAcademy, academyContext, createSandboxSchemaInitializer };
