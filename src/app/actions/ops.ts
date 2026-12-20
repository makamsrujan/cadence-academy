"use server";

import { and, eq, inArray } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { auditLogs, featureFlags, opsAgents, opsApprovals, opsTasks } from "@/db/schema";
import { isFounder } from "@/lib/billing/founder";
import { FLAG_KEYS } from "@/lib/features";
import { WORKFORCE } from "@/lib/ops/workforce";
import { defaultApprovalGate, resolveTaskStatus, WORKFLOWS, type TaskStatus, type WorkflowKey } from "@/lib/ops/workflow";
import { requireUser } from "@/server/session";

export async function updateTaskStatusAction(formData: FormData) {
  const user = await requireUser("/admin/operations");
  if (!isFounder(user)) redirect("/app");
  const db = await getDb();
  const taskId = String(formData.get("taskId") ?? "");
  const target = String(formData.get("status") ?? "") as TaskStatus;
  const note = String(formData.get("note") ?? "").slice(0, 500);

  const [task] = await db.select().from(opsTasks).where(eq(opsTasks.id, taskId)).limit(1);
  if (!task) redirect("/admin/operations?error=missing");

  const approvals = task.requiresApproval
    ? await db
        .select({ status: opsApprovals.status })
        .from(opsApprovals)
        .where(eq(opsApprovals.taskId, taskId))
    : [];
  const gate = resolveTaskStatus({
    current: task.status,
    requiresApproval: task.requiresApproval,
    approval: approvals.length && approvals.every((approval) => approval.status === "approved") ? "approved" : approvals.some((approval) => approval.status === "rejected") ? "rejected" : approvals.length ? "pending" : null,
    target,
  });
  if (!gate.ok) redirect(`/admin/operations?error=${encodeURIComponent(gate.reason ?? "invalid")}`);

  await db.transaction(async (tx) => {
  const [changed] = await tx
    .update(opsTasks)
    .set({ status: target, blockedReason: target === "blocked" ? note || null : null, updatedAt: new Date() })
    .where(and(eq(opsTasks.id, taskId), eq(opsTasks.status, task.status)))
    .returning({ id: opsTasks.id });
  if (!changed) throw new Error("Task changed; refresh before updating it.");
  await tx.insert(auditLogs).values({
    actorUserId: user.id,
    action: "ops_task.status_changed",
    targetType: "ops_task",
    targetId: taskId,
    metadata: { from: task.status, to: target, note },
  });
  });
  revalidatePath("/admin/operations");
}

