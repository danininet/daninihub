# AutoDanini.de — bilingual commercial-channel release candidate (20.12.2026)

Owner direction: AutoDanini.de focuses on vehicles and machinery purchase preparation; DaniniHub remains the common brand/platform, Academy, Business and shared free tools. No third domain, second account system, new platform or duplicate backend. The production build includes an isolated, noindex AutoDanini.de release candidate; existing Hub routes and pricing remain unchanged. No DNS, payment, public pricing or automatic messages are activated by this PR.

## Build and verification

From repo root:
```sh
node docs/launch/autodanini-de/build.cjs /tmp/auto-preview
node docs/launch/autodanini-de/test-static.cjs /tmp/auto-preview
node docs/launch/autodanini-de/build.cjs /tmp/auto-release --release-candidate
node docs/launch/autodanini-de/test-static.cjs /tmp/auto-release --release-candidate
node docs/launch/autodanini-de/qa.cjs /tmp/auto-release
```
Output is a new directory outside the repo. The Hostinger platform build validates the same candidate and packages it in `dist/.autodanini-de`, then the existing Node entry serves only an explicit allowlist of pages/assets on exact `autodanini.de` and `www.autodanini.de` hostnames, ahead of any Hub backend route. The release carries the production build marker; no DNS or domain attachment is implied by a successful build. Both builds intentionally **noindex/nofollow and robots disallow** until public launch is confirmed; release candidate additionally generates self-canonical, reciprocal hreflang, x-default and sitemap. Do not copy it blindly into the existing Hub public release. The CTA prepares a local mail draft (the user may explicitly send it), with sector, package interest, first German seller question, optional referral and allowlisted UTM tags. It opens the existing free tool on DaniniHub. No auto submission, storage, fake checkout or new backend. Email draft is not proof of delivery. Seven vehicle/machine cards mirror existing Hub categories, plus two new private enquiry-only categories: parts/attachments and tyres/wheels. These show dedicated equipment/model, OEM/specification, quantity, condition and country fields; a listing is optional if the structured need is supplied. No catalogue lookup, guaranteed availability, fitment or roadworthiness is claimed. Hub free tool remains explicitly for vehicles/machines. Questions are deterministic, no AI calls, no fabricated reports.

## Gemini decisions consolidated
- Research report + Master Execution Blueprint + Partner Outreach/Rev-Share Playbook reviewed. Accept 2 domains / one DANINI identity; no additional subscriptions. Keep existing indexed guides and free tools on Hub, rather than blindly removing them. Unique copy, separate purpose.
- Private buyer SR: avoid wasted journeys and deposits; DE: prepare a purchase before viewing. Commercial buyer: pre-loading, transport and documentation triage. B2B buyer: machinery specs, proof of operation, RFQ on existing Business platform.
- Pilot hypotheses: €29 digital dossier, €79 seller communication, €149+ local coordination. These are INTERNAL hypotheses, absent from generated HTML; no call, 24-hour SLA, onsite or technical verification is asserted. For machinery and fleet requests, scope/effort has to be assessed separately; don't auto-apply the car price.
- Referral proposals: €5/€15/€25 (respectively), 10% first B2B invoice, only after payment and verified agreement. Internal assumptions, not profit or signed offer. Account for refunds, actual costs, payment fees and taxes before any commission. No unsolicited automated outreach; consent/appropriate channels, admin rules and approved partner contact only.
- Evidence-first content: anonymized examples and clearly identified synthetic illustrations, no real-client testimonials unless obtained, no unverified 'market price' or legal conclusions. Faceless content, text captions, SR/DE; no new AI spending.
- Existing agents may prepare structured intake and evidence, not invent missing fields, send, charge or guarantee outcomes. Use current verified runtime; the historical blueprint's hosting assumption is not authoritative. No new architecture.

## Release gate
1. Confirm domain routing/current registrar, TLS, isolated host mapping and rollback; never replace the Hub routes. Deploy isolated release candidate only; test /sr/, /de/, mobile layout, email receipt (not just mailto link), shared free tool and footer links. Verify Impressum/Datenschutz from the correct operator for this separate domain before public release; current Hub links are references, not adopted legal text.
2. Keep acquisition interest-only until applicable business status, actual availability and scope, and applicable consumer/privacy/contractual requirements are confirmed. Explicit permission for publishing legal texts/prices/checkout. Never promise technical inspection or legal/customs advice.
3. Paid launch: verify actual cost, delivery, Stripe/PayPal sandbox capture, server-side entitlement, idempotency, refund and isolation using existing systems. Do not activate affiliate unless agreement verified; partner covers own technical quote/terms. No fixed SLA before capacity test.
4. Production promotion: change robots to index only after live QA and owner release authorization; separate sitemap and GSC domain property. Maintain existing guides and avoid blanket redirects. Confirm apex and www HTTPS; demo-only status is not a paid release.
5. Attribution: campaign destination remains verified Hub until .de passed live QA. Track actual sessions, tool completions, explicit inquiries with source, qualified leads, actual orders and collected revenue separately. No assumed revenue.

## Parts, tyres and procurement (owner scope expansion)

Serve private owners, repair garages, carriers, farms and industrial purchasers. Start with structured procurement requests and comparison of documented offers (no inventory or reseller obligations). Individual parts, repeat bulk needs, attachments, wheels, tyres and consumables can enter via the same two categories. Only after proven demand and verified capacity consider paid RFQ support, repeat B2B procurement service or disclosed affiliate/referral agreements. Owner explicitly excludes stocking, buying/reselling merchandise, physical sales, warehouse, shipping and acting as importer. DANINI monetizes only verified digital assistance and agreed intermediation. Buyer contracts/pays supplier or independent provider directly. Never imply DANINI supplies, certifies or imports goods.

## Operating model — owner decision 20.12.2026
1. Buyer submits clear product/vehicle/machine requirements; automated structured intake and evidence draft within existing platform, no personal documents until a verified secure channel exists.
2. Assistants prepare seller questions, request criteria, compare customer-provided or legitimately accessible offers, and produce a shortlist with documented unknowns. No false market claims, no automated seller outreach.
3. Human decision gate: Dragan receives a qualified case and approves scope, commercial terms, referral or individual seller communication. Only then may authorized staff/agents execute approved steps. Never buy stock or accept goods on behalf of customers.
4. Existing Brevo supports opted-in communications, transactional correspondence only after verified sender/delivery and applicable approvals. Paperclip/OpenClaw execute on owner's existing local runtime; do not simulate activation or provision duplicate agents.
5. Payment is exclusively for the agreed digital service, not goods. Paid service must pass release gates; separate supplier transaction and return terms. Referral commissions require verified partner agreement and transparent disclosure.
