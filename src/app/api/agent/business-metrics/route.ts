import { agentError, authenticateAgent } from "@/server/agent-auth";
import { getBusinessMetrics } from "@/server/analytics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Aggregated commercial and operational metrics. No student identities are exposed. */
export async function GET(request: Request) {
  const auth = await authenticateAgent(request, "metrics:read");
  if (!auth.ok) return agentError(auth.status, auth.error);

  const metrics = await getBusinessMetrics();
  return Response.json({ ok: true, metrics, agent: { label: auth.agent.agentName, scopes: auth.agent.scopes } });
}
