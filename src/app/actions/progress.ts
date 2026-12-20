"use server";

import { and, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { auditLogs, lessonNotes, lessonBookmarks, progressRecords, tutorMemories } from "@/db/schema";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/server/session";
import { getLessonContext } from "@/server/catalogue";
import { getAccessContext } from "@/server/access";
import { evaluateLessonAccess } from "@/lib/access";

async function accessibleLesson(user: Awaited<ReturnType<typeof requireUser>>, lessonId: string) {
  const context = await getLessonContext(lessonId);
  if (!context) return null;
  const course = context.course;
  const decision = evaluateLessonAccess(await getAccessContext(user), {
    id: course.id, familyId: course.familyId, instrumentId: course.instrumentId,
    levelId: course.levelId, status: course.status,
  }, context.lesson.status);
  return decision.allowed ? context : null;
}

export async function markLessonAction(formData: FormData) {
  const user = await requireUser();
  const db = await getDb();
  const courseId = String(formData.get("courseId") ?? "");
  const lessonId = String(formData.get("lessonId") ?? "");
  const percent = Math.min(100, Math.max(0, Number(formData.get("percent") ?? 100)));
  if (!courseId || !lessonId || !Number.isFinite(percent)) return;
  const lessonContext = await accessibleLesson(user, lessonId);
  if (!lessonContext || lessonContext.course.id !== courseId) return;

  const state = percent >= 100 ? "completed" : percent > 0 ? "in_progress" : "not_started";

  await db
    .insert(progressRecords)
    .values({ userId: user.id, courseId, lessonId, state, percent })
    .onConflictDoUpdate({
      target: [progressRecords.userId, progressRecords.lessonId],
      set: { state, percent, updatedAt: new Date() },
    });
}

export async function saveNoteAction(formData: FormData) {
  const user = await requireUser();
  const db = await getDb();
  const lessonId = String(formData.get("lessonId") ?? "");
  const body = String(formData.get("body") ?? "").slice(0, 8000);
  if (!lessonId || !(await accessibleLesson(user, lessonId))) return;

  if (body.trim().length === 0) {
    await db.delete(lessonNotes).where(and(eq(lessonNotes.userId, user.id), eq(lessonNotes.lessonId, lessonId)));
    return;
  }

  await db
    .insert(lessonNotes)
    .values({ userId: user.id, lessonId, body })
    .onConflictDoUpdate({
      target: [lessonNotes.userId, lessonNotes.lessonId],
      set: { body, updatedAt: new Date() },
    });
}

export async function toggleBookmarkAction(formData: FormData) {
  const user = await requireUser();
  const db = await getDb();
  const lessonId = String(formData.get("lessonId") ?? "");
  const intent = String(formData.get("intent") ?? "add");
  if (!lessonId || !(await accessibleLesson(user, lessonId))) return;

  if (intent === "remove") {
    await db.delete(lessonBookmarks).where(and(eq(lessonBookmarks.userId, user.id), eq(lessonBookmarks.lessonId, lessonId)));
    return;
  }
  await db
    .insert(lessonBookmarks)
    .values({ userId: user.id, lessonId })
    .onConflictDoNothing();
}

/** Students can erase everything the tutor remembers about their learning. */
export async function clearTutorMemoryAction() {
  const user = await requireUser("/app/settings");
  const db = await getDb();
  await db.delete(tutorMemories).where(eq(tutorMemories.userId, user.id));
  await db.insert(auditLogs).values({
    actorUserId: user.id,
    action: "tutor_memory.cleared",
    targetType: "user",
    targetId: user.id,
  });
  revalidatePath("/app/settings");
  redirect("/app/settings?memory=cleared");
}