export async function decideApprovalAction(formData: FormData) {
  const user = await requireUser("/admin/operations");
  if (!isFounder(user)) redirect("/app");
  const db = await getDb();
  const approvalId = String(formData.get("approvalId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const note = String(formData.get("note") ?? "").slice(0, 800);

  if (decision !== "approved" && decision !== "rejected") redirect("/admin/operations?error=decision");

  const [approval] = await db.select().from(opsApprovals).where(eq(opsApprovals.id, approvalId)).limit(1);
  if (!approval || approval.status !== "pending") redirect("/admin/operations?error=approval");

  await db.transaction(async (tx) => {
  const [updated] = await tx
    .update(opsApprovals)
    .set({ status: decision, decidedBy: user.id, decidedAt: new Date(), decisionNote: note || null })
    .where(and(eq(opsApprovals.id, approvalId), eq(opsApprovals.status, "pending")))
    .returning({ id: opsApprovals.id });
  if (!updated) throw new Error("Approval already decided.");

  if (approval.taskId) {
    const remaining = await tx.select({ id: opsApprovals.id }).from(opsApprovals).where(and(eq(opsApprovals.taskId, approval.taskId), inArray(opsApprovals.status, ["pending", "rejected"]))).limit(1);
    if (decision === "rejected" || remaining.length === 0) {
    await tx
      .update(opsTasks)
      .set({ status: decision === "approved" ? "in_progress" : "blocked", blockedReason: decision === "approved" ? null : `Approval rejected: ${note || "no note"}`, updatedAt: new Date() })
      .where(and(eq(opsTasks.id, approval.taskId), eq(opsTasks.status, "awaiting_approval")));
    }
  }

  await tx.insert(auditLogs).values({
    actorUserId: user.id,
    action: `ops_approval.${decision}`,
    targetType: "ops_approval",
    targetId: approvalId,
    metadata: { actionType: approval.actionType, note },
  });
  });
  revalidatePath("/admin/operations");
}

/** Record a founder instruction as a task; no agent or external service is invoked. */
export async function createOpsTaskAction(formData: FormData) {
  const user = await requireUser("/admin/operations");
  if (!isFounder(user)) redirect("/app");
  const title = String(formData.get("instruction") ?? "").trim().slice(0, 500);
  const agent = WORKFORCE.find((candidate) => candidate.code === formData.get("agent"));
  const workflow = String(formData.get("workflow") ?? "");
  const priority = Number(formData.get("priority"));
  if (title.length < 5 || !agent || !Object.hasOwn(WORKFLOWS, workflow) || ![1, 2, 3].includes(priority)) redirect("/admin/operations?error=Invalid+task+details.");
  const gate = defaultApprovalGate(workflow as WorkflowKey);
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx.insert(opsAgents).values({ code: agent.code, name: agent.name, department: agent.department, notes: agent.objective, status: "planned", scopes: [] }).onConflictDoNothing();
    const [task] = await tx.insert(opsTasks).values({ reference: `OPS-${randomUUID()}`, workflow, title, assigneeCode: agent.code, priority, requiresApproval: Boolean(gate), createdByLabel: `founder:${user.id}` }).returning({ id: opsTasks.id });
    if (gate) await tx.insert(opsApprovals).values({ taskId: task.id, actionType: gate, title: `Review: ${title.slice(0, 160)}`, rationale: "Founder review requested for this workflow. Approval records a decision; it does not execute the action.", requestedBy: "founder" });
    await tx.insert(auditLogs).values({ actorUserId: user.id, action: "ops_task.created", targetType: "ops_task", targetId: task.id, metadata: { workflow, assignee: agent.code, priority, requiresApproval: Boolean(gate) } });
  });
  revalidatePath("/admin/operations");
  redirect("/admin/operations?created=1");
}

export async function setOpsEmergencyStopAction(formData: FormData) {
  const user = await requireUser("/admin/operations");
  if (!isFounder(user)) redirect("/app");
  const paused = formData.get("paused") === "true";
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx.insert(featureFlags).values({ key: FLAG_KEYS.opsEmergencyStop, enabled: paused, description: "Pause agent API requests and queued webhook delivery." }).onConflictDoUpdate({ target: featureFlags.key, set: { enabled: paused, updatedAt: new Date() } });
    await tx.insert(auditLogs).values({ actorUserId: user.id, action: "ops.emergency_stop", targetType: "feature_flag", targetId: FLAG_KEYS.opsEmergencyStop, metadata: { paused } });
  });
  revalidatePath("/admin/operations");
}

export async function registerWorkforceAction() {
  const user = await requireUser("/admin/operations");
  if (!isFounder(user)) redirect("/app");
  const db = await getDb();
  await db.transaction(async (tx) => {
    const inserted = await tx.insert(opsAgents).values(WORKFORCE.map((agent) => ({ code: agent.code, name: agent.name, department: agent.department, notes: agent.objective, status: "planned" as const, scopes: [] }))).onConflictDoNothing().returning({ code: opsAgents.code });
    await tx.insert(auditLogs).values({ actorUserId: user.id, action: "ops.roles.registered", targetType: "ops_agent", metadata: { added: inserted.map((item: { code: string }) => item.code) } });
  });
  revalidatePath("/admin/operations");
}

export async function setOpsAgentStatusAction(formData: FormData) {
  const user = await requireUser("/admin/operations");
  if (!isFounder(user)) redirect("/app");
  const code = String(formData.get("agent") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!WORKFORCE.some((agent) => agent.code === code) || !["active", "paused"].includes(status)) redirect("/admin/operations?error=Invalid+role+change.");
  const db = await getDb();
  await db.transaction(async (tx) => {
    const [updated] = await tx.update(opsAgents).set({ status: status as "active" | "paused" }).where(eq(opsAgents.code, code)).returning({ code: opsAgents.code });
    if (!updated) throw new Error("Role is not registered.");
    await tx.insert(auditLogs).values({ actorUserId: user.id, action: "ops.role.status_changed", targetType: "ops_agent", targetId: code, metadata: { status } });
  });
  revalidatePath("/admin/operations");
}
