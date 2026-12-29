// Existing DANINI contract evidence. Never initiates a refund or anonymous cancellation.
import {createHash} from 'node:crypto';
import {confirmationMailReady} from './contract-confirmation.mjs';
const id=x=>typeof x==='string'?x:x?.id;
const fail=()=>{throw Object.assign(Error('settlement_unverified'),{status:503});};
const hash=s=>createHash('sha256').update(s).digest('hex');
const mail=s=>typeof s==='string'&&s.length<=254&&/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(s);
const ts=t=>Number.isSafeInteger(t)&&t>0&&t<4102444800;
const key=(s,p)=>typeof s==='string'&&s.startsWith(p)&&s.length<=200;
const cancelKey=o=>'cancel:'+o.id;
const matchSub=(s,o,c)=>s?.id===o.subscriptionId&&s.livemode===true&&s.metadata?.owner_id===o.ownerId&&s.metadata?.order_id===o.id&&s.metadata?.sku===c.sku;
export function cancellationEnd(s,o,c){
 if(!matchSub(s,o,c))fail();
 if(s.status==='canceled'&&ts(s.ended_at))return {endAt:s.ended_at*1000,ended:true};
 if(s.cancel_at_period_end!==true||!['active','trialing','past_due','unpaid'].includes(s.status))return null;
 const item=s.items?.data?.[0];if(s.items?.has_more!==false||s.items.data.length!==1||id(item?.price)!==c.priceId)fail();
 const period=item.current_period_end??s.current_period_end;
 if(!ts(period)||s.cancel_at!=null&&(!ts(s.cancel_at)||s.cancel_at!==period))fail();
 return {endAt:(s.cancel_at??period)*1000,ended:false};
}
export async function verifiedRefunds(stripe,c,chargeId,intentId,amount){
 if(!key(chargeId,'ch_')||!key(intentId,'pi_')||!Number.isSafeInteger(amount)||amount<=0)fail();
 const acct=await stripe.accounts.retrieveCurrent();if(acct?.id!==c.account)fail();
 const ch=await stripe.charges.retrieve(chargeId);
 if(ch?.id!==chargeId||ch.livemode!==true||id(ch.payment_intent)!==intentId||ch.currency!=='eur'||ch.amount!==amount||ch.paid!==true||!Number.isSafeInteger(ch.amount_refunded)||ch.amount_refunded<=0||ch.amount_refunded>amount)fail();
 const list=await stripe.refunds.list({charge:chargeId,limit:100});if(list?.has_more!==false||!Array.isArray(list.data))fail();
 let successful=0;const seen=new Set(),out=[];
 for(const r of list.data){
  if(!key(r?.id,'re_')||seen.has(r.id)||id(r.charge)!==chargeId||id(r.payment_intent)!==intentId||r.currency!=='eur'||!Number.isSafeInteger(r.amount)||r.amount<=0||r.amount>amount||!ts(r.created)||r.livemode===false)fail();
  seen.add(r.id);if(r.status==='succeeded'){successful+=r.amount;out.push(r);}else if(!['pending','requires_action','failed','canceled'].includes(r.status))fail();
 }
 if(successful>ch.amount_refunded)fail();return {refunds:out,pending:successful<ch.amount_refunded};
}
export const settlementSchema=`CREATE TABLE IF NOT EXISTS danini_public_contract_settlements (
 receipt_key VARCHAR(220) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY, order_id CHAR(36) NOT NULL, owner_id CHAR(36) NOT NULL, sku VARCHAR(32) NOT NULL, kind VARCHAR(16) NOT NULL,
 requested_at BIGINT NOT NULL, receipt_text MEDIUMTEXT, subject VARCHAR(220), recipient VARCHAR(254), email_hash CHAR(64), evidence_hash CHAR(64), effective_at BIGINT, amount_cents INT,
 mail_state VARCHAR(16) NOT NULL DEFAULT 'requested', claimed_at BIGINT, sent_at BIGINT, message_id VARCHAR(254),
 INDEX settlement_pending(mail_state,claimed_at,requested_at), INDEX settlement_order(order_id)
 ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`;
