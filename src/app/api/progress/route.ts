import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { progressRecords } from "@/db/schema";
import { evaluateLessonAccess } from "@/lib/access";
import { rateLimit } from "@/lib/rate-limit";
import { getAccessContext } from "@/server/access";
import { getLessonForTutor } from "@/server/tutor-context";
import { getCurrentUser } from "@/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to save progress." }, { status: 401 });
  const limit = rateLimit(`progress:${user.id}`, { limit: 120, windowSeconds: 60 });
  if (!limit.allowed) {
    return NextResponse.json({ error: "Too many updates." }, { status: 429 });
  }

  const body = (await request.json().catch(() => null)) as
    | { lessonId?: string; positionSeconds?: number }
    | null;
  const lessonId = body?.lessonId;
  const position = Math.max(0, Math.round(Number(body?.positionSeconds ?? 0)));
  if (!lessonId || !Number.isFinite(position)) {
    return NextResponse.json({ error: "Invalid progress payload." }, { status: 400 });
  }

  const context = await getLessonForTutor(lessonId);
  if (!context) return NextResponse.json({ error: "Lesson not found." }, { status: 404 });

  const ctx = await getAccessContext(user);
  const access = evaluateLessonAccess(ctx, {
    id: context.row.course.id,
    familyId: context.row.course.familyId,
    instrumentId: context.row.course.instrumentId,
    levelId: context.row.course.levelId,
    status: context.row.course.status,
  }, context.row.lesson.status);
  if (!access.allowed) {
    return NextResponse.json({ error: "This lesson is not available on your account." }, { status: 403 });
  }

  const duration = context.row.lesson.durationSeconds ?? 0;
  const percent = duration > 0 ? Math.min(99, Math.round((position / duration) * 100)) : 0;
  const db = await getDb();
  await db
    .insert(progressRecords)
    .values({
      userId: user.id,
      courseId: context.row.course.id,
      lessonId,
      state: "in_progress",
      percent,
      lastPositionSeconds: position,
    })
    .onConflictDoUpdate({
      target: [progressRecords.userId, progressRecords.lessonId],
      set: {
        lastPositionSeconds: position,
        percent: sql`greatest(${progressRecords.percent}, ${percent})`,
        state: sql`case when ${progressRecords.state} = 'completed' then ${progressRecords.state} else 'in_progress'::progress_state end`,
        updatedAt: new Date(),
      },
    });

  return NextResponse.json({ ok: true, positionSeconds: position });
}
