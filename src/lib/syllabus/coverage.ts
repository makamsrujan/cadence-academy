export type ContentStatus = "draft" | "in_review" | "approved" | "published" | "retired";

/**
 * Educator sign-off is a separate axis from source verification. A requirement can
 * be transcribed from a verified document and still be unreviewed by a music
 * educator, and a course may not publish until every mandatory requirement it
 * depends on has been approved.
 */
export type RequirementReviewStatus = "unreviewed" | "educator_approved" | "flagged";

export type RequirementRow = {
  id: string;
  code: string;
  section: string;
  statement: string;
  isMandatory: boolean;
  pathwayId: string | null;
  /**
   * Deliberately not optional: a caller that forgets to select this column must
   * fail to compile rather than silently publish unreviewed requirements.
   */
  reviewStatus: RequirementReviewStatus;
};

export type CoverageRow = {
  requirementId: string;
  lessonId: string;
  coverage: "partial" | "full";
  lessonStatus: ContentStatus;
};

export type RequirementCoverageState = {
  requirement: RequirementRow;
  fullLessons: string[];
  partialLessons: string[];
  satisfied: boolean;
};

export type CoverageReport = {
  /** Every mandatory requirement has a published, full-coverage lesson. */
  complete: boolean;
  /** Every mandatory requirement has been approved by an educator. */
  approvalComplete: boolean;
  mandatoryCount: number;
  satisfiedCount: number;
  percent: number;
  states: RequirementCoverageState[];
  missing: RequirementRow[];
  partialOnly: RequirementRow[];
  unapproved: RequirementRow[];
  blockingReasons: string[];
};

export function approvalBlockingReason(count: number): string {
  return `${count} mandatory requirement${count === 1 ? "" : "s"} ${
    count === 1 ? "has" : "have"
  } not been approved by an educator.`;
}

/**
 * A requirement counts as covered only when a *published* lesson maps it with
 * `full` coverage. Draft lessons, partial mappings and retired lessons never
 * satisfy a mandatory requirement - this is what stops a course being labelled
 * syllabus-complete on the strength of planned content.
 *
 * Coverage and approval are reported separately because they fail for different
 * reasons and need different people to fix them: coverage needs teaching content,
 * approval needs an educator. Publication requires both.
 */
export function computeCoverage(
  requirements: RequirementRow[],
  coverage: CoverageRow[],
  options: { pathwayId?: string | null } = {},
): CoverageReport {
  const scoped = requirements.filter((requirement) => {
    if (requirement.pathwayId && options.pathwayId !== undefined) {
      return requirement.pathwayId === options.pathwayId;
    }
    return true;
  });

  const byRequirement = new Map<string, CoverageRow[]>();
  for (const row of coverage) {
    const list = byRequirement.get(row.requirementId) ?? [];
    list.push(row);
    byRequirement.set(row.requirementId, list);
  }

  const states: RequirementCoverageState[] = scoped.map((requirement) => {
    const rows = byRequirement.get(requirement.id) ?? [];
    const fullLessons = rows
      .filter((row) => row.coverage === "full" && row.lessonStatus === "published")
      .map((row) => row.lessonId);
    const partialLessons = rows
      .filter((row) => row.lessonStatus === "published")
      .map((row) => row.lessonId);
    const satisfied = !requirement.isMandatory || fullLessons.length > 0;
    return { requirement, fullLessons, partialLessons, satisfied };
  });

  const mandatory = states.filter((state) => state.requirement.isMandatory);
  const satisfied = mandatory.filter((state) => state.satisfied);
  const missing = mandatory.filter((state) => state.fullLessons.length === 0).map((s) => s.requirement);
  const partialOnly = mandatory
    .filter((state) => state.fullLessons.length === 0 && state.partialLessons.length > 0)
    .map((state) => state.requirement);

  const unapproved = mandatory
    .filter((state) => state.requirement.reviewStatus !== "educator_approved")
    .map((state) => state.requirement);

  const blockingReasons: string[] = [];
  if (mandatory.length === 0) {
    blockingReasons.push(
      "No syllabus requirements are recorded for this course, so coverage cannot be verified.",
    );
  }
  if (missing.length > 0) {
    blockingReasons.push(
      `${missing.length} mandatory requirement${missing.length === 1 ? "" : "s"} have no published full-coverage lesson.`,
    );
  }
  if (unapproved.length > 0) {
    blockingReasons.push(approvalBlockingReason(unapproved.length));
  }

  const percent = mandatory.length === 0 ? 0 : Math.round((satisfied.length / mandatory.length) * 100);

  return {
    complete: mandatory.length > 0 && missing.length === 0,
    approvalComplete: mandatory.length > 0 && unapproved.length === 0,
    mandatoryCount: mandatory.length,
    satisfiedCount: satisfied.length,
    percent,
    states,
    missing,
    partialOnly,
    unapproved,
    blockingReasons,
  };
}

export function canPublishCourse(
  report: CoverageReport,
  course: {
    status: ContentStatus;
    syllabusDocumentId: string | null;
    syllabusDocumentVerification?: "unverified" | "in_review" | "verified" | "rejected" | null;
  },
): { ok: boolean; reasons: string[] } {
  const reasons = [...report.blockingReasons];

  // Enforced here as well as in blockingReasons so that approval cannot be lost
  // by a future caller that assembles its own report.
  if (!report.approvalComplete && report.unapproved.length > 0) {
    const reason = approvalBlockingReason(report.unapproved.length);
    if (!reasons.includes(reason)) reasons.push(reason);
  }

  if (!course.syllabusDocumentId) {
    reasons.push("Course is not linked to an official syllabus document.");
  } else if (course.syllabusDocumentVerification !== "verified") {
    reasons.push("The linked syllabus document has not been verified against the official source.");
  }
  if (course.status === "retired") {
    reasons.push("Retired courses cannot be published.");
  }
  return { ok: reasons.length === 0, reasons };
}

/**
 * Six distinct readiness stages. A course is never "complete" just because an
 * outline exists, and never "published" because it has lessons.
 */
export type CourseReadiness = {
  stage: number;
  label: string;
  missing: string[];
};

export function computeCourseReadiness(input: {
  documentVerified: boolean;
  requirements: number;
  lessons: number;
  lessonsAwaitingContent: number;
  lessonsAwaitingReview: number;
  resourcesAwaitingLicence: number;
  status: string;
}): CourseReadiness {
  const missing: string[] = [];
  if (!input.documentVerified) {
    return { stage: 0, label: "Syllabus unverified", missing: ["verified syllabus document"] };
  }
  if (input.requirements === 0) {
    return { stage: 1, label: "No requirements imported", missing: ["syllabus requirements"] };
  }
  if (input.lessons === 0) {
    missing.push("curriculum outline");
    return { stage: 1, label: "Architecture only", missing };
  }
  const produced = input.lessons - input.lessonsAwaitingContent;
  if (produced === 0) {
    missing.push("lesson content");
    return { stage: 2, label: "Outline complete", missing };
  }
  if (input.lessonsAwaitingReview > 0) {
    missing.push(`${input.lessonsAwaitingReview} lessons awaiting review`);
    return { stage: 3, label: "Content produced", missing };
  }
  if (input.resourcesAwaitingLicence > 0) {
    missing.push(`${input.resourcesAwaitingLicence} resources without verified rights`);
    return { stage: 4, label: "Content verified", missing };
  }
  if (input.status !== "published") {
    missing.push("publication approval");
    return { stage: 5, label: "Rights cleared", missing };
  }
  return { stage: 6, label: "Published", missing: [] };
}
