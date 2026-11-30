import {
  WorkflowEntrypoint,
  type WorkflowEvent,
  type WorkflowStep,
} from "cloudflare:workers";
import type { Env } from "../lib/env";
import { audit } from "../api/intake";
import { recordReceipt, prepareDraft, releaseReport } from "./intake-steps";
export class IntakeWorkflow extends WorkflowEntrypoint<
  Env,
  { caseId: string }
> {
  async run(event: WorkflowEvent<{ caseId: string }>, step: WorkflowStep) {
    const id = event.payload.caseId;
    await step.do("receipt-and-director-notification", () => recordReceipt(this.env, id));
    await step.do(
      "prepare-administrative-draft",
      {
        retries: { limit: 2, delay: "10 seconds", backoff: "exponential" },
        timeout: "1 minute",
      },
      () => prepareDraft(this.env, id),
    );
    // Payload contains only a decision identifier. The authenticated D1 decision,
    // exact draft hash and expiry are the authority, not the event payload.
    try {
      await step.waitForEvent("director-review", {
        type: "director-decision",
        timeout: "72 hours",
      });
    } catch {
      await step.do("review-deadline", async () => {
        await this.env.DANINI_DB.prepare(
          "UPDATE cases SET status='review_expired' WHERE id=? AND status IN ('awaiting_approval','revision_requested')",
        )
          .bind(id)
          .run();
        await audit(this.env, id, "review_deadline_reached");
        return true;
      });
    }
    return step.do("release-approved-report", () => releaseReport(this.env, id));
  }
}
