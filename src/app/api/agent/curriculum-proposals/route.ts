import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { auditLogs, courses, syllabusRevisions } from "@/db/schema";
import { agentError, authenticateAgent } from "@/server/agent-auth";
import { enqueueAgentEvent } from "@/server/agent-webhooks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Body = {
  courseId?: string;
  summary?: string;
  proposedChanges?: unknown;
  sourceUrl?: string;
};

/**
 * Content production / curriculum manager: submit a proposal. Proposals are
 * always `proposed`; nothing in the published curriculum changes until a human
 * approves, and requirement text is never rewritten by this endpoint.
 */
export async function POST(request: Request) {
  const auth = await authenticateAgent(request, "curriculum:propose");
  if (!auth.ok) return agentError(auth.status, auth.error);

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return agentError(400, "Invalid JSON body.");
  }

  const courseId = String(body.courseId ?? "");
  const summary = String(body.summary ?? "").trim().slice(0, 500);
  if (!courseId || summary.length < 10) {
    return agentError(400, "courseId and a summary of at least ten characters are required.");
  }

  const db = await getDb();
  const [course] = await db
    .select({ id: courses.id, syllabusDocumentId: courses.syllabusDocumentId })
    .from(courses)
    .where(eq(courses.id, courseId))
    .limit(1);

  if (!course) return agentError(404, "Course not found.");
  if (!course.syllabusDocumentId) {
    return agentError(409, "Course has no linked syllabus document; proposals cannot be attached.");
  }

  const [revision] = await db
    .insert(syllabusRevisions)
    .values({
      documentId: course.syllabusDocumentId,
      summary,
      status: "proposed",
      proposedBy: null,
      diff: {
        submittedByAgent: auth.agent.agentName,
        agentKeyId: auth.agent.keyId,
        sourceUrl: body.sourceUrl ?? null,
        proposedChanges: body.proposedChanges ?? null,
      },
    })
    .returning({ id: syllabusRevisions.id });

  await db.insert(auditLogs).values({
    actorAgentKeyId: auth.agent.keyId,
    actorLabel: auth.agent.agentName,
    action: "syllabus.revision.proposed_by_agent",
    targetType: "syllabus_revision",
    targetId: revision.id,
    metadata: { courseId },
  });

  await enqueueAgentEvent("curriculum.proposal.submitted", {
    revisionId: revision.id,
    courseId,
    summary,
    agent: auth.agent.agentName,
  });

  return Response.json({ id: revision.id, status: "proposed" }, { status: 201 });
}