export function settlementStore(pool){
 const table='danini_public_contract_settlements';
 return {
  async contract(o){const [rows]=await pool.execute('SELECT * FROM danini_public_contract_confirmations WHERE order_id=?',[o.id]);return rows[0];},
  async read(k){const [rows]=await pool.execute('SELECT * FROM '+table+' WHERE receipt_key=?',[k]);return rows[0];},
  async reserve(k,o,kind,t){await pool.execute('INSERT IGNORE INTO '+table+'(receipt_key,order_id,owner_id,sku,kind,requested_at) VALUES (?,?,?,?,?,?)',[k,o.id,o.ownerId,o.sku,kind,t]);return this.read(k);},
  async complete(k,o,d){await pool.execute("UPDATE "+table+" SET receipt_text=?,subject=?,recipient=?,email_hash=?,evidence_hash=?,effective_at=?,amount_cents=?,mail_state='pending' WHERE receipt_key=? AND order_id=? AND owner_id=? AND sku=? AND mail_state='requested'",[d.text,d.subject,d.email,d.emailHash,d.evidenceHash,d.endAt??null,d.amount??null,k,o.id,o.ownerId,o.sku]);return this.read(k);},
  async pending(limit,now){if(!Number.isSafeInteger(limit)||limit<1||limit>20)fail();const [rows]=await pool.execute("SELECT * FROM "+table+" WHERE mail_state='pending' OR (mail_state='sending' AND claimed_at<?) ORDER BY COALESCE(claimed_at,0),requested_at LIMIT "+limit,[now-120000]);return rows;},
  async claim(k,t){const [r]=await pool.execute("UPDATE "+table+" SET mail_state='sending',claimed_at=? WHERE receipt_key=? AND (mail_state='pending' OR (mail_state='sending' AND claimed_at<?))",[t,k,t-120000]);return r.affectedRows===1;},
  async sent(k,t,msg,now){const [r]=await pool.execute("UPDATE "+table+" SET mail_state='sent',sent_at=?,message_id=?,recipient=NULL WHERE receipt_key=? AND mail_state='sending' AND claimed_at=?",[now,msg,k,t]);if(r.affectedRows!==1)fail();}
 };
}
const same=(r,o,kind)=>r?.order_id===o.id&&r.owner_id===o.ownerId&&r.sku===o.sku&&r.kind===kind;
async function recipientFor(store,stripe,c,o){
 const r=await store.contract(o);
 if(!r||r.owner_id!==o.ownerId||r.sku!==o.sku||Number(r.amount_cents)!==c.amount||r.session_id!==o.sessionId||r.mail_state!=='sent'||!['de','sr'].includes(r.language))fail();
 const s=await stripe.checkout.sessions.retrieve(o.sessionId),email=s?.customer_details?.email;
 if(s?.id!==o.sessionId||s.livemode!==true||s.status!=='complete'||s.payment_status!=='paid'||s.currency!=='eur'||s.amount_total!==c.amount||s.metadata?.owner_id!==o.ownerId||s.metadata?.order_id!==o.id||s.metadata?.sku!==o.sku||s.metadata?.contract_snapshot!==r.snapshot_hash||!mail(email)||hash(email.trim().toLowerCase())!==r.email_hash)fail();
 if(o.subscriptionId&&(s.mode!=='subscription'||id(s.subscription)!==o.subscriptionId))fail();
 if(o.intent&&(s.mode!=='payment'||id(s.payment_intent)!==o.intent))fail();
 return {email,lang:r.language};
}
export function createSettlementService({store,send,now=Date.now}){
 async function sendOne(row){
  if(row.mail_state==='sent')return 'sent';
  if(!row.receipt_text||!mail(row.recipient)||hash(row.recipient.trim().toLowerCase())!==row.email_hash)return 'pending';
  const t=now();if(!await store.claim(row.receipt_key,t))return (await store.read(row.receipt_key))?.mail_state==='sent'?'sent':'pending';
  try{const msg=await send({email:row.recipient,subject:row.subject,text:row.receipt_text});if(typeof msg!=='string'||!msg||msg.length>254)fail();await store.sent(row.receipt_key,t,msg,now());return 'sent';}catch{return 'pending';}
 }
 async function complete(k,o,row,d){const r=await store.complete(k,o,d);if(!same(r,o,row.kind)||r.evidence_hash!==d.evidenceHash||r.email_hash!==d.emailHash)fail();return {receipt:r.receipt_text,emailConfirmation:await sendOne(r),effectiveAt:r.effective_at==null?null:Number(r.effective_at)};}
 return {
  async cancellation(stripe,c,o,{allowRequest=false}={}){
   let row=await store.read(cancelKey(o));if(!row&&!allowRequest)return null;
   const acct=await stripe.accounts.retrieveCurrent();if(acct?.id!==c.account)fail();
   const recipient=await recipientFor(store,stripe,c,o);
   let s=await stripe.subscriptions.retrieve(o.subscriptionId);if(!matchSub(s,o,c))fail();
   let outcome=cancellationEnd(s,o,c);
   if(!row)row=await store.reserve(cancelKey(o),o,'cancellation',now());if(!same(row,o,'cancellation'))fail();
   if(!outcome&&allowRequest){
    if(row.mail_state!=='requested'||!['active','trialing','past_due','unpaid'].includes(s.status))fail();
    s=await stripe.subscriptions.update(o.subscriptionId,{cancel_at_period_end:true},{idempotencyKey:'danini-membership-cancel:'+c.sku+':'+o.subscriptionId});
    outcome=cancellationEnd(s,o,c);if(!outcome)fail();
   }
   if(!outcome)return null;
   const de=recipient.lang==='de',t=(d,s)=>de?d:s,stamp=new Date(Number(row.requested_at)).toISOString(),end=new Date(outcome.endAt).toISOString();
   const text=[t('Bestätigung Ihrer Kündigung','Potvrda otkaza pretplate'),o.sku,t('Vertragsreferenz','Referenca ugovora')+': '+o.id,t('Erklärung: Ich kündige zum frühestmöglichen Zeitpunkt am Ende des bezahlten Zeitraums.','Izjava: Otkazujem pretplatu na najraniji mogući datum na kraju plaćenog perioda.'),t('Eingang (UTC)','Prijem (UTC)')+': '+stamp,t('Bestätigtes Vertragsende (UTC)','Potvrđeni prestanak ugovora (UTC)')+': '+end,t('Gesetzliche Rechte bleiben unberührt. Kontakt: info@daninihub.com.','Zakonska prava ostaju nepromenjena. Kontakt: info@daninihub.com.')].join('\n');
   return complete(cancelKey(o),o,row,{text,subject:t('DANINI – Kündigungsbestätigung ','DANINI – potvrda otkaza ')+o.id,email:recipient.email,emailHash:hash(recipient.email.trim().toLowerCase()),evidenceHash:hash(JSON.stringify([o.subscriptionId,outcome.endAt,Number(row.requested_at)])),endAt:outcome.endAt});
  },
  async refunds(stripe,c,o,charge,intent,amount){
   const recipient=await recipientFor(store,stripe,c,o),verified=await verifiedRefunds(stripe,c,charge,intent,amount),de=recipient.lang==='de',t=(d,s)=>de?d:s,results=[];
   for(const r of verified.refunds){
    const k='refund:'+r.id,row=await store.reserve(k,o,'refund',now());if(!same(row,o,'refund'))fail();
    const price=new Intl.NumberFormat(de?'de-DE':'sr-Latn-RS',{style:'currency',currency:'EUR'}).format(r.amount/100);
    const text=[t('Bestätigung der Rückzahlung','Potvrda povraćaja novca'),o.sku,t('Bestellreferenz','Referenca narudžbine')+': '+o.id,t('Erstatteter Betrag','Vraćeni iznos')+': '+price,t('Stripe-Rückzahlungsreferenz','Stripe referenca povraćaja')+': '+r.id,t('Rückzahlung von Stripe als erfolgreich bestätigt. Die Gutschrift durch die Bank kann später erfolgen. Weitere gesetzliche Ansprüche bleiben unberührt.','Stripe potvrđuje uspešan povraćaj. Banka može kasnije knjižiti iznos. Dodatna zakonska prava ostaju nepromenjena.')].join('\n');
    results.push(await complete(k,o,row,{text,subject:t('DANINI – Rückzahlungsbestätigung ','DANINI – potvrda povraćaja ')+o.id,email:recipient.email,emailHash:hash(recipient.email.trim().toLowerCase()),evidenceHash:hash(JSON.stringify([charge,intent,r.id,r.amount,r.created])),amount:r.amount}));
   }
   return {results,pending:verified.pending};
  },
  async retry(limit=10){const rows=await store.pending(limit,now());let sent=0;for(const row of rows)if(await sendOne(row)==='sent')sent++;return {examined:rows.length,sent,failed:rows.length-sent};}
 };
}
export async function liveSettlement(pool,env,fetcher=fetch){
 if(!confirmationMailReady(env))fail();
 await pool.execute(settlementSchema);
 return createSettlementService({store:settlementStore(pool),send:async ({email,subject,text})=>{
  const r=await fetcher('https://api.brevo.com/v3/smtp/email',{method:'POST',headers:{'api-key':env.BREVO_API_KEY,'content-type':'application/json'},body:JSON.stringify({sender:{name:'DANINI',email:env.DANINI_BREVO_SENDER},to:[{email}],subject,textContent:text}),signal:AbortSignal.timeout(10000)});
  if(!r.ok)fail();return (await r.json())?.messageId;
 }});
}
