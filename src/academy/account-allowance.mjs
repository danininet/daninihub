// Read-only account allowance, using the existing authenticated identity and quota records.
// No paid entitlement is granted until a verified payment integration exists.
import {LIMIT_PER_IP_DAY,LIMIT_GLOBAL_DAY} from '../../workers/danini-academy-ai.mjs';
const encoder=new TextEncoder();
export async function accountRateKey(actor,secret){
 if(actor?.authenticated!==true||typeof actor.userId!=='string'||!actor.userId||typeof secret!=='string'||!secret)throw Error('identity_required');
 const key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const mac=new Uint8Array(await crypto.subtle.sign('HMAC',key,encoder.encode('danini-ai-account:'+actor.userId)));
 return 'account:'+Array.from(mac,x=>x.toString(16).padStart(2,'0')).join('').slice(0,48);
}
export async function accountAllowance(db,actor,secret,now=new Date()){
 const identity=await accountRateKey(actor,secret);
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(identity))),x=>x.toString(16).padStart(2,'0')).join('');
 const date=now.toISOString().slice(0,10),seconds=Math.floor(now.getTime()/1000);
 const read=async(key,limit)=>{
  const row=await db.prepare('SELECT count,expires_at FROM rate_buckets WHERE key=?').bind(key).first();
  if(!row)return limit;
  if(!Number.isSafeInteger(row.count)||row.count<0||!Number.isSafeInteger(Number(row.expires_at)))throw Error('invalid_quota_record');
  return Number(row.expires_at)<=seconds?limit:Math.max(0,limit-row.count);
 };
 const own=await read('academy-ai-ip:'+date+':'+hash,LIMIT_PER_IP_DAY);
 const shared=await read('academy-ai-global:'+date,LIMIT_GLOBAL_DAY);
 return {plan:'invited_free',paidCredits:0,accountRemaining:own,sharedRemaining:shared,remaining:Math.min(own,shared),resetAt:new Date(Date.parse(date+'T00:00:00Z')+86400000).toISOString(),guaranteed:false};
}
