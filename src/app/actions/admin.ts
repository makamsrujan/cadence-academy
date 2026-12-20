"use server";

import { and, eq, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import {
  auditLogs,
  courses,
  featureFlags,
  lessonRequirementCoverage,
  lessons,
  modules,
  plans,
  syllabusDocuments,
  syllabusRequirements,
  syllabusRevisions,
} from "@/db/schema";
import { can, type Permission } from "@/lib/auth/rbac";
import { isFounder } from "@/lib/billing/founder";
import { canPublishCourse } from "@/lib/syllabus/coverage";
import { isOfficialTrinitySource } from "@/lib/syllabus/official-source";
import { getCourseCoverage } from "@/server/admin";
import { requireUser } from "@/server/session";

async function requireStaff(permission: Permission, next: string) {
  const user = await requireUser(next);
  if (!can(user.role, permission)) {
    redirect(`/app?error=${encodeURIComponent("Your role does not have access to that area.")}`);
  }
  return user;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 70);
}

export async function verifySyllabusDocumentAction(formData: FormData) {
  const user = await requireStaff("syllabus:approve", "/admin/syllabus");
  const documentId = String(formData.get("documentId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const note = String(formData.get("note") ?? "").slice(0, 1000);

  if (!["verify", "reject", "reset"].includes(decision)) {
    redirect("/admin/syllabus?error=Unknown+verification+decision.");
  }

  const db = await getDb();
  const [document] = await db
    .select({
      id: syllabusDocuments.id,
      title: syllabusDocuments.title,
      sourceUrl: syllabusDocuments.sourceUrl,
      notes: syllabusDocuments.notes,
    })
    .from(syllabusDocuments)
    .where(eq(syllabusDocuments.id, documentId))
    .limit(1);
  if (!document) redirect("/admin/syllabus?error=Syllabus+document+not+found.");

  if (decision === "verify" && !isOfficialTrinitySource(document.sourceUrl)) {
    redirect("/admin/syllabus?error=Verification+requires+an+official+Trinity+HTTPS+source+URL.");
  }
  if (decision !== "verify" && note.trim().length < 10) {
    redirect("/admin/syllabus?error=Record+at+least+ten+characters+explaining+the+decision.");
  }

  const verification = decision === "verify" ? "verified" : decision === "reject" ? "rejected" : "unverified";
  await db
    .update(syllabusDocuments)
    .set({
      verification,
      status: decision === "verify" ? "approved" : decision === "reject" ? "in_review" : "draft",
      verifiedBy: decision === "verify" ? user.id : null,
      verifiedAt: decision === "verify" ? new Date() : null,
      notes: note || document.notes,
    })
    .where(eq(syllabusDocuments.id, documentId));

  await db.insert(auditLogs).values({
    actorUserId: user.id,
    action: `syllabus.document.${verification}`,
    targetType: "syllabus_document",
    targetId: documentId,
    metadata: { note },
  });

  revalidatePath("/admin/syllabus");
  redirect(`/admin/syllabus?updated=${verification}`);
}

export async function publishCourseAction(formData: FormData) {
  const user = await requireStaff("content:publish", "/admin/courses");
  const courseId = String(formData.get("courseId") ?? "");
  const coverage = await getCourseCoverage(courseId);
  if (!coverage) redirect("/admin/courses?error=Course+not+found.");

  const gate = canPublishCourse(coverage.report, {
    status: coverage.course.status as "draft" | "in_review" | "approved" | "published" | "retired",
    syllabusDocumentId: coverage.course.syllabusDocumentId,
    syllabusDocumentVerification:
      (coverage.document?.verification as "unverified" | "in_review" | "verified" | "rejected") ?? null,
  });

  if (!gate.ok) {
    redirect(`/admin/courses/${courseId}?error=${encodeURIComponent(gate.reasons.join(" "))}`);
  }

  const db = await getDb();
  await db
    .update(courses)
    .set({ status: "published", syllabusComplete: true, publishedAt: new Date(), updatedAt: new Date() })
    .where(eq(courses.id, courseId));
  await db.insert(auditLogs).values({
    actorUserId: user.id,
    action: "course.published",
    targetType: "course",
    targetId: courseId,
    metadata: { mandatory: coverage.report.mandatoryCount, satisfied: coverage.report.satisfiedCount },
  });

  revalidatePath("/admin/courses");
  redirect(`/admin/courses/${courseId}?published=1`);
}

export async function unpublishCourseAction(formData: FormData) {
  const user = await requireStaff("content:publish", "/admin/courses");
  const courseId = String(formData.get("courseId") ?? "");
  const reason = String(formData.get("reason") ?? "").slice(0, 500);
  if (reason.trim().length < 10) {
    redirect(`/admin/courses/${courseId}?error=${encodeURIComponent("Record at least ten characters explaining why the course is being unpublished.")}`);
  }

  const db = await getDb();
  await db
    .update(courses)
    .set({ status: "in_review", syllabusComplete: false, updatedAt: new Date() })
    .where(eq(courses.id, courseId));
  await db.insert(auditLogs).values({
    actorUserId: user.id,
    action: "course.unpublished",
    targetType: "course",
    targetId: courseId,
    metadata: { reason },
  });
  redirect(`/admin/courses/${courseId}?unpublished=1`);
}

export async function createCourseShellAction(formData: FormData) {
  const user = await requireStaff("curriculum:write", "/admin/courses");
  const familyId = String(formData.get("familyId") ?? "");
  const instrumentId = String(formData.get("instrumentId") ?? "");
  const levelId = String(formData.get("levelId") ?? "");
  const pathwayId = String(formData.get("pathwayId") ?? "");
  const syllabusDocumentId = String(formData.get("syllabusDocumentId") ?? "");
  const title = String(formData.get("title") ?? "").slice(0, 160).trim();

  if (!familyId || !levelId || !title) {
    redirect("/admin/courses?error=Choose+a+family%2C+level+and+title.");
  }

  const db = await getDb();
  const slug = slugify(`${title}-${Date.now().toString(36)}`);
  const [created] = await db
    .insert(courses)
    .values({
      familyId,
      instrumentId: instrumentId || null,
      levelId,
      pathwayId: pathwayId || null,
      syllabusDocumentId: syllabusDocumentId || null,
      title,
      slug,
      summary: null,
      status: "draft",
      createdBy: user.id,
    })
    .returning({ id: courses.id });

  await db.insert(auditLogs).values({
    actorUserId: user.id,
    action: "course.created",
    targetType: "course",
    targetId: created.id,
    metadata: { title },
  });

  redirect(`/admin/courses/${created.id}`);
}

export async function createRequirementAction(formData: FormData) {
  const user = await requireStaff("syllabus:write", "/admin/courses");
  const courseId = String(formData.get("courseId") ?? "");
  const section = String(formData.get("section") ?? "performance");
  const code = String(formData.get("code") ?? "").slice(0, 40).trim();
  const statement = String(formData.get("statement") ?? "").trim();
  const pageRef = String(formData.get("pageRef") ?? "").slice(0, 40).trim();
  const isMandatory = formData.get("isMandatory") === "on";

  const db = await getDb();
  const [course] = await db
    .select({
      id: courses.id,
      levelId: courses.levelId,
      pathwayId: courses.pathwayId,
      syllabusDocumentId: courses.syllabusDocumentId,
    })
    .from(courses)
    .where(eq(courses.id, courseId))
    .limit(1);

  if (!course) redirect("/admin/courses?error=Course+not+found.");
  if (!course.syllabusDocumentId) {
    redirect(
      `/admin/courses/${courseId}?error=${encodeURIComponent("Link a syllabus document before recording requirements.")}`,
    );
  }
  if (statement.length < 10 || !code) {
    redirect(`/admin/courses/${courseId}?error=${encodeURIComponent("A requirement needs a code and a statement of at least ten characters.")}`);
  }

  await db.insert(syllabusRequirements).values({
    documentId: course.syllabusDocumentId,
    levelId: course.levelId,
    pathwayId: course.pathwayId,
    section: section as never,
    code,
    statement,
    pageRef: pageRef || null,
    isMandatory,
  });

  await db.insert(auditLogs).values({
    actorUserId: user.id,
    action: "syllabus.requirement.created",
    targetType: "course",
    targetId: courseId,
    metadata: { code, section, isMandatory },
  });

  redirect(`/admin/courses/${courseId}?requirement=1`);
}

export async function createLessonAction(formData: FormData) {
  const user = await requireStaff("curriculum:write", "/admin/courses");
  const courseId = String(formData.get("courseId") ?? "");
  const moduleTitle = String(formData.get("moduleTitle") ?? "").slice(0, 160).trim();
  const title = String(formData.get("title") ?? "").slice(0, 160).trim();
  const kind = String(formData.get("kind") ?? "video");

  if (!moduleTitle || !title) {
    redirect(`/admin/courses/${courseId}?error=${encodeURIComponent("A module title and lesson title are required.")}`);
  }

  const db = await getDb();
  const [existingModule] = await db
    .select({ id: modules.id, ordinal: modules.ordinal })
    .from(modules)
    .where(and(eq(modules.courseId, courseId), eq(modules.title, moduleTitle)))
    .limit(1);

  let moduleId = existingModule?.id;
  if (!moduleId) {
    const [{ total }] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(modules)
      .where(eq(modules.courseId, courseId));
    const [created] = await db
      .insert(modules)
      .values({ courseId, title: moduleTitle, ordinal: Number(total) + 1 })
      .returning({ id: modules.id });
    moduleId = created.id;
  }

  const [{ total: lessonTotal }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(lessons)
    .where(eq(lessons.moduleId, moduleId));

  const [lesson] = await db
    .insert(lessons)
    .values({
      moduleId,
      title,
      slug: slugify(title),
      kind: kind as never,
      ordinal: Number(lessonTotal) + 1,
      status: "draft",
      createdBy: user.id,
    })
    .returning({ id: lessons.id });

  await db.insert(auditLogs).values({
    actorUserId: user.id,
    action: "lesson.created",
    targetType: "lesson",
    targetId: lesson.id,
    metadata: { courseId, moduleTitle },
  });

  redirect(`/admin/courses/${courseId}?lesson=1`);
}

export async function mapCoverageAction(formData: FormData) {
  const user = await requireStaff("curriculum:write", "/admin/courses");
  const courseId = String(formData.get("courseId") ?? "");
  const lessonId = String(formData.get("lessonId") ?? "");
  const requirementId = String(formData.get("requirementId") ?? "");
  const coverage = String(formData.get("coverage") ?? "partial");

  if (!lessonId || !requirementId) {
    redirect(`/admin/courses/${courseId}?error=Choose+a+lesson+and+a+requirement.`);
  }

  const db = await getDb();
  await db
    .insert(lessonRequirementCoverage)
    .values({ lessonId, requirementId, coverage: coverage as never })
    .onConflictDoUpdate({
      target: [lessonRequirementCoverage.lessonId, lessonRequirementCoverage.requirementId],
      set: { coverage: coverage as never },
    });

  await db.insert(auditLogs).values({
    actorUserId: user.id,
    action: "curriculum.coverage.mapped",
    targetType: "lesson",
    targetId: lessonId,
    metadata: { requirementId, coverage },
  });

  revalidatePath(`/admin/courses/${courseId}`);
  redirect(`/admin/courses/${courseId}?mapped=1`);
}

export async function setLessonStatusAction(formData: FormData) {
  const user = await requireStaff("content:review", "/admin/courses");
  const courseId = String(formData.get("courseId") ?? "");
  const lessonId = String(formData.get("lessonId") ?? "");
  const status = String(formData.get("status") ?? "");

  if (!["in_review", "approved", "published", "draft"].includes(status)) {
    redirect(`/admin/courses/${courseId}?error=Unknown+lesson+status.`);
  }

  const db = await getDb();
  const [lesson] = await db
    .select({ id: lessons.id, notesMarkdown: lessons.notesMarkdown, objectives: lessons.objectives })
    .from(lessons)
    .where(eq(lessons.id, lessonId))
    .limit(1);
  if (!lesson) redirect(`/admin/courses/${courseId}?error=Lesson+not+found.`);

  if (status === "published" && (!lesson.notesMarkdown || !lesson.objectives?.length)) {
    redirect(
      `/admin/courses/${courseId}?error=${encodeURIComponent("A lesson needs objectives and teaching notes before it can be published.")}`,
    );
  }

  await db
    .update(lessons)
    .set({
      status: status as never,
      reviewedBy: status === "approved" || status === "published" ? user.id : null,
      publishedAt: status === "published" ? new Date() : null,
      updatedAt: new Date(),
    })
    .where(eq(lessons.id, lessonId));

  await db.insert(auditLogs).values({
    actorUserId: user.id,
    action: `lesson.${status}`,
    targetType: "lesson",
    targetId: lessonId,
    metadata: { courseId },
  });

  revalidatePath(`/admin/courses/${courseId}`);
  redirect(`/admin/courses/${courseId}?status=${status}`);
}

export async function savePlanAction(formData: FormData) {
  const user = await requireStaff("billing:manage", "/admin/plans");
  if (!isFounder(user)) redirect("/admin/plans?error=Only+the+configured+founder+can+change+prices.");
  const planId = String(formData.get("planId") ?? "");
  const amount = String(formData.get("amount") ?? "");
  const providerPriceId = String(formData.get("providerPriceId") ?? "").trim();
  const active = formData.get("active") === "on";

  const amountCents = Math.round(Number(amount) * 100);
  if (!Number.isFinite(amountCents) || amountCents < 0 || amountCents > 100_000_00) {
    redirect("/admin/plans?error=Enter+a+price+between+0+and+100000.");
  }

  const db = await getDb();
  const [plan] = await db.select().from(plans).where(eq(plans.id, planId)).limit(1);
  if (!plan) redirect("/admin/plans?error=Plan+not+found.");

  await db
    .update(plans)
    .set({ amountCents, providerPriceId: providerPriceId || null, active })
    .where(eq(plans.id, planId));

  await db.insert(auditLogs).values({
    actorUserId: user.id,
    action: "plan.updated",
    targetType: "plan",
    targetId: planId,
    metadata: { previousAmount: plan.amountCents, amountCents, active, providerPriceId: providerPriceId || null },
  });

  revalidatePath("/admin/plans");
  redirect("/admin/plans?saved=1");
}

export async function toggleFeatureFlagAction(formData: FormData) {
  const user = await requireStaff("billing:manage", "/admin/plans");
  const key = String(formData.get("key") ?? "");
  if (key === "ops_emergency_stop" && !isFounder(user)) redirect("/admin/plans?error=Only+the+founder+can+change+the+emergency+stop.");
  const enabled = formData.get("enabled") === "true";

  const db = await getDb();
  await db
    .update(featureFlags)
    .set({ enabled, updatedAt: new Date() })
    .where(eq(featureFlags.key, key));

  await db.insert(auditLogs).values({
    actorUserId: user.id,
    action: "feature_flag.updated",
    targetType: "feature_flag",
    targetId: key,
    metadata: { enabled },
  });

  revalidatePath("/admin/plans");
  redirect("/admin/plans?flag=1");
}

export async function recordRevisionAction(formData: FormData) {
  const user = await requireStaff("syllabus:write", "/admin/syllabus");
  const documentId = String(formData.get("documentId") ?? "");
  const summary = String(formData.get("summary") ?? "").trim().slice(0, 500);
  if (summary.length < 10) {
    redirect("/admin/syllabus?error=Describe+the+change+in+at+least+ten+characters.");
  }

  const db = await getDb();
  await db.insert(syllabusRevisions).values({
    documentId,
    summary,
    status: "proposed",
    proposedBy: user.id,
    diff: { note: "Revision proposed through the administration UI. Apply changes against the source document, then re-verify." },
  });

  await db.insert(auditLogs).values({
    actorUserId: user.id,
    action: "syllabus.revision.proposed",
    targetType: "syllabus_document",
    targetId: documentId,
    metadata: { summary },
  });

  redirect("/admin/syllabus?revision=proposed");
}

export async function decideRevisionAction(formData: FormData) {
  const user = await requireStaff("syllabus:approve", "/admin/syllabus");
  const revisionId = String(formData.get("revisionId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  if (!["approved", "rejected"].includes(decision)) {
    redirect("/admin/syllabus?error=Unknown+revision+decision.");
  }

  const db = await getDb();
  await db
    .update(syllabusRevisions)
    .set({ status: decision, approvedBy: user.id, approvedAt: new Date() })
    .where(eq(syllabusRevisions.id, revisionId));

  await db.insert(auditLogs).values({
    actorUserId: user.id,
    action: `syllabus.revision.${decision}`,
    targetType: "syllabus_revision",
    targetId: revisionId,
  });

  redirect(`/admin/syllabus?revision=${decision}`);
}

/**
 * Recomputes the cached coverage projection for a course. Kept separate from
 * publishing so an edited curriculum cannot silently keep a stale "complete" flag.
 */
export async function recomputeCoverageAction(formData: FormData) {
  const user = await requireStaff("curriculum:write", "/admin/courses");
  const courseId = String(formData.get("courseId") ?? "");
  const coverage = await getCourseCoverage(courseId);
  if (!coverage) redirect("/admin/courses?error=Course+not+found.");

  const db = await getDb();
  await db
    .update(courses)
    .set({ syllabusComplete: coverage.report.complete, updatedAt: new Date() })
    .where(eq(courses.id, courseId));

  await db.insert(auditLogs).values({
    actorUserId: user.id,
    action: "curriculum.coverage.recomputed",
    targetType: "course",
    targetId: courseId,
    metadata: {
      complete: coverage.report.complete,
      mandatory: coverage.report.mandatoryCount,
      satisfied: coverage.report.satisfiedCount,
    },
  });

  revalidatePath(`/admin/courses/${courseId}`);
  redirect(`/admin/courses/${courseId}?recomputed=1`);
}
