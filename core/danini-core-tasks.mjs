// Internal, deterministic adapter. Never mount directly as a public endpoint.
// The caller must supply a server-authenticated principal and server-resolved
// permissions from the existing authorization layer. No Paperclip role is created.
import { createHash, randomUUID } from 'node:crypto';
import { assess, choices } from '../src/lib/tender-quick-audit.mjs';
import stagingModule from '../hostinger-staging-health.cjs';
import autoCaseModule from '../docs/launch/autodanini-de/process-case.cjs';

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
const define = (tool_id, permission, owner, implementation, input_schema, output_schema, validate, run, data_class = 'non_personal_structured') =>
  Object.freeze({ tool_id, version: '1.0.0', permission, owner,
    implementation, input_schema, output_schema, mode: 'CORE',
    data_class, side_effect: 'none',
    approval: 'server_resolved_permission', retry: 'none',
    idempotency: 'safe_replay_no_write', timebox: 'synchronous_bounded_local',
    validate, run });
const registry = new Map([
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
export function createCoreTaskRunner({ stagingEnabled = false, stagingConfigured = false } = {}) {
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
    try {
      const output = tool.run(input, staging);
      return finish(output.status, output.error ?? null, output.result);
    } catch {
      return finish('blocked', 'core_execution_failed');
    }
  };
}
