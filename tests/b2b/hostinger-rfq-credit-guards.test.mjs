import test from 'node:test';
import assert from 'node:assert/strict';
import academy from '../../hostinger-academy.cjs';
const stage='gleaming-orangered-crow-58.hostingersite.com';
const config={HOSTINGER_PUBLIC_DOMAIN_ENABLED:'true',HOSTINGER_ACADEMY_TEST_ENABLED:'true',HOSTINGER_ACADEMY_PUBLIC_ENABLED:'true',HOSTINGER_RFQ_TEST_ENABLED:'true',HOSTINGER_RFQ_PUBLIC_ENABLED:'true',MAIL_TEST_RECIPIENT:'test@example.test',HOSTINGER_ACADEMY_PUBLIC_INVITES:'pilot@example.test',ACADEMY_AUTH_SECRET:'s'.repeat(48),HOSTINGER_ACADEMY_PUBLIC_SECRET:'p'.repeat(48),PAYPAL_ENV:'sandbox',HOSTINGER_CREDIT_PAYMENT_TEST_ENABLED:'true',HOSTINGER_RFQ_COMMERCE_TEST_ENABLED:'true'};
function guard(env,hostname,method='GET',path='/api/academy/rfq/credits',headers={}){
 let middleware;
 academy.mountHostingerAcademy({all(pattern,fn){assert.ok(pattern.test(path));middleware=fn;}},{raw(){return (req,res,next)=>next();}},env);
 let status=200,passed=false;
 const res={set(){return this},sendStatus(n){status=n;return this},status(n){status=n;return this},json(){return this}};
 middleware({hostname,path,method,get(name){return headers[name.toLowerCase()]}},res,()=>{passed=true});
 return {status,passed};
}
test('RFQ credit route rejects production, unknown hosts and disabled sandbox gates',()=>{
 for(const host of ['daninihub.com','localhost','daninihub.com.attacker.test'])assert.deepEqual(guard(config,host),{status:404,passed:false});
 for(const patch of [{PAYPAL_ENV:'live'},{HOSTINGER_RFQ_TEST_ENABLED:'false'},{HOSTINGER_CREDIT_PAYMENT_TEST_ENABLED:'false'},{HOSTINGER_RFQ_COMMERCE_TEST_ENABLED:'false'}])assert.deepEqual(guard({...config,...patch},stage),{status:404,passed:false});
});
test('RFQ balance permits read only at the staging middleware; actual session still required downstream',()=>{
 assert.deepEqual(guard(config,stage),{status:200,passed:true});
 for(const method of ['POST','PUT','DELETE'])assert.deepEqual(guard(config,stage,method),{status:405,passed:false});
});

test('RFQ checkout and capture require explicit sandbox gate, POST, JSON and exact origin',()=>{
 const enabled={...config,HOSTINGER_RFQ_CHECKOUT_TEST_ENABLED:'true'};
 const headers={'content-type':'application/json',origin:'https://'+stage};
 for(const path of ['/api/academy/rfq/checkout','/api/academy/rfq/capture']){
  assert.deepEqual(guard(config,stage,'POST',path,headers),{status:404,passed:false});
  assert.deepEqual(guard(enabled,'daninihub.com','POST',path,headers),{status:404,passed:false});
  assert.deepEqual(guard({...enabled,PAYPAL_ENV:'live'},stage,'POST',path,headers),{status:404,passed:false});
  assert.deepEqual(guard(enabled,stage,'GET',path,headers),{status:405,passed:false});
  assert.deepEqual(guard(enabled,stage,'POST',path,{origin:headers.origin}),{status:415,passed:false});
  assert.deepEqual(guard(enabled,stage,'POST',path,{...headers,origin:'https://attacker.test'}),{status:403,passed:false});
  assert.deepEqual(guard(enabled,stage,'POST',path,headers),{status:200,passed:true});
 }
});
