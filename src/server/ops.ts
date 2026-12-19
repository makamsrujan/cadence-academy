import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { opsAgents, opsApprovals, opsTasks } from "@/db/schema";

export async function getOpsBoard() {
  const db = await getDb();
  const [agents, tasks, approvals] = await Promise.all([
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
    pending: approvals.filter((approval) => approval.status === "pending"),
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
