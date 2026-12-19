"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { auditLogs, opsApprovals, opsTasks } from "@/db/schema";
import { can } from "@/lib/auth/rbac";
import { canDecideApproval, requiresFounderApproval, resolveTaskStatus, type TaskStatus } from "@/lib/ops/workflow";
import { requireUser } from "@/server/session";

export async function updateTaskStatusAction(formData: FormData) {
  const user = await requireUser("/admin/operations");
  if (!can(user.role, "ops:write")) redirect("/app");
  const db = await getDb();
  const taskId = String(formData.get("taskId") ?? "");
  const target = String(formData.get("status") ?? "") as TaskStatus;
  const note = String(formData.get("note") ?? "").slice(0, 500);

  const [task] = await db.select().from(opsTasks).where(eq(opsTasks.id, taskId)).limit(1);
  if (!task) redirect("/admin/operations?error=missing");

  const [approval] = task.requiresApproval
    ? await db
        .select({ status: opsApprovals.status })
        .from(opsApprovals)
        .where(eq(opsApprovals.taskId, taskId))
        .limit(1)
    : [];
  const gate = resolveTaskStatus({
    current: task.status,
    requiresApproval: task.requiresApproval,
    approval: (approval?.status as "pending" | "approved" | "rejected" | undefined) ?? null,
    target,
  });
  if (!gate.ok) redirect(`/admin/operations?error=${encodeURIComponent(gate.reason ?? "invalid")}`);

  await db
    .update(opsTasks)
    .set({ status: target, blockedReason: target === "blocked" ? note || null : null, updatedAt: new Date() })
    .where(eq(opsTasks.id, taskId));
  await db.insert(auditLogs).values({
    actorUserId: user.id,
    action: "ops_task.status_changed",
    targetType: "ops_task",
    targetId: taskId,
    metadata: { from: task.status, to: target, note },
  });
  revalidatePath("/admin/operations");
}

export async function decideApprovalAction(formData: FormData) {
  const user = await requireUser("/admin/operations");
  if (!canDecideApproval(user.role)) redirect("/app");
  const db = await getDb();
  const approvalId = String(formData.get("approvalId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const note = String(formData.get("note") ?? "").slice(0, 800);

  if (decision !== "approved" && decision !== "rejected") redirect("/admin/operations?error=decision");

  const [approval] = await db.select().from(opsApprovals).where(eq(opsApprovals.id, approvalId)).limit(1);
  if (!approval || approval.status !== "pending") redirect("/admin/operations?error=approval");

  if (requiresFounderApproval(approval.actionType) && !can(user.role, "ops:approve")) redirect("/admin/operations?error=role");

  await db
    .update(opsApprovals)
    .set({ status: decision, decidedBy: user.id, decidedAt: new Date(), decisionNote: note || null })
    .where(eq(opsApprovals.id, approvalId));

  if (approval.taskId) {
    await db
      .update(opsTasks)
      .set({ status: decision === "approved" ? "in_progress" : "blocked", blockedReason: decision === "approved" ? null : `Approval rejected: ${note || "no note"}`, updatedAt: new Date() })
      .where(eq(opsTasks.id, approval.taskId));
  }

  await db.insert(auditLogs).values({
    actorUserId: user.id,
    action: `ops_approval.${decision}`,
    targetType: "ops_approval",
    targetId: approvalId,
    metadata: { actionType: approval.actionType, note },
  });
  revalidatePath("/admin/operations");
}
