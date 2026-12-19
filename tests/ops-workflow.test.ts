import { describe, expect, it } from "vitest";
import {
  canDecideApproval,
  canTransition,
  canWorkTasks,
  defaultApprovalGate,
  escalationTarget,
  requiresFounderApproval,
  resolveTaskStatus,
} from "@/lib/ops/workflow";

describe("task state machine", () => {
  it("allows the normal production path", () => {
    expect(canTransition("queued", "in_progress")).toBe(true);
    expect(canTransition("in_progress", "awaiting_approval")).toBe(true);
    expect(canTransition("awaiting_approval", "done")).toBe(true);
  });

  it("does not resurrect a finished task", () => {
    expect(canTransition("done", "in_progress")).toBe(false);
    expect(canTransition("done", "queued")).toBe(false);
  });

  it("allows a failed task to be retried from the queue only", () => {
    expect(canTransition("failed", "queued")).toBe(true);
    expect(canTransition("failed", "done")).toBe(false);
  });
});

describe("founder approval gates", () => {
  it("gates money, publication and public claims", () => {
    for (const action of [
      "advertising_spend",
      "pricing_change",
      "refund_exception",
      "public_statement",
      "licence_commitment",
      "content_acceptance",
      "certificate_dispute",
      "deployment",
    ]) {
      expect(requiresFounderApproval(action)).toBe(true);
    }
  });

  it("does not gate routine analysis", () => {
    expect(requiresFounderApproval("revenue_report")).toBe(false);
    expect(requiresFounderApproval("support_reply")).toBe(false);
  });

  it("only lets an admin decide", () => {
    expect(canDecideApproval("admin")).toBe(true);
    expect(canDecideApproval("reviewer")).toBe(false);
    expect(canDecideApproval("support")).toBe(false);
    expect(canDecideApproval("agent")).toBe(false);
  });

  it("lets staff work tasks but not decide them", () => {
    expect(canWorkTasks("support")).toBe(true);
    expect(canWorkTasks("agent")).toBe(false);
  });
});

describe("completion rules", () => {
  it("blocks completion until approval is granted", () => {
    expect(
      resolveTaskStatus({ current: "awaiting_approval", requiresApproval: true, approval: "pending", target: "done" }).ok,
    ).toBe(false);
    expect(
      resolveTaskStatus({ current: "awaiting_approval", requiresApproval: true, approval: "approved", target: "done" }).ok,
    ).toBe(true);
  });

  it("rejects an illegal jump", () => {
    expect(resolveTaskStatus({ current: "queued", requiresApproval: false, approval: null, target: "done" }).ok).toBe(false);
  });
});

describe("workflow ownership and escalation", () => {
  it("assigns the documented owner and gate", () => {
    expect(defaultApprovalGate("marketing_campaign")).toBe("advertising_spend");
    expect(defaultApprovalGate("support")).toBeNull();
    expect(defaultApprovalGate("unknown_workflow")).toBeNull();
  });

  it("escalates gated work to the founder, failures to the COO", () => {
    expect(escalationTarget({ status: "awaiting_approval", workflow: "publication", requiresApproval: true, ageHours: 2 })).toBe("founder");
    expect(escalationTarget({ status: "failed", workflow: "video_production", requiresApproval: false, ageHours: 1 })).toBe("coo");
    expect(escalationTarget({ status: "in_progress", workflow: "support", requiresApproval: false, ageHours: 80 })).toBe("coo");
    expect(escalationTarget({ status: "in_progress", workflow: "support", requiresApproval: false, ageHours: 3 })).toBeNull();
  });
});
