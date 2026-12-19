import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  contentLicenses,
  courses,
  examPathways,
  instruments,
  lessonRequirementCoverage,
  lessons,
  levels,
  mockExams,
  modules,
  qualificationFamilies,
  repertoireEntries,
  resources,
  resourceLinks,
  syllabusDocuments,
  syllabusRequirements,
  syllabusRevisions,
} from "@/db/schema";
import type { SyllabusSnapshot } from "@/lib/syllabus/validate";

export type RequirementAdminRow = {
  id: string;
  code: string;
  section: string;
  category: string;
  statement: string;
  pageRef: string | null;
  isMandatory: boolean;
  isOfficial: boolean;
  reviewStatus: "unreviewed" | "educator_approved" | "flagged";
  pathwayId: string | null;
  pathwayName: string | null;
  learningObjectives: string[] | null;
  teachingNotes: string | null;
  mockActivity: string | null;
};

export type DocumentDetail = {
  document: {
    id: string;
    title: string;
    sourceUrl: string;
    documentType: string;
    edition: string | null;
    versionLabel: string;
    effectiveFrom: string | null;
    effectiveUntil: string | null;
    pageCount: number | null;
    checksum: string | null;
    verification: string;
    status: string;
    lastCheckedAt: Date | null;
    verifiedAt: Date | null;
    notes: string | null;
    familyName: string;
    instrumentName: string | null;
  };
  requirements: RequirementAdminRow[];
  repertoire: Array<{
    id: string;
    entryNumber: number;
    title: string;
    composer: string;
    arranger: string | null;
    sourceBook: string | null;
    publisherCode: string | null;
    isDuet: boolean;
    pageRef: string | null;
    rightsStatus: string;
  }>;
  revisions: Array<{ id: string; summary: string; status: string; revisionType: string; createdAt: Date }>;
};

export async function getDocumentDetail(documentId: string): Promise<DocumentDetail | null> {
  const db = await getDb();
  const [document] = await db
    .select({
      id: syllabusDocuments.id,
      title: syllabusDocuments.title,
      sourceUrl: syllabusDocuments.sourceUrl,
      documentType: syllabusDocuments.documentType,
      edition: syllabusDocuments.edition,
      versionLabel: syllabusDocuments.versionLabel,
      effectiveFrom: syllabusDocuments.effectiveFrom,
      effectiveUntil: syllabusDocuments.effectiveUntil,
      pageCount: syllabusDocuments.pageCount,
      checksum: syllabusDocuments.checksum,
      verification: syllabusDocuments.verification,
      status: syllabusDocuments.status,
      lastCheckedAt: syllabusDocuments.lastCheckedAt,
      verifiedAt: syllabusDocuments.verifiedAt,
      notes: syllabusDocuments.notes,
      familyName: qualificationFamilies.name,
      instrumentName: instruments.name,
    })
    .from(syllabusDocuments)
    .innerJoin(qualificationFamilies, eq(qualificationFamilies.id, syllabusDocuments.familyId))
    .leftJoin(instruments, eq(instruments.id, syllabusDocuments.instrumentId))
    .where(eq(syllabusDocuments.id, documentId))
    .limit(1);

  if (!document) return null;

  const requirements = await db
    .select({
      id: syllabusRequirements.id,
      code: syllabusRequirements.code,
      section: syllabusRequirements.section,
      category: syllabusRequirements.category,
      statement: syllabusRequirements.statement,
      pageRef: syllabusRequirements.pageRef,
      isMandatory: syllabusRequirements.isMandatory,
      isOfficial: syllabusRequirements.isOfficial,
      reviewStatus: syllabusRequirements.reviewStatus,
      pathwayId: syllabusRequirements.pathwayId,
      pathwayName: examPathways.name,
      learningObjectives: syllabusRequirements.learningObjectives,
      teachingNotes: syllabusRequirements.teachingNotes,
      mockActivity: syllabusRequirements.mockActivity,
      levelName: levels.name,
    })
    .from(syllabusRequirements)
    .leftJoin(examPathways, eq(examPathways.id, syllabusRequirements.pathwayId))
    .innerJoin(levels, eq(levels.id, syllabusRequirements.levelId))
    .where(eq(syllabusRequirements.documentId, documentId))
    .orderBy(asc(syllabusRequirements.levelId), asc(syllabusRequirements.section), asc(syllabusRequirements.code));

  const repertoire = await db
    .select({
      id: repertoireEntries.id,
      entryNumber: repertoireEntries.entryNumber,
      title: repertoireEntries.title,
      composer: repertoireEntries.composer,
      arranger: repertoireEntries.arranger,
      sourceBook: repertoireEntries.sourceBook,
      publisherCode: repertoireEntries.publisherCode,
      isDuet: repertoireEntries.isDuet,
      pageRef: repertoireEntries.pageRef,
      rightsStatus: repertoireEntries.rightsStatus,
    })
    .from(repertoireEntries)
    .where(eq(repertoireEntries.documentId, documentId))
    .orderBy(asc(repertoireEntries.levelId), asc(repertoireEntries.entryNumber));

  const revisions = await db
    .select({
      id: syllabusRevisions.id,
      summary: syllabusRevisions.summary,
      status: syllabusRevisions.status,
      revisionType: syllabusRevisions.revisionType,
      createdAt: syllabusRevisions.createdAt,
    })
    .from(syllabusRevisions)
    .where(eq(syllabusRevisions.documentId, documentId))
    .orderBy(desc(syllabusRevisions.createdAt))
    .limit(20);

  return {
    document,
    requirements: requirements.map(({ levelName: _levelName, ...row }) => row),
    repertoire,
    revisions,
  };
}

