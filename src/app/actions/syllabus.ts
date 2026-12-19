"use server";

import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import {
  auditLogs,
  courses,
  examPathways,
  levels,
  lessonRequirementCoverage,
  lessons,
  modules,
  repertoireEntries,
  syllabusDocuments,
  syllabusRequirements,
  syllabusRevisions,
} from "@/db/schema";
import { can, type Permission } from "@/lib/auth/rbac";
import { requirementSection } from "@/db/schema";
import { buildCourseOutline } from "@/lib/syllabus/generator";
import { requireUser } from "@/server/session";

async function requireStaff(permission: Permission, next: string) {
  const user = await requireUser(next);
  if (!can(user.role, permission)) {
    redirect(`/app?error=${encodeURIComponent("Your role does not have access to that area.")}`);
  }
  return user;
}

const SECTIONS = new Set<string>(requirementSection.enumValues);

export async function createSyllabusDocumentAction(formData: FormData) {
  const user = await requireStaff("syllabus:write", "/admin/syllabus");
  const familyId = String(formData.get("familyId") ?? "");
  const instrumentId = String(formData.get("instrumentId") ?? "");
  const title = String(formData.get("title") ?? "").slice(0, 200).trim();
  const sourceUrl = String(formData.get("sourceUrl") ?? "").trim();
  const documentType = String(formData.get("documentType") ?? "syllabus");
  const edition = String(formData.get("edition") ?? "").slice(0, 40).trim();
  const versionLabel = String(formData.get("versionLabel") ?? "").slice(0, 80).trim();
  const pageCount = Number(formData.get("pageCount") ?? 0);
  const effectiveFrom = String(formData.get("effectiveFrom") ?? "").trim();
  const effectiveUntil = String(formData.get("effectiveUntil") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").slice(0, 1000).trim();

  const back = (message: string) => `/admin/syllabus?error=${encodeURIComponent(message)}`;

  if (!familyId) redirect(back("Choose a qualification family."));
  if (title.length < 6) redirect(back("Give the official document its full title."));
  if (!/^https:\/\/[^\s]+$/i.test(sourceUrl)) {
    redirect(back("Record the official https source URL of the document."));
  }
  if (versionLabel.length < 2) redirect(back("Record the edition or version label."));

  const db = await getDb();
  try {
    const [row] = await db
      .insert(syllabusDocuments)
      .values({
        familyId,
        instrumentId: instrumentId || null,
        title,
        sourceUrl,
        documentType,
        edition: edition || null,
        versionLabel,
        effectiveFrom: effectiveFrom || null,
        effectiveUntil: effectiveUntil || null,
        pageCount: Number.isFinite(pageCount) && pageCount > 0 ? pageCount : null,
        notes: notes || null,
        status: "draft",
        verification: "unverified",
      })
      .returning({ id: syllabusDocuments.id });

    await db.insert(auditLogs).values({
      actorUserId: user.id,
      action: "syllabus.document.created",
      targetType: "syllabus_document",
      targetId: row.id,
      metadata: { title, versionLabel, documentType },
    });

    redirect(`/admin/syllabus/${row.id}?created=1`);
  } catch (error) {
    if (error instanceof Error && error.message.includes("duplicate key")) {
      redirect(back("A document with that title and version already exists for this instrument."));
    }
    throw error;
  }
}

type ImportedRequirement = {
  code: string;
  section: string;
  category: string;
  statement: string;
  pageRef?: string;
  isMandatory?: boolean;
  pathway?: "face_to_face" | "digital_technical_work" | "digital_repertoire_only" | null;
  learningObjectives?: string[];
  teachingNotes?: string;
  demoRequirements?: string[];
  practiceGuidance?: string;
  mockActivity?: string;
};

/**
 * Bulk import is intentionally strict: a document id, a level id and an explicit
 * JSON array. Rows land as unreviewed teaching requirements; nothing here can
 * mark a requirement as educator-approved.
 */
export async function importRequirementsAction(formData: FormData) {
  const user = await requireStaff("syllabus:write", "/admin/syllabus");
  const documentId = String(formData.get("documentId") ?? "");
  const levelId = String(formData.get("levelId") ?? "");
  const payload = String(formData.get("payload") ?? "");
  const back = (message: string) =>
    `/admin/syllabus/${documentId}?error=${encodeURIComponent(message)}`;

  if (!documentId || !levelId) redirect(back("Choose a grade and a document before importing."));

  let parsed: unknown;
  try {
    parsed = JSON.parse(payload);
  } catch {
    redirect(back("The import payload is not valid JSON."));
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    redirect(back("The import payload must be a non-empty array of requirements."));
  }
  if (parsed.length > 200) redirect(back("Import at most 200 requirements per batch."));

  const db = await getDb();
  const [document] = await db
    .select({ id: syllabusDocuments.id, familyId: syllabusDocuments.familyId, verification: syllabusDocuments.verification })
    .from(syllabusDocuments)
    .where(eq(syllabusDocuments.id, documentId))
    .limit(1);
  if (!document) redirect("/admin/syllabus?error=Document+not+found.");

  const [level] = await db
    .select({ id: levels.id, familyId: levels.familyId })
    .from(levels)
    .where(eq(levels.id, levelId))
    .limit(1);
  if (!level) redirect(back("Grade not found."));
  if (level.familyId !== document.familyId) {
    redirect(back("That grade belongs to a different qualification family."));
  }

  const pathways = await db
    .select({ id: examPathways.id, code: examPathways.code })
    .from(examPathways)
    .where(eq(examPathways.familyId, document.familyId));
  const pathwayIdBySeedCode: Record<string, string> = {};
  for (const pathway of pathways) {
    if (pathway.code === "face_to_face") pathwayIdBySeedCode.face_to_face = pathway.id;
    if (pathway.code === "digital_technical_work") pathwayIdBySeedCode.digital_technical_work = pathway.id;
    if (pathway.code === "digital_repertoire_only") pathwayIdBySeedCode.digital_repertoire_only = pathway.id;
  }

  const rows: Array<typeof syllabusRequirements.$inferInsert> = [];
  for (const [index, raw] of parsed.entries()) {
    const row = raw as ImportedRequirement;
    const code = String(row.code ?? "").slice(0, 40).trim();
    const statement = String(row.statement ?? "").trim();
    const section = String(row.section ?? "").trim();
    if (!code || statement.length < 10) {
      redirect(back(`Row ${index + 1} needs a code and a statement of at least ten characters.`));
    }
    if (!SECTIONS.has(section)) {
      redirect(back(`Row ${index + 1} has an unknown section "${section}".`));
    }
    rows.push({
      documentId,
      levelId,
      pathwayId: row.pathway ? (pathwayIdBySeedCode[row.pathway] ?? null) : null,
      section: section as never,
      category: String(row.category ?? "other").slice(0, 40),
      code,
      statement,
      pageRef: row.pageRef ? String(row.pageRef).slice(0, 40) : null,
      isMandatory: row.isMandatory ?? true,
      isOfficial: true,
      learningObjectives: Array.isArray(row.learningObjectives) ? row.learningObjectives.slice(0, 20) : null,
      teachingNotes: row.teachingNotes ? String(row.teachingNotes).slice(0, 4000) : null,
      demoRequirements: Array.isArray(row.demoRequirements) ? row.demoRequirements.slice(0, 20) : null,
      practiceGuidance: row.practiceGuidance ? String(row.practiceGuidance).slice(0, 2000) : null,
      mockActivity: row.mockActivity ? String(row.mockActivity).slice(0, 600) : null,
      reviewStatus: "unreviewed",
    });
  }

  for (const row of rows) {
    await db
      .insert(syllabusRequirements)
      .values(row)
      .onConflictDoUpdate({
        target: [syllabusRequirements.documentId, syllabusRequirements.levelId, syllabusRequirements.code],
        set: {
          pathwayId: row.pathwayId,
          section: row.section,
          category: row.category,
          statement: row.statement,
          pageRef: row.pageRef,
          isMandatory: row.isMandatory,
          learningObjectives: row.learningObjectives,
          teachingNotes: row.teachingNotes,
          demoRequirements: row.demoRequirements,
          practiceGuidance: row.practiceGuidance,
          mockActivity: row.mockActivity,
        },
      });
  }

  await db.insert(auditLogs).values({
    actorUserId: user.id,
    action: "syllabus.requirements.imported",
    targetType: "syllabus_document",
    targetId: documentId,
    metadata: { count: rows.length, levelId },
  });

  revalidatePath(`/admin/syllabus/${documentId}`);
  redirect(`/admin/syllabus/${documentId}?imported=${rows.length}`);
}

export async function reviewRequirementAction(formData: FormData) {
  const user = await requireStaff("syllabus:review", "/admin/syllabus");
  const requirementId = String(formData.get("requirementId") ?? "");
  const documentId = String(formData.get("documentId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const reason = String(formData.get("reason") ?? "").slice(0, 500).trim();

  if (!["educator_approved", "flagged"].includes(decision)) {
    redirect(`/admin/syllabus/${documentId}?error=${encodeURIComponent("Unknown review decision.")}`);
  }
  if (decision === "flagged" && reason.length < 10) {
    redirect(
      `/admin/syllabus/${documentId}?error=${encodeURIComponent("A flag needs a reason of at least ten characters.")}`,
    );
  }

  const db = await getDb();
  await db
    .update(syllabusRequirements)
    .set({
      reviewStatus: decision as "educator_approved" | "flagged",
      reviewedBy: user.id,
      reviewedAt: new Date(),
      ...(decision === "flagged" ? { teachingNotes: reason } : {}),
    })
    .where(eq(syllabusRequirements.id, requirementId));

  await db.insert(auditLogs).values({
    actorUserId: user.id,
    action: `syllabus.requirement.${decision}`,
    targetType: "syllabus_requirement",
    targetId: requirementId,
    metadata: { reason },
  });

  revalidatePath(`/admin/syllabus/${documentId}`);
  redirect(`/admin/syllabus/${documentId}?reviewed=1`);
}

export async function createRepertoireEntryAction(formData: FormData) {
  const user = await requireStaff("syllabus:write", "/admin/syllabus");
  const documentId = String(formData.get("documentId") ?? "");
  const levelId = String(formData.get("levelId") ?? "");
  const entryNumber = Number(formData.get("entryNumber") ?? 0);
  const title = String(formData.get("title") ?? "").slice(0, 200).trim();
  const composer = String(formData.get("composer") ?? "").slice(0, 160).trim();
  const arranger = String(formData.get("arranger") ?? "").slice(0, 160).trim();
  const sourceBook = String(formData.get("sourceBook") ?? "").slice(0, 240).trim();
  const publisherCode = String(formData.get("publisherCode") ?? "").slice(0, 80).trim();
  const pageRef = String(formData.get("pageRef") ?? "").slice(0, 40).trim();
  const isDuet = formData.get("isDuet") === "on";

  const back = (message: string) => `/admin/syllabus/${documentId}?error=${encodeURIComponent(message)}`;
  if (!Number.isInteger(entryNumber) || entryNumber < 1) redirect(back("Entry number must be a positive integer."));
  if (title.length < 1 || composer.length < 2) redirect(back("A repertoire entry needs a title and a composer."));

  const db = await getDb();
  const [document] = await db
    .select({ familyId: syllabusDocuments.familyId, instrumentId: syllabusDocuments.instrumentId })
    .from(syllabusDocuments)
    .where(eq(syllabusDocuments.id, documentId))
    .limit(1);
  if (!document) redirect("/admin/syllabus?error=Document+not+found.");

  await db
    .insert(repertoireEntries)
    .values({
      documentId,
      familyId: document.familyId,
      instrumentId: document.instrumentId,
      levelId,
      entryNumber,
      title,
      composer,
      arranger: arranger || null,
      sourceBook: sourceBook || null,
      publisherCode: publisherCode || null,
      pageRef: pageRef || null,
      isDuet,
      rightsStatus: "external_purchase",
    })
    .onConflictDoUpdate({
      target: [repertoireEntries.documentId, repertoireEntries.levelId, repertoireEntries.entryNumber],
      set: { title, composer, arranger: arranger || null, sourceBook: sourceBook || null, publisherCode: publisherCode || null, pageRef: pageRef || null, isDuet },
    });

  await db.insert(auditLogs).values({
    actorUserId: user.id,
    action: "syllabus.repertoire.upserted",
    targetType: "syllabus_document",
    targetId: documentId,
    metadata: { entryNumber, title, composer },
  });

  revalidatePath(`/admin/syllabus/${documentId}`);
  redirect(`/admin/syllabus/${documentId}?repertoire=1`);
}

/**
 * An approved revision opens a successor document instead of mutating the
 * current one: the old edition stays intact for history, the new one starts
 * unverified, and requirements must be imported and reviewed again.
 */
export async function openRevisionDocumentAction(formData: FormData) {
  const user = await requireStaff("syllabus:approve", "/admin/syllabus");
  const revisionId = String(formData.get("revisionId") ?? "");

  const db = await getDb();
  const [revision] = await db
    .select({
      id: syllabusRevisions.id,
      documentId: syllabusRevisions.documentId,
      summary: syllabusRevisions.summary,
      status: syllabusRevisions.status,
    })
    .from(syllabusRevisions)
    .where(eq(syllabusRevisions.id, revisionId))
    .limit(1);

  if (!revision) redirect("/admin/syllabus?error=Revision+not+found.");
  if (revision.status !== "approved") {
    redirect("/admin/syllabus?error=Approve+the+revision+before+opening+a+new+edition.");
  }

  const [document] = await db
    .select()
    .from(syllabusDocuments)
    .where(eq(syllabusDocuments.id, revision.documentId))
    .limit(1);
  if (!document) redirect("/admin/syllabus?error=Document+not+found.");

  const versionLabel = `${document.versionLabel} + revision ${new Date().toISOString().slice(0, 10)}`;
  const [successor] = await db
    .insert(syllabusDocuments)
    .values({
      familyId: document.familyId,
      instrumentId: document.instrumentId,
      title: document.title,
      sourceUrl: document.sourceUrl,
      documentType: document.documentType,
      edition: document.edition,
      versionLabel,
      effectiveFrom: null,
      effectiveUntil: null,
      pageCount: document.pageCount,
      supersedesDocumentId: document.id,
      notes: `New edition opened from revision: ${revision.summary}`,
      status: "draft",
      verification: "unverified",
    })
    .returning({ id: syllabusDocuments.id });

  await db.insert(auditLogs).values({
    actorUserId: user.id,
    action: "syllabus.document.successor_opened",
    targetType: "syllabus_document",
    targetId: successor.id,
    metadata: { supersedes: document.id, revisionId },
  });

  redirect(`/admin/syllabus/${successor.id}?successor=1`);
}

/** Courses that would use a document, used to explain revision impact. */
export async function listCoursesUsingDocument(documentId: string) {
  const db = await getDb();
  return db
    .select({ id: courses.id, title: courses.title })
    .from(courses)
    .where(and(eq(courses.syllabusDocumentId, documentId)));
}

/**
 * Builds a course outline from verified requirements. This is the only automated
 * writer of modules and lessons: it creates drafts, maps each lesson to exactly
 * the requirement it came from, and refuses to run on an unverified document or
 * a course that already has a structure.
 */
export async function generateCourseOutlineAction(formData: FormData) {
  const user = await requireStaff("curriculum:write", "/admin/courses");
  const courseId = String(formData.get("courseId") ?? "");
  const back = (message: string) => `/admin/courses/${courseId}?error=${encodeURIComponent(message)}`;

  const db = await getDb();
  const [course] = await db
    .select({
      id: courses.id,
      pathwayId: courses.pathwayId,
      levelId: courses.levelId,
      documentId: courses.syllabusDocumentId,
      verification: syllabusDocuments.verification,
    })
    .from(courses)
    .leftJoin(syllabusDocuments, eq(syllabusDocuments.id, courses.syllabusDocumentId))
    .where(eq(courses.id, courseId))
    .limit(1);

  if (!course) redirect("/admin/courses?error=Course+not+found.");
  if (!course.documentId) redirect(back("Link a syllabus document before generating a course."));

  const existingModules = await db
    .select({ id: modules.id })
    .from(modules)
    .where(eq(modules.courseId, courseId))
    .limit(1);
  if (existingModules.length > 0) {
    redirect(back("This course already has modules. Edit the existing structure instead."));
  }

  const rows = await db
    .select({
      id: syllabusRequirements.id,
      code: syllabusRequirements.code,
      section: syllabusRequirements.section,
      category: syllabusRequirements.category,
      statement: syllabusRequirements.statement,
      isOfficial: syllabusRequirements.isOfficial,
      isMandatory: syllabusRequirements.isMandatory,
      pathwayId: syllabusRequirements.pathwayId,
      reviewStatus: syllabusRequirements.reviewStatus,
    })
    .from(syllabusRequirements)
    .where(
      and(
        eq(syllabusRequirements.documentId, course.documentId),
        eq(syllabusRequirements.levelId, course.levelId),
      ),
    );

  const plan = buildCourseOutline({
    documentVerification: (course.verification ?? "unverified") as
      | "unverified"
      | "in_review"
      | "verified"
      | "rejected",
    pathwayId: course.pathwayId,
    requirements: rows,
  });

  if (!plan.ok) redirect(back(plan.blockers.join(" ")));

  const slugBase = courseId.slice(0, 8);
  for (const module of plan.modules) {
    const [moduleRow] = await db
      .insert(modules)
      .values({ courseId, title: module.title, ordinal: module.ordinal })
      .returning({ id: modules.id });

    let ordinal = 1;
    for (const lesson of module.lessons) {
      const [lessonRow] = await db
        .insert(lessons)
        .values({
          moduleId: moduleRow.id,
          title: lesson.title,
          slug: `${slugBase}-${lesson.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${ordinal}`,
          kind: lesson.kind,
          ordinal,
          objectives: lesson.objectives,
          tutorBrief: `Answer only from syllabus requirement ${lesson.requirementId}.`,
          status: "draft",
        })
        .returning({ id: lessons.id });

      await db.insert(lessonRequirementCoverage).values({
        lessonId: lessonRow.id,
        requirementId: lesson.requirementId,
        coverage: "full",
        note: "Generated from verified requirement; content not produced yet.",
      });
      ordinal += 1;
    }
  }

  await db.insert(auditLogs).values({
    actorUserId: user.id,
    action: "curriculum.outline.generated",
    targetType: "course",
    targetId: courseId,
    metadata: { modules: plan.modules.length, lessons: plan.lessonCount, excluded: plan.excludedCount },
  });

  revalidatePath(`/admin/courses/${courseId}`);
  redirect(`/admin/courses/${courseId}?outline=${plan.lessonCount}`);
}
