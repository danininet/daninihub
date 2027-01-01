# Hostinger private Paperclip Cron

This is a one-shot bridge to the existing Paperclip/OpenClaw runtime, not a replacement
for that runtime or the existing Core dispatcher. It does not create agents, change
permissions, set model configuration, generate tasks, mark tasks done or call OpenRouter.
Use the existing owner-authorized Paperclip credential and original recovery roster.

Private runtime prerequisites (not in Git or public web directory):
- `DANINI_AGENT_ROSTER_FILE`: absolute path to the recovered original 35-agent JSON, mode 0600.
- `PAPERCLIP_API_URL`: existing reachable Paperclip origin (HTTPS, or local loopback HTTP).
- `PAPERCLIP_API_KEY`: existing authorized credential with roster, issue, run telemetry and wake
  privileges. Do not create a token solely to satisfy the script.
- Existing Hostinger MySQL settings (same importos-store connection configuration).
- Existing financial guard and independently verified OpenClaw adapter configuration:
  free-first OpenRouter, existing approved quota, no unintended paid fallback, no automatic
  outbound or production changes. Only after verification set
  `HOSTINGER_AI_FINANCIAL_GUARD=true`, `DANINI_PAPERCLIP_ADAPTER_BUDGET_VERIFIED=true`,
  and `DANINI_PAPERCLIP_CRON_ENABLED=true` using private runtime settings.

Schedule the private CLI `node /absolute/path/hostinger-paperclip-job.cjs` using the
existing Node 22 Cron; at most once per five minutes, never as a public endpoint.
The existing runtime environment loader is used. Without these prerequisites the CLI
fails closed. Paused, errored or terminated agents are not automatically resumed;
repair and authorize their existing adapter configuration in Paperclip first.

The job validates the live roster against all 35 original IDs and reporting edges,
locks via existing MySQL, checks run telemetry, then requests at most one assigned
actionable issue. Paperclip produces the execution ID, logs and eventual outcome.
A wake acceptance is NOT task completion. Read the existing heartbeat run and issue
result/review to prove business execution. No new model token spend is initiated by
the bridge itself; a successfully woken existing adapter may use its configured
model budget. No guarantee that Paperclip is currently hosted or reachable.

Existing Core #461 and budget observer are unchanged. No database schema changes.