export type ProductionRow = {
  courseId: string;
  title: string;
  slug: string;
  status: string;
  familyName: string;
  instrumentName: string | null;
  levelName: string;
  pathwayName: string | null;
  documentVerification: string | null;
  requirements: number;
  coveredRequirements: number;
  lessons: number;
  lessonsAwaitingContent: number;
  videosAwaitingProduction: number;
  notesAwaitingCreation: number;
  requirementsAwaitingReview: number;
  resources: number;
  resourcesAwaitingLicence: number;
  mockPublished: boolean;
  missing: Array<{ code: string; statement: string }>;
};

export type ProductionDashboard = {
  rows: ProductionRow[];
  totals: {
    courses: number;
    requirements: number;
    covered: number;
    lessonsAwaitingContent: number;
    videosAwaitingProduction: number;
    requirementsAwaitingReview: number;
    resourcesAwaitingLicence: number;
    mocksMissing: number;
  };
};

/**
 * Production readiness is computed, never stored. A course is only "covered"
 * when a published lesson maps a requirement with full coverage, so planned or
 * generated outlines never inflate the number.
 */
export async function getProductionDashboard(): Promise<ProductionDashboard> {
  const db = await getDb();

  const courseRows = await db
    .select({
      id: courses.id,
      title: courses.title,
      slug: courses.slug,
      status: courses.status,
      familyId: courses.familyId,
      instrumentId: courses.instrumentId,
      levelId: courses.levelId,
      pathwayId: courses.pathwayId,
      documentId: courses.syllabusDocumentId,
      familyName: qualificationFamilies.name,
      instrumentName: instruments.name,
      levelName: levels.name,
      pathwayName: examPathways.name,
      documentVerification: syllabusDocuments.verification,
    })
    .from(courses)
    .innerJoin(qualificationFamilies, eq(qualificationFamilies.id, courses.familyId))
    .leftJoin(instruments, eq(instruments.id, courses.instrumentId))
    .innerJoin(levels, eq(levels.id, courses.levelId))
    .leftJoin(examPathways, eq(examPathways.id, courses.pathwayId))
    .leftJoin(syllabusDocuments, eq(syllabusDocuments.id, courses.syllabusDocumentId))
    .orderBy(asc(qualificationFamilies.name), asc(levels.ordinal));

  const documentIds = [...new Set(courseRows.map((row) => row.documentId).filter(Boolean))] as string[];
  const requirementRows = documentIds.length
    ? await db
        .select({
          id: syllabusRequirements.id,
          documentId: syllabusRequirements.documentId,
          levelId: syllabusRequirements.levelId,
          pathwayId: syllabusRequirements.pathwayId,
          code: syllabusRequirements.code,
          statement: syllabusRequirements.statement,
          isMandatory: syllabusRequirements.isMandatory,
          isOfficial: syllabusRequirements.isOfficial,
          reviewStatus: syllabusRequirements.reviewStatus,
        })
        .from(syllabusRequirements)
        .where(inArray(syllabusRequirements.documentId, documentIds))
    : [];

  const lessonRows = await db
    .select({
      id: lessons.id,
      courseId: modules.courseId,
      status: lessons.status,
      kind: lessons.kind,
      notesMarkdown: lessons.notesMarkdown,
      videoAssetId: lessons.videoAssetId,
    })
    .from(lessons)
    .innerJoin(modules, eq(modules.id, lessons.moduleId));

  const coverageRows = await db
    .select({
      lessonId: lessonRequirementCoverage.lessonId,
      requirementId: lessonRequirementCoverage.requirementId,
      coverage: lessonRequirementCoverage.coverage,
    })
    .from(lessonRequirementCoverage);

  const linkedResources = await db
    .select({
      courseId: resourceLinks.targetId,
      resourceId: resources.id,
      licenseId: resources.licenseId,
      status: resources.status,
    })
    .from(resourceLinks)
    .innerJoin(resources, eq(resources.id, resourceLinks.resourceId))
    .where(eq(resourceLinks.targetType, "course"));

  const mocks = await db
    .select({ courseId: mockExams.courseId, status: mockExams.status })
    .from(mockExams);

  const lessonStatus = new Map(lessonRows.map((lesson) => [lesson.id, lesson.status]));

  const rows: ProductionRow[] = courseRows.map((course) => {
    const scoped = requirementRows.filter((requirement) => {
      if (requirement.documentId !== course.documentId) return false;
      if (requirement.levelId !== course.levelId) return false;
      if (course.pathwayId && requirement.pathwayId && requirement.pathwayId !== course.pathwayId) return false;
      return true;
    });
    const scopedIds = new Set(scoped.map((requirement) => requirement.id));
    const courseLessons = lessonRows.filter((lesson) => lesson.courseId === course.id);
    const courseLessonIds = new Set(courseLessons.map((lesson) => lesson.id));

    const covered = new Set(
      coverageRows
        .filter(
          (row) =>
            courseLessonIds.has(row.lessonId) &&
            scopedIds.has(row.requirementId) &&
            row.coverage === "full" &&
            lessonStatus.get(row.lessonId) === "published",
        )
        .map((row) => row.requirementId),
    );

    const resourcesForCourse = linkedResources.filter((row) => row.courseId === course.id);

    return {
      courseId: course.id,
      title: course.title,
      slug: course.slug,
      status: course.status,
      familyName: course.familyName,
      instrumentName: course.instrumentName,
      levelName: course.levelName,
      pathwayName: course.pathwayName,
      documentVerification: course.documentVerification,
      requirements: scoped.filter((requirement) => requirement.isMandatory).length,
      coveredRequirements: covered.size,
      lessons: courseLessons.length,
      lessonsAwaitingContent: courseLessons.filter((lesson) => lesson.status === "draft").length,
      videosAwaitingProduction: courseLessons.filter(
        (lesson) => lesson.kind === "video" && !lesson.videoAssetId,
      ).length,
      notesAwaitingCreation: courseLessons.filter((lesson) => !lesson.notesMarkdown).length,
      requirementsAwaitingReview: scoped.filter(
        (requirement) => requirement.isOfficial && requirement.reviewStatus !== "educator_approved",
      ).length,
      resources: resourcesForCourse.length,
      resourcesAwaitingLicence: resourcesForCourse.filter((row) => !row.licenseId).length,
      mockPublished: mocks.some((mock) => mock.courseId === course.id && mock.status === "published"),
      missing: scoped
        .filter((requirement) => requirement.isMandatory && !covered.has(requirement.id))
        .slice(0, 12)
        .map((requirement) => ({ code: requirement.code, statement: requirement.statement })),
    };
  });

  return {
    rows,
    totals: {
      courses: rows.length,
      requirements: rows.reduce((total, row) => total + row.requirements, 0),
      covered: rows.reduce((total, row) => total + row.coveredRequirements, 0),
      lessonsAwaitingContent: rows.reduce((total, row) => total + row.lessonsAwaitingContent, 0),
      videosAwaitingProduction: rows.reduce((total, row) => total + row.videosAwaitingProduction, 0),
      requirementsAwaitingReview: rows.reduce((total, row) => total + row.requirementsAwaitingReview, 0),
      resourcesAwaitingLicence: rows.reduce((total, row) => total + row.resourcesAwaitingLicence, 0),
      mocksMissing: rows.filter((row) => row.status === "published" && !row.mockPublished).length,
    },
  };
}

