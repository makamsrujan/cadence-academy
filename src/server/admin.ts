import "server-only";
import { and, count, desc, eq, isNull, or, sql } from "drizzle-orm";
import { getDb, getDbDriver } from "@/db/client";
import {
  agentApiKeys,
  certificateReviews,
  certificates,
  contentLicenses,
  courses,
  featureFlags,
  gradeEntitlements,
  instruments,
  lessonRequirementCoverage,
  lessons,
  levels,
  modules,
  plans,
  practiceExercises,
  qualificationFamilies,
  resources,
  subscriptions,
  syllabusDocuments,
  syllabusRequirements,
  syllabusRevisions,
  users,
} from "@/db/schema";
import { computeCoverage, type CoverageRow, type CoverageReport, type RequirementRow } from "@/lib/syllabus/coverage";
import { isBillingConfigured } from "@/lib/billing/stripe";
import { isAiConfigured } from "@/lib/ai/provider";

export type AdminCourseRow = {
  id: string;
  title: string;
  slug: string;
  status: string;
  syllabusComplete: boolean;
  familyName: string;
  /** null for subject-based qualifications */
  instrumentName: string | null;
  levelName: string;
  pathwayId: string | null;
  syllabusDocumentId: string | null;
  documentLabel: string | null;
  publishedAt: Date | null;
};

export async function listCoursesForAdmin(): Promise<AdminCourseRow[]> {
  const db = await getDb();
  return db
    .select({
      id: courses.id,
      title: courses.title,
      slug: courses.slug,
      status: courses.status,
      syllabusComplete: courses.syllabusComplete,
      familyName: qualificationFamilies.name,
      instrumentName: instruments.name,
      levelName: levels.name,
      pathwayId: courses.pathwayId,
      syllabusDocumentId: courses.syllabusDocumentId,
      documentLabel: syllabusDocuments.versionLabel,
      publishedAt: courses.publishedAt,
    })
    .from(courses)
    .innerJoin(qualificationFamilies, eq(qualificationFamilies.id, courses.familyId))
    .leftJoin(instruments, eq(instruments.id, courses.instrumentId))
    .innerJoin(levels, eq(levels.id, courses.levelId))
    .leftJoin(syllabusDocuments, eq(syllabusDocuments.id, courses.syllabusDocumentId))
    .orderBy(desc(courses.updatedAt));
}

export type CourseCoverage = {
  course: AdminCourseRow & { familyId: string; instrumentId: string | null; levelId: string };
  requirements: RequirementRow[];
  report: CoverageReport;
  lessons: Array<{ id: string; title: string; status: string; ordinal: number; moduleTitle: string }>;
  mapping: Array<{ lessonId: string; requirementId: string; coverage: string }>;
  document: {
    id: string;
    title: string;
    versionLabel: string;
    status: string;
    verification: string;
    sourceUrl: string;
  } | null;
};

