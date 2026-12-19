import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { auditLogs, courses, lessons, modules } from "@/db/schema";
import { agentError, authenticateAgent } from "@/server/agent-auth";
import { enqueueAgentEvent } from "@/server/agent-webhooks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Body = {
  courseId?: string;
  moduleTitle?: string;
  title?: string;
  kind?: string;
  objectives?: string[];
  notesMarkdown?: string;
  transcript?: string;
  tutorBrief?: string;
  durationSeconds?: number;
};

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 70);
}

/**
 * Content production team: submit a draft lesson. Always created as `draft` and
 * never published by this endpoint - a human reviewer must approve and publish.
 */
export async function POST(request: Request) {
  const auth = await authenticateAgent(request, "content:submit");
  if (!auth.ok) return agentError(auth.status, auth.error);

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return agentError(400, "Invalid JSON body.");
  }

  const courseId = String(body.courseId ?? "");
  const moduleTitle = String(body.moduleTitle ?? "").slice(0, 160).trim();
  const title = String(body.title ?? "").slice(0, 160).trim();
  if (!courseId || !moduleTitle || !title) {
    return agentError(400, "courseId, moduleTitle and title are required.");
  }

  const db = await getDb();
  const [course] = await db.select({ id: courses.id }).from(courses).where(eq(courses.id, courseId)).limit(1);
  if (!course) return agentError(404, "Course not found.");

  const [existingModule] = await db
    .select({ id: modules.id })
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
      kind: (body.kind as never) ?? "video",
      ordinal: Number(lessonTotal) + 1,
      objectives: Array.isArray(body.objectives) ? body.objectives.slice(0, 20) : null,
      notesMarkdown: body.notesMarkdown?.slice(0, 20000) ?? null,
      transcript: body.transcript?.slice(0, 40000) ?? null,
      tutorBrief: body.tutorBrief?.slice(0, 4000) ?? null,
      durationSeconds: Number.isFinite(body.durationSeconds) ? Number(body.durationSeconds) : null,
      status: "draft",
    })
    .returning({ id: lessons.id });

  await db.insert(auditLogs).values({
    actorAgentKeyId: auth.agent.keyId,
    actorLabel: auth.agent.agentName,
    action: "lesson.submitted_by_agent",
    targetType: "lesson",
    targetId: lesson.id,
    metadata: { courseId, moduleTitle },
  });

  await enqueueAgentEvent("content.submission.received", {
    lessonId: lesson.id,
    courseId,
    title,
    agent: auth.agent.agentName,
  });

  return Response.json({ id: lesson.id, status: "draft" }, { status: 201 });
}
