"use server";

import { and, desc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getDb } from "@/db/client";
import { auditLogs, plans, subscriptions } from "@/db/schema";
import { checkoutBlockedReason, isBillingConfigured } from "@/lib/billing/stripe";
import { requireUser } from "@/server/session";

function appUrl(): string {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

async function stripeClient() {
  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret) return null;
  // Imported lazily so the SDK is never loaded on installations without billing.
  const { default: Stripe } = await import("stripe");
  return new Stripe(secret);
}

export async function startCheckoutAction(formData: FormData) {
  const user = await requireUser("/app/subscription");
  const planCode = String(formData.get("planCode") ?? "");

  if (!isBillingConfigured()) {
    redirect(
      "/app/subscription?error=Card payments are not configured on this deployment yet. No subscription has been created or charged.",
    );
  }

  const db = await getDb();
  const [plan] = await db
    .select()
    .from(plans)
    .where(and(eq(plans.code, planCode), eq(plans.active, true)))
    .limit(1);

  if (!plan) redirect("/app/subscription?error=That plan is not available.");
  if (!plan.providerPriceId) {
    redirect(
      "/app/subscription?error=This plan has no payment-provider price yet, so checkout cannot start. No charge was made.",
    );
  }

  const stripe = await stripeClient();
  if (!stripe) redirect("/app/subscription?error=Payment provider is unavailable.");

  const requestHeaders = await headers();
  const origin = requestHeaders.get("origin") ?? appUrl();

  let checkoutUrl: string | null = null;
  try {
    const existing = await db
      .select({ providerCustomerId: subscriptions.providerCustomerId })
      .from(subscriptions)
      .where(eq(subscriptions.userId, user.id))
      .orderBy(desc(subscriptions.createdAt))
      .limit(1);

    const blocked = checkoutBlockedReason();
    if (blocked) {
      redirect(`/app/subscription?error=${encodeURIComponent(blocked)}`);
    }

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: plan.providerPriceId, quantity: 1 }],
      customer: existing[0]?.providerCustomerId ?? undefined,
      customer_email: existing[0]?.providerCustomerId ? undefined : user.email,
      client_reference_id: user.id,
      subscription_data: { metadata: { userId: user.id, planCode: plan.code } },
      metadata: { userId: user.id, planCode: plan.code },
      success_url: `${origin}/app/subscription?checkout=complete`,
      cancel_url: `${origin}/app/subscription?checkout=cancelled`,
      allow_promotion_codes: true,
    });
    checkoutUrl = session.url;

    if (!existing.length) {
      await db.insert(subscriptions).values({
        userId: user.id,
        planId: plan.id,
        provider: "stripe",
        status: "incomplete",
        providerCustomerId: typeof session.customer === "string" ? session.customer : null,
      });
    }

    await db.insert(auditLogs).values({
      actorUserId: user.id,
      action: "billing.checkout.started",
      targetType: "plan",
      targetId: plan.id,
      metadata: { planCode: plan.code, sessionId: session.id },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown provider error";
    await db.insert(auditLogs).values({
      actorUserId: user.id,
      action: "billing.checkout.failed",
      targetType: "plan",
      targetId: plan.id,
      metadata: { planCode: plan.code, message: message.slice(0, 300) },
    });
    redirect(`/app/subscription?error=${encodeURIComponent(`Checkout could not start: ${message}`)}`);
  }

  if (!checkoutUrl) redirect("/app/subscription?error=Checkout did not return a payment page.");
  redirect(checkoutUrl);
}

export async function openBillingPortalAction() {
  const user = await requireUser("/app/subscription");
  if (!isBillingConfigured()) {
    redirect("/app/subscription?error=Billing management is not configured on this deployment.");
  }

  const db = await getDb();
  const [row] = await db
    .select({ providerCustomerId: subscriptions.providerCustomerId })
    .from(subscriptions)
    .where(eq(subscriptions.userId, user.id))
    .orderBy(desc(subscriptions.createdAt))
    .limit(1);

  if (!row?.providerCustomerId) {
    redirect("/app/subscription?error=No billing account exists for this login yet.");
  }

  const stripe = await stripeClient();
  if (!stripe) redirect("/app/subscription?error=Payment provider is unavailable.");

  const requestHeaders = await headers();
  const origin = requestHeaders.get("origin") ?? appUrl();

  let url: string | null = null;
  try {
    const session = await stripe.billingPortal.sessions.create({
      customer: row.providerCustomerId,
      return_url: `${origin}/app/subscription`,
    });
    url = session.url;
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown provider error";
    redirect(`/app/subscription?error=${encodeURIComponent(message)}`);
  }

  if (!url) redirect("/app/subscription?error=The billing portal did not return a link.");
  redirect(url);
}

/**
 * Cancellation intent is recorded locally and reflected in the UI immediately.
 * The authoritative status still arrives from the verified provider webhook.
 */
export async function recordCancellationIntentAction(formData: FormData) {
  const user = await requireUser("/app/subscription");
  const subscriptionId = String(formData.get("subscriptionId") ?? "");
  const db = await getDb();

  const [row] = await db
    .select({ id: subscriptions.id })
    .from(subscriptions)
    .where(and(eq(subscriptions.id, subscriptionId), eq(subscriptions.userId, user.id)))
    .limit(1);
  if (!row) redirect("/app/subscription?error=Subscription not found.");

  await db
    .update(subscriptions)
    .set({ cancelAtPeriodEnd: true, updatedAt: new Date() })
    .where(eq(subscriptions.id, subscriptionId));

  await db.insert(auditLogs).values({
    actorUserId: user.id,
    action: "billing.cancellation.requested",
    targetType: "subscription",
    targetId: subscriptionId,
  });

  redirect("/app/subscription?cancel=requested");
}
