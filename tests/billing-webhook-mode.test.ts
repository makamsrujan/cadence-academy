import { afterEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({ apply: vi.fn(async () => ({ applied: true, subscriptionId: "local", status: "active" })) }));
vi.mock("@/server/billing", () => ({ applySubscriptionEvent: fixture.apply }));
vi.mock("@/lib/billing/stripe", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/billing/stripe")>();
  return { ...actual, verifyWebhookSignature: () => ({ valid: true }) };
});
import { POST } from "@/app/api/billing/webhook/route";
afterEach(() => { vi.unstubAllEnvs(); fixture.apply.mockClear(); });
const request = (livemode: boolean) => new Request("http://localhost/api/billing/webhook", { method: "POST", body: JSON.stringify({ id: "evt_test", type: "customer.subscription.updated", created: 100, livemode, data: { object: { object: "subscription", id: "sub_test", status: "active" } } }) });
describe("webhook environment isolation", () => {
  it("rejects live events when a test key is configured", async () => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_test"); vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_123");
    expect((await POST(request(true))).status).toBe(400);
    expect(fixture.apply).not.toHaveBeenCalled();
  });
  it("does not apply live events without founder enablement", async () => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_live"); vi.stubEnv("STRIPE_SECRET_KEY", "rk_live_123"); vi.stubEnv("BILLING_ALLOW_LIVE", "false");
    expect((await POST(request(true))).status).toBe(503);
    expect(fixture.apply).not.toHaveBeenCalled();
  });
  it("passes matching test events to the event handler", async () => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_test"); vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_123");
    expect((await POST(request(false))).status).toBe(200);
    expect(fixture.apply).toHaveBeenCalledOnce();
  });
});
