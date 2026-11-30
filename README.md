# DANINI Automotive Import Intelligence

## Hosting decision — 30 November 2026

**Hostinger is the only approved LIVE and staging website hosting.** See [AGENTS.md](AGENTS.md) for the binding owner decision DANINI-HOSTING-2026-11-30 and execution constraints. Cloudflare website hosting, staging and gateway deployments are legacy only; do not deploy or restore them. The migration is not yet verified complete. Cloudflare DNS and necessary existing non-hosting services may remain.


Clean production repository for the DANINI automotive import system.

**DECIDE · VERIFY · EXECUTE**

Current production runtime contains only:
- server-rendered DE/SR public website,
- Import Passport / SafeBuy / Model DNA engine,
- FieldCheck and Pro Mechanic flow,
- Original Parts Desk,
- driver / trailer / truck service requests,
- Stripe + PayPal authorization/capture,
- Import Base Čalije connection,
- Knowledge Garage,
- protected owner quote desk,
- durable ImportOS store,
- tests and deployment workflow.

No React/Vite frontend is used in production.
Historical code is not present in the working tree.

## DANINI B2B isolated implementation

The Astro migration is on a separate build path: `npm run build:platform`.
Legacy Cloudflare production build and `wrangler.jsonc` are retained for historical transition evidence only; do not use them for new hosting deployments. Use the existing Hostinger Node.js integration and isolated Hostinger QA.
See [implementation status and release blockers](docs/b2b/READINESS.md) and
[regulatory/cost evidence](docs/b2b/REGULATORY_AND_COST_REVIEW.md).