export async function getCourseCoverage(courseId: string): Promise<CourseCoverage | null> {
  const db = await getDb();
  const [course] = await db
    .select({
      id: courses.id,
      title: courses.title,
      slug: courses.slug,
      status: courses.status,
      syllabusComplete: courses.syllabusComplete,
      familyName: qualificationFamilies.name,
      instrumentName: instruments.name,
      levelName: levels.name,
      pathwayId: courses.pathwayId,
      syllabusDocumentId: courses.syllabusDocumentId,
      documentLabel: syllabusDocuments.versionLabel,
      documentVerification: syllabusDocuments.verification,
      publishedAt: courses.publishedAt,
      familyId: courses.familyId,
      instrumentId: courses.instrumentId,
      levelId: courses.levelId,
    })
    .from(courses)
    .innerJoin(qualificationFamilies, eq(qualificationFamilies.id, courses.familyId))
    .leftJoin(instruments, eq(instruments.id, courses.instrumentId))
    .innerJoin(levels, eq(levels.id, courses.levelId))
    .leftJoin(syllabusDocuments, eq(syllabusDocuments.id, courses.syllabusDocumentId))
    .where(eq(courses.id, courseId))
    .limit(1);

  if (!course) return null;

  const document = course.syllabusDocumentId
    ? (
        await db
          .select({
            id: syllabusDocuments.id,
            title: syllabusDocuments.title,
            versionLabel: syllabusDocuments.versionLabel,
            status: syllabusDocuments.status,
            verification: syllabusDocuments.verification,
            sourceUrl: syllabusDocuments.sourceUrl,
          })
          .from(syllabusDocuments)
          .where(eq(syllabusDocuments.id, course.syllabusDocumentId))
          .limit(1)
      )[0] ?? null
    : null;

  const requirementRows = course.syllabusDocumentId
    ? await db
        .select({
          id: syllabusRequirements.id,
          code: syllabusRequirements.code,
          section: syllabusRequirements.section,
          statement: syllabusRequirements.statement,
          isMandatory: syllabusRequirements.isMandatory,
          pathwayId: syllabusRequirements.pathwayId,
          reviewStatus: syllabusRequirements.reviewStatus,
        })
        .from(syllabusRequirements)
        .where(
          and(
            eq(syllabusRequirements.documentId, course.syllabusDocumentId),
            eq(syllabusRequirements.levelId, course.levelId),
            course.pathwayId
              ? or(
                  isNull(syllabusRequirements.pathwayId),
                  eq(syllabusRequirements.pathwayId, course.pathwayId),
                )
              : isNull(syllabusRequirements.pathwayId),
          ),
        )
        .orderBy(syllabusRequirements.section, syllabusRequirements.code)
    : [];

  const courseLessons = await db
    .select({
      id: lessons.id,
      title: lessons.title,
      status: lessons.status,
      ordinal: lessons.ordinal,
      moduleTitle: modules.title,
      moduleOrdinal: modules.ordinal,
    })
    .from(lessons)
    .innerJoin(modules, eq(modules.id, lessons.moduleId))
    .where(eq(modules.courseId, courseId))
    .orderBy(modules.ordinal, lessons.ordinal);

  const lessonIds = courseLessons.map((lesson) => lesson.id);
  const mappingRows = lessonIds.length
    ? await db
        .select({
          lessonId: lessonRequirementCoverage.lessonId,
          requirementId: lessonRequirementCoverage.requirementId,
          coverage: lessonRequirementCoverage.coverage,
        })
        .from(lessonRequirementCoverage)
        .where(or(...lessonIds.map((id) => eq(lessonRequirementCoverage.lessonId, id))))
    : [];

  const statusById = new Map(courseLessons.map((lesson) => [lesson.id, lesson.status]));
  const coverageRows: CoverageRow[] = mappingRows.map((row) => ({
    requirementId: row.requirementId,
    lessonId: row.lessonId,
    coverage: row.coverage as "partial" | "full",
    lessonStatus: (statusById.get(row.lessonId) ?? "draft") as CoverageRow["lessonStatus"],
  }));

  const report = computeCoverage(requirementRows, coverageRows);

  return {
    course,
    requirements: requirementRows,
    report,
    lessons: courseLessons.map((lesson) => ({
      id: lesson.id,
      title: lesson.title,
      status: lesson.status,
      ordinal: lesson.ordinal,
      moduleTitle: `${lesson.moduleOrdinal}. ${lesson.moduleTitle}`,
    })),
    mapping: mappingRows,
    document,
  };
}

export async function listSyllabusDocuments() {
  const db = await getDb();
  const docs = await db
    .select({
      id: syllabusDocuments.id,
      title: syllabusDocuments.title,
      versionLabel: syllabusDocuments.versionLabel,
      edition: syllabusDocuments.edition,
      effectiveFrom: syllabusDocuments.effectiveFrom,
      effectiveUntil: syllabusDocuments.effectiveUntil,
      status: syllabusDocuments.status,
      verification: syllabusDocuments.verification,
      sourceUrl: syllabusDocuments.sourceUrl,
      notes: syllabusDocuments.notes,
      verifiedAt: syllabusDocuments.verifiedAt,
      familyName: qualificationFamilies.name,
      instrumentName: instruments.name,
    })
    .from(syllabusDocuments)
    .innerJoin(qualificationFamilies, eq(qualificationFamilies.id, syllabusDocuments.familyId))
    .leftJoin(instruments, eq(instruments.id, syllabusDocuments.instrumentId))
    .orderBy(qualificationFamilies.sortOrder, syllabusDocuments.title);

  const requirementCounts = await db
    .select({ documentId: syllabusRequirements.documentId, total: count() })
    .from(syllabusRequirements)
    .groupBy(syllabusRequirements.documentId);
  const countByDoc = new Map(requirementCounts.map((row) => [row.documentId, Number(row.total)]));

  const revisions = await db
    .select({
      id: syllabusRevisions.id,
      documentId: syllabusRevisions.documentId,
      summary: syllabusRevisions.summary,
      status: syllabusRevisions.status,
      createdAt: syllabusRevisions.createdAt,
    })
    .from(syllabusRevisions)
    .orderBy(desc(syllabusRevisions.createdAt))
    .limit(40);

  return docs.map((doc) => ({
    ...doc,
    requirementCount: countByDoc.get(doc.id) ?? 0,
    revisions: revisions.filter((revision) => revision.documentId === doc.id),
  }));
}

