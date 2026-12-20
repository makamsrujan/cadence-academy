"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { agentApiKeys, agentWebhookEndpoints, auditLogs } from "@/db/schema";
import { generateAgentKey } from "@/server/agent-auth";
import { dispatchAgentEvents, generateWebhookSecret } from "@/server/agent-webhooks";
import { AGENT_SCOPES } from "@/lib/agent/scopes";
import { isFounder } from "@/lib/billing/founder";
import { requireUser } from "@/server/session";

async function requireAdmin(next: string) {
  const user = await requireUser(next);
  if (!isFounder(user)) {
    redirect(`/app?error=${encodeURIComponent("Only the configured founder can manage agent access.")}`);
  }
  return user;
}

export async function createAgentKeyAction(_state: { secret?: string; error?: string }, formData: FormData): Promise<{ secret?: string; error?: string }> {
  const user = await requireAdmin("/admin/agents");
  const name = String(formData.get("name") ?? "").slice(0, 80).trim();
  const agentName = String(formData.get("agentName") ?? "").slice(0, 80).trim();
  const scopes = AGENT_SCOPES.filter((scope) => formData.get(`scope:${scope}`) === "on");
  const rateLimitPerMinute = Math.max(1, Math.min(600, Number(formData.get("rateLimitPerMinute") ?? 60)));

  if (!name || !agentName) return { error: "A key name and agent name are required." };
  if (scopes.length === 0) return { error: "Choose at least one scope." };
  if (!Number.isInteger(rateLimitPerMinute)) return { error: "Enter a whole-number request limit." };

  const { key, keyPrefix, keyHash } = generateAgentKey();
  const db = await getDb();

  await db.insert(agentApiKeys).values({
    name,
    agentName,
    keyPrefix,
    keyHash,
    scopes,
    rateLimitPerMinute,
    createdBy: user.id,
  });

  await db.insert(auditLogs).values({
    actorUserId: user.id,
    action: "agent.key.created",
    targetType: "agent_api_key",
    targetId: keyPrefix,
    metadata: { scopes, rateLimitPerMinute },
  });

  // Returned only in the action response, never in a URL or persisted in plaintext.
  revalidatePath("/admin/agents");
  return { secret: key };
}

export async function revokeAgentKeyAction(formData: FormData) {
  const user = await requireAdmin("/admin/agents");
  const keyId = String(formData.get("keyId") ?? "");

  const db = await getDb();
  await db.update(agentApiKeys).set({ revokedAt: new Date() }).where(eq(agentApiKeys.id, keyId));
  await db.insert(auditLogs).values({
    actorUserId: user.id,
    action: "agent.key.revoked",
    targetType: "agent_api_key",
    targetId: keyId,
  });

  redirect("/admin/agents?revoked=1");
}

export async function createAgentEndpointAction(_state: { secret?: string; error?: string }, formData: FormData): Promise<{ secret?: string; error?: string }> {
  const user = await requireAdmin("/admin/agents");
  const name = String(formData.get("name") ?? "").slice(0, 80).trim();
  const url = String(formData.get("url") ?? "").trim();
  const events = String(formData.get("events") ?? "*")
    .split(",")
    .map((event) => event.trim())
    .filter(Boolean);

  if (!name || !url.startsWith("https://")) {
    return { error: "An endpoint needs a name and an HTTPS URL." };
  }

  const secret = generateWebhookSecret();
  const db = await getDb();
  await db.insert(agentWebhookEndpoints).values({ name, url, secret, events });

  await db.insert(auditLogs).values({
    actorUserId: user.id,
    action: "agent.endpoint.created",
    targetType: "agent_webhook_endpoint",
    targetId: url,
    metadata: { events },
  });

  revalidatePath("/admin/agents");
  return { secret };
}

export async function dispatchAgentEventsAction() {
  await requireAdmin("/admin/agents");
  const result = await dispatchAgentEvents(50);
  redirect(`/admin/agents?dispatched=${result.delivered}&failed=${result.failed}`);
}
