/**
 * Local webhook harness. Signs a provider-shaped event exactly as Stripe would,
 * so the webhook path can be tested without a Stripe account.
 * Modes: prepare | send | verify
 */
import { createHmac } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb, closeDb } from "../src/db/client";
import { plans, subscriptionEvents, subscriptions, users } from "../src/db/schema";

const MODE = process.argv[2] ?? "verify";
const APP_URL = process.env.APP_URL ?? "http://localhost:3100";
const SECRET = process.env.STRIPE_WEBHOOK_SECRET ?? "";

async function prepare() {
  const db = await getDb();
  const [user] = await db.select().from(users).where(eq(users.email, "qa-admin@example.test")).limit(1);
  const [plan] = await db.select().from(plans).limit(1);
  if (!user || !plan) throw new Error("Run db:seed and the QA fixture first");
  const [existing] = await db.select().from(subscriptions).where(eq(subscriptions.userId, user.id)).limit(1);
  if (existing) {
    await db.update(subscriptions).set({ status: "incomplete", providerSubscriptionId: "sub_sim_1" }).where(eq(subscriptions.id, existing.id));
    console.log(JSON.stringify({ userId: user.id, subscriptionId: existing.id }));
    return closeDb();
  }
  const [created] = await db
    .insert(subscriptions)
    .values({ userId: user.id, planId: plan.id, provider: "stripe", status: "incomplete", providerSubscriptionId: "sub_sim_1" })
    .returning({ id: subscriptions.id });
  console.log(JSON.stringify({ userId: user.id, subscriptionId: created.id }));
  await closeDb();
}

async function send() {
  const db = await getDb();
  const [user] = await db.select().from(users).where(eq(users.email, "qa-admin@example.test")).limit(1);
  await closeDb();
  if (!user) throw new Error("No QA user");
  const timestamp = Math.floor(Date.now() / 1000);
  const body = JSON.stringify({
    id: "evt_sim_active_1",
    type: "customer.subscription.updated",
    data: {
      object: {
        object: "subscription",
        id: "sub_sim_1",
        customer: "cus_sim_1",
        status: "active",
        cancel_at_period_end: false,
        current_period_end: timestamp + 30 * 86400,
        metadata: { userId: user.id },
      },
    },
  });
  const signature = createHmac("sha256", SECRET).update(`${timestamp}.${body}`).digest("hex");
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const response = await fetch(`${APP_URL}/api/billing/webhook`, {
      method: "POST",
      headers: { "content-type": "application/json", "stripe-signature": `t=${timestamp},v1=${signature}` },
      body,
    });
    console.log(`attempt ${attempt}: ${response.status} ${await response.text()}`);
  }
  // an unsigned request must be rejected
  const unsigned = await fetch(`${APP_URL}/api/billing/webhook`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
  });
  console.log(`unsigned: ${unsigned.status} ${await unsigned.text()}`);
}

async function verify() {
  const db = await getDb();
  const [user] = await db.select().from(users).where(eq(users.email, "qa-admin@example.test")).limit(1);
  const [subscription] = await db.select().from(subscriptions).where(eq(subscriptions.userId, user.id)).limit(1);
  const events = await db.select().from(subscriptionEvents).where(eq(subscriptionEvents.subscriptionId, subscription.id));
  console.log(JSON.stringify({ status: subscription.status, customer: subscription.providerCustomerId, providerSub: subscription.providerSubscriptionId, events: events.length }));
  await closeDb();
}

(MODE === "prepare" ? prepare() : MODE === "send" ? send() : verify()).catch((error) => {
  console.error(error.message);
  process.exit(1);
});
