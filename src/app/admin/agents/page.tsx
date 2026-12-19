import Link from "next/link";
import { redirect } from "next/navigation";
import {
  createAgentEndpointAction,
  createAgentKeyAction,
  dispatchAgentEventsAction,
  revokeAgentKeyAction,
} from "@/app/actions/agent-admin";
import { AGENT_SCOPES, SCOPE_DESCRIPTION } from "@/lib/agent/scopes";
import { can } from "@/lib/auth/rbac";
import {
  listAgentEndpoints,
  listAgentKeys,
  listRecentAgentEvents,
} from "@/server/agent-webhooks";
import { requireUser } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function AdminAgentsPage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string;
    created?: string;
    revoked?: string;
    secret?: string;
    dispatched?: string;
    failed?: string;
  }>;
}) {
  const user = await requireUser("/admin/agents");
  if (!can(user.role, "billing:manage")) redirect("/app?error=forbidden");

  const messages = await searchParams;
  const [keys, endpoints, events] = await Promise.all([
    listAgentKeys(),
    listAgentEndpoints(),
    listRecentAgentEvents(),
  ]);

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Integrations</div>
          <h1 style={{ fontSize: "2.1rem", marginTop: "0.3rem" }}>Business agents</h1>
        </div>
        <span className="badge">{keys.filter((key) => !key.revokedAt).length} active keys</span>
      </div>

      <div className="notice" style={{ marginBottom: "1.25rem" }}>
        Agent keys are scoped, rate limited, audited and revocable. No scope exposes student
        recordings, certificates, payment credentials or administrative controls; consequential actions
        (publishing, approving certificates, changing prices) are human-only.
      </div>

      {messages.error && (
        <div className="alert" role="alert">
          {messages.error}
        </div>
      )}
      {messages.created && (
        <div className="alert" role="status" style={{ borderColor: "var(--brass)" }}>
          <strong>Copy this key now.</strong> It is shown once and never stored in plain text.
          <pre style={{ overflowX: "auto", margin: "0.5rem 0 0" }}>{messages.created}</pre>
        </div>
      )}
      {messages.secret && (
        <div className="alert" role="status" style={{ borderColor: "var(--brass)" }}>
          <strong>Webhook signing secret.</strong> Store it with the receiving service.
          <pre style={{ overflowX: "auto", margin: "0.5rem 0 0" }}>{messages.secret}</pre>
        </div>
      )}
      {messages.dispatched && (
        <div className="card flat" style={{ marginBottom: "1rem" }}>
          Dispatch finished: {messages.dispatched} delivered, {messages.failed} failed or retrying.
        </div>
      )}

      <div className="split">
        <div>
          <h2 style={{ fontSize: "1.3rem" }}>API keys</h2>
          {keys.length === 0 ? (
            <p className="small muted">No agent keys exist. Create one per AI employee, never one shared key.</p>
          ) : (
            <table className="data">
              <thead>
                <tr>
                  <th>Agent</th>
                  <th>Scopes</th>
                  <th>Last used</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {keys.map((key) => (
                  <tr key={key.id}>
                    <td>
                      {key.agentName}
                      <div className="small muted">
                        <code>{key.keyPrefix}</code> · {key.rateLimitPerMinute}/min
                      </div>
                    </td>
                    <td className="small">{key.scopes.join(", ")}</td>
                    <td className="small muted">
                      {key.revokedAt ? "revoked" : key.lastUsedAt ? key.lastUsedAt.toISOString().slice(0, 16).replace("T", " ") : "never"}
                    </td>
                    <td>
                      {!key.revokedAt && (
                        <form action={revokeAgentKeyAction}>
                          <input type="hidden" name="keyId" value={key.id} />
                          <button className="btn small danger" type="submit">
                            Revoke
                          </button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <form action={createAgentKeyAction} className="card" style={{ marginTop: "1rem" }}>
            <div className="eyebrow">Issue a key</div>
            <div className="field" style={{ marginTop: "0.5rem" }}>
              <label htmlFor="agentName">Agent name</label>
              <input id="agentName" name="agentName" required maxLength={80} placeholder="Curriculum Manager" />
            </div>
            <div className="field">
              <label htmlFor="name">Key label</label>
              <input id="name" name="name" required maxLength={80} placeholder="curriculum-manager-prod" />
            </div>
            {AGENT_SCOPES.map((scope) => (
              <label className="check" key={scope}>
                <input type="checkbox" name={`scope:${scope}`} /> <code>{scope}</code>{" "}
                <span className="small muted">{SCOPE_DESCRIPTION[scope]}</span>
              </label>
            ))}
            <div className="field">
              <label htmlFor="rateLimitPerMinute">Requests per minute</label>
              <input id="rateLimitPerMinute" name="rateLimitPerMinute" type="number" min="1" max="600" defaultValue="60" />
            </div>
            <button className="btn" type="submit">
              Create key
            </button>
          </form>

          <h2 style={{ fontSize: "1.25rem", marginTop: "1.75rem" }}>Event delivery</h2>
          <form action={createAgentEndpointAction} className="card">
            <div className="eyebrow">Register endpoint</div>
            <div className="field" style={{ marginTop: "0.5rem" }}>
              <label htmlFor="endpointName">Endpoint name</label>
              <input id="endpointName" name="name" required maxLength={80} placeholder="Ops webhook" />
            </div>
            <div className="field">
              <label htmlFor="url">HTTPS URL</label>
              <input id="url" name="url" type="url" required placeholder="https://ops.example.com/hooks/academy" />
            </div>
            <div className="field">
              <label htmlFor="events">Events</label>
              <input id="events" name="events" defaultValue="*" />
              <span className="small muted">
                Comma separated, or * for all. Known: curriculum.proposal.submitted,
                content.submission.received.
              </span>
            </div>
            <button className="btn small" type="submit">
              Register endpoint
            </button>
          </form>

          <form action={dispatchAgentEventsAction} style={{ marginTop: "0.75rem" }}>
            <button className="btn small ghost" type="submit">
              Deliver queued events now
            </button>
          </form>
        </div>

        <div>
          <h2 style={{ fontSize: "1.3rem" }}>Endpoints</h2>
          {endpoints.length === 0 ? (
            <p className="small muted">No endpoints registered, so events are queued without delivery.</p>
          ) : (
            <ul className="list">
              {endpoints.map((endpoint) => (
                <li key={endpoint.id} className="list-item">
                  <div>
                    <h4>{endpoint.name}</h4>
                    <p className="small muted">
                      {endpoint.url} · {endpoint.events.join(", ")}
                    </p>
                  </div>
                  <span className={`badge ${endpoint.active ? "ok" : ""}`}>
                    {endpoint.active ? "active" : "paused"}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <h2 style={{ fontSize: "1.3rem", marginTop: "1.5rem" }}>Recent events</h2>
          {events.length === 0 ? (
            <p className="small muted">No events yet.</p>
          ) : (
            <table className="data">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Attempts</th>
                </tr>
              </thead>
              <tbody>
                {events.map((event) => (
                  <tr key={event.id}>
                    <td className="small">
                      <code>{event.type}</code>
                      {event.lastError && <div className="small muted">{event.lastError}</div>}
                    </td>
                    <td>
                      <span className={`badge ${event.status === "delivered" ? "ok" : event.status === "failed" ? "bad" : "warn"}`}>
                        {event.status}
                      </span>
                    </td>
                    <td className="small">{event.attempts}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <p className="small muted" style={{ marginTop: "1rem" }}>
            Agents call <code>/api/agent/coverage</code>, <code>/api/agent/curriculum-proposals</code>,{" "}
            <code>/api/agent/content-submissions</code>, <code>/api/agent/support</code> and{" "}
            <code>/api/agent/metrics</code> with a bearer key.{" "}
            <Link href="/admin/system">System health</Link>
          </p>
        </div>
      </div>
    </>
  );
}
