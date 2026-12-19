import { count, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { certificates, courses, lessons, mockAttempts, subscriptions, users } from "@/db/schema";
import { agentError, authenticateAgent } from "@/server/agent-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Aggregated, non-identifying metrics for operations, finance and marketing. */
export async function GET(request: Request) {
  const auth = await authenticateAgent(request, "metrics:read");
  if (!auth.ok) return agentError(auth.status, auth.error);

  const db = await getDb();
  const [accounts] = await db.select({ total: count() }).from(users);
  const [active] = await db
    .select({ total: count() })
    .from(subscriptions)
    .where(eq(subscriptions.status, "active"));
  const [pastDue] = await db
    .select({ total: count() })
    .from(subscriptions)
    .where(eq(subscriptions.status, "past_due"));
  const [publishedCourses] = await db
    .select({ total: count() })
    .from(courses)
    .where(eq(courses.status, "published"));
  const [publishedLessons] = await db
    .select({ total: count() })
    .from(lessons)
    .where(eq(lessons.status, "published"));
  const [pendingCertificates] = await db
    .select({ total: count() })
    .from(certificates)
    .where(eq(certificates.status, "pending_review"));
  const [attempts] = await db.select({ total: count() }).from(mockAttempts);

  return Response.json({
    generatedAt: new Date().toISOString(),
    accounts: Number(accounts?.total ?? 0),
    subscriptions: {
      active: Number(active?.total ?? 0),
      pastDue: Number(pastDue?.total ?? 0),
    },
    content: {
      publishedCourses: Number(publishedCourses?.total ?? 0),
      publishedLessons: Number(publishedLessons?.total ?? 0),
    },
    operations: {
      pendingCertificateReviews: Number(pendingCertificates?.total ?? 0),
      mockAttempts: Number(attempts?.total ?? 0),
    },
    note: "Aggregates only. Revenue figures are not exposed here; use the billing provider's reports.",
  });
}
