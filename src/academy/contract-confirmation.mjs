// Contract evidence for the existing commercial checkout. No payment/refund mutation.
import {createHash} from 'node:crypto';
import prices from '../../core/commercial-prices.json' with {type:'json'};
import {legal} from '../lib/legal.ts';
const hash=s=>createHash('sha256').update(s).digest('hex');
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const emailValid=s=>typeof s==='string'&&s.length<=254&&/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(s);
const fail=()=>{throw Object.assign(Error('contract_confirmation_required'),{status:503,code:'contract_confirmation_required'});};
const descriptions={
 'AUTO-CHECK':['Individuelles digitales Dossier zu einem Inserat (kein amtliches Gutachten).','Individualni digitalni dosije jednog oglasa (nije zvanično veštačenje).'],
 'RFQ-10':['10 zusätzliche RFQ-Vorgänge im persönlichen Konto.','10 dodatnih RFQ predmeta na ličnom nalogu.'],
 'ACADEMY-STARTER':['Zweisprachiges Starter-Paket (ZIP).','Dvojezični Starter paket (ZIP).'],
 'AUTO-KIT-SR':['Kaufvorbereitungs-Paket auf Serbisch (ZIP).','Paket za pripremu kupovine na srpskom (ZIP).'],
 'AUTO-KIT-DE':['Kaufvorbereitungs-Paket auf Deutsch (ZIP).','Paket za pripremu kupovine na nemačkom (ZIP).'],
 'DPL-SR':['Digitalna prodaja lokacije auf Serbisch (ZIP).','Digitalna prodaja lokacije na srpskom (ZIP).'],
 'BUS-PRO':['Office Pro: persönlicher Online-Arbeitsbereich.','Office Pro: lični onlajn radni prostor.'],
 'TEAM':['Team: gemeinsamer Online-Arbeitsbereich.','Team: zajednički onlajn radni prostor.']
};
export const recurringSku=sku=>['BUS-PRO','TEAM'].includes(sku);
function orderValid(o){return uuid.test(o?.id||'')&&uuid.test(o?.ownerId||'')&&Object.hasOwn(descriptions,o?.sku)&&prices[o.sku]===o.amount&&['de','sr'].includes(o.language);}
export function contractSnapshot(o){
 if(!orderValid(o))fail();
 const de=o.language==='de',t=(d,s)=>de?d:s,recurring=recurringSku(o.sku);
 if(o.sku==='TEAM'&&(!Number.isSafeInteger(o.seats)||o.seats<2||o.seats>100))fail();
 const product=descriptions[o.sku][de?0:1]+(o.sku==='TEAM'?' '+t('Zugänge: ','Pristupi: ')+o.seats:''),price=new Intl.NumberFormat(de?'de-DE':'sr-Latn-RS',{style:'currency',currency:'EUR'}).format(o.amount/100);
 const sections=legal[o.language].verbraucherinformationen.sections;
 return [t('Vertragsbestätigung','Potvrda ugovora'),t('Bestellreferenz','Referenca narudžbine')+': '+o.id,o.sku+' – '+product,t('Gesamtpreis','Ukupna cena')+': '+price+' '+(recurring?t('pro Monat; monatliche Verlängerung bis zur Kündigung.','mesečno; obnavlja se mesečno do otkaza.'):t('einmalig.','jednokratno.')), t('Der Gesamtpreis enthält die jeweils anwendbare Umsatzsteuer.','Ukupna cena uključuje primenljivi PDV.'),t('Zahlungsart: Karte über Stripe.','Način plaćanja: kartica preko Stripe-a.'),t('Bereitstellung nach bestätigter Zahlung und dieser Vertragsbestätigung im persönlichen DANINI-Konto.','Isporuka nakon potvrđene uplate i ove potvrde ugovora na ličnom DANINI nalogu.'), ...legal[o.language].impressum.sections.slice(0,1).map(([a,b])=>a+'\n'+b), ...sections.map(([a,b])=>a+'\n'+b)].join('\n\n');
}
export const contractSchema=`CREATE TABLE IF NOT EXISTS danini_public_contract_confirmations (
 order_id CHAR(36) PRIMARY KEY, owner_id CHAR(36) NOT NULL, sku VARCHAR(32) NOT NULL, amount_cents INT NOT NULL, language CHAR(2) NOT NULL,
 snapshot_hash CHAR(64) NOT NULL, snapshot_text MEDIUMTEXT NOT NULL, created_at BIGINT NOT NULL,
 mail_state VARCHAR(12) NOT NULL DEFAULT 'pending', mail_claimed_at BIGINT, verified_at BIGINT, sent_at BIGINT, session_id VARCHAR(200) UNIQUE, email_hash CHAR(64), message_id VARCHAR(254),
 INDEX contract_mail_state(mail_state,created_at)
 ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`;