export async function listRepertoire(filter: { levelId?: string; instrumentId?: string } = {}) {
  const db = await getDb();
  const conditions = [];
  if (filter.levelId) conditions.push(eq(repertoireEntries.levelId, filter.levelId));
  if (filter.instrumentId) conditions.push(eq(repertoireEntries.instrumentId, filter.instrumentId));

  return db
    .select({
      id: repertoireEntries.id,
      entryNumber: repertoireEntries.entryNumber,
      title: repertoireEntries.title,
      composer: repertoireEntries.composer,
      arranger: repertoireEntries.arranger,
      sourceBook: repertoireEntries.sourceBook,
      publisherCode: repertoireEntries.publisherCode,
      isDuet: repertoireEntries.isDuet,
      pageRef: repertoireEntries.pageRef,
      rightsStatus: repertoireEntries.rightsStatus,
      instrumentName: instruments.name,
      levelName: levels.name,
      documentTitle: syllabusDocuments.title,
    })
    .from(repertoireEntries)
    .leftJoin(instruments, eq(instruments.id, repertoireEntries.instrumentId))
    .innerJoin(levels, eq(levels.id, repertoireEntries.levelId))
    .innerJoin(syllabusDocuments, eq(syllabusDocuments.id, repertoireEntries.documentId))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(asc(levels.ordinal), asc(repertoireEntries.entryNumber));
}

