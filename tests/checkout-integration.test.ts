import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({ user: { id: "", role: "student", email: "checkout-test@example.invalid" }, price: { unit_amount: 1000, currency: "inr", active: true, livemode: false, recurring: { interval: "month", interval_count: 1 } }, checkout: vi.fn(async () => ({ id: "cs_test", url: "https://checkout.example.invalid/test", customerId: null })) }));
vi.mock("@/server/session", () => ({ requireUser: async () => fixture.user }));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error(`redirect:${url}`); } }));
vi.mock("@/server/payment-provider", () => ({ configuredPaymentProvider: async () => ({ getPrice: async () => fixture.price, createCheckout: fixture.checkout, createPortal: vi.fn() }) }));

let db: Awaited<ReturnType<typeof import("@/db/client").getDb>>;
let closeDb: typeof import("@/db/client").closeDb;
let schema: typeof import("@/db/schema");
let startCheckout: typeof import("@/app/actions/billing").startCheckoutAction;
beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = ":memory:";
  const client = await import("@/db/client"); db = await client.getDb(); closeDb = client.closeDb; schema = await import("@/db/schema");
  for (const file of readdirSync(path.resolve("drizzle")).filter((name) => name.endsWith(".sql")).sort())
    for (const statement of readFileSync(path.resolve("drizzle", file), "utf8").split("--> statement-breakpoint")) if (statement.trim()) await db.execute(sql.raw(statement.trim()));
  const [user] = await db.insert(schema.users).values({ email: fixture.user.email, fullName: "Checkout test", passwordHash: "test" }).returning(); fixture.user.id = user.id;
  const [family] = await db.insert(schema.qualificationFamilies).values({ code: "classical_jazz", name: "Synthetic family" }).returning();
  const [level] = await db.insert(schema.levels).values({ familyId: family.id, code: "test", name: "Test", ordinal: 1 }).returning();
  await db.insert(schema.courses).values({ familyId: family.id, levelId: level.id, slug: "test", title: "Synthetic course", status: "published" });
  await db.insert(schema.plans).values({ code: "premium_month", name: "Synthetic plan", interval: "month", amountCents: 1000, currency: "INR", providerPriceId: "price_test" });
  ({ startCheckoutAction: startCheckout } = await import("@/app/actions/billing"));
});
afterAll(async () => { await closeDb(); });
afterEach(() => { vi.unstubAllEnvs(); });
function configure() {
  vi.stubEnv("BILLING_ENABLED", "true"); vi.stubEnv("PUBLIC_PRICING_APPROVED", "true");
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_example"); vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_test_example");
  vi.stubEnv("APP_URL", "http://localhost:3001");
}
function form() { const data = new FormData(); data.set("planCode", "premium_month"); return data; }

describe("checkout with a simulated provider", () => {
  it("rejects a provider price that differs from the disclosed price", async () => {
    configure(); fixture.price.unit_amount = 1200;
    await expect(startCheckout(form())).rejects.toThrow(/Checkout%20could%20not%20start/);
    expect(fixture.checkout).not.toHaveBeenCalled();
    expect(await db.select().from(schema.subscriptions)).toHaveLength(0);
  });
  it("creates an incomplete local subscription but does not grant access on checkout redirect", async () => {
    configure(); fixture.price.unit_amount = 1000;
    await expect(startCheckout(form())).rejects.toThrow("redirect:https://checkout.example.invalid/test");
    expect(fixture.checkout).toHaveBeenCalledOnce();
    const [row] = await db.select().from(schema.subscriptions);
    expect(row.status).toBe("incomplete"); expect(row.userId).toBe(fixture.user.id);
    expect(await db.select().from(schema.subscriptionEvents)).toHaveLength(0);
  });
});
