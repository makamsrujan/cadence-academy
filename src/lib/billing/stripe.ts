import { createHmac, timingSafeEqual } from "node:crypto";

export type BillingStatus =
  | "incomplete"
  | "trialing"
  | "active"
  | "past_due"
  | "canceled"
  | "expired"
  | "paused";

export function isBillingConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET);
}

export type BillingMode = "unconfigured" | "test" | "live";

export function billingMode(secretKey = process.env.STRIPE_SECRET_KEY): BillingMode {
  if (!secretKey) return "unconfigured";
  if (secretKey.startsWith("sk_live_") || secretKey.startsWith("rk_live_")) return "live";
  if (secretKey.startsWith("sk_test_") || secretKey.startsWith("rk_test_")) return "test";
  return "unconfigured";
}

/**
 * Real money is only allowed when the founder has explicitly turned it on. A
 * live key alone must never be enough: an accidental key paste must not start
 * charging customers.
 */
export function isLiveChargingAllowed(
  env: Record<string, string | undefined> = process.env,
  secretKey = process.env.STRIPE_SECRET_KEY,
): boolean {
  return billingMode(secretKey) === "live" && env.BILLING_ALLOW_LIVE === "true";
}

export function checkoutBlockedReason(
  env: Record<string, string | undefined> = process.env,
  secretKey = process.env.STRIPE_SECRET_KEY,
): string | null {
  if (env.BILLING_ENABLED !== "true") return "Checkout is disabled on this deployment.";
  if (env.PUBLIC_PRICING_APPROVED !== "true") return "Checkout is unavailable until pricing is approved and displayed.";
  if (billingMode(secretKey) === "unconfigured") return "The payment provider key has an unsupported format.";
  if (billingMode(secretKey) === "live" && !isLiveChargingAllowed(env, secretKey)) {
    return "Live payment keys are present but live charging is not authorised. Set BILLING_ALLOW_LIVE=true only after founder approval.";
  }
  return null;
}

export type BillingConfigStatus = {
  mode: BillingMode;
  liveChargingAllowed: boolean;
  hasSecretKey: boolean;
  hasWebhookSecret: boolean;
  hasMonthlyPrice: boolean;
  hasAnnualPrice: boolean;
  ready: boolean;
  blockers: string[];
};

export function billingConfigStatus(
  env: Record<string, string | undefined> = process.env,
): BillingConfigStatus {
  const mode = billingMode(env.STRIPE_SECRET_KEY);
  const hasMonthlyPrice = Boolean(env.STRIPE_PRICE_MONTHLY);
  const hasAnnualPrice = Boolean(env.STRIPE_PRICE_ANNUAL);
  const blockers: string[] = [];
  if (!env.STRIPE_SECRET_KEY) blockers.push("STRIPE_SECRET_KEY is missing");
  if (!env.STRIPE_WEBHOOK_SECRET) blockers.push("STRIPE_WEBHOOK_SECRET is missing");
  if (!hasMonthlyPrice && !hasAnnualPrice) blockers.push("No recurring price ids are configured");
  const blocked = checkoutBlockedReason(env, env.STRIPE_SECRET_KEY);
  if (blocked) blockers.push(blocked);

  return {
    mode,
    liveChargingAllowed: isLiveChargingAllowed(env, env.STRIPE_SECRET_KEY),
    hasSecretKey: Boolean(env.STRIPE_SECRET_KEY),
    hasWebhookSecret: Boolean(env.STRIPE_WEBHOOK_SECRET),
    hasMonthlyPrice,
    hasAnnualPrice,
    ready: blockers.length === 0,
    blockers,
  };
}

/**
 * Stripe's documented scheme: signed_payload = `${timestamp}.${rawBody}` and
 * HMAC-SHA256 with the endpoint secret. Implemented locally so webhook
 * verification is unit-testable and never depends on network availability.
 */