export async function listLicences() {
  const db = await getDb();
  return db
    .select({
      id: contentLicenses.id,
      rightsHolder: contentLicenses.rightsHolder,
      licenceType: contentLicenses.licenceType,
      territory: contentLicenses.territory,
    })
    .from(contentLicenses)
    .orderBy(asc(contentLicenses.rightsHolder));
}

/** Full snapshot used by the validator and the quality endpoints. */
export async function getSyllabusSnapshot(): Promise<SyllabusSnapshot> {
  const db = await getDb();

  const [families, instrumentRows, levelRows, pathwayRows, documents, requirementRows, courseRows] =
    await Promise.all([
      db
        .select({ id: qualificationFamilies.id, code: qualificationFamilies.code, verification: qualificationFamilies.verification })
        .from(qualificationFamilies),
      db
        .select({
          id: instruments.id,
          familyId: instruments.familyId,
          name: instruments.name,
          verification: instruments.verification,
        })
        .from(instruments),
      db
        .select({ id: levels.id, familyId: levels.familyId, code: levels.code, kind: levels.kind })
        .from(levels),
      db
        .select({ id: examPathways.id, familyId: examPathways.familyId, format: examPathways.format })
        .from(examPathways),
      db
        .select({
          id: syllabusDocuments.id,
          familyId: syllabusDocuments.familyId,
          instrumentId: syllabusDocuments.instrumentId,
          title: syllabusDocuments.title,
          versionLabel: syllabusDocuments.versionLabel,
          documentType: syllabusDocuments.documentType,
          effectiveUntil: syllabusDocuments.effectiveUntil,
          verification: syllabusDocuments.verification,
          supersedesDocumentId: syllabusDocuments.supersedesDocumentId,
        })
        .from(syllabusDocuments),
      db
        .select({
          id: syllabusRequirements.id,
          documentId: syllabusRequirements.documentId,
          levelId: syllabusRequirements.levelId,
          pathwayId: syllabusRequirements.pathwayId,
          code: syllabusRequirements.code,
          section: syllabusRequirements.section,
          statement: syllabusRequirements.statement,
          isOfficial: syllabusRequirements.isOfficial,
        })
        .from(syllabusRequirements),
      db
        .select({
          id: courses.id,
          familyId: courses.familyId,
          instrumentId: courses.instrumentId,
          levelId: courses.levelId,
          pathwayId: courses.pathwayId,
          status: courses.status,
          syllabusComplete: courses.syllabusComplete,
          syllabusDocumentId: courses.syllabusDocumentId,
        })
        .from(courses),
    ]);

  const [lessonRows, coverageRows, resourceRows, repertoireRows, mockRows] = await Promise.all([
    db
      .select({ id: lessons.id, courseId: modules.courseId, title: lessons.title, status: lessons.status })
      .from(lessons)
      .innerJoin(modules, eq(modules.id, lessons.moduleId)),
    db
      .select({
        lessonId: lessonRequirementCoverage.lessonId,
        requirementId: lessonRequirementCoverage.requirementId,
      })
      .from(lessonRequirementCoverage),
    db
      .select({
        id: resources.id,
        title: resources.title,
        status: resources.status,
        licenseId: resources.licenseId,
        externalUrl: resources.externalUrl,
      })
      .from(resources),
    db
      .select({
        id: repertoireEntries.id,
        documentId: repertoireEntries.documentId,
        levelId: repertoireEntries.levelId,
        requirementId: repertoireEntries.requirementId,
        entryNumber: repertoireEntries.entryNumber,
        title: repertoireEntries.title,
        rightsStatus: repertoireEntries.rightsStatus,
      })
      .from(repertoireEntries),
    db
      .select({
        id: mockExams.id,
        courseId: mockExams.courseId,
        title: mockExams.title,
        status: mockExams.status,
        isSample: mockExams.isSample,
      })
      .from(mockExams),
  ]);

  return {
    families,
    instruments: instrumentRows,
    levels: levelRows,
    pathways: pathwayRows,
    documents,
    requirements: requirementRows,
    courses: courseRows,
    lessons: lessonRows,
    coverage: coverageRows,
    resources: resourceRows,
    repertoire: repertoireRows,
    mocks: mockRows,
  };
}

