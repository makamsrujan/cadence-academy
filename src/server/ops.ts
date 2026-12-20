import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { agentApiKeys, auditLogs, opsAgents, opsApprovals, opsTasks } from "@/db/schema";

export async function getOpsBoard() {
  const db = await getDb();
  const [agents, tasks, approvals, pending, taskCounts, activity] = await Promise.all([
    db.select().from(opsAgents).orderBy(opsAgents.department, opsAgents.name),
    db
      .select({
        id: opsTasks.id,
        reference: opsTasks.reference,
        workflow: opsTasks.workflow,
        title: opsTasks.title,
        status: opsTasks.status,
        priority: opsTasks.priority,
        assigneeCode: opsTasks.assigneeCode,
        requiresApproval: opsTasks.requiresApproval,
        blockedReason: opsTasks.blockedReason,
        createdByLabel: opsTasks.createdByLabel,
        output: opsTasks.output,
        updatedAt: opsTasks.updatedAt,
      })
      .from(opsTasks)
      .orderBy(opsTasks.priority, desc(opsTasks.updatedAt))
      .limit(60),
    db
      .select({
        id: opsApprovals.id,
        title: opsApprovals.title,
        actionType: opsApprovals.actionType,
        rationale: opsApprovals.rationale,
        expectedImpact: opsApprovals.expectedImpact,
        risks: opsApprovals.risks,
        costCents: opsApprovals.costCents,
        status: opsApprovals.status,
        requestedBy: opsApprovals.requestedBy,
        taskId: opsApprovals.taskId,
        createdAt: opsApprovals.createdAt,
        decisionNote: opsApprovals.decisionNote,
      })
      .from(opsApprovals)
      .orderBy(desc(opsApprovals.createdAt))
      .limit(40),
    db.select().from(opsApprovals).where(eq(opsApprovals.status, "pending")).orderBy(asc(opsApprovals.createdAt)).limit(100),
    db.select({ assigneeCode: opsTasks.assigneeCode, status: opsTasks.status, count: sql<number>`count(*)::int` }).from(opsTasks).groupBy(opsTasks.assigneeCode, opsTasks.status),
    db.select({ agentCode: agentApiKeys.agentName, action: auditLogs.action, createdAt: auditLogs.createdAt })
      .from(auditLogs).innerJoin(agentApiKeys, eq(agentApiKeys.id, auditLogs.actorAgentKeyId))
      .orderBy(desc(auditLogs.createdAt)).limit(100),
  ]);

  const counts = tasks.reduce<Record<string, number>>((acc, task) => {
    acc[task.status] = (acc[task.status] ?? 0) + 1;
    return acc;
  }, {});

  return {
    agents,
    tasks,
    counts,
    approvals,
    pending,
    taskCounts,
    activity,
  };
}

export async function getAgentQueue(code: string) {
  const db = await getDb();
  return db
    .select()
    .from(opsTasks)
    .where(and(eq(opsTasks.assigneeCode, code), inArray(opsTasks.status, ["queued", "in_progress", "blocked"])))
    .orderBy(opsTasks.priority, opsTasks.createdAt)
    .limit(20);
}

export async function opsCounts() {
  const db = await getDb();
  const rows = await db.select({ status: opsTasks.status, n: sql<number>`count(*)::int` }).from(opsTasks).groupBy(opsTasks.status);
  return rows;
}
