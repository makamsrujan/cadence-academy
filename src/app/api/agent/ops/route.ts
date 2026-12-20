import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { auditLogs, opsAgents, opsTasks } from "@/db/schema";
import { resolveTaskStatus, type TaskStatus } from "@/lib/ops/workflow";
import { agentError, authenticateAgent } from "@/server/agent-auth";
import { getAgentQueue } from "@/server/ops";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await authenticateAgent(request, "ops:work");
  if (!auth.ok) return agentError(auth.status, auth.error);
  const db = await getDb();
  const [agent] = await db.select().from(opsAgents).where(eq(opsAgents.code, auth.agent.agentName)).limit(1);
  if (!agent) return agentError(403, "No operational role is registered for this key.");
  if (agent.status !== "active") return agentError(403, "This operational role is not active.");
  const tasks = await getAgentQueue(agent.code);
  return Response.json({ ok: true, agent: { code: agent.code, name: agent.name, department: agent.department }, tasks });
}

export async function POST(request: Request) {
  const auth = await authenticateAgent(request, "ops:work");
  if (!auth.ok) return agentError(auth.status, auth.error);

  const body = (await request.json().catch(() => null)) as
    | { taskId?: string; status?: TaskStatus; output?: Record<string, unknown>; note?: string }
    | null;
  if (!body?.taskId || !body.status) return agentError(400, "taskId and status are required.");

  const db = await getDb();
  const [agent] = await db.select().from(opsAgents).where(eq(opsAgents.code, auth.agent.agentName)).limit(1);
  if (!agent) return agentError(403, "No operational role is registered for this key.");
  if (agent.status !== "active") return agentError(403, "This operational role is not active.");

  const [task] = await db.select().from(opsTasks).where(eq(opsTasks.id, body.taskId)).limit(1);
  if (!task) return agentError(404, "Task not found.");
  if (task.assigneeCode !== agent.code) return agentError(403, "This task is assigned to another employee.");
  if (body.status === "done") {
    return agentError(403, "Agents cannot complete tasks; a human confirms completion.");
  }

  const gate = resolveTaskStatus({
    current: task.status,
    requiresApproval: task.requiresApproval,
    approval: null,
    target: body.status,
  });
  if (!gate.ok) return agentError(409, gate.reason ?? "Invalid transition.");

  await db
    .update(opsTasks)
    .set({
      status: body.status,
      output: body.output ?? task.output,
      blockedReason: body.status === "blocked" ? (body.note ?? "Blocked by agent") : null,
      updatedAt: new Date(),
    })
    .where(eq(opsTasks.id, task.id));

  await db.insert(auditLogs).values({
    actorAgentKeyId: auth.agent.keyId,
    actorLabel: agent.name,
    action: "ops_task.agent_update",
    targetType: "ops_task",
    targetId: task.id,
    metadata: { from: task.status, to: body.status },
  });

  return Response.json({ ok: true, status: body.status });
}
