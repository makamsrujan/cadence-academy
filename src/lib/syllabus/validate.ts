/**
 * Structural validation for syllabus data. These checks are deliberately pure so
 * they can run in tests, in `db:verify`, and from the agent quality endpoint
 * without a database or an LLM judgement in the loop.
 */
export type ValidationSeverity = "error" | "warning";

export type ValidationIssue = {
  code: string;
  severity: ValidationSeverity;
  entity: "family" | "instrument" | "level" | "document" | "requirement" | "course" | "lesson" | "resource" | "repertoire" | "mock";
  entityId: string | null;
  message: string;
};

export type FamilyRow = { id: string; code: string; verification: string };
export type InstrumentRow = { id: string; familyId: string; name: string; verification: string };
export type LevelRow = { id: string; familyId: string; code: string; kind: string };
export type DocumentRow = {
  id: string;
  familyId: string;
  instrumentId: string | null;
  title: string;
  versionLabel: string;
  documentType: string;
  effectiveUntil: string | null;
  verification: string;
  supersedesDocumentId: string | null;
};
export type RequirementRow = {
  id: string;
  documentId: string;
  levelId: string;
  pathwayId: string | null;
  code: string;
  section: string;
  statement: string;
  isOfficial: boolean;
};
export type PathwayRow = { id: string; familyId: string; format: string };
export type CourseRow = {
  id: string;
  familyId: string;
  instrumentId: string | null;
  levelId: string;
  pathwayId: string | null;
  status: string;
  syllabusComplete: boolean;
  syllabusDocumentId: string | null;
};
export type LessonRow = {
  id: string;
  courseId: string;
  title: string;
  status: string;
};
export type CoverageRow = { lessonId: string; requirementId: string };
export type ResourceRow = {
  id: string;
  title: string;
  status: string;
  licenseId: string | null;
  externalUrl: string | null;
};
export type RepertoireRow = {
  id: string;
  documentId: string;
  levelId: string;
  requirementId: string | null;
  entryNumber: number;
  title: string;
  rightsStatus: string;
};
export type MockRow = { id: string; courseId: string | null; title: string; status: string; isSample?: boolean };

export type SyllabusSnapshot = {
  families: FamilyRow[];
  instruments: InstrumentRow[];
  levels: LevelRow[];
  pathways: PathwayRow[];
  documents: DocumentRow[];
  requirements: RequirementRow[];
  courses: CourseRow[];
  lessons: LessonRow[];
  coverage: CoverageRow[];
  resources: ResourceRow[];
  repertoire: RepertoireRow[];
  mocks: MockRow[];
  today?: string;
};

/** Instrument families that must never share requirements. */
const INSTRUMENT_FAMILIES = new Set(["classical_jazz", "rock_pop", "music_certificate"]);

/** Level kinds each family may legally expose. */
const ALLOWED_KINDS: Record<string, string[]> = {
  classical_jazz: ["grade", "diploma"],
  rock_pop: ["grade", "diploma"],
  theory: ["grade", "diploma"],
  music_certificate: ["certificate"],
  performance_diploma: ["diploma"],
  theory_diploma: ["diploma"],
  teaching_diploma: ["diploma", "certificate"],
  cme: ["certificate", "diploma"],
  musical_development: ["award", "certificate"],
};

