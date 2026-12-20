/**
 * Deterministic rules for the AI workforce. Agents propose; these functions
 * decide what is allowed. Nothing here calls a model.
 */
export type TaskStatus =
  | "queued"
  | "in_progress"
  | "blocked"
  | "awaiting_approval"
  | "done"
  | "failed";

const TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  queued: ["in_progress", "blocked", "failed"],
  in_progress: ["awaiting_approval", "blocked", "done", "failed"],
  blocked: ["in_progress", "failed"],
  awaiting_approval: ["in_progress", "done", "failed"],
  done: [],
  failed: ["queued"],
};

export function canTransition(from: TaskStatus, to: TaskStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

/** Actions the founder must decide personally, regardless of agent confidence. */
export const FOUNDER_GATED_ACTIONS = [
  "advertising_spend",
  "pricing_change",
  "refund_exception",
  "public_statement",
  "licence_commitment",
  "content_acceptance",
  "certificate_dispute",
  "deployment",
  "policy_change",
  "payment_transfer",
  "data_deletion",
  "security_permission",
  "agreement",
  "external_communication",
  "expenditure",
] as const;

export type GatedAction = (typeof FOUNDER_GATED_ACTIONS)[number];

export function requiresFounderApproval(actionType: string): boolean {
  return (FOUNDER_GATED_ACTIONS as readonly string[]).includes(actionType);
}

/** Only an owner-level account may decide a gated action. */
export function canDecideApproval(role: string): boolean {
  return role === "admin";
}

export function canWorkTasks(role: string): boolean {
  return role === "admin" || role === "reviewer" || role === "support";
}

export type ApprovalOutcome = "pending" | "approved" | "rejected";

/** A task cannot be finished until its required approval is granted. */
export function resolveTaskStatus(input: {
  current: TaskStatus;
  requiresApproval: boolean;
  approval: ApprovalOutcome | null;
  target: TaskStatus;
}): { ok: boolean; reason?: string } {
  if (!canTransition(input.current, input.target)) {
    return { ok: false, reason: `Cannot move a task from ${input.current} to ${input.target}.` };
  }
  if (input.target === "done" && input.requiresApproval && input.approval !== "approved") {
    return { ok: false, reason: "This task needs founder approval before it can be completed." };
  }
  return { ok: true };
}

export type WorkflowKey =
  | "syllabus_change"
  | "curriculum_production"
  | "video_production"
  | "quality_review"
  | "publication"
  | "support"
  | "certificate_review"
  | "finance_report"
  | "marketing_campaign"
  | "incident";

export const WORKFLOWS: Record<WorkflowKey, { label: string; owner: string; approverGate: GatedAction | null }> = {
  syllabus_change: { label: "Syllabus change monitoring", owner: "curriculum_research", approverGate: "content_acceptance" },
  curriculum_production: { label: "Curriculum production", owner: "educational_content", approverGate: "content_acceptance" },
  video_production: { label: "Video production", owner: "video_production", approverGate: null },
  quality_review: { label: "Educational quality review", owner: "quality_assurance", approverGate: "content_acceptance" },
  publication: { label: "Content publication", owner: "educational_content", approverGate: "content_acceptance" },
  support: { label: "Customer support", owner: "customer_success", approverGate: null },
  certificate_review: { label: "Certificate dispute", owner: "customer_success", approverGate: "certificate_dispute" },
  finance_report: { label: "Revenue reporting", owner: "finance_analyst", approverGate: null },
  marketing_campaign: { label: "Marketing campaign", owner: "marketing_growth", approverGate: "advertising_spend" },
  incident: { label: "Technical incident", owner: "technical_ops", approverGate: null },
};

export function defaultApprovalGate(workflow: string): GatedAction | null {
  return WORKFLOWS[workflow as WorkflowKey]?.approverGate ?? null;
}

/** Escalation rules keep the COO from absorbing decisions that are not theirs. */
export function escalationTarget(input: {
  status: TaskStatus;
  workflow: string;
  requiresApproval: boolean;
  ageHours: number;
}): "founder" | "coo" | null {
  if (input.requiresApproval && input.status === "awaiting_approval") return "founder";
  if (input.status === "failed") return "coo";
  if (input.status === "blocked" && input.ageHours >= 24) return "coo";
  if (input.status === "in_progress" && input.ageHours >= 72) return "coo";
  return null;
}