export async function listPendingCertificates() {
  const db = await getDb();
  return db
    .select({
      id: certificates.id,
      status: certificates.status,
      uploadedAt: certificates.uploadedAt,
      examSessionDate: certificates.examSessionDate,
      result: certificates.result,
      mimeType: certificates.mimeType,
      checksum: certificates.checksum,
      aiSuggestion: certificates.aiSuggestion,
      studentName: users.fullName,
      studentEmail: users.email,
      familyName: qualificationFamilies.name,
      instrumentName: instruments.name,
      levelName: levels.name,
      familyId: certificates.familyId,
      instrumentId: certificates.instrumentId,
      levelId: certificates.levelId,
      lastDecision: certificateReviews.decision,
      lastReason: certificateReviews.reason,
      reviewedAt: certificateReviews.createdAt,
    })
    .from(certificates)
    .innerJoin(users, eq(users.id, certificates.userId))
    .innerJoin(qualificationFamilies, eq(qualificationFamilies.id, certificates.familyId))
    .innerJoin(levels, eq(levels.id, certificates.levelId))
    .leftJoin(instruments, eq(instruments.id, certificates.instrumentId))
    .leftJoin(certificateReviews, eq(certificateReviews.certificateId, certificates.id))
    .where(isNull(certificates.deletedAt))
    .orderBy(desc(certificates.uploadedAt))
    .limit(100);
}

export async function listSubscribers() {
  const db = await getDb();
  return db
    .select({
      userId: users.id,
      email: users.email,
      fullName: users.fullName,
      role: users.role,
      createdAt: users.createdAt,
      subscriptionStatus: subscriptions.status,
      currentPeriodEnd: subscriptions.currentPeriodEnd,
      cancelAtPeriodEnd: subscriptions.cancelAtPeriodEnd,
      planName: plans.name,
      planAmount: plans.amountCents,
      planCurrency: plans.currency,
      planInterval: plans.interval,
    })
    .from(users)
    .leftJoin(subscriptions, eq(subscriptions.userId, users.id))
    .leftJoin(plans, eq(plans.id, subscriptions.planId))
    .orderBy(desc(users.createdAt))
    .limit(200);
}

export async function listPlans() {
  const db = await getDb();
  return db.select().from(plans).orderBy(plans.sortOrder);
}

export async function listFlags() {
  const db = await getDb();
  return db.select().from(featureFlags).orderBy(featureFlags.key);
}

export async function listLicencesWithResources() {
  const db = await getDb();
  const [licenceRows, resourceRows] = await Promise.all([
    db.select().from(contentLicenses).orderBy(contentLicenses.rightsHolder),
    db
      .select({
        id: resources.id,
        title: resources.title,
        kind: resources.kind,
        status: resources.status,
        licenseId: resources.licenseId,
        externalUrl: resources.externalUrl,
        storagePath: resources.storagePath,
      })
      .from(resources)
      .orderBy(resources.title),
  ]);
  return { licences: licenceRows, resources: resourceRows };
}

export async function getPlatformHealth() {
  const db = await getDb();
  const [userCount] = await db.select({ total: count() }).from(users);
  const [activeSubs] = await db
    .select({ total: count() })
    .from(subscriptions)
    .where(eq(subscriptions.status, "active"));
  const [pending] = await db
    .select({ total: count() })
    .from(certificates)
    .where(eq(certificates.status, "pending_review"));
  const [publishedCourses] = await db
    .select({ total: count() })
    .from(courses)
    .where(eq(courses.status, "published"));
  const [verifiedDocs] = await db
    .select({ total: count() })
    .from(syllabusDocuments)
    .where(eq(syllabusDocuments.verification, "verified"));
  const [requirementCount] = await db.select({ total: count() }).from(syllabusRequirements);
  const [lessonCount] = await db.select({ total: count() }).from(lessons);
  const [exerciseCount] = await db.select({ total: count() }).from(practiceExercises);
  const [grantCount] = await db.select({ total: count() }).from(gradeEntitlements);
  const [agentKeyCount] = await db.select({ total: count() }).from(agentApiKeys);

  let dbReachable = true;
  try {
    await db.execute(sql`select 1`);
  } catch {
    dbReachable = false;
  }

  return {
    dbDriver: await getDbDriver(),
    dbReachable,
    counts: {
      users: Number(userCount?.total ?? 0),
      activeSubscriptions: Number(activeSubs?.total ?? 0),
      pendingCertificates: Number(pending?.total ?? 0),
      publishedCourses: Number(publishedCourses?.total ?? 0),
      verifiedSyllabusDocuments: Number(verifiedDocs?.total ?? 0),
      syllabusRequirements: Number(requirementCount?.total ?? 0),
      lessons: Number(lessonCount?.total ?? 0),
      practiceExercises: Number(exerciseCount?.total ?? 0),
      gradeEntitlements: Number(grantCount?.total ?? 0),
      agentApiKeys: Number(agentKeyCount?.total ?? 0),
    },
    integrations: {
      billing: isBillingConfigured(),
      aiTutor: isAiConfigured(),
      video: Boolean(process.env.VIDEO_PROVIDER),
      storage: process.env.UPLOAD_DIR ? "configured directory" : "local .data/uploads",
    },
  };
}
