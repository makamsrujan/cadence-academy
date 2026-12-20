"use client";

import { useActionState } from "react";
import { createAgentEndpointAction, createAgentKeyAction } from "@/app/actions/agent-admin";
import { AGENT_SCOPES, SCOPE_DESCRIPTION } from "@/lib/agent/scopes";

type Result = { secret?: string; error?: string };

function ResultMessage({ result, label }: { result: Result; label: string }) {
  return <>{result.error && <p className="small" role="alert">{result.error}</p>}{result.secret && <div className="alert" role="status"><strong>{label}</strong><p className="small">Copy it now; it will not be shown again after leaving this page.</p><pre style={{ overflowX: "auto" }}>{result.secret}</pre></div>}</>;
}

export function AgentKeyForm() {
  const [result, action, pending] = useActionState(createAgentKeyAction, {});
  return <form action={action} className="card" style={{ marginTop: "1rem" }}>
    <div className="eyebrow">Issue a key</div><ResultMessage result={result} label="New agent key" />
    <div className="field" style={{ marginTop: ".5rem" }}><label htmlFor="agentName">Agent role code</label><input id="agentName" name="agentName" required maxLength={80} placeholder="chief_operating" /><span className="small muted">Use the exact registered role code for task assignment and role pause controls.</span></div>
    <div className="field"><label htmlFor="name">Key label</label><input id="name" name="name" required maxLength={80} placeholder="operations-key" /></div>
    {AGENT_SCOPES.map((scope) => <label className="check" key={scope}><input type="checkbox" name={`scope:${scope}`} /> <code>{scope}</code> <span className="small muted">{SCOPE_DESCRIPTION[scope]}</span></label>)}
    <div className="field"><label htmlFor="rateLimitPerMinute">Requests per minute</label><input id="rateLimitPerMinute" name="rateLimitPerMinute" type="number" min="1" max="600" defaultValue="60" /></div>
    <button className="btn" type="submit" disabled={pending}>{pending ? "Creating…" : "Create key"}</button>
  </form>;
}

export function AgentEndpointForm() {
  const [result, action, pending] = useActionState(createAgentEndpointAction, {});
  return <form action={action} className="card"><div className="eyebrow">Register endpoint</div><ResultMessage result={result} label="Webhook signing secret" />
    <div className="field" style={{ marginTop: ".5rem" }}><label htmlFor="endpointName">Endpoint name</label><input id="endpointName" name="name" required maxLength={80} placeholder="Ops webhook" /></div>
    <div className="field"><label htmlFor="url">HTTPS URL</label><input id="url" name="url" type="url" required placeholder="https://ops.example.com/hooks/academy" /></div>
    <div className="field"><label htmlFor="events">Events</label><input id="events" name="events" defaultValue="*" /><span className="small muted">Comma separated, or * for all.</span></div>
    <button className="btn small" type="submit" disabled={pending}>{pending ? "Registering…" : "Register endpoint"}</button>
  </form>;
}
