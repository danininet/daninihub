const API='/api/academy/office-membership/';
export function officeOffer(p){return p?.enabled===true&&p.mode==='live'&&p.sku==='BUS-PRO'&&p.currency==='eur'&&p.amount===2990&&p.interval==='month';}
export function officeCheckoutUrl(data){const u=new URL(data?.url);if(u.origin!=='https://checkout.stripe.com'||u.username||u.password||!/^\/(?:c|g)\/pay\/cs_live_[A-Za-z0-9_]+$/.test(u.pathname))throw Error('invalid_checkout');return u.href;}
export async function connectOfficeMembership(root){
 if(location.origin!=='https://daninihub.com')return;
 const de=root.dataset.locale==='de',t=(de,sr)=>root.dataset.locale==='de'?de:sr,find=x=>root.querySelector('[data-office-'+x+']'),ready=find('ready'),status=find('status'),login=find('login'),checkout=find('checkout'),use=find('use'),cancel=find('cancel');
 async function request(path,data){const res=await fetch(API+path,{method:data?'POST':'GET',credentials:'same-origin',cache:'no-store',redirect:'error',headers:data?{'content-type':'application/json'}:{},...(data?{body:JSON.stringify(data)}:{})});if(!res.ok)throw Object.assign(Error('unavailable'),{status:res.status});return res.json();}
 async function refresh(){login.hidden=checkout.hidden=use.hidden=cancel.hidden=true;
 try{const c=await request('config');if(c.enabled!==true)return;if(c.active){use.hidden=cancel.hidden=false;status.textContent=t('Mitgliedschaft aktiv.','Članstvo je aktivno.');}else if(['none','pending'].includes(c.state)){checkout.hidden=false;status.textContent=t('Monatlich 29,90 €. Nur eine Bestellung pro Konto.','Mesečno 29,90 €. Samo jedna narudžbina po nalogu.');}else{cancel.hidden=c.cancellable!==true;status.textContent=t('Zahlung oder Zugang derzeit nicht bestätigt.','Plaćanje ili pristup trenutno nisu potvrđeni.');}}
 catch(e){if(e.status===401){login.hidden=false;status.textContent=t('Für die Bestellung anmelden.','Prijavite se za narudžbinu.');}else status.textContent=t('Zugang konnte nicht geprüft werden.','Pristup nije potvrđen.');}}
 try{if(!officeOffer(await request('public-config')))return;}catch{return;}
 find('unavailable').hidden=true;ready.hidden=false;await refresh();
 checkout.addEventListener('click',async()=>{checkout.disabled=true;try{location.assign(officeCheckoutUrl(await request('checkout',{language:de?'de':'sr'})));}catch{status.textContent=t('Bestellung nicht bestätigt. Nicht erneut bezahlen.','Narudžbina nije potvrđena. Ne plaćajte ponovo.');}finally{checkout.disabled=false;}});
 cancel.addEventListener('click',async()=>{if(!confirm(t('Mitgliedschaft zum Ende des bezahlten Zeitraums kündigen?','Otkažite članstvo na kraju plaćenog perioda?')))return;cancel.disabled=true;try{const r=await request('cancel',{confirm:true});if(r.cancelAtPeriodEnd!==true)throw Error('unconfirmed');status.textContent=t('Kündigung zum Periodenende bestätigt.','Otkaz na kraju perioda potvrđen.');cancel.hidden=true;}catch{status.textContent=t('Kündigung nicht bestätigt.','Otkaz nije potvrđen.');}finally{cancel.disabled=false;}});
}
