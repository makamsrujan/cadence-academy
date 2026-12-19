import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { plans, subscriptions, users } from "@/db/schema";
import { agentError, authenticateAgent } from "@/server/agent-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Support agent: minimal, allowlisted account facts. Deliberately excludes
 * certificates, recordings, tutor conversations and any payment credential.
 */
export async function GET(request: Request) {
  const auth = await authenticateAgent(request, "support:read");
  if (!auth.ok) return agentError(auth.status, auth.error);

  const email = new URL(request.url).searchParams.get("email")?.toLowerCase().trim();
  if (!email) return agentError(400, "email query parameter is required.");

  const db = await getDb();
  const [account] = await db
    .select({ id: users.id, email: users.email, role: users.role, createdAt: users.createdAt })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (!account) return agentError(404, "No account with that email.");

  const [subscription] = await db
    .select({
      status: subscriptions.status,
      currentPeriodEnd: subscriptions.currentPeriodEnd,
      cancelAtPeriodEnd: subscriptions.cancelAtPeriodEnd,
      planName: plans.name,
    })
    .from(subscriptions)
    .leftJoin(plans, eq(plans.id, subscriptions.planId))
    .where(eq(subscriptions.userId, account.id))
    .orderBy(desc(subscriptions.createdAt))
    .limit(1);

  return Response.json({
    account: {
      id: account.id,
      email: account.email,
      role: account.role,
      memberSince: account.createdAt.toISOString().slice(0, 10),
    },
    subscription: subscription
      ? {
          status: subscription.status,
          plan: subscription.planName,
          renewsOrEndsOn: subscription.currentPeriodEnd?.toISOString().slice(0, 10) ?? null,
          cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
        }
      : null,
    note:
      "Read-only summary. Support cannot change billing state through this API, and no certificate, recording or payment data is exposed.",
  });
}
