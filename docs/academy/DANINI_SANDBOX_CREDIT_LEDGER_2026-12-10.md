# Isolated credit ledger — 2026-12-10
Status: CODE, sandbox-only, disabled by default. Existing Academy identity is reused. No public route, no new payment checkout, no real grant, no production schema initialization.
The internal fixture grant is explicitly not payment verification. It must not be exposed as an endpoint or called from browser input. Before connecting real payments: create server-owned credit product/order records with approved price and units, bind authenticated owner at order creation, retrieve and validate completed capture from the provider, check merchant/currency/amount/order reference, enforce globally unique capture and mode, process refund/chargeback and expiry, and test with real sandbox captures. Do not reuse the existing PDF order as credit purchase. Existing PayPal capture verification is product-specific.
Reservation replay returns applied:false; callers must never execute inference on duplicate. Future paid inference must atomically combine credit debit, idempotency, and existing financial budget reservation before provider calls. No provider wiring is added here. No actual cost accounting or admin UI is claimed. Tests use mock transactions; real MariaDB concurrency and rollback QA required.

## Atomic inference reservation extension
Private sandbox factory now connects the existing provider with one transaction for account debit, unique reservation event, provider capacity and daily/monthly financial reservation. Duplicate requests do not invoke the provider. Provider failures after commit retain the reservation conservatively. No HTTP route, real payment, runtime activation, public schema migration or live AI call. Mock SQL and mock provider tests only; actual MariaDB concurrency still requires isolated integration QA.

## Sandbox payment reconciliation
Private server-owned credit order binding and PayPal GET verification (existing transport), with atomic capture grant and PAID transition. No approved product catalog, checkout route, actual capture, refund processing or live payment is supplied. Tests use fictional amounts and credits, not public prices. A full refund/chargeback reconciliation and actual MariaDB concurrency tests are release blockers. Existing guide order is unchanged.

## Budget observation Cron
Added separately packaged private hostinger-budget-job.cjs. It is disabled by default and records held alerts only, with no email or AI calls. Existing Gmail Cron is unchanged. Before activation verify real approved model cost bounds, budget limits, database backup, release path and owner approval; then test two cycles with deduplication. No Cron job was created or run in production.

## Owner budget mail
Private Cron dispatch uses established Brevo transactional endpoint, owner-only recipient equal to DIRECTOR_EMAIL, explicit enable and approval flags. Atomic state claim prevents repeated submission; ambiguous results never retry automatically. Accepted means provider acceptance, not delivery. No production activation, external mail, secret changes or new provider. Security-event alerts remain separate future work.
