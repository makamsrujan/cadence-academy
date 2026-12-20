import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { auditLogs, plans, subscriptions, subscriptionEvents } from "@/db/schema";
import type { NormalizedSubscriptionEvent } from "@/lib/billing/stripe";

export type ApplyResult =
  | { applied: true; subscriptionId: string; status: string }
  | { applied: false; reason: string };

/**
 * Applies a verified provider event to the local subscription record. The local
 * row is the entitlement source of truth: pages never read provider state.
 */
export async function applySubscriptionEvent(event: NormalizedSubscriptionEvent): Promise<ApplyResult> {
  const db = await getDb();
  if (!event.eventId || !event.createdAt) return { applied: false, reason: "provider event is missing its identifier or creation time" };

  return db.transaction(async (tx) => {
  let subscriptionRow =
    event.providerSubscriptionId !== null
      ? (
          await tx
            .select()
            .from(subscriptions)
            .where(eq(subscriptions.providerSubscriptionId, event.providerSubscriptionId))
            .limit(1).for("update")
        )[0]
      : undefined;

  if (!subscriptionRow && event.userId) {
    const [latest] = await tx
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.userId, event.userId))
      .orderBy(desc(subscriptions.createdAt))
      .limit(1).for("update");
    subscriptionRow = latest;
  }

  if (!subscriptionRow) {
    return { applied: false, reason: "no local subscription matched the provider event" };
  }
  if (event.providerSubscriptionId && subscriptionRow.providerSubscriptionId && event.providerSubscriptionId !== subscriptionRow.providerSubscriptionId) {
    return { applied: false, reason: "provider subscription does not match the local subscription" };
  }
  if (event.userId && event.userId !== subscriptionRow.userId) return { applied: false, reason: "provider customer does not match the local account" };

  const plan = event.priceId
    ? (
        await tx.select().from(plans).where(eq(plans.providerPriceId, event.priceId)).limit(1)
      )[0]
    : undefined;

  const previous = await tx.select({ payload: subscriptionEvents.payload }).from(subscriptionEvents)
    .where(eq(subscriptionEvents.subscriptionId, subscriptionRow.id));
  const lastCreated = previous.reduce((latest: number, row: { payload: Record<string, unknown> | null }) => {
    const timestamp = typeof row.payload?.providerCreatedAt === "string" ? Date.parse(row.payload.providerCreatedAt) : NaN;
    return Number.isFinite(timestamp) ? Math.max(latest, timestamp) : latest;
  }, 0);
  const stale = event.createdAt!.getTime() < lastCreated;
  const [inserted] = await tx.insert(subscriptionEvents).values({
    subscriptionId: subscriptionRow.id,
    providerEventId: event.eventId,
    type: event.eventType || "unknown",
    payload: { status: event.status, priceId: event.priceId, currentPeriodEnd: event.currentPeriodEnd?.toISOString() ?? null, providerCreatedAt: event.createdAt!.toISOString(), stale },
  }).onConflictDoNothing().returning({ id: subscriptionEvents.id });
  if (!inserted) return { applied: false, reason: "duplicate provider event" } as ApplyResult;
  if (stale) return { applied: false, reason: "older provider event recorded without changing access" } as ApplyResult;

  const patch: Partial<typeof subscriptions.$inferInsert> = { updatedAt: new Date() };
  if (event.status) patch.status = event.status;
  if (event.currentPeriodEnd) patch.currentPeriodEnd = event.currentPeriodEnd;
  if (event.providerSubscriptionId) patch.providerSubscriptionId = event.providerSubscriptionId;
  if (event.customerId) patch.providerCustomerId = event.customerId;
  if (typeof event.cancelAtPeriodEnd === "boolean") patch.cancelAtPeriodEnd = event.cancelAtPeriodEnd;
  if (plan) patch.planId = plan.id;

  await tx.update(subscriptions).set(patch).where(eq(subscriptions.id, subscriptionRow.id));

  await tx.insert(auditLogs).values({
    actorLabel: "billing_webhook",
    action: `subscription.${event.status ?? "event"}`,
    targetType: "subscription",
    targetId: subscriptionRow.id,
    metadata: { eventType: event.eventType, eventId: event.eventId },
  });

  return {
    applied: true,
    subscriptionId: subscriptionRow.id,
    status: event.status ?? subscriptionRow.status,
  };
  });
}

export async function getSubscriptionForUser(userId: string) {
  const db = await getDb();
  const [row] = await db
    .select({
      id: subscriptions.id,
      status: subscriptions.status,
      currentPeriodStart: subscriptions.currentPeriodStart,
      currentPeriodEnd: subscriptions.currentPeriodEnd,
      cancelAtPeriodEnd: subscriptions.cancelAtPeriodEnd,
      provider: subscriptions.provider,
      providerSubscriptionId: subscriptions.providerSubscriptionId,
      planName: plans.name,
      planCode: plans.code,
      planAmount: plans.amountCents,
      planCurrency: plans.currency,
      planInterval: plans.interval,
      planActive: plans.active,
    })
    .from(subscriptions)
    .leftJoin(plans, eq(plans.id, subscriptions.planId))
    .where(eq(subscriptions.userId, userId))
    .orderBy(desc(subscriptions.createdAt))
    .limit(1);
  return row ?? null;
}

export async function listSubscriptionEvents(subscriptionId: string, limit = 20) {
  const db = await getDb();
  return db
    .select({
      id: subscriptionEvents.id,
      type: subscriptionEvents.type,
      receivedAt: subscriptionEvents.receivedAt,
      payload: subscriptionEvents.payload,
    })
    .from(subscriptionEvents)
    .where(and(eq(subscriptionEvents.subscriptionId, subscriptionId)))
    .orderBy(desc(subscriptionEvents.receivedAt))
    .limit(limit);
}

export async function markSubscriptionCancelAtPeriodEnd(subscriptionId: string, cancel: boolean) {
  const db = await getDb();
  await db
    .update(subscriptions)
    .set({ cancelAtPeriodEnd: cancel, updatedAt: new Date() })
    .where(eq(subscriptions.id, subscriptionId));
}
