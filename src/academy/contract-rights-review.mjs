// Private operational review. Never authenticates a public declaration, makes a legal decision,
// calls Stripe, sends mail, cancels a subscription, or initiates a refund.
import {createHash} from 'node:crypto';
import {validateRightsRequest} from './contract-rights.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const sha=s=>createHash('sha256').update(s).digest('hex');
const hex=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const monthly=new Set(['BUS-PRO','TEAM']);
const day=86400000;
const known=['received','manual_review','matched','provider_evidence'];
export const rightsReviewSchema=`CREATE TABLE IF NOT EXISTS danini_public_contract_rights_review (
 request_id CHAR(36) PRIMARY KEY, order_id CHAR(36), review_state VARCHAR(20) NOT NULL,
 reason_code VARCHAR(48) NOT NULL, evidence_json TEXT NOT NULL, checked_at BIGINT NOT NULL,
 INDEX rights_review_checked(checked_at,request_id)
 ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`;
export function readReviewDeclaration(row){
 const d=validateRightsRequest(JSON.parse(row.request_json));
 if(row.request_id!==d.requestId||sha(JSON.stringify(d))!==row.fingerprint||!Number.isSafeInteger(Number(row.received_at))||Number(row.received_at)<=0)throw Error('invalid_review_record');
 return d;
}
function berlinDate(ms){const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(ms));const f=Object.fromEntries(p.map(x=>[x.type,x.value]));return f.year+'-'+f.month+'-'+f.day;}
const result=(state,reason,orderId=null,evidence=[])=>({state,reason,orderId,evidence});
export function assessRightsEvidence(row,order,settlements=[]){
 const d=readReviewDeclaration(row),received=Number(row.received_at);
 if(!uuid.test(d.contract))return result('manual_review','reference_not_exact');
 if(!order||order.order_id!==d.contract.toLowerCase()||!hex(order.email_hash)||sha(d.email)!==order.email_hash||!/^cs_live_[A-Za-z0-9_-]+$/.test(order.session_id||'')||!hex(order.snapshot_hash))return result('manual_review','order_match_not_confirmed');
 // Exact email hash match is routing evidence only, not proof that the submitter owns the address.
 if(!Array.isArray(settlements)||settlements.length>100)return result('matched','settlement_review_required',order.order_id);
 const eligible=settlements.filter(s=>s.order_id===order.order_id&&s.owner_id===order.owner_id&&s.sku===order.sku&&hex(s.evidence_hash)&&['pending','sending','sent'].includes(s.mail_state)&&Number(s.requested_at)>=received);
 if(d.kind==='cancellation'){
  if(!monthly.has(order.sku)||d.cancellationType==='extraordinary')return result('matched','special_cancellation_review',order.order_id);
  const c=eligible.filter(s=>s.kind==='cancellation'&&s.receipt_key==='cancel:'+order.order_id&&Number.isSafeInteger(Number(s.effective_at))&&Number(s.effective_at)>0);
  if(c.length!==1)return result('matched','cancellation_evidence_missing',order.order_id);
  const endAt=Number(c[0].effective_at);
  if(d.endDate&&berlinDate(endAt)!==d.endDate)return result('matched','requested_date_differs',order.order_id,[{receipt:c[0].receipt_key,endAt}]);
  return result('provider_evidence','cancellation_date_recorded',order.order_id,[{receipt:c[0].receipt_key,endAt}]);
 }
 const refunds=eligible.filter(s=>s.kind==='refund'&&/^refund:re_[A-Za-z0-9_-]+$/.test(s.receipt_key)&&Number.isSafeInteger(Number(s.amount_cents))&&Number(s.amount_cents)>0);
 const unique=new Map(refunds.map(r=>[r.receipt_key,r]));
 const evidence=Array.from(unique.values(),r=>({receipt:r.receipt_key,amount:Number(r.amount_cents)}));
 const amount=Number(order.amount_cents),total=evidence.reduce((sum,r)=>sum+r.amount,0);
 if(!Number.isSafeInteger(amount)||amount<=0||!Number.isSafeInteger(total)||(!monthly.has(order.sku)&&total>amount))return result('matched','refund_amount_review',order.order_id);
 if(monthly.has(order.sku))return result('matched','subscription_withdrawal_review',order.order_id,evidence);
 if(total===amount)return result('provider_evidence','full_refund_recorded',order.order_id,evidence);
 return result('matched',total>0?'partial_refund_review':'refund_evidence_missing',order.order_id,evidence);
}
export function rightsReviewStore(pool){
 return {
  async candidates(limit){if(!Number.isSafeInteger(limit)||limit<1||limit>50)throw Error('invalid_review_limit');const [rows]=await pool.execute("SELECT r.* FROM danini_public_contract_rights r LEFT JOIN danini_public_contract_rights_review a ON a.request_id=r.request_id WHERE r.review_state IN ('received','manual_review','matched','provider_evidence') ORDER BY COALESCE(a.checked_at,0),r.received_at LIMIT "+limit);return rows;},
  async order(orderId){const [rows]=await pool.execute('SELECT order_id,owner_id,sku,amount_cents,session_id,email_hash,snapshot_hash FROM danini_public_contract_confirmations WHERE order_id=?',[orderId]);return rows[0];},
  async settlements(o){const [rows]=await pool.execute('SELECT receipt_key,order_id,owner_id,sku,kind,requested_at,mail_state,evidence_hash,effective_at,amount_cents FROM danini_public_contract_settlements WHERE order_id=? AND owner_id=? AND sku=? LIMIT 101',[o.order_id,o.owner_id,o.sku]);return rows;},
  async record(row,out,now){
   const c=await pool.getConnection();try{await c.beginTransaction();const [rows]=await c.execute('SELECT review_state,fingerprint FROM danini_public_contract_rights WHERE request_id=? FOR UPDATE',[row.request_id]);
    if(!rows[0]||!known.includes(rows[0].review_state)||rows[0].fingerprint!==row.fingerprint){await c.rollback();return false;}
    await c.execute('INSERT INTO danini_public_contract_rights_review(request_id,order_id,review_state,reason_code,evidence_json,checked_at) VALUES (?,?,?,?,?,?) ON DUPLICATE KEY UPDATE order_id=VALUES(order_id),review_state=VALUES(review_state),reason_code=VALUES(reason_code),evidence_json=VALUES(evidence_json),checked_at=VALUES(checked_at)',[row.request_id,out.orderId,out.state,out.reason,JSON.stringify(out.evidence),now]);
    await c.execute('UPDATE danini_public_contract_rights SET review_state=? WHERE request_id=?',[out.state,row.request_id]);await c.commit();return true;
   }catch(e){await c.rollback();throw e;}finally{c.release();}
  },
  async backlog(now){
   const [rows]=await pool.execute("SELECT COUNT(*) AS open_count,SUM(CASE WHEN received_at<=? THEN 1 ELSE 0 END) AS older_48h,SUM(CASE WHEN received_at<=? THEN 1 ELSE 0 END) AS older_14d FROM danini_public_contract_rights WHERE review_state IN ('received','manual_review','matched','provider_evidence')",[now-2*day,now-14*day]);
   const r=rows[0]||{};return {open:Number(r.open_count)||0,older48h:Number(r.older_48h)||0,older14d:Number(r.older_14d)||0};
  }
 };
}
export async function reviewContractRights({store,now=Date.now,limit=20}){
 const counts={examined:0,manual:0,matched:0,providerEvidence:0,failed:0};
 for(const row of await store.candidates(limit)){
  counts.examined++;try{const d=readReviewDeclaration(row),order=uuid.test(d.contract)?await store.order(d.contract.toLowerCase()):null,settlements=order&&sha(d.email)===order.email_hash?await store.settlements(order):[],out=assessRightsEvidence(row,order,settlements);
   if(await store.record(row,out,now()))counts[out.state==='provider_evidence'?'providerEvidence':out.state==='matched'?'matched':'manual']++;
  }catch{counts.failed++;}
 }
 return {...counts,...await store.backlog(now())};
}
