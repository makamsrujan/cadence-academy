import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { isFounder } from "@/lib/billing/founder";
import { normalizeStripeEvent } from "@/lib/billing/stripe";

let db: Awaited<ReturnType<typeof import("@/db/client").getDb>>;
let closeDb: typeof import("@/db/client").closeDb;
let schema: typeof import("@/db/schema");
let apply: typeof import("@/server/billing").applySubscriptionEvent;
let subscriptionId = "", userId = "";
beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = ":memory:";
  const client = await import("@/db/client"); db = await client.getDb(); closeDb = client.closeDb; schema = await import("@/db/schema");
  for (const file of readdirSync(path.resolve("drizzle")).filter((name) => name.endsWith(".sql")).sort())
    for (const statement of readFileSync(path.resolve("drizzle", file), "utf8").split("--> statement-breakpoint")) if (statement.trim()) await db.execute(sql.raw(statement.trim()));
  const [user] = await db.insert(schema.users).values({ email: "billing-test@example.invalid", passwordHash: "test", fullName: "Test" }).returning(); userId = user.id;
  const [plan] = await db.insert(schema.plans).values({ code: "test", name: "Test", interval: "month", amountCents: 1000, currency: "INR", providerPriceId: "price_test" }).returning();
  const [subscription] = await db.insert(schema.subscriptions).values({ userId, planId: plan.id, providerSubscriptionId: "sub_test", status: "incomplete" }).returning(); subscriptionId = subscription.id;
  ({ applySubscriptionEvent: apply } = await import("@/server/billing"));
});
afterAll(async () => { await closeDb(); });
const event = (id: string, created: number, status: string, cancel = false) => normalizeStripeEvent({ id, created, type: "customer.subscription.updated", data: { object: { object: "subscription", id: "sub_test", status, cancel_at_period_end: cancel } } });
async function subscription() { return (await db.select().from(schema.subscriptions).where(eq(schema.subscriptions.id, subscriptionId)))[0]; }

describe("subscription event application", () => {
  it("activates and stores a verified event exactly once", async () => {
    const active = event("evt_active", 100, "active", true);
    expect((await apply(active)).applied).toBe(true);
    expect((await subscription()).status).toBe("active");
    expect(await apply(active)).toMatchObject({ applied: false, reason: "duplicate provider event" });
    expect(await db.select().from(schema.subscriptionEvents)).toHaveLength(1);
  });
  it("does not erase cancellation state for an invoice and suspends access on failure", async () => {
    const failed = normalizeStripeEvent({ id: "evt_failed", created: 200, type: "invoice.payment_failed", data: { object: { object: "invoice", subscription: "sub_test" } } });
    expect((await apply(failed)).applied).toBe(true);
    expect(await subscription()).toMatchObject({ status: "past_due", cancelAtPeriodEnd: true });
  });
  it("does not restore access for an older event or a duplicate", async () => {
    expect(await apply(event("evt_old", 150, "active"))).toMatchObject({ applied: false, reason: expect.stringMatching(/older/) });
    expect((await subscription()).status).toBe("past_due");
    expect(await apply(event("evt_active", 100, "active"))).toMatchObject({ applied: false });
    expect((await subscription()).status).toBe("past_due");
  });
  it("applies later cancellation and refuses another provider subscription for the same user", async () => {
    expect((await apply(event("evt_cancel", 300, "canceled"))).applied).toBe(true);
    const other = { ...event("evt_other", 400, "active"), providerSubscriptionId: "sub_other", userId };
    expect(await apply(other)).toMatchObject({ applied: false });
    expect((await subscription()).status).toBe("canceled");
  });
  it("fails closed for absent founder configuration and unrelated administrators", () => {
    const admin = { id: "founder", role: "admin" };
    expect(isFounder(admin, "")).toBe(false);
    expect(isFounder(admin, "another")).toBe(false);
    expect(isFounder({ id: "founder", role: "support" }, "founder")).toBe(false);
    expect(isFounder(admin, "founder")).toBe(true);
  });
  it("continues a paid period when its plan closes to new customers", async () => {
    const { getAccessContext } = await import("@/server/access");
    const { isSubscriptionActive } = await import("@/lib/access");
    await db.update(schema.plans).set({ active: false }).where(eq(schema.plans.code, "test"));
    await db.update(schema.subscriptions).set({ status: "active", currentPeriodEnd: new Date(Date.now() + 60_000) }).where(eq(schema.subscriptions.id, subscriptionId));
    const context = await getAccessContext({ id: userId, role: "student", email: "billing-test@example.invalid", fullName: "Test", createdAt: new Date() });
    expect(isSubscriptionActive(context.subscription)).toBe(true);
  });
});
