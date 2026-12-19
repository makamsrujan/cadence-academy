export type CertificateStatus =
  | "pending_review"
  | "approved"
  | "rejected"
  | "resubmission_required"
  | "deleted";

export type CertificateDecision = "approve" | "reject" | "request_resubmission";

/**
 * Platform policy, not a Trinity requirement: the platform asks for a certificate
 * of the previous grade before unlocking the next one. Certificates are evidence
 * for *our* gate only.
 */
const TRANSITIONS: Record<CertificateStatus, CertificateStatus[]> = {
  pending_review: ["approved", "rejected", "resubmission_required", "deleted"],
  approved: ["deleted"],
  rejected: ["pending_review", "deleted"],
  resubmission_required: ["pending_review", "deleted"],
  deleted: [],
};

export function canTransition(from: CertificateStatus, to: CertificateStatus): boolean {
  return TRANSITIONS[from]?.includes(to) ?? false;
}

export type DecisionValidation = { ok: boolean; errors: string[] };

export function validateDecision(input: {
  status: CertificateStatus;
  decision: CertificateDecision;
  reason?: string;
  actorType: "human" | "ai_assist";
  actorRole: "admin" | "reviewer" | "support" | "student";
}): DecisionValidation {
  const errors: string[] = [];
  const target: CertificateStatus =
    input.decision === "approve"
      ? "approved"
      : input.decision === "reject"
        ? "rejected"
        : "resubmission_required";

  if (input.status !== "pending_review") {
    errors.push("Only certificates pending review can be decided.");
  }
  if (!canTransition(input.status, target)) {
    errors.push(`Cannot move a ${input.status} certificate to ${target}.`);
  }
  if (input.actorRole !== "admin" && input.actorRole !== "reviewer") {
    errors.push("Only reviewers or administrators may decide certificate requests.");
  }
  // AI may classify and pre-fill metadata but may never be the deciding actor.
  if (input.actorType === "ai_assist") {
    errors.push("Automated actors cannot approve, reject or request resubmission.");
  }
  const reason = (input.reason ?? "").trim();
  if (input.decision !== "approve" && reason.length < 10) {
    errors.push("A written explanation of at least 10 characters is required.");
  }
  return { ok: errors.length === 0, errors };
}

export const CERTIFICATE_STATUS_LABEL: Record<CertificateStatus, string> = {
  pending_review: "Pending review",
  approved: "Approved",
  rejected: "Rejected",
  resubmission_required: "Resubmission required",
  deleted: "Deleted",
};
