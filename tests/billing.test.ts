import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { mapStripeStatus, normalizeStripeEvent, verifyWebhookSignature } from "@/lib/billing/stripe";

const secret = "whsec_test_secret";

function sign(payload: string, timestamp: number, key = secret): string {
  return `t=${timestamp},v1=${createHmac("sha256", key).update(`${timestamp}.${payload}`).digest("hex")}`;
}

describe("webhook signature verification", () => {
  const payload = JSON.stringify({ id: "evt_1", type: "customer.subscription.updated" });
  const now = 1_700_000_000;

  it("accepts a correctly signed payload", () => {
    expect(
      verifyWebhookSignature({ payload, header: sign(payload, now), secret, nowSeconds: now }).valid,
    ).toBe(true);
  });

  it("rejects a tampered payload", () => {
    const header = sign(payload, now);
    const tampered = payload.replace("evt_1", "evt_2");
    expect(verifyWebhookSignature({ payload: tampered, header, secret, nowSeconds: now }).valid).toBe(false);
  });

  it("rejects a signature made with a different secret", () => {
    expect(
      verifyWebhookSignature({
        payload,
        header: sign(payload, now, "whsec_wrong"),
        secret,
        nowSeconds: now,
      }).valid,
    ).toBe(false);
  });

  it("rejects a replay outside the tolerance window", () => {
    expect(
      verifyWebhookSignature({
        payload,
        header: sign(payload, now - 600),
        secret,
        nowSeconds: now,
        toleranceSeconds: 300,
      }).valid,
    ).toBe(false);
  });

  it("rejects missing or malformed headers", () => {
    expect(verifyWebhookSignature({ payload, header: null, secret, nowSeconds: now }).valid).toBe(false);
    expect(verifyWebhookSignature({ payload, header: "v1=abc", secret, nowSeconds: now }).valid).toBe(false);
    expect(verifyWebhookSignature({ payload, header: sign(payload, now), secret: "", nowSeconds: now }).valid).toBe(
      false,
    );
  });
});

describe("provider status mapping", () => {
  it("maps the statuses that grant access", () => {
    expect(mapStripeStatus("active")).toBe("active");
    expect(mapStripeStatus("trialing")).toBe("trialing");
  });

  it("maps failure states to past_due or expired", () => {
    expect(mapStripeStatus("past_due")).toBe("past_due");
    expect(mapStripeStatus("unpaid")).toBe("past_due");
    expect(mapStripeStatus("incomplete_expired")).toBe("expired");
  });

  it("never maps an unknown status to active", () => {
    expect(mapStripeStatus("something_new")).toBe("incomplete");
  });
});

describe("event normalisation", () => {
  it("extracts subscription facts from a subscription event", () => {
    const normalized = normalizeStripeEvent({
      id: "evt_9",
      type: "customer.subscription.updated",
      data: {
        object: {
          object: "subscription",
          id: "sub_123",
          customer: "cus_123",
          status: "active",
          cancel_at_period_end: true,
          current_period_end: 1_800_000_000,
          metadata: { userId: "user-1" },
          items: { data: [{ price: { id: "price_123" } }] },
        },
      },
    });

    expect(normalized).toMatchObject({
      eventId: "evt_9",
      providerSubscriptionId: "sub_123",
      customerId: "cus_123",
      status: "active",
      cancelAtPeriodEnd: true,
      priceId: "price_123",
      userId: "user-1",
    });
    expect(normalized.currentPeriodEnd?.getTime()).toBe(1_800_000_000_000);
  });

  it("reads the buyer from invoice subscription details", () => {
    const normalized = normalizeStripeEvent({
      id: "evt_10",
      type: "invoice.paid",
      data: {
        object: {
          object: "invoice",
          subscription: "sub_999",
          subscription_details: { metadata: { userId: "user-9" } },
          lines: { data: [{ price: { id: "price_9" } }] },
        },
      },
    });
    expect(normalized.providerSubscriptionId).toBe("sub_999");
    expect(normalized.userId).toBe("user-9");
    expect(normalized.status).toBeNull();
  });

  it("tolerates an empty payload without inventing data", () => {
    const normalized = normalizeStripeEvent({});
    expect(normalized.providerSubscriptionId).toBeNull();
    expect(normalized.status).toBeNull();
    expect(normalized.userId).toBeNull();
  });
});

