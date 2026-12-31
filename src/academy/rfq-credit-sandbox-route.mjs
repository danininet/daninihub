import {checkoutVatConfigured} from '../../core/commercial-vat.mjs';
import catalogPrices from '../../core/commercial-prices.json' with {type:'json'};
// Stripe TEST-only RFQ-10 purchase + consumption. Existing Academy session,
// Stripe verification, InnoDB order and credit tables; no new account system.
import {isConfigured} from './auth.mjs';
import {rfqCreditPrepared,runSandboxRfqProduct} from '../../core/rfq-sandbox-product.mjs';
import ledger from '../../hostinger-sandbox-credit-ledger.cjs';
import {STAGING_ORIGIN,sandboxOrigin,sandboxActor,verifiedSandboxCheckout,verifiedSandboxWebhook,sandboxJSON,sandboxErrorResponse,commercialPublicConfig} from './autocheck-sandbox-route.mjs';
export {STAGING_ORIGIN};
const P='/api/academy/rfq-credit/';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const headers={'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-frame-options':'DENY','x-robots-tag':'noindex, nofollow'};
const result=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
const error=(status,code)=>result({error:code},status);
const exact=(x,keys)=>x!==null&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
export async function rfqCreditSandboxRoute(req,env,{store,client,config,pool}={}){
 const u=new URL(req.url),path=u.pathname,method=req.method;
 if(!isConfigured(env)||sandboxOrigin(config)===null||env.SITE_ORIGIN!==sandboxOrigin(config)||u.origin!==sandboxOrigin(config)||!path.startsWith(P)||!store||!client||!pool||
 config?.sku!=='RFQ-10'||(config.mode==='sandbox'&&![1234,catalogPrices['RFQ-10']].includes(config.amount))||!['sandbox','live'].includes(config.mode)||config.production!==(config.mode==='live')||config.enabled!==true||config.taxApproved!==true||!checkoutVatConfigured(config))return error(404,'not_found');
 try{
  if(path===P+'webhook'&&method==='POST')return await verifiedSandboxWebhook(req,store,client,config);
  if(method!=='GET'&&req.headers.get('origin')!==sandboxOrigin(config)||method==='GET'&&req.headers.has('origin')&&req.headers.get('origin')!==sandboxOrigin(config))return error(403,'invalid_origin');
  if(path===P+'public-config'&&method==='GET')return result(await commercialPublicConfig(client,config));
  const actor=await sandboxActor(req,env,config),l=ledger.sandboxLedger(pool,{enabled:true});
  if(path===P+'config'&&method==='GET')return result({enabled:true,mode:config.mode,sku:'RFQ-10',...await l.accountStatus(actor),...(config.mode==='live'?{amount:config.amount,currency:'eur',...(config.manualCapture===true?{billingCountry:'DE',paymentAuthorization:'manual'}:{})}:{})});
  if(path===P+'orders'&&method==='GET')return result({orders:await store.listRecent(actor)});
  if(path===P+'orders'&&method==='POST'){
   const data=await sandboxJSON(req,1000);
   if(!exact(data,['language','draftId'])||!['de','sr'].includes(data.language)||!UUID.test(data.draftId||''))return error(400,'invalid_input');
   return result({order:await store.create(actor,rfqCreditPrepared(actor,data.language,data.draftId))},201);
  }
  if(path===P+'run'&&method==='POST'){
   const input=await sandboxJSON(req,7500);
   return result(await runSandboxRfqProduct({pool,actor,input,enabled:true,mode:config.mode}));
  }
  const m=path.match(/^\/api\/academy\/rfq-credit\/orders\/([0-9a-f-]{36})(?:\/(checkout))?$/i);
  if(!m||!UUID.test(m[1]))return error(404,'not_found');
  const [,id,action]=m;
  if(!action&&method==='GET')return result({order:await store.read(actor,id),balance:await l.balance(actor)});
  if(action==='checkout'&&method==='POST'){
   const consent=await sandboxJSON(req,1000);
   if(config.mode==='live'?(!exact(consent,['immediateDeliveryConsent'])||consent.immediateDeliveryConsent!==true):!exact(consent,[]))return error(400,'invalid_input');
   return result(await verifiedSandboxCheckout(store,client,config,actor,id));
  }
  return error(405,'method_not_allowed');
 }catch(e){if(e.message==='insufficient_credits')return error(409,'insufficient_credits');if(e.message==='account_refund_review_required')return error(409,'account_refund_review_required');return sandboxErrorResponse(e);}
}
