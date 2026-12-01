import type { Env } from "../lib/env";
import { analyze, auriFilter } from "../ai/analyze";
import { digest } from "../security/http";
import { audit } from "../api/intake";
import { mail } from "../lib/mail";

export async function recordReceipt(env: Env, id: string) {
  const object = await env.DOCUMENTS.get(`cases/${id}/intake.json`);
  if (!object) throw Error("INTAKE_MISSING");
  const input = await object.json<any>();
  const row = await env.DANINI_DB.prepare(
    "SELECT reference FROM cases WHERE id=?",
  )
    .bind(id)
    .first<{ reference: string }>();
  if (!row) throw Error("CASE_MISSING");
  await mail(env, id, "receipt", {
    to: [{ email: input.email }],
    templateId: input.language === "de" ? 48 : 49,
    params: { REFERENCE: row.reference },
  });
  await mail(env, id, "director", {
    to: [{ email: env.DANINI_NOTIFY_TO }],
    subject: `DANINI ${row.reference}: ${input.vertical}`,
    textContent: `New business intake. Reference: ${row.reference}\nCase: ${id}\nUse the authenticated director review tool. No report is released without a decision.`,
  });
  return { recorded: true };
}

export async function prepareDraft(env: Env, id: string) {
  const object = await env.DOCUMENTS.get(`cases/${id}/intake.json`);
  if (!object) throw Error("INTAKE_MISSING");
  const input = await object.json();
  const draft = await analyze(env, input);
  const serialized = JSON.stringify(draft),
    hash = await digest(serialized);
  await env.DOCUMENTS.put(`cases/${id}/draft.json`, serialized, {
    httpMetadata: { contentType: "application/json" },
  });
  await env.DANINI_DB.prepare(
    "UPDATE cases SET status='awaiting_approval',draft_hash=?,review_deadline=? WHERE id=? AND status='received'",
  )
    .bind(hash, Math.floor(Date.now() / 1000) + 72 * 3600, id)
    .run();
  await audit(env, id, "draft_prepared");
  return { hash };
}

export async function releaseReport(env: Env, id: string) {
  const row = await env.DANINI_DB.prepare(
    "SELECT status,reference,draft_hash,approved_hash,expires_at FROM cases WHERE id=?",
  )
    .bind(id)
    .first<any>();
  if (
    !row ||
    row.status !== "approved" ||
    row.expires_at <= Date.now() / 1000 ||
    row.draft_hash !== row.approved_hash
  )
    return { released: false };
  const object = await env.DOCUMENTS.get(`cases/${id}/draft.json`);
  if (!object) throw Error("DRAFT_MISSING");
  const text = await object.text();
  if ((await digest(text)) !== row.approved_hash)
    throw Error("DRAFT_CHANGED");
  const inputObject = await env.DOCUMENTS.get(
    `cases/${id}/intake.json`,
  );
  if (!inputObject) throw Error("INTAKE_MISSING");
  const input = await inputObject.json<any>();
  const draft = JSON.parse(text);
  if (auriFilter(draft, true).status !== "PASS")
    throw Error("DRAFT_SCHEMA_FAILED");
  const de = draft.language === "de";
  const report = [
    `DANINI | ${row.reference}`,
    draft.generatedBy === "ai"
      ? de
        ? "KI-unterstützter, menschlich freigegebener administrativer Bericht"
        : "Administrativni izveštaj uz AI podršku, odobren od odgovornog lica"
      : de
        ? "Regelbasierter, menschlich freigegebener administrativer Bericht"
        : "Administrativni izveštaj na osnovu pravila, odobren od odgovornog lica",
    draft.summary,
    ...draft.missingData.map((x: string) => "- " + x),
    ...(draft.questions || []).map((x: string) => "? " + x),
    ...draft.limitations,
  ].join("\n\n");
  const accepted = await mail(env, id, "final", {
    to: [{ email: input.email }],
    subject: `DANINI | ${row.reference}`,
    textContent: report,
  });
  const deliveryStatus = env.B2B_QA_NO_SEND === "true" ? "qa_suppressed" :
    env.B2B_DELIVERY_HOLD === "true" ? "authorization_hold" :
    accepted ? "provider_accepted" : "needs_reconciliation";
  await env.DANINI_DB.prepare(
    "UPDATE cases SET delivery_status=? WHERE id=?",
  )
    .bind(deliveryStatus, id)
    .run();
  await audit(
    env,
    id,
    deliveryStatus === "qa_suppressed" ? "qa_report_suppressed" :
      deliveryStatus === "authorization_hold" ? "delivery_authorization_hold" :
      accepted ? "report_provider_accepted" : "delivery_needs_reconciliation",
  );
  return { released: accepted, deliveryConfirmed: false };
}