export function confirmationStore(pool){
 return {
  async prepare(o,text,digest){await pool.execute('INSERT IGNORE INTO danini_public_contract_confirmations(order_id,owner_id,sku,amount_cents,language,snapshot_hash,snapshot_text,created_at) VALUES (?,?,?,?,?,?,?,?)',[o.id,o.ownerId,o.sku,o.amount,o.language,digest,text,Date.now()]);return this.read(o.id);},
  async read(id){const [rows]=await pool.execute('SELECT * FROM danini_public_contract_confirmations WHERE order_id=?',[id]);return rows[0];},
  async claim(o,session,emailHash,now,verifiedAt){const [r]=await pool.execute("UPDATE danini_public_contract_confirmations SET mail_state='sending',mail_claimed_at=?,session_id=?,email_hash=?,verified_at=COALESCE(verified_at,?) WHERE order_id=? AND (session_id IS NULL OR session_id=?) AND (email_hash IS NULL OR email_hash=?) AND (mail_state='pending' OR (mail_state='sending' AND mail_claimed_at<?))",[now,session,emailHash,verifiedAt,o.id,session,emailHash,now-120000]);return r.affectedRows===1;},
  async finish(o,claimTime,messageId,now){const [r]=await pool.execute("UPDATE danini_public_contract_confirmations SET mail_state='sent',sent_at=?,message_id=? WHERE order_id=? AND mail_state='sending' AND mail_claimed_at=?",[now,messageId,o.id,claimTime]);if(r.affectedRows!==1)fail();}
 };
}
const matches=(r,o)=>r?.order_id===o.id&&r.owner_id===o.ownerId&&r.sku===o.sku&&Number(r.amount_cents)===o.amount&&r.language===o.language&&hash(r.snapshot_text)===r.snapshot_hash;
export function createContractConfirmation({store,send,now=Date.now}){
 if(!store||typeof send!=='function')fail();
 return {
  async prepare(o){const snapshot=contractSnapshot(o),r=await store.prepare(o,snapshot,hash(snapshot));if(!matches(r,o))fail();return r.snapshot_hash;},
  async confirmed(o){const r=await store.read(o.id);return matches(r,o)&&r.mail_state==='sent'&&!!r.sent_at&&r.session_id===o.sessionId;},
  async confirm(o,proof){
   if(!orderValid(o)||!proof||proof.sessionId!==o.sessionId||!/^cs_live_[A-Za-z0-9_-]+$/.test(proof.sessionId)||proof.termsAccepted!==true||(!recurringSku(o.sku)&&proof.immediateDeliveryConsent!==true)||!emailValid(proof.email)||!Number.isSafeInteger(proof.paidAt)||proof.paidAt<=0)fail();
   const r=await store.read(o.id),emailHash=hash(proof.email.trim().toLowerCase());
   if(!matches(r,o)||proof.snapshotHash!==r.snapshot_hash||r.session_id&&r.session_id!==proof.sessionId||r.email_hash&&r.email_hash!==emailHash)fail();
   if(r.mail_state==='sent'&&r.sent_at)return true;
   const ts=now();if(!await store.claim(o,proof.sessionId,emailHash,ts,proof.paidAt))fail();
   // Retry a failed/uncertain submission after lease expiry; never grant access before a provider acceptance is persisted.
   const claimed=await store.read(o.id);if(!claimed||!Number.isSafeInteger(Number(claimed.verified_at)))fail();
   const de=o.language==='de',service=['AUTO-CHECK','RFQ-10'].includes(o.sku),con=recurringSku(o.sku)?'':service?(de?'\nAusdrücklicher Wunsch zum Leistungsbeginn vor Ablauf der Widerrufsfrist: bestätigt. Gesetzliche Widerrufsrechte bleiben nach Maßgabe der gesetzlichen Voraussetzungen bestehen.':'\nIzričit zahtev za početak usluge pre isteka roka za odustanak: potvrđen. Zakonsko pravo na odustanak ostaje u skladu sa zakonskim uslovima.'):(de?'\nAusdrückliche Zustimmung zur sofortigen Bereitstellung digitaler Inhalte und Kenntnis vom Erlöschen des Widerrufsrechts bei Beginn der Bereitstellung, sofern alle gesetzlichen Voraussetzungen erfüllt sind: bestätigt.':'\nIzričit pristanak na trenutnu isporuku digitalnog sadržaja i upoznavanje sa prestankom prava na odustanak na početku isporuke, kada su ispunjeni svi zakonski uslovi: potvrđeno.');
   const body=r.snapshot_text+'\n\n'+(de?'Zahlung bestätigt am (UTC): ':'Uplata potvrđena (UTC): ')+new Date(Number(claimed.verified_at)).toISOString()+'\n'+(de?'Vertragsbedingungen im Checkout akzeptiert.':'Uslovi ugovora prihvaćeni pri plaćanju.')+con;
   const messageId=await send({email:proof.email,subject:(de?'DANINI – Vertragsbestätigung ':'DANINI – potvrda ugovora ')+o.id,text:body});
   if(typeof messageId!=='string'||!messageId||messageId.length>254)fail();
   await store.finish(o,ts,messageId,now());return true;
  }
 };
}
export function confirmationMailReady(env){return env.HOSTINGER_COMMERCE_CONTRACT_CONFIRMATION_APPROVED==='true'&&typeof env.BREVO_API_KEY==='string'&&!!env.BREVO_API_KEY&&emailValid(env.DANINI_BREVO_SENDER);}
export async function liveConfirmation(pool,env,fetcher=fetch){
 if(!confirmationMailReady(env))fail();
 await pool.execute(contractSchema);
 return createContractConfirmation({store:confirmationStore(pool),send:async ({email,subject,text})=>{
  const r=await fetcher('https://api.brevo.com/v3/smtp/email',{method:'POST',headers:{'api-key':env.BREVO_API_KEY,'content-type':'application/json'},body:JSON.stringify({sender:{name:'DANINI',email:env.DANINI_BREVO_SENDER},to:[{email}],subject,textContent:text}),signal:AbortSignal.timeout(10000)});
  if(!r.ok)fail();const v=await r.json();return v?.messageId;
 }});
}
