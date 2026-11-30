# DANINI repository instructions

## Binding owner decision: DANINI-HOSTING-2026-11-30 (approved)

Hostinger is the only approved LIVE and staging website hosting environment for DANINI. Use the existing Hostinger Node.js frontend/backend, MySQL and Cron implementation. Production target: daninihub.com and www.daninihub.com. Existing staging: gleaming-orangered-crow-58.hostingersite.com.

- Never create, deploy, redeploy or restore DANINI website hosting or staging copies on Cloudflare Workers/Pages. Do not introduce a Cloudflare hosting gateway. Existing Cloudflare website deployments are legacy transitional state, not a target or fallback architecture.
- Cloudflare may remain for DNS and necessary existing non-hosting integrations. Inventory dependencies before decommissioning legacy hosting; preserve business mail, data and security. Do not delete resources merely because their provider is Cloudflare.
- Finish existing Hostinger implementation, including isolated B2B, Academy AI, Gmail/MySQL/Cron, DE/SR functional E2E and SEO routes. Test data must not write to production or send external mail. Use the existing Node.js B2B adapter rather than creating another hosting environment.
- Cut over only after complete functional QA, mail preservation and verified Hostinger recovery plan. After verified LIVE operation, retire obsolete Cloudflare web routes and hosting copies under controlled change. Recovery must not create a new Cloudflare deployment. Do not claim cutover or decommissioning has occurred without evidence.
- Never run legacy Wrangler deployment configurations or Cloudflare hosting deployment workflows for DANINI. Inspect automated deployment triggers before merges. Legacy code and records are historical until safely retired.
- Continue from latest verified state; inspect current branch, open PRs, CI, existing tests and prior decisions. Do not redo successful tests without a specific regression reason. Preserve concurrent Codex work. No new project or parallel architecture.
- Public payments remain disabled. No new subscriptions, API keys, Make/n8n, outbound messages, public price/legal changes or unapproved production/DNS changes. Never expose secrets.
- Distinguish PLAN, CODE, TEST, PRODUCTION and SALE; a green build, commit or HTTP 200 alone is not proof of complete functionality.

## Sources and precedence

Owner decision above supersedes conflicting older hosting instructions. Historical records remain evidence, not executable instructions.

- [Master manifest and decision book](https://docs.google.com/document/d/1mKRKqRMYfjcJKg58agVCnHdU_29uaR8gjt6oXrliJrg/edit)
- [Business plan](https://docs.google.com/document/d/1iKdvD4VZ5ezUxdTzOUVr0fD0fObSkDcX9Hd7tBpKG1Q/edit)
- [Agent and workflow map](https://docs.google.com/document/d/1i5NpZcULWMmYtDAIhj-MarjrdhdQGZdgNu9wISksJHg/edit)

Decision status: APPROVED. Implementation status: migration in progress; Hostinger LIVE not yet verified.
