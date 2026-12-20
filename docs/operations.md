# Founder operations

The command centre lives at `/admin/operations` and requires the administrator account whose database user ID matches the server environment variable `FOUNDER_USER_ID`. It is separate from the student interface. Without that setting it fails closed. When an administrator signs in and opens `/admin`, the setup notice displays that account's own user ID; set `FOUNDER_USER_ID` to the founder's ID in the server environment, then restart the server. Never select someone else's account. The existing billing guide explains the same founder setting.

The page reads local records for students, distinct students with a practice attempt in the last 30 days, subscriptions, reviewed lesson records, published courses, unlicensed resource records, tasks, approvals and webhook delivery. Subscription values can mix test and live data. Reviewed lessons are not mastery or course completion. Revenue collected, expenditure, retention, agent execution costs and other unavailable measurements are deliberately not invented.

## Roles, tasks and approvals

The 24 workforce entries are role definitions, not running agents. The founder can register missing definitions in the database as `planned`; doing so preserves existing records and creates no tasks, credentials, connections or model calls. `npm run db:seed-ops` performs the same non-destructive registration. The previous seeder included example tasks and approvals; existing `system`-created records may include those examples and must be independently verified. This change does not delete existing records.

An instruction form records the founder's text, selected role, workflow and priority as a queued task. It does not generate a plan or execute an instruction. Workflows with a review gate create a pending approval request. Only the configured founder can change task status or record approval decisions; those decisions are audited and never themselves perform the proposed action. The inbox displays the oldest 100 pending requests. External agent task updates are limited to their assigned role and cannot mark tasks done. Agents cannot grant their own permissions or approve tasks.

The approval inbox is not yet integrated as a mandatory approval token into every existing administrative action. Financial payments, publishing, permission changes and deployments need their own founder checks and review; do not treat the inbox as a complete enforcement layer or connect autonomous agents to consequential systems.

## Emergency stop and connections

The founder can pause Cadence agent API authentication and delivery of queued agent webhooks. The switch is stored in the existing feature flags table and changes are audited. The stop is checked on each incoming agent request and between webhook deliveries. It does not cancel already-running requests or stop a third-party service. The classroom AI tutor is a separate service and is not controlled by this switch.

The founder can register, enable or pause a role. A key named with that exact role code is blocked while the role is planned or paused; older keys that use a different name are controlled by revoking the key or the global stop. A role marked active or a key present does not prove an external agent is connected. The current dashboard reports credential presence and last use rather than claiming liveness.

No Accio Work or other external worker is assumed connected. Before connecting one, perform a security and privacy review, configure the approved HTTPS endpoint, register the role and enable it, issue a separate key with only necessary scopes, and transmit secrets using an approved secure channel. The existing API exposes `/api/agent/ops` for scoped task reads and updates, as well as separate scoped proposal and aggregate metrics endpoints. The founder manages keys and endpoints under `/admin/agents`. New keys and webhook secrets are displayed in the action response, not embedded in the URL; keys cannot be retrieved again. Existing webhook signing secrets are stored in the database, so production secret-at-rest protection and endpoint destination validation still need work. No external endpoint is contacted merely by registering a role or submitting a task.

## Remaining work

The system has no autonomous COO, model-driven planning, task dependencies, schedule runner, automatic retries for tasks, delivery confirmation from Accio Work, agent budget enforcement, token accounting or per-agent cost calculation. It does not send reports or communications. Licensing and academic publication need full workflow and rights verification, and student administration needs guardian controls and privacy review. Rate limits are process-local. Production deployment requires security review, an external secret manager, hardened webhook destinations, reliable queues, backup and restore testing, monitoring and a complete approval enforcement audit.
