import { describe, expect, it } from "vitest";
import {
  canPublishCourse,
  computeCoverage,
  type CoverageRow,
  type RequirementRow,
} from "@/lib/syllabus/coverage";

function requirement(
  id: string,
  code: string,
  overrides: Partial<RequirementRow> = {},
): RequirementRow {
  return {
    id,
    code,
    section: "performance",
    statement: "Requirement statement.",
    isMandatory: true,
    pathwayId: null,
    reviewStatus: "educator_approved",
    ...overrides,
  };
}

const requirements: RequirementRow[] = [
  requirement("r1", "A1", { statement: "Three pieces." }),
  requirement("r2", "B1", { section: "technical_work", statement: "Scales and arpeggios." }),
  requirement("r3", "C1", {
    section: "aural",
    statement: "Aural test.",
    isMandatory: false,
  }),
];

function row(requirementId: string, coverage: "partial" | "full", lessonStatus: CoverageRow["lessonStatus"]): CoverageRow {
  return { requirementId, lessonId: `lesson-${requirementId}`, coverage, lessonStatus };
}

describe("coverage computation", () => {
  it("is never complete with no requirements recorded", () => {
    const report = computeCoverage([], []);
    expect(report.complete).toBe(false);
    expect(report.blockingReasons.join(" ")).toMatch(/No syllabus requirements/);
  });

  it("ignores draft lessons when deciding coverage", () => {
    const report = computeCoverage(requirements, [
      row("r1", "full", "draft"),
      row("r2", "full", "in_review"),
    ]);
    expect(report.complete).toBe(false);
    expect(report.missing.map((requirement) => requirement.code)).toEqual(["A1", "B1"]);
  });

  it("does not accept partial coverage as satisfying a mandatory requirement", () => {
    const report = computeCoverage(requirements, [row("r1", "partial", "published"), row("r2", "full", "published")]);
    expect(report.complete).toBe(false);
    expect(report.partialOnly.map((requirement) => requirement.code)).toEqual(["A1"]);
    expect(report.satisfiedCount).toBe(1);
  });

  it("is complete when every mandatory requirement has a published full-coverage lesson", () => {
    const report = computeCoverage(requirements, [row("r1", "full", "published"), row("r2", "full", "published")]);
    expect(report.complete).toBe(true);
    expect(report.percent).toBe(100);
    // Optional requirements do not block publication.
    expect(report.mandatoryCount).toBe(2);
  });

  it("treats a retired lesson as absent", () => {
    const report = computeCoverage(requirements, [row("r1", "full", "retired"), row("r2", "full", "published")]);
    expect(report.complete).toBe(false);
  });

  it("only counts requirements for the requested pathway", () => {
    const scoped: RequirementRow[] = [
      ...requirements,
      requirement("r4", "D1", { statement: "Digital pathway technical work.", pathwayId: "pathway-digital" }),
      requirement("r5", "D2", { statement: "Face-to-face pathway technical work.", pathwayId: "pathway-face" }),
    ];
    const coverage = [
      row("r1", "full", "published"),
      row("r2", "full", "published"),
      row("r4", "full", "published"),
    ];

    const digital = computeCoverage(scoped, coverage, { pathwayId: "pathway-digital" });
    expect(digital.complete).toBe(true);

    const faceToFace = computeCoverage(scoped, coverage, { pathwayId: "pathway-face" });
    expect(faceToFace.complete).toBe(false);
    expect(faceToFace.missing.map((requirement) => requirement.code)).toEqual(["D2"]);
  });

  it("reports the percentage of mandatory requirements satisfied", () => {
    const report = computeCoverage(requirements, [row("r1", "full", "published")]);
    expect(report.percent).toBe(50);
    expect(report.satisfiedCount).toBe(1);
    expect(report.mandatoryCount).toBe(2);
  });
});