describe("billing configuration and live-mode safety", () => {
  it("reports unconfigured when no secret key exists", async () => {
    const { billingConfigStatus } = await import("@/lib/billing/stripe");
    const status = billingConfigStatus({});
    expect(status.mode).toBe("unconfigured");
    expect(status.ready).toBe(false);
    expect(status.blockers.join(" ")).toMatch(/STRIPE_SECRET_KEY/);
  });

  it("treats a test key with prices as ready", async () => {
    const { billingConfigStatus } = await import("@/lib/billing/stripe");
    const status = billingConfigStatus({
      STRIPE_SECRET_KEY: "sk_test_123",
      STRIPE_WEBHOOK_SECRET: "whsec_123",
      STRIPE_PRICE_MONTHLY: "price_123",
      BILLING_ENABLED: "true",
      PUBLIC_PRICING_APPROVED: "true",
    });
    expect(status.mode).toBe("test");
    expect(status.ready).toBe(true);
    expect(status.liveChargingAllowed).toBe(false);
  });

  it("refuses live charging without explicit founder authorisation", async () => {
    const { billingConfigStatus, checkoutBlockedReason } = await import("@/lib/billing/stripe");
    const env = {
      STRIPE_SECRET_KEY: "sk_live_abc",
      STRIPE_WEBHOOK_SECRET: "whsec_abc",
      STRIPE_PRICE_MONTHLY: "price_abc",
      BILLING_ENABLED: "true",
      PUBLIC_PRICING_APPROVED: "true",
    };
    expect(checkoutBlockedReason(env, env.STRIPE_SECRET_KEY)).toMatch(/not authorised/i);
    expect(billingConfigStatus(env).ready).toBe(false);
  });

  it("allows live charging once the flag is set", async () => {
    const { billingConfigStatus } = await import("@/lib/billing/stripe");
    const status = billingConfigStatus({
      STRIPE_SECRET_KEY: "sk_live_abc",
      STRIPE_WEBHOOK_SECRET: "whsec_abc",
      STRIPE_PRICE_ANNUAL: "price_abc",
      BILLING_ALLOW_LIVE: "true",
      BILLING_ENABLED: "true",
      PUBLIC_PRICING_APPROVED: "true",
    });
    expect(status.mode).toBe("live");
    expect(status.liveChargingAllowed).toBe(true);
    expect(status.ready).toBe(true);
  });

  it("requires both enabled checkout and approved public pricing", async () => {
    const { checkoutBlockedReason } = await import("@/lib/billing/stripe");
    expect(checkoutBlockedReason({}, "sk_test_example")).toMatch(/disabled/);
    expect(checkoutBlockedReason({ BILLING_ENABLED: "true" }, "sk_test_example")).toMatch(/pricing/i);
    expect(checkoutBlockedReason({ BILLING_ENABLED: "true", PUBLIC_PRICING_APPROVED: "true" }, "sk_test_example")).toBeNull();
  });

  it("recognises restricted live keys and refuses unknown key formats", async () => {
    const { billingMode, checkoutBlockedReason } = await import("@/lib/billing/stripe");
    expect(billingMode("rk_live_123")).toBe("live");
    expect(billingMode("rk_test_123")).toBe("test");
    expect(checkoutBlockedReason({ BILLING_ENABLED: "true", PUBLIC_PRICING_APPROVED: "true" }, "rk_live_123")).toMatch(/not authorised/);
    expect(checkoutBlockedReason({ BILLING_ENABLED: "true", PUBLIC_PRICING_APPROVED: "true" }, "other")).toMatch(/unsupported/);
  });

  it("maps a failed invoice to past_due access state", async () => {
    const { normalizeStripeEvent } = await import("@/lib/billing/stripe");
    const normalized = normalizeStripeEvent({
      id: "evt_fail",
      type: "invoice.payment_failed",
      data: { object: { object: "invoice", subscription: "sub_1", customer: "cus_1", status: "open" } },
    });
    expect(normalized.status).toBe("past_due");
    expect(normalized.providerSubscriptionId).toBe("sub_1");
    expect(normalized.customerId).toBe("cus_1");
  });

  it("keeps a subscription status authoritative over invoice status", async () => {
    const { normalizeStripeEvent } = await import("@/lib/billing/stripe");
    const normalized = normalizeStripeEvent({
      id: "evt_sub",
      type: "customer.subscription.updated",
      data: { object: { object: "subscription", id: "sub_2", customer: "cus_2", status: "active" } },
    });
    expect(normalized.status).toBe("active");
  });
});
