# AutoDanini.de — bilingual sales-channel preview (20.12.2026)

Owner direction: focus AutoDanini.de on demand validation and eventual commercial offers, keep DaniniHub as the common platform. New DE/SR design and offer hypothesis, not a second application backend. Existing production build does not use this directory. No production, DNS, payment, public pricing, new dependencies or external messaging is activated by this change.

## Preview

From repository root, using the existing Node and existing image/logo:
`node docs/launch/autodanini-de/build.cjs /tmp/autodanini-de-preview`

Output MUST be a new directory outside the repo. Serve ONLY for a controlled preview; root language chooser and distinct /sr/ and /de/ pages. The output is deliberately noindex/nofollow and blocks robots. Do not copy it blindly into the existing DaniniHub public release. The CTA prepares a local mail draft (user may explicitly send it) and the existing free tool opens on DaniniHub. No auto submission, storage, fake checkout or new backend. UTM parameters are allowlisted and appear only in the inquiry draft, not as evidence of actual clicks or submitted leads.

`node docs/launch/autodanini-de/test-static.cjs /tmp/autodanini-de-preview`
`node docs/launch/autodanini-de/qa.cjs /tmp/autodanini-de-preview` (existing Playwright and installed Chromium; optional CHROMIUM_PATH and SCREENSHOTS). Browser test covers phone and desktop.

## Launch gate

1. Confirm real registrar/zone, current routing/TLS, verified existing runtime and independent host mapping. Do not replace DaniniHub routes. Deploy isolated preview only, then test /sr/, /de/, email delivery and destination links, shared identity and mobile layout. Never duplicate accounts/backend.
2. Keep early launch interest-only until applicable business status, correct product claims, privacy and contractual information, support and applicable consumer checkout/withdrawal obligations are confirmed. Confirm a tested noncommercial inquiry destination (mail draft is fallback, not delivery receipt). Review country-specific legal requirements. No price publication or live checkout without owner approval and verified capacity.
3. Before converting to paid offer: validate actual price, delivery scope, provider sandbox capture, server-side entitlement, idempotency, refund and isolation. No promised 24-hour turnaround, independent vehicle verification, market data or call/onsite service unless proven. Partners quote separately; no active affiliation claimed. Do not reuse DaniniHub legal pages as AutoDanini legal texts without verifying applicability; linked only for preview.
4. Production promotion: switch from preview robots only after owner authorizes public launch and scope; create self-canonicals /sr/ and /de/, reciprocal hreflang, separate sitemap and GSC domain property. Preserve existing DaniniHub educational guides, no duplicates or broad redirects. Test HTTPS/apex and www.
5. Attribution: campaign links in campaigns.md start at the verified Hub destination until the .de domain passes live QA; switch links only after that. Measure actual unique sessions/visits, tool completions, explicit inquiries with source, confirmed qualified intent, orders and revenue separately. No assumed revenue.

Draft price hypotheses from owner's provided Gemini guidance: €29, €79 and from €149. Higher tiers not deliverable/approved yet. The initial candidate is self-service online check only; written contact and third-party coordination require actual validation and cost approval. All price text in the preview is explicitly provisional.
