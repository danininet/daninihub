// DANINI shared knowledge vocabulary v1.0; deterministic, no network or AI calls.
// An evidence record is structurally validated, never authenticated by this module.
export const MODEL_VERSION = '1.0.0';
export const STATUSES = Object.freeze(['VERIFIED','CLAIMED','UNKNOWN','CONFLICT','NOT_APPLICABLE']);
export const DOMAINS = Object.freeze({
 auto: ['Vehicle','Seller','PrivateSeller','BusinessSeller','Buyer','Listing','Document','Deposit','Risk','Recommendation'],
 business: ['Company','Inquiry','Process','Document','Offer','Obligation'],
 academy: ['Learner','Lesson','Skill','Exercise','Assessment'],
 knowledge: ['Topic','Concept','Definition','Article','Source','Reference'],
 commerce: ['Product','Customer','Order','Payment','Delivery'],
 marketing: ['Audience','Problem','Content','Channel','Campaign','Conversion'],
 operations: ['Task','Permission','Tool','Execution','Review','Result']
});
export const COMMON = Object.freeze(['Entity','Claim','Evidence','Verification','Risk','Decision','Task','Permission']);
const nonempty = v => typeof v === 'string' && v.trim().length > 0 && v.length <= 512;
export function normalizeClaim(record) {
 if (!record || typeof record !== 'object' || Array.isArray(record)) return {status:'UNKNOWN', evidence:null};
 const status = STATUSES.includes(record.status) ? record.status : 'UNKNOWN';
 if (status !== 'VERIFIED') return {status, evidence:null};
 const e=record.evidence;
 // Only a recorded human review with source, reference and date is eligible.
 // Server/operator authorization must be enforced by the caller; never pass public claims as trusted review.
 if (!e || !nonempty(e.source) || !nonempty(e.reference) || !nonempty(e.reviewer) ||
     typeof e.checkedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(e.checkedAt) ||
     !Number.isFinite(Date.parse(e.checkedAt))) return {status:'CLAIMED',evidence:null};
 return {status:'VERIFIED',evidence:{source:e.source,reference:e.reference,reviewer:e.reviewer,checkedAt:e.checkedAt}};
}
const CHECKS = Object.freeze([
 ['identity','AD-R01','Ist die Identität des Verkäufers nachvollziehbar geprüft?','Da li je identitet prodavca proverljiv i potvrđen?'],
 ['authority','AD-R04','Ist die Verkaufsberechtigung nachvollziehbar belegt?','Da li je pravo na prodaju potkrepljeno dokazom?'],
 ['vin','AD-R02','Stimmt die FIN mit Fahrzeug und Unterlagen überein?','Da li se VIN podudara sa vozilom i dokumentima?'],
 ['documents','AD-R06','Können die Originalunterlagen geprüft werden?','Da li se originalna dokumentacija može proveriti?'],
 ['recipient','AD-R05','Ist der Zahlungsempfänger nachvollziehbar dem Verkäufer zugeordnet?','Da li je primalac novca opravdano povezan sa prodavcem?']
]);
export function evaluatePreDeposit(input = {}, locale = 'sr') {
 if (!input || typeof input !== 'object' || Array.isArray(input)) input={};
 const de=locale==='de';
 const raw=input.checks && typeof input.checks==='object' ? input.checks : {};
 const checks=CHECKS.map(([id,rule,qde,qsr])=>({id,rule,...normalizeClaim(raw[id]),question:de?qde:qsr}));
 const conflicts=checks.filter(c=>c.status==='CONFLICT');
 const missing=checks.filter(c=>c.status!=='VERIFIED');
 const fraud=input.credibleFraudWarning===true;
 const inspected=normalizeClaim(input.inspection).status==='VERIFIED';
 const status=fraud||conflicts.length?'STOP':missing.length?'HOLD':inspected?'HUMAN_REVIEW':'VISIT';
 return {modelVersion:MODEL_VERSION,market:'DE',scope:'PRE_DEPOSIT',
   sellerType:['PRIVATE','BUSINESS'].includes(input.sellerType)?input.sellerType:'UNKNOWN',
   status,checks,missing:missing.map(c=>c.id),
   triggeredRules:[...new Set([...missing.map(c=>c.rule),...(conflicts.some(c=>c.id==='vin')?['AD-R03']:[]),...(fraud?['AD-R07']:[]),...(status==='VISIT'?['AD-R08']:[]),...(status==='HUMAN_REVIEW'?['AD-R09']:[])])],
   questions:status==='HOLD'?missing.slice(0,3).map(c=>c.question):[],
   humanReviewRequired:true,paymentAuthorized:false,independentVerificationRequired:true};
}
