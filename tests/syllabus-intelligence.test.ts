import { describe, expect, it } from "vitest";
import { validateSyllabusData, summariseIssues, type SyllabusSnapshot } from "@/lib/syllabus/validate";
import { diffRequirements, affectedLessons } from "@/lib/syllabus/diff";
import { buildCourseOutline } from "@/lib/syllabus/generator";
import { validateProgramme, faceToFaceRules, repertoireOnlyRules } from "@/lib/repertoire";

function snapshot(overrides: Partial<SyllabusSnapshot> = {}): SyllabusSnapshot {
  const base: SyllabusSnapshot = {
    families: [
      { id: "fam-cj", code: "classical_jazz", verification: "verified" },
      { id: "fam-rp", code: "rock_pop", verification: "verified" },
      { id: "fam-th", code: "theory", verification: "verified" },
    ],
    instruments: [
      { id: "ins-piano", familyId: "fam-cj", name: "Piano", verification: "verified" },
      { id: "ins-gtr", familyId: "fam-rp", name: "Electric Guitar", verification: "verified" },
    ],
    levels: [
      { id: "lvl-g1", familyId: "fam-cj", code: "grade_1", kind: "grade" },
      { id: "lvl-g2", familyId: "fam-cj", code: "grade_2", kind: "grade" },
      { id: "lvl-t1", familyId: "fam-th", code: "grade_1", kind: "grade" },
    ],
    pathways: [
      { id: "pw-f2f", familyId: "fam-cj", format: "face_to_face" },
      { id: "pw-dig", familyId: "fam-cj", format: "digital" },
    ],
    documents: [
      {
        id: "doc-1",
        familyId: "fam-cj",
        instrumentId: "ins-piano",
        title: "Piano syllabus",
        versionLabel: "2023",
        documentType: "syllabus",
        effectiveUntil: null,
        verification: "verified",
        supersedesDocumentId: null,
      },
    ],
    requirements: [
      {
        id: "req-1",
        documentId: "doc-1",
        levelId: "lvl-g1",
        pathwayId: "pw-f2f",
        code: "G1-T1",
        section: "technical_work",
        statement: "Scales and broken chords from memory.",
        isOfficial: true,
      },
    ],
    courses: [
      {
        id: "course-1",
        familyId: "fam-cj",
        instrumentId: "ins-piano",
        levelId: "lvl-g1",
        pathwayId: "pw-f2f",
        status: "draft",
        syllabusComplete: false,
        syllabusDocumentId: "doc-1",
      },
    ],
    lessons: [{ id: "lesson-1", courseId: "course-1", title: "Scales", status: "draft" }],
    coverage: [{ lessonId: "lesson-1", requirementId: "req-1" }],
    resources: [],
    repertoire: [],
    mocks: [],
    today: "2026-11-10",
  };
  return { ...base, ...overrides };
}

describe("syllabus validation", () => {
  it("accepts a coherent snapshot", () => {
    expect(validateSyllabusData(snapshot())).toEqual([]);
  });

  it("blocks requirements that belong to an unverified document", () => {
    const data = snapshot();
    data.documents[0].verification = "in_review";
    const issues = validateSyllabusData(data);
    expect(issues.map((i) => i.code)).toContain("requirement_on_unverified_document");
    expect(summariseIssues(issues).errors).toBeGreaterThan(0);
  });

  it("detects duplicate requirement codes within a document and grade", () => {
    const data = snapshot();
    data.requirements.push({ ...data.requirements[0], id: "req-dup" });
    expect(validateSyllabusData(data).map((i) => i.code)).toContain("duplicate_requirement_code");
  });

  it("flags an expired syllabus edition as outdated", () => {
    const data = snapshot();
    data.documents[0].effectiveUntil = "2025-12-31";
    const issues = validateSyllabusData(data);
    const outdated = issues.find((i) => i.code === "outdated_syllabus_document");
    expect(outdated?.severity).toBe("warning");
  });

  it("refuses a Rock & Pop instrument inside a Classical course", () => {
    const data = snapshot();
    data.courses[0].instrumentId = "ins-gtr";
    expect(validateSyllabusData(data).map((i) => i.code)).toContain("course_instrument_family_mismatch");
  });

  it("refuses a level kind the family does not offer", () => {
    const data = snapshot();
    data.levels[2].kind = "award";
    const issues = validateSyllabusData(data);
    expect(issues.map((i) => i.code)).toContain("unsupported_level_kind");
  });

  it("catches a lesson that maps a requirement from another grade", () => {
    const data = snapshot();
    data.requirements[0].levelId = "lvl-g2";
    expect(validateSyllabusData(data).map((i) => i.code)).toContain("lesson_requirement_level_mismatch");
  });

  it("catches a lesson teaching another family's requirement", () => {
    const data = snapshot();
    data.lessons[0].status = "published";
    data.documents[0].familyId = "fam-rp";
    const codes = validateSyllabusData(data).map((i) => i.code);
    expect(codes).toContain("cross_family_requirement_teaching");
  });

  it("refuses a published resource with no licence", () => {
    const data = snapshot();
    data.resources.push({ id: "res-1", title: "Grade 1 book", status: "published", licenseId: null, externalUrl: null });
    expect(validateSyllabusData(data).map((i) => i.code)).toContain("published_resource_without_licence");
  });

  it("never allows a published course without a verified syllabus", () => {
    const data = snapshot();
    data.courses[0].status = "published";
    data.courses[0].syllabusDocumentId = null;
    expect(validateSyllabusData(data).map((i) => i.code)).toContain(
      "published_course_without_verified_syllabus",
    );
  });

  it("flags repertoire linked to a requirement for a different grade", () => {
    const data = snapshot();
    data.repertoire.push({
      id: "rep-1",
      documentId: "doc-1",
      levelId: "lvl-g1",
      requirementId: "req-1",
      entryNumber: 1,
      title: "Grumpy Gorilla",
      rightsStatus: "external_purchase",
    });
    data.requirements[0].levelId = "lvl-g2";
    expect(validateSyllabusData(data).map((i) => i.code)).toContain("repertoire_requirement_mismatch");
  });
});

