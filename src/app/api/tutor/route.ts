import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { studentProfiles, tutorMemories, tutorMessages, tutorSessions } from "@/db/schema";
import { askTutor } from "@/lib/ai/tutor";
import { suggestDemo } from "@/lib/demo/piano";
import { rateLimit } from "@/lib/rate-limit";
import { evaluateLessonAccess } from "@/lib/access";
import { getAccessContext } from "@/server/access";
import { getCurrentUser } from "@/server/session";
import { getLessonForTutor } from "@/server/tutor-context";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to use the tutor." }, { status: 401 });

  const limit = rateLimit(`tutor:${user.id}`, { limit: 20, windowSeconds: 60 });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many questions in a short period. Wait a moment and try again." },
      { status: 429, headers: { "retry-after": String(limit.retryAfterSeconds) } },
    );
  }

  let payload: { lessonId?: string; question?: string; sessionId?: string };
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const lessonId = payload.lessonId;
  const question = (payload.question ?? "").toString();
  if (!lessonId || typeof lessonId !== "string") {
    return NextResponse.json({ error: "A lesson is required." }, { status: 400 });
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

  if (context.row.course.status !== "published" || context.row.lesson.status !== "published" ||
      !context.requirements.length || context.requirements.some((requirement) => !requirement.isOfficial || requirement.reviewStatus !== "educator_approved" || requirement.documentVerification !== "verified")) {
    return NextResponse.json({ error: "Tutor access requires published lesson materials and reviewed, verified syllabus references." }, { status: 403 });
  }

  const db = await getDb();
  let sessionId = payload.sessionId;

  if (sessionId) {
    const [owned] = await db
      .select({ id: tutorSessions.id })
      .from(tutorSessions)
      .where(and(eq(tutorSessions.id, sessionId), eq(tutorSessions.userId, user.id), eq(tutorSessions.lessonId, lessonId)))
      .limit(1);
    if (!owned) sessionId = undefined;
  }

  if (!sessionId) {
    const [session] = await db
      .insert(tutorSessions)
      .values({ userId: user.id, lessonId, model: process.env.AI_MODEL ?? null })
      .returning({ id: tutorSessions.id });
    sessionId = session.id;
  }

  const history = await db
    .select({ role: tutorMessages.role, content: tutorMessages.content })
    .from(tutorMessages)
    .where(eq(tutorMessages.sessionId, sessionId))
    .orderBy(desc(tutorMessages.createdAt))
    .limit(12);

  const reply = await askTutor({
    grounding: context.grounding,
    question,
    history: history.reverse()
      .filter((message) => message.role === "user" || message.role === "assistant")
      .map((message) => ({ role: message.role as "user" | "assistant", content: message.content })),
  });

  if (reply.status === "ok" || reply.status === "no_grounding") {
    await db.insert(tutorMessages).values([
      { sessionId, role: "user", content: question.slice(0, 1200), grounded: false },
      {
        sessionId,
        role: "assistant",
        content: reply.message,
        citations: reply.citations,
        grounded: reply.grounded,
      },
    ]);
  }

  const demo = suggestDemo(context.grounding.requirements.map((row) => row.statement).join(" "));

  if (reply.status === "ok") {
    const [profile] = await db
      .select({ consent: studentProfiles.aiTutorConsent })
      .from(studentProfiles)
      .where(eq(studentProfiles.userId, user.id))
      .limit(1);
    if (profile?.consent !== false) {
      await db.insert(tutorMemories).values({
        userId: user.id,
        lessonId,
        kind: "topic",
        label: question.slice(0, 160),
      });
    }
  }

  return NextResponse.json({
    status: reply.status,
    message: reply.message,
    citations: reply.citations,
    grounded: reply.grounded,
    sessionId,
    configured: reply.status !== "unconfigured",
    suggestedDemo: demo?.id ?? null,
  });
}
