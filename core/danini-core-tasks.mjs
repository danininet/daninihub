// Internal, deterministic adapter. Never mount directly as a public endpoint.
// The caller must supply a server-authenticated principal and server-resolved
// permissions from the existing authorization layer. No Paperclip role is created.
import { createHash, randomUUID } from 'node:crypto';
import { assess, choices } from '../src/lib/tender-quick-audit.mjs';
import stagingModule from '../hostinger-staging-health.cjs';
import autoCaseModule from '../docs/launch/autodanini-de/process-case.cjs';
import nativeJob from '../hostinger-native-job.cjs';

const { createStagingHealth } = stagingModule;
const { processCase } = autoCaseModule;
const identifier = value => typeof value === 'string' &&
  /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,95}$/.test(value);
const plain = value => value !== null && typeof value === 'object' &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
function exact(value, keys) {
  return plain(value) && Reflect.ownKeys(value).length === keys.length &&
    keys.every(key => Object.hasOwn(value, key) &&
      Object.hasOwn(Object.getOwnPropertyDescriptor(value, key), 'value'));
}
function tenderInput(value) {
  if (!exact(value, ['answers']) || !Array.isArray(value.answers) ||
      value.answers.length !== 5 || Reflect.ownKeys(value.answers).length !== 6) return null;
  const answers = [];
  for (let i=0; i<5; i++) {
    const d = Object.getOwnPropertyDescriptor(value.answers, String(i));
    if (!d || !Object.hasOwn(d, 'value') || !choices.includes(d.value)) return null;
    answers.push(d.value);
  }
  return { answers };
}
const noInput = value => exact(value, []) ? {} : null;
const bounded = (value, max) => typeof value === 'string' && value.length <= max;
const autoFields = ['schema','locale','service','sector','listing','parts','campaign','referral','sellerQuestion'];
function allowedRecord(value, allowed, required = []) {
  return plain(value) && Reflect.ownKeys(value).every(key => allowed.includes(key) &&
    Object.hasOwn(Object.getOwnPropertyDescriptor(value,key),'value')) &&
    required.every(key => Object.hasOwn(value,key));
}
function autoInput(value) {
  if (!allowedRecord(value,autoFields,autoFields.slice(0,5)) ||
      value.schema !== 'autodanini.case.v1' || !bounded(value.locale,2) ||
      !bounded(value.service,16) || !bounded(value.sector,32) ||
      !bounded(value.listing,500)) return null;
  let parts = null;
  if (Object.hasOwn(value,'parts') && value.parts !== null) {
    const p = value.parts;
    if (!exact(p,['equipment','specification','quantity','condition','destination']) ||
        !bounded(p.equipment,100) || !bounded(p.specification,120) ||
        !Number.isInteger(p.quantity) || !bounded(p.condition,16) ||
        !bounded(p.destination,60)) return null;
    parts = {equipment:p.equipment,specification:p.specification,quantity:p.quantity,
      condition:p.condition,destination:p.destination};
  }
  const campaign = {};
  if (Object.hasOwn(value,'campaign')) {
    const keys = ['utm_source','utm_medium','utm_campaign','utm_content'];
    if (!allowedRecord(value.campaign,keys)) return null;
    for (const key of keys) if (Object.hasOwn(value.campaign,key)) {
      if (!bounded(value.campaign[key],60)) return null;
      campaign[key] = value.campaign[key];
    }
  }
  const referral = Object.hasOwn(value,'referral') ? value.referral : null;
  if (referral !== null && !bounded(referral,32)) return null;
  // The exported interest form may carry a proposed question; never use it as
  // an instruction or reproduce it in the ledger. The existing processor sets questions.
  if (Object.hasOwn(value,'sellerQuestion') && !bounded(value.sellerQuestion,500)) return null;
  return {schema:value.schema,locale:value.locale,service:value.service,sector:value.sector,
    listing:value.listing,parts,campaign,referral};
}
// Internal evidence qualification, not automated discovery or legal consent.
// Inputs are reviewed evidence labels; scores do not establish factual truth.
const signalKeys=['source','reference','asOf','published','deadline','kind','need','intent','fit','channel'];
const day=value=>typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value;
function demandInput(value) {
  if(!exact(value,['signals'])||!Array.isArray(value.signals)||value.signals.length<1||
      value.signals.length>100||Reflect.ownKeys(value.signals).length!==value.signals.length+1) return null;
  const signals=[];
  for(let i=0;i<value.signals.length;i++){
    const d=Object.getOwnPropertyDescriptor(value.signals,String(i));
    if(!d||!Object.hasOwn(d,'value'))return null;
    const s=d.value;
    if(!exact(s,signalKeys)||!['TED','EEN','official_portal','community','marketplace','inbound'].includes(s.source)||
       !identifier(s.reference)||!day(s.asOf)||!day(s.published)||s.published>s.asOf||
       (s.deadline!==null&&(!day(s.deadline)||s.deadline<s.published))||
       !['buyer_request','supplier_offer','hypothesis'].includes(s.kind)||
       !['specific','general','unknown'].includes(s.need)||
       !['direct_paid','related_purchase','unconfirmed'].includes(s.intent)||
       !['direct','possible','none'].includes(s.fit)||
       !['official','inbound_consent','unknown','restricted'].includes(s.channel))return null;
    signals.push(Object.fromEntries(signalKeys.map(k=>[k,s[k]])));
  }
  if(signals.some(s=>s.asOf!==signals[0].asOf))return null;
  return {signals};
}
function qualifyDemand({signals}) {
  const unique=new Map();let duplicateCount=0;
  for(const s of signals){
    const key=s.source+':'+s.reference.toLowerCase();
    if(unique.has(key)){
      duplicateCount++;
      const prior=unique.get(key);
      if(JSON.stringify(prior.signal)!==JSON.stringify(s))prior.conflict=true;
    }else unique.set(key,{signal:s,conflict:false});
  }
  const items=[];
  for(const [key,{signal:s,conflict}] of unique){
    const days=(a,b)=>(Date.parse(a)-Date.parse(b))/86400000;
    const expired=s.deadline!==null&&s.deadline<=s.asOf;
    const stale=s.deadline===null&&days(s.asOf,s.published)>30;
    const intent=s.kind==='buyer_request'?({direct_paid:25,related_purchase:10,unconfirmed:0})[s.intent]:0;
    const urgency=s.deadline!==null&&!expired?(days(s.deadline,s.asOf)<=14?15:days(s.deadline,s.asOf)<=30?10:5):0;
    const parts={need:({specific:30,general:10,unknown:0})[s.need],
      intent,fit:({direct:20,possible:10,none:0})[s.fit],urgency,
      channel:['official','inbound_consent'].includes(s.channel)?10:0};
    const score=Object.values(parts).reduce((a,b)=>a+b,0);
    const qualified=!expired&&!stale&&!conflict&&s.kind==='buyer_request'&&s.need==='specific'&&
      s.intent==='direct_paid'&&s.fit==='direct'&&parts.channel===10&&score>=75;
    const next=expired?'archive':(stale||conflict||s.channel==='restricted'||
      (['TED','official_portal'].includes(s.source)&&s.deadline===null))?'recheck':
      score>=50&&s.fit!=='none'&&s.channel!=='unknown'?'prepare_for_review':'research_only';
    items.push({key,score,parts,qualified,next,externalCommunication:'not_authorized'});
  }
  return {status:'review',items,duplicateCount};
}
const define = (tool_id, permission, owner, implementation, input_schema, output_schema, validate, run, data_class = 'non_personal_structured') =>
  Object.freeze({ tool_id, version: '1.0.0', permission, owner,
    implementation, input_schema, output_schema, mode: 'CORE',
    data_class, side_effect: 'none',
    approval: 'server_resolved_permission', retry: 'none',
    idempotency: 'safe_replay_no_write', timebox: 'synchronous_bounded_local',
    validate, run });