export function verifyWebhookSignature(input: {
  payload: string;
  header: string | null;
  secret: string;
  toleranceSeconds?: number;
  nowSeconds?: number;
}): { valid: boolean; error?: string } {
  const { payload, header, secret } = input;
  if (!header) return { valid: false, error: "missing signature header" };
  if (!secret) return { valid: false, error: "webhook secret not configured" };

  const tolerance = input.toleranceSeconds ?? 300;
  const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);

  const parts = header.split(",").map((part) => part.trim());
  const timestampPart = parts.find((part) => part.startsWith("t="));
  const signatures = parts.filter((part) => part.startsWith("v1=")).map((part) => part.slice(3));
  if (!timestampPart || signatures.length === 0) {
    return { valid: false, error: "malformed signature header" };
  }

  const timestamp = Number(timestampPart.slice(2));
  if (!Number.isFinite(timestamp)) return { valid: false, error: "invalid timestamp" };
  if (Math.abs(now - timestamp) > tolerance) {
    return { valid: false, error: "timestamp outside tolerance" };
  }

  const expected = createHmac("sha256", secret).update(`${timestamp}.${payload}`).digest("hex");
  const expectedBuffer = Buffer.from(expected, "utf8");
  for (const signature of signatures) {
    const candidate = Buffer.from(signature, "utf8");
    if (candidate.length === expectedBuffer.length && timingSafeEqual(candidate, expectedBuffer)) {
      return { valid: true };
    }
  }
  return { valid: false, error: "signature mismatch" };
}

const STATUS_MAP: Record<string, BillingStatus> = {
  incomplete: "incomplete",
  incomplete_expired: "expired",
  trialing: "trialing",
  active: "active",
  past_due: "past_due",
  unpaid: "past_due",
  canceled: "canceled",
  paused: "paused",
};

export function mapStripeStatus(status: string): BillingStatus {
  return STATUS_MAP[status] ?? "incomplete";
}

export type NormalizedSubscriptionEvent = {
  eventId: string;
  eventType: string;
  providerSubscriptionId: string | null;
  customerId: string | null;
  status: BillingStatus | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean | null;
  createdAt: Date | null;
  priceId: string | null;
  userId: string | null;
};

type StripeObject = Record<string, any>;

/**
 * Normalises checkout / subscription events into a single updatable shape.
 * Returns `status: null` for events that only carry metadata (e.g. invoices).
 */
export function normalizeStripeEvent(event: StripeObject): NormalizedSubscriptionEvent {
  const object: StripeObject = event?.data?.object ?? {};
  const subscriptionId =
    object.object === "subscription"
      ? object.id
      : (object.subscription as string | undefined) ?? null;

  const priceId =
    object?.items?.data?.[0]?.price?.id ??
    object?.lines?.data?.[0]?.price?.id ??
    null;

  const periodEndSeconds =
    object?.current_period_end ??
    object?.items?.data?.[0]?.current_period_end ??
    null;

  const type = String(event?.type ?? "");
  // A failed invoice carries no subscription status, but it is the earliest
  // reliable signal that access should enter the grace period.
  // An invoice's own status is not a subscription status; only trust object.status
  // when the event object actually is a subscription.
  const status =
    object.object === "subscription" && object.status
      ? mapStripeStatus(String(object.status))
      : type === "invoice.payment_failed"
        ? "past_due"
        : null;

  return {
    eventId: String(event?.id ?? ""),
    eventType: type,
    providerSubscriptionId: subscriptionId ?? null,
    customerId: (object.customer as string | undefined) ?? null,
    status,
    currentPeriodEnd:
      typeof periodEndSeconds === "number" ? new Date(periodEndSeconds * 1000) : null,
    cancelAtPeriodEnd: typeof object.cancel_at_period_end === "boolean" ? object.cancel_at_period_end : null,
    createdAt: typeof event?.created === "number" && Number.isFinite(event.created) && Number.isFinite(new Date(event.created * 1000).getTime()) ? new Date(event.created * 1000) : null,
    priceId,
    userId:
      (object?.metadata?.userId as string | undefined) ??
      (object?.subscription_details?.metadata?.userId as string | undefined) ??
      null,
  };
}