describe("syllabus diff", () => {
  const current = [
    { code: "G1-T1", statement: "Scales.", section: "technical_work", category: "scales", pageRef: "100", isMandatory: true },
    { code: "G1-T2", statement: "Broken chords.", section: "technical_work", category: "broken_chords", pageRef: "101", isMandatory: true },
  ];

  it("reports additions, removals and changed statements", () => {
    const diff = diffRequirements(current, [
      { ...current[0], statement: "Scales and broken chords." },
      { code: "G1-S1", statement: "Sight reading.", section: "supporting_test", category: "sight_reading", pageRef: "102", isMandatory: false },
    ]);
    expect(diff.added.map((r) => r.code)).toEqual(["G1-S1"]);
    expect(diff.removed.map((r) => r.code)).toEqual(["G1-T2"]);
    expect(diff.changed[0].fields).toEqual(["statement"]);
    expect(diff.hasChanges).toBe(true);
  });

  it("treats whitespace differences as unchanged", () => {
    const diff = diffRequirements(current, current.map((r) => ({ ...r, statement: `  ${r.statement}  ` })));
    expect(diff.hasChanges).toBe(false);
    expect(diff.unchanged).toBe(2);
  });

  it("lists lessons affected by a changed requirement", () => {
    const diff = diffRequirements(current, [{ ...current[0], pageRef: "103" }, current[1]]);
    const impacts = affectedLessons(diff, [{ requirementId: "db-req-1", lessonId: "lesson-1" }], {
      "G1-T1": "db-req-1",
    });
    expect(impacts).toEqual([{ requirementCode: "G1-T1", lessonId: "lesson-1" }]);
  });
});

describe("course outline generator", () => {
  const requirements = [
    {
      id: "r1",
      code: "G1-P1",
      section: "performance",
      category: "repertoire",
      statement: "Perform three pieces from the Grade 1 repertoire list.",
      isOfficial: true,
      isMandatory: true,
      pathwayId: "pw-f2f",
      reviewStatus: "unreviewed" as const,
    },
    {
      id: "r2",
      code: "G1-T1",
      section: "technical_work",
      category: "scales",
      statement: "Scales from memory: F and G major, D and E minor.",
      isOfficial: true,
      isMandatory: true,
      pathwayId: "pw-f2f",
      reviewStatus: "educator_approved" as const,
    },
    {
      id: "r3",
      code: "G1-X",
      section: "technical_work",
      category: "platform_note",
      statement: "Platform explanation, not an official requirement.",
      isOfficial: false,
      isMandatory: false,
      pathwayId: null,
      reviewStatus: "unreviewed" as const,
    },
  ];

  it("refuses to generate from an unverified document", () => {
    const plan = buildCourseOutline({
      documentVerification: "in_review",
      pathwayId: "pw-f2f",
      requirements,
    });
    expect(plan.ok).toBe(false);
    expect(plan.modules).toHaveLength(0);
    expect(plan.blockers[0]).toMatch(/not verified/i);
  });

  it("builds one module per section and only uses official requirements", () => {
    const plan = buildCourseOutline({
      documentVerification: "verified",
      pathwayId: "pw-f2f",
      requirements,
    });
    expect(plan.ok).toBe(true);
    expect(plan.modules.map((m) => m.title)).toEqual(["Repertoire and performance", "Technical work"]);
    expect(plan.lessonCount).toBe(2);
    const technical = plan.modules[1].lessons[0];
    expect(technical.status).toBe("draft");
    expect(technical.needsEducatorReview).toBe(false);
    expect(plan.modules[0].lessons[0].needsEducatorReview).toBe(true);
  });

  it("excludes requirements belonging to another exam pathway", () => {
    const plan = buildCourseOutline({
      documentVerification: "verified",
      pathwayId: "pw-dig",
      requirements,
    });
    expect(plan.ok).toBe(false);
    expect(plan.ok).toBe(false);
    expect(plan.blockers.some((b) => /no verified requirements apply/i.test(b))).toBe(true);
  });
});

