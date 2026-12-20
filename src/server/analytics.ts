import "server-only";
import { and, count, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  agentEvents,
  certificates,
  courses,
  gradeEntitlements,
  lessons,
  mockAttempts,
  plans,
  practiceSessions,
  progressRecords,
  resources,
  subscriptionEvents,
  subscriptions,
  syllabusDocuments,
  syllabusRequirements,
  users,
  videoAssets,
} from "@/db/schema";
import { computeRevenue, countSince, type MetricSubscription } from "@/lib/billing/metrics";

export type BusinessMetrics = Awaited<ReturnType<typeof getBusinessMetrics>>;

export async function getBusinessMetrics() {
  const db = await getDb();
  const now = new Date();
  const since30 = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const since24 = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const [
    planRows,
    subscriptionRows,
    userRows,
    entitlementRows,
    completedLessons,
    practiceRows,
    mockRows,
    certRows,
    courseRows,
    lessonRows,
    videoRows,
    resourceRows,
    documentRows,
    webhookFailures,
    eventRows,
  ] = await Promise.all([
    db.select().from(plans),
    db.select({
      planId: subscriptions.planId,
      status: subscriptions.status,
      createdAt: subscriptions.createdAt,
      currentPeriodEnd: subscriptions.currentPeriodEnd,
      cancelAtPeriodEnd: subscriptions.cancelAtPeriodEnd,
    }).from(subscriptions),
    db.select({ role: users.role }).from(users).where(isNull(users.deletedAt)),
    db.select({ n: count() }).from(gradeEntitlements).where(eq(gradeEntitlements.status, "active")),
    db.select({ n: count() }).from(progressRecords).where(eq(progressRecords.state, "completed")),
    db.select({ n: count(), recent: count(sql`case when ${practiceSessions.startedAt} >= ${since30.toISOString()} then 1 end`) })
      .from(practiceSessions),
    db.select({ n: count(), submitted: count(sql`case when ${mockAttempts.submittedAt} is not null then 1 end`) })
      .from(mockAttempts),
    db.select({ status: certificates.status, n: count() }).from(certificates).groupBy(certificates.status),
    db.select({ status: courses.status, n: count() }).from(courses).groupBy(courses.status),
    db.select({ status: lessons.status, n: count() }).from(lessons).groupBy(lessons.status),
    db.select({ status: videoAssets.status, n: count() }).from(videoAssets).groupBy(videoAssets.status),
    db.select({ status: resources.status, licenseId: resources.licenseId }).from(resources),
    db.select({ verification: syllabusDocuments.verification, n: count() })
      .from(syllabusDocuments)
      .groupBy(syllabusDocuments.verification),
    db.select({ n: count() }).from(agentEvents).where(eq(agentEvents.status, "failed")),
    db.select({ type: subscriptionEvents.type, n: count() })
      .from(subscriptionEvents)
      .where(gte(subscriptionEvents.receivedAt, since30))
      .groupBy(subscriptionEvents.type),
  ]);

  const requirementRows = await db.select({ n: count() }).from(syllabusRequirements);

  const revenue = computeRevenue(
    planRows.map((plan) => ({
      id: plan.id,
      code: plan.code,
      interval: plan.interval,
      amountCents: plan.amountCents,
      currency: plan.currency,
      active: plan.active,
    })),
    subscriptionRows as MetricSubscription[],
  );

  const roleCounts = userRows.reduce<Record<string, number>>((acc, row) => {
    acc[row.role] = (acc[row.role] ?? 0) + 1;
    return acc;
  }, {});

  const byStatus = (rows: Array<{ status: string; n: number }>, status: string) =>
    rows.find((row) => row.status === status)?.n ?? 0;

  const publishedResources = resourceRows.filter((row) => row.status === "published");
  const unlicensedPublished = publishedResources.filter((row) => !row.licenseId).length;

  return {
    generatedAt: now.toISOString(),
    commercial: {
      ...revenue,
      newSubscriptions30d: countSince(subscriptionRows.map((row) => ({ createdAt: row.createdAt })), 30, now),
      events30d: eventRows,
    },
    audience: {
      totalUsers: userRows.length,
      byRole: roleCounts,
      activeEntitlements: entitlementRows[0]?.n ?? 0,
      completedLessons: completedLessons[0]?.n ?? 0,
      practiceSessions: practiceRows[0]?.n ?? 0,
      practiceSessions30d: Number(practiceRows[0]?.recent ?? 0),
      mockAttempts: mockRows[0]?.n ?? 0,
      mockAttemptsSubmitted: Number(mockRows[0]?.submitted ?? 0),
      certificates: certRows,
    },
    content: {
      coursesByStatus: courseRows,
      publishedCourses: byStatus(courseRows, "published"),
      lessonsByStatus: lessonRows,
      videos: videoRows,
      resources: {
        total: resourceRows.length,
        published: publishedResources.length,
        publishedWithoutLicense: unlicensedPublished,
      },
      syllabus: {
        documentsByVerification: documentRows,
        requirements: requirementRows[0]?.n ?? 0,
      },
    },
    reliability: {
      failedAgentWebhookDeliveries: webhookFailures[0]?.n ?? 0,
    },
    caveats: [
      "Estimates use local subscription records and current configured plan prices, not collected payments. Test and live records cannot yet be separated; do not treat these figures as settled revenue.",
      "The recurring estimate counts stored active subscriptions with an unexpired period; trials, past-due and cancelled rows are reported separately. Historical price changes are not reconciled.",
      "Support-ticket volume and application error rates are not yet instrumented, so they are absent rather than estimated.",
    ],
  };
}
