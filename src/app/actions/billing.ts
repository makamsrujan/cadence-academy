"use server";

import { and, desc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { auditLogs, courses, plans, subscriptions } from "@/db/schema";
import { billingMode, checkoutBlockedReason, isBillingConfigured } from "@/lib/billing/stripe";
import { matchesProviderPrice } from "@/lib/billing/price";
import { requireUser } from "@/server/session";
import { configuredPaymentProvider } from "@/server/payment-provider";

function appUrl(): string {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

export async function startCheckoutAction(formData: FormData) {
  const user = await requireUser("/app/subscription");
  const planCode = String(formData.get("planCode") ?? "");

  if (!isBillingConfigured()) {
    redirect(
      "/app/subscription?error=Card payments are not configured on this deployment yet. No subscription has been created or charged.",
    );
  }
  const blocked = checkoutBlockedReason();
  if (blocked) redirect(`/app/subscription?error=${encodeURIComponent(blocked)}`);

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
  const [availableCourse] = await db.select({ id: courses.id }).from(courses).where(eq(courses.status, "published")).limit(1);
  if (!availableCourse) redirect("/app/subscription?error=Checkout+is+unavailable+until+at+least+one+course+is+published.");

  const provider = await configuredPaymentProvider();
  if (!provider) redirect("/app/subscription?error=Payment provider is unavailable.");

  const origin = appUrl();

  let checkoutUrl: string | null = null;
  try {
    const existing = await db
      .select({ providerCustomerId: subscriptions.providerCustomerId, providerSubscriptionId: subscriptions.providerSubscriptionId })
      .from(subscriptions)
      .where(eq(subscriptions.userId, user.id))
      .orderBy(desc(subscriptions.createdAt))
      .limit(1);

    if (existing[0]?.providerSubscriptionId) throw new Error("Use the billing portal to manage an existing subscription. Resubscription is not yet available here.");

    const providerPrice = await provider.getPrice(plan.providerPriceId);
    if (!matchesProviderPrice(plan, providerPrice, billingMode() === "live")) {
      throw new Error("The provider price does not match the displayed plan. Checkout was not started.");
    }

    // Prepare a pending local record before opening checkout so provider events
    // have an account to reconcile with. This never grants access by itself.
    if (!existing.length) {
      await db.insert(subscriptions).values({ userId: user.id, planId: plan.id, provider: "stripe", status: "incomplete" });
    }

    const session = await provider.createCheckout({ priceId: plan.providerPriceId, customerId: existing[0]?.providerCustomerId ?? null, userId: user.id, email: user.email, planCode: plan.code, origin });
    checkoutUrl = session.url;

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

  const provider = await configuredPaymentProvider();
  if (!provider) redirect("/app/subscription?error=Payment provider is unavailable.");

  const origin = appUrl();

  let url: string | null = null;
  try {
    url = await provider.createPortal(row.providerCustomerId, `${origin}/app/subscription`);
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown provider error";
    redirect(`/app/subscription?error=${encodeURIComponent(message)}`);
  }

  if (!url) redirect("/app/subscription?error=The billing portal did not return a link.");
  redirect(url);
}

/** Redirect an account owner to provider-managed cancellation. */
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

  // Only the provider can cancel. The portal action does not mark it cancelled;
  // the verified provider event remains authoritative.
  return openBillingPortalAction();
}
