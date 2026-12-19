import "server-only";
import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db/client";
import { gradeEntitlements, plans, subscriptions } from "@/db/schema";
import {
  evaluateCourseAccess,
  type AccessContext,
  type CourseRef,
  type SubscriptionSnapshot,
} from "@/lib/access";
import type { SessionUser } from "@/lib/auth/session";

export async function getAccessContext(user: SessionUser | null): Promise<AccessContext> {
  if (!user) return { actor: null, subscription: null, grants: [] };
  const db = await getDb();

  const [latest] = await db
    .select({
      status: subscriptions.status,
      currentPeriodEnd: subscriptions.currentPeriodEnd,
      planActive: plans.active,
    })
    .from(subscriptions)
    .leftJoin(plans, eq(plans.id, subscriptions.planId))
    .where(eq(subscriptions.userId, user.id))
    .orderBy(desc(subscriptions.createdAt))
    .limit(1);

  const subscription: SubscriptionSnapshot = latest
    ? {
        status: latest.status,
        currentPeriodEnd: latest.currentPeriodEnd,
        planActive: latest.planActive ?? false,
      }
    : null;

  const grants = await db
    .select({
      familyId: gradeEntitlements.familyId,
      instrumentId: gradeEntitlements.instrumentId,
      levelId: gradeEntitlements.levelId,
      status: gradeEntitlements.status,
    })
    .from(gradeEntitlements)
    .where(and(eq(gradeEntitlements.userId, user.id), isNull(gradeEntitlements.revokedAt)));

  return {
    actor: { id: user.id, role: user.role },
    subscription,
    grants,
  };
}

export async function canOpenCourse(user: SessionUser | null, course: CourseRef) {
  const ctx = await getAccessContext(user);
  return evaluateCourseAccess(ctx, course);
}