describe("repertoire programme rules", () => {
  const entries = [
    { id: "a", title: "A", listLabel: "single", isDuet: false },
    { id: "b", title: "B", listLabel: "single", isDuet: false },
    { id: "c", title: "C", listLabel: "single", isDuet: true },
    { id: "d", title: "D", listLabel: "single", isDuet: false },
  ];

  it("accepts three pieces from one list for a face-to-face exam", () => {
    const check = validateProgramme(
      [{ entryId: "a" }, { entryId: "b" }, { entryId: "c" }],
      entries,
      faceToFaceRules(),
    );
    expect(check.ok).toBe(true);
  });

  it("rejects too many duets", () => {
    const check = validateProgramme(
      [{ entryId: "c" }, { entryId: "a" }],
      entries,
      { ...faceToFaceRules(), piecesRequired: 2, maxDuets: 0 },
    );
    expect(check.ok).toBe(false);
    expect(check.errors.join(" ")).toMatch(/duet/i);
  });

  it("rejects a short programme and duplicate pieces", () => {
    const check = validateProgramme([{ entryId: "a" }, { entryId: "a" }], entries, faceToFaceRules());
    expect(check.ok).toBe(false);
    expect(check.errors.join(" ")).toMatch(/requires 3 pieces|same piece/i);
  });

  it("allows one own composition in place of a listed piece", () => {
    const check = validateProgramme(
      [{ entryId: "a" }, { entryId: "b" }, { entryId: null, isOwnComposition: true }],
      entries,
      faceToFaceRules(),
    );
    expect(check.ok).toBe(true);
  });

  it("requires a piece from each group at Grades 6-8", () => {
    const graded = [
      { id: "ga", title: "A", listLabel: "A", isDuet: false },
      { id: "gb", title: "B", listLabel: "B", isDuet: false },
    ];
    const rules = repertoireOnlyRules("grades_6_8");
    expect(validateProgramme([{ entryId: "ga" }], graded, { ...rules, piecesRequired: 1 }).ok).toBe(false);
    expect(
      validateProgramme([{ entryId: "ga" }, { entryId: "gb" }], graded, { ...rules, piecesRequired: 2 }).ok,
    ).toBe(true);
  });
});

describe("course readiness stages", () => {
  it("stops at stage 0 while the syllabus document is unverified", async () => {
    const { computeCourseReadiness } = await import("@/lib/syllabus/coverage");
    const readiness = computeCourseReadiness({
      documentVerified: false,
      requirements: 10,
      lessons: 5,
      lessonsAwaitingContent: 0,
      lessonsAwaitingReview: 0,
      resourcesAwaitingLicence: 0,
      status: "published",
    });
    expect(readiness.stage).toBe(0);
    expect(readiness.missing[0]).toMatch(/verified syllabus/i);
  });

  it("does not call an outline a finished course", async () => {
    const { computeCourseReadiness } = await import("@/lib/syllabus/coverage");
    const readiness = computeCourseReadiness({
      documentVerified: true,
      requirements: 10,
      lessons: 10,
      lessonsAwaitingContent: 10,
      lessonsAwaitingReview: 10,
      resourcesAwaitingLicence: 2,
      status: "draft",
    });
    expect(readiness.stage).toBe(2);
    expect(readiness.missing).toContain("lesson content");
  });

  it("reaches stage 6 only when every gate passes", async () => {
    const { computeCourseReadiness } = await import("@/lib/syllabus/coverage");
    const base = {
      documentVerified: true,
      requirements: 10,
      lessons: 10,
      lessonsAwaitingContent: 0,
      lessonsAwaitingReview: 0,
      resourcesAwaitingLicence: 0,
      status: "published",
    };
    expect(computeCourseReadiness(base).stage).toBe(6);
    expect(computeCourseReadiness({ ...base, resourcesAwaitingLicence: 1 }).stage).toBe(4);
    expect(computeCourseReadiness({ ...base, status: "draft" }).stage).toBe(5);
  });
});