const registry = new Map([
  ['sales.demand.qualify',define('sales.demand.qualify','core:demand:qualify',
    'Sales Development / Market Research','core/danini-core-tasks.mjs#qualifyDemand',
    '{signals: 1–100 reviewed public evidence labels, bounded and no contact data}',
    '{status,items,duplicateCount}',demandInput,
    input=>({status:'completed',result:qualifyDemand(input)}))],
  ['business.tender.assess', define('business.tender.assess', 'core:tender:assess',
    'Business', 'src/lib/tender-quick-audit.mjs#assess',
    '{answers: five yes|partial|no|unknown}',
    '{score,gaps,status,eligibility}', tenderInput,
    input => ({ status: 'completed', result: assess(input.answers) }))],
  ['autodanini.case.prepare', define('autodanini.case.prepare','core:autodanini:prepare',
    'AutoDanini / Intake', 'docs/launch/autodanini-de/process-case.cjs#processCase',
    'autodanini.case.v1 export (bounded, allowlisted)',
    '{schema,reference,state,payment,externalCommunication,workItems}', autoInput,
    input => {
      let work;
      try { work = processCase(input); }
      catch { return {status:'rejected',error:'invalid_autodanini_case',result:null}; }
      // Never echo the original listing, source, campaign or contact data in evidence.
      // These work items are existing draft labels, NOT verified Paperclip identities.
      const {schema,reference,state,payment,externalCommunication,workItems} = work;
      return {status:'completed',result:{schema,reference,state,payment,externalCommunication,workItems}};
    }, 'customer_provided_internal')],
  ['operations.staging.configuration', define('operations.staging.configuration',
    'core:staging:read', 'CTO / Operations', 'hostinger-staging-health.cjs#createStagingHealth',
    '{}', '{ok,mode,staging}', noInput,
    (_input, staging) => {
      const result = createStagingHealth(staging)();
      return { status: result.ok ? 'completed' : 'blocked',
        error: result.ok ? null : 'staging_not_configured', result };
    })]
]);

