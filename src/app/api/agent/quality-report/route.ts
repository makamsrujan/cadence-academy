import { agentError, authenticateAgent } from "@/server/agent-auth";
import { summariseIssues, validateSyllabusData } from "@/lib/syllabus/validate";
import { getProductionDashboard, getSyllabusSnapshot } from "@/server/syllabus";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * AI Quality Analyst: structural findings and production readiness. Read-only,
 * aggregated, and deliberately free of student, payment or staff data.
 */
export async function GET(request: Request) {
  const auth = await authenticateAgent(request, "quality:read");
  if (!auth.ok) return agentError(auth.status, auth.error);

  const [snapshot, dashboard] = await Promise.all([getSyllabusSnapshot(), getProductionDashboard()]);
  const issues = validateSyllabusData(snapshot);
  const summary = summariseIssues(issues);

  return Response.json({
    agent: auth.agent.agentName,
    totals: dashboard.totals,
    blocking: summary.blocking.map((issue) => ({
      code: issue.code,
      entity: issue.entity,
      entityId: issue.entityId,
      message: issue.message,
    })),
    warnings: issues
      .filter((issue) => issue.severity === "warning")
      .map((issue) => ({ code: issue.code, entity: issue.entity, entityId: issue.entityId, message: issue.message })),
    courses: dashboard.rows.map((row) => ({
      id: row.courseId,
      title: row.title,
      status: row.status,
      requirements: row.requirements,
      covered: row.coveredRequirements,
      missingRequirements: row.missing.map((requirement) => requirement.code),
      lessonsAwaitingContent: row.lessonsAwaitingContent,
      videosAwaitingProduction: row.videosAwaitingProduction,
      requirementsAwaitingReview: row.requirementsAwaitingReview,
      resourcesAwaitingLicence: row.resourcesAwaitingLicence,
      mockPublished: row.mockPublished,
    })),
  });
}
