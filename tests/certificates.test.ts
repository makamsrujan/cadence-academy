import { describe, expect, it } from "vitest";
import { CERTIFICATE_STATUS_LABEL, canTransition, validateDecision } from "@/lib/certificates/state";

describe("certificate decision validation", () => {
  const base = {
    status: "pending_review" as const,
    decision: "approve" as const,
    reason: "",
    actorType: "human" as const,
    actorRole: "reviewer" as const,
  };

  it("allows a reviewer to approve a pending certificate", () => {
    expect(validateDecision(base).ok).toBe(true);
  });

  it("never allows an AI actor to decide, even with a valid role and reason", () => {
    const result = validateDecision({ ...base, actorType: "ai_assist", reason: "Confident match on the layout." });
    expect(result.ok).toBe(false);
    expect(result.errors.join(" ")).toMatch(/Automated actors cannot/);
  });

  it("blocks support staff from deciding", () => {
    const result = validateDecision({ ...base, actorRole: "support" });
    expect(result.ok).toBe(false);
    expect(result.errors.join(" ")).toMatch(/Only reviewers or administrators/);
  });

  it("blocks a student deciding their own certificate", () => {
    expect(validateDecision({ ...base, actorRole: "student" }).ok).toBe(false);
  });

  it("refuses to decide a certificate that is not pending", () => {
    expect(validateDecision({ ...base, status: "approved" }).ok).toBe(false);
    expect(validateDecision({ ...base, status: "deleted" }).ok).toBe(false);
  });

  it("requires a written reason for rejection and resubmission", () => {
    expect(validateDecision({ ...base, decision: "reject", reason: "too short" }).ok).toBe(false);
    expect(validateDecision({ ...base, decision: "reject", reason: "Illegible scan; resubmit the full page." }).ok).toBe(
      true,
    );
    expect(
      validateDecision({ ...base, decision: "request_resubmission", reason: "The grade is not visible." }).ok,
    ).toBe(true);
  });

  it("permits approval without a note but still audits who decided", () => {
    expect(validateDecision({ ...base, decision: "approve", reason: "" }).ok).toBe(true);
  });
});

describe("certificate status transitions", () => {
  it("allows the review outcomes from pending", () => {
    expect(canTransition("pending_review", "approved")).toBe(true);
    expect(canTransition("pending_review", "rejected")).toBe(true);
    expect(canTransition("pending_review", "resubmission_required")).toBe(true);
  });

  it("allows a resubmitted certificate to re-enter review", () => {
    expect(canTransition("resubmission_required", "pending_review")).toBe(true);
    expect(canTransition("rejected", "pending_review")).toBe(true);
  });

  it("treats deletion as terminal", () => {
    expect(canTransition("deleted", "pending_review")).toBe(false);
    expect(canTransition("deleted", "approved")).toBe(false);
  });

  it("cannot reopen an approved certificate for a second decision", () => {
    expect(canTransition("approved", "rejected")).toBe(false);
  });

  it("labels every status for the UI", () => {
    for (const status of ["pending_review", "approved", "rejected", "resubmission_required", "deleted"] as const) {
      expect(CERTIFICATE_STATUS_LABEL[status]).toBeTruthy();
    }
  });
});