// Metadata only: the registry's implementation functions cannot be overridden by tasks.
export const coreTaskRegistry = Object.freeze([...registry.values()].map(({validate,run,...meta}) =>
  Object.freeze(meta)));
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const usage = Object.freeze({ model: null, ai_calls: 0, input_tokens: 0, output_tokens: 0,
  reserved_ai_micro_eur: 0, actual_ai_micro_eur: 0 });

/**
 * @param {object} options trusted process configuration, not request payload
 * @param {boolean} options.stagingEnabled existing staging gate
 * @param {boolean} options.stagingConfigured already evaluated local configuration
 * @returns {(task: object, principal: object) => object}
 *
 * principal = { subject: opaque internal ID, role: existing resolved role ID,
 *               permissions: existing authorization adapter's resolved grants }.
 * Mapping these two specific permissions to actual roles is intentionally a separate
 * integration step; nothing here authenticates callers or trusts task-supplied roles.
 */
function createRunner({ stagingEnabled = false, stagingConfigured = false } = {}, executePrepared = null) {
  const staging = Object.freeze({ enabled: stagingEnabled === true,
    configured: () => stagingConfigured === true });
  return function execute(task, principal) {
    const started_at = new Date().toISOString();
    const run_id = randomUUID();
    let task_id = null, correlation_id = null, actor = null, role = null, tool = null, input_hash = null, idempotency_key = null;
    const finish = (status, error = null, result = null) => ({
      task_id, correlation_id, run_id, actor, role, tool_id: tool?.tool_id ?? null,
      tool_version: tool?.version ?? null, mode: 'CORE', started_at,
      finished_at: new Date().toISOString(), status, error, input_hash, idempotency_key,
      result, usage, review_required: status === 'review' ||
        result?.state === 'awaiting_owner_review' || result?.status === 'review', side_effect: 'none'
    });
    if (!exact(task, ['task_id','correlation_id','task_type','input']) ||
        !identifier(task.task_id) || !identifier(task.correlation_id) ||
        typeof task.task_type !== 'string' || task.task_type.length > 96)
      return finish('rejected', 'invalid_task');
    task_id = task.task_id; correlation_id = task.correlation_id;
    if (!plain(principal) || !identifier(principal.subject) || !identifier(principal.role) ||
        !Array.isArray(principal.permissions))
      return finish('denied','authenticated_principal_required');
    actor = principal.subject; role = principal.role;
    tool = registry.get(task.task_type);
    if (!tool) return finish('review', 'unknown_task_type');
    if (!principal.permissions.includes(tool.permission)) return finish('denied', 'permission_denied');
    const input = tool.validate(task.input);
    if (!input) return finish('rejected', 'invalid_input');
    input_hash = digest(input);
    // No DB or cache: repeated read-only calculations can execute again without
    // duplicating any effect. This key is suitable for the existing external ledger,
    // but does not claim durable deduplication or exactly-once task completion.
    idempotency_key = digest([actor, task_id, tool.tool_id, tool.version, input_hash]);
    const run = () => {
      try {
        const output = tool.run(input, staging);
        return finish(output.status, output.error ?? null, output.result);
      } catch { return finish('blocked', 'core_execution_failed'); }
    };
    return executePrepared ? executePrepared(tool.tool_id,idempotency_key,run) : run();
  };
}

export function createCoreTaskRunner(options={}) {return createRunner(options);}

// Internal adapter for an existing server-resolved principal only. No new role,
// scheduling API or public route. Persist execution metadata, not customer input
// or result data. Duplicate calls report the previously recorded outcome.
export function createDurableCoreTaskRunner(pool,options={}) {
 return createRunner(options,(job,key,run)=>nativeJob.runNativeJob(pool,job,async()=>run(),{key}));
}