export function validateSyllabusData(snapshot: SyllabusSnapshot): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const today = snapshot.today ?? new Date().toISOString().slice(0, 10);

  const familyById = new Map(snapshot.families.map((f) => [f.id, f]));
  const levelById = new Map(snapshot.levels.map((l) => [l.id, l]));
  const pathwayById = new Map(snapshot.pathways.map((p) => [p.id, p]));
  const documentById = new Map(snapshot.documents.map((d) => [d.id, d]));
  const instrumentById = new Map(snapshot.instruments.map((i) => [i.id, i]));
  const courseById = new Map(snapshot.courses.map((c) => [c.id, c]));
  const requirementById = new Map(snapshot.requirements.map((r) => [r.id, r]));

  for (const family of snapshot.families) {
    if (!ARRAY_HAS(ALLOWED_KINDS, family.code)) continue;
    const allowed = ALLOWED_KINDS[family.code];
    for (const level of snapshot.levels.filter((l) => l.familyId === family.id)) {
      if (!allowed.includes(level.kind)) {
        issues.push({
          code: "unsupported_level_kind",
          severity: "error",
          entity: "level",
          entityId: level.id,
          message: `${family.code} does not offer ${level.kind} level "${level.code}".`,
        });
      }
    }
  }

  const seenCodes = new Map<string, string>();
  for (const requirement of snapshot.requirements) {
    const document = documentById.get(requirement.documentId);
    if (!document) {
      issues.push({
        code: "requirement_without_document",
        severity: "error",
        entity: "requirement",
        entityId: requirement.id,
        message: `Requirement ${requirement.code} points at a missing syllabus document.`,
      });
      continue;
    }

    if (document.verification !== "verified") {
      issues.push({
        code: "requirement_on_unverified_document",
        severity: "error",
        entity: "requirement",
        entityId: requirement.id,
        message: `Requirement ${requirement.code} belongs to an unverified document ("${document.title}").`,
      });
    }

    if (document.effectiveUntil && document.effectiveUntil < today) {
      issues.push({
        code: "outdated_syllabus_document",
        severity: "warning",
        entity: "document",
        entityId: document.id,
        message: `"${document.title}" ${document.versionLabel} was valid until ${document.effectiveUntil}; check for a current edition before teaching it.`,
      });
    }

    const level = levelById.get(requirement.levelId);
    if (!level) {
      issues.push({
        code: "requirement_without_level",
        severity: "error",
        entity: "requirement",
        entityId: requirement.id,
        message: `Requirement ${requirement.code} points at a missing level.`,
      });
    } else if (level.familyId !== document.familyId) {
      issues.push({
        code: "requirement_family_mismatch",
        severity: "error",
        entity: "requirement",
        entityId: requirement.id,
        message: `Requirement ${requirement.code} is filed under a level from another qualification family.`,
      });
    }

    if (requirement.pathwayId) {
      const pathway = pathwayById.get(requirement.pathwayId);
      if (!pathway) {
        issues.push({
          code: "requirement_without_pathway",
          severity: "error",
          entity: "requirement",
          entityId: requirement.id,
          message: `Requirement ${requirement.code} points at a missing exam pathway.`,
        });
      } else if (pathway.familyId !== document.familyId) {
        issues.push({
          code: "pathway_family_mismatch",
          severity: "error",
          entity: "requirement",
          entityId: requirement.id,
          message: `Requirement ${requirement.code} uses an exam pathway from another qualification family.`,
        });
      }
    }

    const family = familyById.get(document.familyId);
    if (family && INSTRUMENT_FAMILIES.has(family.code) && !document.instrumentId) {
      // Family-wide documents are legitimate (for example one strings syllabus
      // covering violin, viola and cello), so this is reported, not blocked.
      issues.push({
        code: "instrument_document_missing_instrument",
        severity: "warning",
        entity: "document",
        entityId: document.id,
        message: `"${document.title}" is recorded without an instrument, so it applies across the family.`,
      });
    }

    const key = `${requirement.documentId}:${requirement.levelId}:${requirement.code.trim().toLowerCase()}`;
    if (seenCodes.has(key)) {
      issues.push({
        code: "duplicate_requirement_code",
        severity: "error",
        entity: "requirement",
        entityId: requirement.id,
        message: `Requirement code ${requirement.code} appears twice for the same document and level.`,
      });
    }
    seenCodes.set(key, requirement.id);

    if (!requirement.statement.trim()) {
      issues.push({
        code: "requirement_statement_empty",
        severity: "error",
        entity: "requirement",
        entityId: requirement.id,
        message: `Requirement ${requirement.code} has no statement.`,
      });
    }
  }

  for (const course of snapshot.courses) {
    if (course.levelId) {
      const level = levelById.get(course.levelId);
      if (level && level.familyId !== course.familyId) {
        issues.push({
          code: "course_level_family_mismatch",
          severity: "error",
          entity: "course",
          entityId: course.id,
          message: "Course level belongs to a different qualification family.",
        });
      }
    }

    if (course.instrumentId) {
      const instrument = instrumentById.get(course.instrumentId);
      if (instrument && instrument.familyId !== course.familyId) {
        issues.push({
          code: "course_instrument_family_mismatch",
          severity: "error",
          entity: "course",
          entityId: course.id,
          message: "Course instrument belongs to a different qualification family.",
        });
      }
    }

    if (course.pathwayId) {
      const pathway = pathwayById.get(course.pathwayId);
      if (pathway && pathway.familyId !== course.familyId) {
        issues.push({
          code: "course_pathway_family_mismatch",
          severity: "error",
          entity: "course",
          entityId: course.id,
          message: "Course exam pathway belongs to a different qualification family.",
        });
      }
    }

    if (course.status === "published") {
      const document = course.syllabusDocumentId ? documentById.get(course.syllabusDocumentId) : undefined;
      if (!document || document.verification !== "verified") {
        issues.push({
          code: "published_course_without_verified_syllabus",
          severity: "error",
          entity: "course",
          entityId: course.id,
          message: "A published course must be linked to a verified syllabus document.",
        });
      }
      if (course.instrumentId && document?.instrumentId && course.instrumentId !== document.instrumentId) {
        issues.push({
          code: "published_course_wrong_instrument",
          severity: "error",
          entity: "course",
          entityId: course.id,
          message: "Published course is linked to another instrument's syllabus document.",
        });
      }
    }

    if (course.syllabusComplete && course.status !== "published") {
      issues.push({
        code: "coverage_marked_complete_but_unpublished",
        severity: "warning",
        entity: "course",
        entityId: course.id,
        message: "Course is flagged syllabus-complete while it is not published; recompute coverage.",
      });
    }
  }

  for (const lesson of snapshot.lessons) {
    const course = courseById.get(lesson.courseId);
    if (!course) {
      issues.push({
        code: "lesson_without_course",
        severity: "error",
        entity: "lesson",
        entityId: lesson.id,
        message: `Lesson "${lesson.title}" belongs to a missing course.`,
      });
      continue;
    }
    for (const row of snapshot.coverage.filter((c) => c.lessonId === lesson.id)) {
      const requirement = requirementById.get(row.requirementId);
      if (!requirement) continue;
      if (requirement.levelId !== course.levelId) {
        issues.push({
          code: "lesson_requirement_level_mismatch",
          severity: "error",
          entity: "lesson",
          entityId: lesson.id,
          message: `Lesson "${lesson.title}" maps a requirement for a different grade.`,
        });
      }
      if (requirement.pathwayId && course.pathwayId && requirement.pathwayId !== course.pathwayId) {
        issues.push({
          code: "lesson_requirement_pathway_mismatch",
          severity: "error",
          entity: "lesson",
          entityId: lesson.id,
          message: `Lesson "${lesson.title}" maps a requirement from another exam pathway.`,
        });
      }
      if (lesson.status === "published" && requirement.isOfficial) {
        const document = documentById.get(requirement.documentId);
        if (document?.familyId && document.familyId !== course.familyId) {
          issues.push({
            code: "cross_family_requirement_teaching",
            severity: "error",
            entity: "lesson",
            entityId: lesson.id,
            message: `Lesson "${lesson.title}" teaches a ${document.familyId} requirement inside a ${course.familyId} course.`,
          });
        }
      }
    }
  }

  for (const entry of snapshot.repertoire) {
    const document = documentById.get(entry.documentId);
    if (!document) {
      issues.push({
        code: "repertoire_without_document",
        severity: "error",
        entity: "repertoire",
        entityId: entry.id,
        message: `Repertoire entry "${entry.title}" has no syllabus document.`,
      });
      continue;
    }
    if (entry.levelId && levelById.get(entry.levelId)?.familyId !== document.familyId) {
      issues.push({
        code: "repertoire_level_family_mismatch",
        severity: "error",
        entity: "repertoire",
        entityId: entry.id,
        message: `Repertoire entry "${entry.title}" is filed under a level from another family.`,
      });
    }
    if (entry.requirementId) {
      const requirement = requirementById.get(entry.requirementId);
      if (!requirement || requirement.levelId !== entry.levelId) {
        issues.push({
          code: "repertoire_requirement_mismatch",
          severity: "error",
          entity: "repertoire",
          entityId: entry.id,
          message: `Repertoire entry "${entry.title}" is linked to a requirement for another grade.`,
        });
      }
    }
    if (entry.rightsStatus === "unavailable") {
      issues.push({
        code: "repertoire_rights_unavailable",
        severity: "warning",
        entity: "repertoire",
        entityId: entry.id,
        message: `"${entry.title}" cannot be taught until rights or an official source are confirmed.`,
      });
    }
  }

  for (const resource of snapshot.resources) {
    const published = resource.status === "published";
    if (published && !resource.licenseId) {
      issues.push({
        code: "published_resource_without_licence",
        severity: "error",
        entity: "resource",
        entityId: resource.id,
        message: `"${resource.title}" is published without a licence record.`,
      });
    }
    if (published && resource.externalUrl && /trinitycollege\.com\/(resource|shop|store)/i.test(resource.externalUrl)) {
      issues.push({
        code: "restricted_source_published_as_resource",
        severity: "error",
        entity: "resource",
        entityId: resource.id,
        message: `"${resource.title}" points at a restricted Trinity download; link to the public page instead of redistributing the file.`,
      });
    }
  }

  for (const mock of snapshot.mocks) {
    if (mock.status === "published" && !mock.courseId && !mock.isSample) {
      issues.push({
        code: "published_mock_without_course",
        severity: "warning",
        entity: "mock",
        entityId: mock.id,
        message: `Mock "${mock.title}" is published without a course, so its grade scope is unclear.`,
      });
    }
  }

  return issues;
}

function ARRAY_HAS<T extends string>(record: Record<string, T[]>, key: string): key is keyof typeof record {
  return Object.prototype.hasOwnProperty.call(record, key);
}

export function summariseIssues(issues: ValidationIssue[]): {
  errors: number;
  warnings: number;
  blocking: ValidationIssue[];
} {
  const blocking = issues.filter((issue) => issue.severity === "error");
  return {
    errors: blocking.length,
    warnings: issues.length - blocking.length,
    blocking,
  };
}
