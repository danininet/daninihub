import {checkoutVatConfigured} from '../../core/commercial-vat.mjs';
// Stripe TEST purchase of the existing bilingual digital package.
// Reuses Academy OTP, signed checkout/refund and existing InnoDB order ledger.
import {isConfigured} from './auth.mjs';
import {starterPackPrepared,readStarterPackZip,STARTER_PACK_SKU,staticPackage} from '../../core/academy-starter-pack.mjs';
import {STAGING_ORIGIN,sandboxOrigin,sandboxActor,verifiedSandboxCheckout,verifiedSandboxWebhook,sandboxJSON,sandboxErrorResponse,commercialPublicConfig} from './autocheck-sandbox-route.mjs';
export {STAGING_ORIGIN};
const prefix=sku=>{const pkg=staticPackage(sku);return pkg?'/api/academy/'+pkg.slug+'/':null;};
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const headers={'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-frame-options':'DENY','x-robots-tag':'noindex, nofollow'};
const result=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
const error=(status,code)=>result({error:code},status);
const exact=(x,keys)=>x!==null&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
export async function starterPackSandboxRoute(req,env,{store,client,config}={}){
 const u=new URL(req.url),path=u.pathname,method=req.method,P=prefix(config?.sku);
 if(!isConfigured(env)||sandboxOrigin(config)===null||env.SITE_ORIGIN!==sandboxOrigin(config)||u.origin!==sandboxOrigin(config)||!P||!path.startsWith(P)||!store||!client||
  !staticPackage(config?.sku)||(config?.sku!==STARTER_PACK_SKU&&config.mode!=='live')||!['sandbox','live'].includes(config.mode)||config.production!==(config.mode==='live')||config.enabled!==true||config.taxApproved!==true||!checkoutVatConfigured(config))return error(404,'not_found');
 try{
  if(path===P+'webhook'&&method==='POST')return await verifiedSandboxWebhook(req,store,client,config);
  if(method!=='GET'&&req.headers.get('origin')!==sandboxOrigin(config)||method==='GET'&&req.headers.has('origin')&&req.headers.get('origin')!==sandboxOrigin(config))return error(403,'invalid_origin');
  if(path===P+'public-config'&&method==='GET'){
   if(config.mode!=='live')return error(404,'not_found');
   await readStarterPackZip(config.privateZipPath,config.sku);
   return result(await commercialPublicConfig(client,config));
  }
  const actor=await sandboxActor(req,env,config);
  if(path===P+'config'&&method==='GET'){
   await readStarterPackZip(config.privateZipPath,config.sku);
   return result({enabled:true,mode:config.mode,sku:config.sku,...(config.mode==='live'?{amount:config.amount,currency:'eur',...(config.manualCapture===true?{billingCountry:'DE',paymentAuthorization:'manual'}:{})}:{})});
  }
  if(path===P+'orders'&&method==='GET'){
   if(u.search)return error(400,'invalid_input');
   return result({orders:await store.listRecent(actor)});
  }
  if(path===P+'orders'&&method==='POST'){
   const data=await sandboxJSON(req,1000);
   if(!exact(data,['language'])||!['de','sr'].includes(data.language))return error(400,'invalid_input');
   return result({order:await store.create(actor,starterPackPrepared(actor,data.language,config.sku))},201);
  }
  const m=path.slice(P.length).match(/^orders\/([0-9a-f-]{36})(?:\/(checkout|download))?$/i);
  if(!m||!UUID.test(m[1]))return error(404,'not_found');
  const [,id,action]=m;
  if(!action&&method==='GET')return result({order:await store.read(actor,id)});
  if(action==='checkout'&&method==='POST'){
   const consent=await sandboxJSON(req,1000);
   if(config.mode==='live'?(!exact(consent,['immediateDeliveryConsent'])||consent.immediateDeliveryConsent!==true):!exact(consent,[]))return error(400,'invalid_input');
   // Fail before even reserving payment when the actual artifact is missing or corrupted.
   await readStarterPackZip(config.privateZipPath,config.sku);
   return result(await verifiedSandboxCheckout(store,client,config,actor,id));
  }
  if(action==='download'&&method==='GET'){
   const out=await store.download(actor,id);
   return new Response(out.body,{headers:{...headers,'content-type':out.contentType,'cache-control':out.cacheControl,'content-disposition':out.disposition}});
  }
  return error(405,'method_not_allowed');
 }catch(e){if(e.code==='package_unavailable')return error(503,'starter_pack_unavailable');return sandboxErrorResponse(e);}
}
