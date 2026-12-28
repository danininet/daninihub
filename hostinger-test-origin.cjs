'use strict';
const LEGACY='https://gleaming-orangered-crow-58.hostingersite.com';
const valid=value=>typeof value==='string'&&/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,62})\.hostingersite\.com$/.test(value);
function testOrigin(env){
 if(!env.DANINI_HOSTINGER_TEST_ORIGIN)return LEGACY;
 if(env.DANINI_NATIVE_TEST_PILOT!=='true'||env.HOSTINGER_PUBLIC_DOMAIN_ENABLED==='true'||env.HOSTINGER_COMMERCE_LIVE_ENABLED==='true'||env.HOSTINGER_B2B_PUBLIC_ENABLED==='true'||!valid(env.DANINI_HOSTINGER_TEST_ORIGIN))return null;
 return env.DANINI_HOSTINGER_TEST_ORIGIN;
}
module.exports={testOrigin,valid,LEGACY};