describe("educator approval", () => {
  const covered = [row("r1", "full", "published"), row("r2", "full", "published")];

  it("reports approval separately from coverage", () => {
    const unreviewed = [requirements[0]!, requirement("r2", "B1", { reviewStatus: "unreviewed" }), requirements[2]!];
    const report = computeCoverage(unreviewed, covered);
    expect(report.complete).toBe(true);
    expect(report.approvalComplete).toBe(false);
    expect(report.unapproved.map((requirement) => requirement.code)).toEqual(["B1"]);
    expect(report.blockingReasons.join(" ")).toMatch(/not been approved by an educator/);
  });

  it("counts a flagged requirement as not approved", () => {
    const flagged = [requirements[0]!, requirement("r2", "B1", { reviewStatus: "flagged" }), requirements[2]!];
    const report = computeCoverage(flagged, covered);
    expect(report.approvalComplete).toBe(false);
    expect(report.unapproved.map((requirement) => requirement.code)).toEqual(["B1"]);
  });

  it("never lets an optional requirement block publication", () => {
    const optionalUnreviewed = [
      requirements[0]!,
      requirements[1]!,
      requirement("r3", "C1", { isMandatory: false, reviewStatus: "unreviewed" }),
    ];
    const report = computeCoverage(optionalUnreviewed, covered);
    expect(report.approvalComplete).toBe(true);
    expect(report.unapproved).toEqual([]);
  });
});

describe("publication gate", () => {
  const completeReport = computeCoverage(requirements, [
    row("r1", "full", "published"),
    row("r2", "full", "published"),
  ]);

  const verifiedDocument = {
    status: "draft" as const,
    syllabusDocumentId: "doc-1",
    syllabusDocumentVerification: "verified" as const,
  };

  it("requires a verified syllabus document", () => {
    expect(
      canPublishCourse(completeReport, {
        status: "draft",
        syllabusDocumentId: "doc-1",
        syllabusDocumentVerification: "unverified",
      }),
    ).toMatchObject({ ok: false });

    expect(canPublishCourse(completeReport, verifiedDocument).ok).toBe(true);
  });

  it("refuses a course with no linked document", () => {
    const result = canPublishCourse(completeReport, {
      status: "draft",
      syllabusDocumentId: null,
      syllabusDocumentVerification: null,
    });
    expect(result.ok).toBe(false);
    expect(result.reasons.join(" ")).toMatch(/not linked/);
  });

  it("refuses to publish incomplete coverage even with a verified document", () => {
    const partial = computeCoverage(requirements, [row("r1", "full", "published")]);
    const result = canPublishCourse(partial, verifiedDocument);
    expect(result.ok).toBe(false);
    expect(result.reasons.join(" ")).toMatch(/mandatory requirement/);
  });

  it("refuses to publish while a mandatory requirement is unreviewed", () => {
    const unreviewed: RequirementRow[] = [
      requirements[0]!,
      requirement("r2", "B1", { section: "technical_work", reviewStatus: "unreviewed" }),
      requirements[2]!,
    ];
    const report = computeCoverage(unreviewed, [
      row("r1", "full", "published"),
      row("r2", "full", "published"),
    ]);

    // Coverage and source verification are both satisfied; only approval is missing.
    expect(report.complete).toBe(true);
    const result = canPublishCourse(report, verifiedDocument);
    expect(result.ok).toBe(false);
    expect(result.reasons.join(" ")).toMatch(/1 mandatory requirement has not been approved by an educator/);
  });

  it("refuses to publish a flagged requirement", () => {
    const flagged: RequirementRow[] = [
      requirements[0]!,
      requirement("r2", "B1", { section: "technical_work", reviewStatus: "flagged" }),
      requirements[2]!,
    ];
    const report = computeCoverage(flagged, [
      row("r1", "full", "published"),
      row("r2", "full", "published"),
    ]);
    expect(canPublishCourse(report, verifiedDocument).ok).toBe(false);
  });

  it("publishes only when coverage, approval and source verification all hold", () => {
    const result = canPublishCourse(completeReport, verifiedDocument);
    expect(result).toEqual({ ok: true, reasons: [] });
  });

  it("refuses to publish a retired course", () => {
    const result = canPublishCourse(completeReport, { ...verifiedDocument, status: "retired" });
    expect(result.ok).toBe(false);
  });
});