export async function listLevelsForFamily(familyId: string) {
  const db = await getDb();
  return db
    .select({ id: levels.id, code: levels.code, name: levels.name, ordinal: levels.ordinal })
    .from(levels)
    .where(eq(levels.familyId, familyId))
    .orderBy(asc(levels.ordinal));
}

export async function getDocumentFamily(documentId: string) {
  const db = await getDb();
  const [row] = await db
    .select({ familyId: syllabusDocuments.familyId, familyName: qualificationFamilies.name })
    .from(syllabusDocuments)
    .innerJoin(qualificationFamilies, eq(qualificationFamilies.id, syllabusDocuments.familyId))
    .where(eq(syllabusDocuments.id, documentId))
    .limit(1);
  return row ?? null;
}

export async function listCatalogueOptions() {
  const db = await getDb();
  const [families, instrumentRows] = await Promise.all([
    db
      .select({ id: qualificationFamilies.id, name: qualificationFamilies.name, code: qualificationFamilies.code })
      .from(qualificationFamilies)
      .orderBy(asc(qualificationFamilies.sortOrder)),
    db
      .select({ id: instruments.id, familyId: instruments.familyId, name: instruments.name })
      .from(instruments)
      .orderBy(asc(instruments.sortOrder)),
  ]);
  return { families, instruments: instrumentRows };
}
