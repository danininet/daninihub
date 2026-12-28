// Fixed product identity; no customer-selected SKU, amount or file path.
import {createHash} from 'node:crypto';
import {open} from 'node:fs/promises';
import {constants} from 'node:fs';
import {isAbsolute} from 'node:path';
export const STARTER_PACK_SKU='ACADEMY-STARTER';
export const STARTER_PACK_SHA='75b48d2f6e6e9a7fe3399ed1a1789ba47ad2aefd0768f1f590a404fc5b0ada81';
export const STARTER_PACK_BYTES=1676147;
export const STARTER_PACK_FILENAME='DANINI_AI_Business_Starter_Pack_DE_SR_2026-12-25.zip';
// The fixed version ID is shared across languages, unique per existing owner.
export const STATIC_PACKAGES=Object.freeze(Object.fromEntries(Object.entries({
  "ACADEMY-STARTER": {
    "sha": "75b48d2f6e6e9a7fe3399ed1a1789ba47ad2aefd0768f1f590a404fc5b0ada81",
    "bytes": 1676147,
    "filename": "DANINI_AI_Business_Starter_Pack_DE_SR_2026-12-25.zip",
    "slug": "starter-pack",
    "versionId": "75b48d2f-6e6e-5a7f-8399-ed1a1789ba47"
  },
  "AUTO-KIT-SR": {
    "sha": "223b1e98ec4febaf59c220021186c69f24141afe6c98a3d616ee6b50cbecdb18",
    "bytes": 198647,
    "filename": "AutoDanini_Paket_SR_v4.zip",
    "slug": "auto-kit-sr",
    "versionId": "223b1e98-ec4f-5baf-89c2-20021186c69f"
  },
  "AUTO-KIT-DE": {
    "sha": "c7d5b8d1978e00cd07447185b583b49752fd58036f3a518314117d039eef8e6d",
    "bytes": 153616,
    "filename": "AutoDanini_Kaufvorbereitung_Kit_DE_v2.zip",
    "slug": "auto-kit-de",
    "versionId": "c7d5b8d1-978e-50cd-8744-7185b583b497"
  },
  "DPL-SR": {
    "sha": "524f78afe31252797ad672a0efed3bd7f85d10a8f2089cbb2c1edf9a80ae4187",
    "bytes": 6821872,
    "filename": "Digitalna_prodaja_lokacije_SR.zip",
    "slug": "digitalna-prodaja-lokacije",
    "versionId": "524f78af-e312-5279-8ad6-72a0efed3bd7"
  }
}).map(([sku,p])=>[sku,Object.freeze(p)])));
const livePackagePrices={'AUTO-KIT-SR':990,'AUTO-KIT-DE':1990,'DPL-SR':2900};
export const staticPackage=sku=>Object.hasOwn(STATIC_PACKAGES,sku)?STATIC_PACKAGES[sku]:null;
const id=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const fail=code=>{throw Object.assign(Error(code),{code});};
export function sandboxProductPolicy(config){
 if(config?.mode==='live'){
  if(config.production!==true||config.liveApproved!==true||config.taxMode!=='none'||config.taxApproved!==true||!(['RFQ-10','AUTO-CHECK'].includes(config.sku)||staticPackage(config.sku))||(config.sku==='AUTO-CHECK'&&config.amount!==2900)||(Object.hasOwn(livePackagePrices,config.sku)&&config.amount!==livePackagePrices[config.sku])||!Number.isSafeInteger(config.amount)||config.amount<1||config.amount>100000)fail('sandbox_required');
  return {sku:config.sku,amount:config.amount};
 }
 if(config?.sku===undefined||config.sku==='AUTO-CHECK'){
  if(config?.amount!==undefined&&config.amount!==2900)fail('sandbox_required');
  return {sku:'AUTO-CHECK',amount:2900};
 }
 if(config?.sku==='RFQ-10'){
  if(config.amount!==1990||config.taxMode!=='none'||config.taxApproved!==true)fail('sandbox_required');
  return {sku:'RFQ-10',amount:1990};
 }
 if(Object.hasOwn(livePackagePrices,config.sku)){
  if(config.mode!=='sandbox'||config.production!==false||config.isolatedTest!==true||config.amount!==livePackagePrices[config.sku]||config.taxMode!=='none'||config.taxApproved!==true)fail('sandbox_required');
  return {sku:config.sku,amount:config.amount};
 }
 if(config.sku!==STARTER_PACK_SKU||!Number.isSafeInteger(config.amount)||config.amount<1||config.amount>100000||config.taxMode!=='none'||config.taxApproved!==true)fail('sandbox_required');
 return {sku:STARTER_PACK_SKU,amount:config.amount};
}
export function starterPackPrepared(actor,language,sku=STARTER_PACK_SKU){
 const pkg=staticPackage(sku);if(!pkg)fail('invalid_input');
 if(actor?.authenticated!==true||typeof actor.userId!=='string'||!id.test(actor.userId))fail('verified_identity_required');
 if(!['sr','de'].includes(language))fail('invalid_input');
 return {ownerId:actor.userId,id:pkg.versionId,language,mode:'STATIC_PACKAGE',status:'prepared',report:{schema:'danini.academy.starter-pack.v1',mode:'STATIC_PACKAGE',packageSha:pkg.sha,packageBytes:pkg.bytes}};
}
export function validateStarterPackPrepared(actor,prepared,sku=STARTER_PACK_SKU){
 const expected=starterPackPrepared(actor,prepared?.language,sku);
 if(prepared?.id!==expected.id||prepared?.status!==expected.status||prepared?.mode!==expected.mode||JSON.stringify(prepared.report)!==JSON.stringify(expected.report))fail('invalid_input');
}
export async function readStarterPackZip(file,sku=STARTER_PACK_SKU){
 const pkg=staticPackage(sku);if(!pkg)fail('package_unavailable');
 if(typeof file!=='string'||!isAbsolute(file))fail('package_unavailable');
 let fh;
 try{
  fh=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  const st=await fh.stat();if(!st.isFile()||st.size!==pkg.bytes)fail('package_unavailable');
  const bytes=Buffer.alloc(pkg.bytes);let offset=0;
  while(offset<bytes.length){const r=await fh.read(bytes,offset,bytes.length-offset,offset);if(!r.bytesRead)fail('package_unavailable');offset+=r.bytesRead;}
  if((await fh.stat()).size!==bytes.length||bytes.subarray(0,4).toString('hex')!=='504b0304'||createHash('sha256').update(bytes).digest('hex')!==pkg.sha)fail('package_unavailable');
  return bytes;
 }catch{fail('package_unavailable');}finally{await fh?.close().catch(()=>{});}
}
