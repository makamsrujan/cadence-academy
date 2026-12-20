import "server-only";
import { randomBytes } from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import { agentApiKeys, agentEvents, agentWebhookEndpoints } from "@/db/schema";
import { signAgentPayload } from "@/lib/agent/signature";
import { FLAG_KEYS, isFlagEnabled } from "@/lib/features";

export function generateWebhookSecret(): string {
  return `whsec_${randomBytes(24).toString("base64url")}`;
}

export { signAgentPayload } from "@/lib/agent/signature";

/**
 * Queues an event for every endpoint subscribed to it. Delivery is attempted by
 * `dispatchAgentEvents`; a failed delivery stays pending with the error recorded.
 */
export async function enqueueAgentEvent(type: string, payload: Record<string, unknown>) {
  const db = await getDb();
  const endpoints = await db
    .select()
    .from(agentWebhookEndpoints)
    .where(eq(agentWebhookEndpoints.active, true));

  const targets = endpoints.filter((endpoint) => endpoint.events.includes(type) || endpoint.events.includes("*"));
  if (targets.length === 0) return { queued: 0 };

  await db.insert(agentEvents).values(
    targets.map((endpoint) => ({
      type,
      payload,
      endpointId: endpoint.id,
      status: "pending",
    })),
  );

  return { queued: targets.length };
}

export type DispatchResult = { attempted: number; delivered: number; failed: number };

/**
 * Delivers pending events. Idempotent per attempt counter; after three failures
 * the event is parked as failed so a broken endpoint cannot loop forever.
 */
export async function dispatchAgentEvents(limit = 20): Promise<DispatchResult> {
  const db = await getDb();
  if (await isFlagEnabled(db, FLAG_KEYS.opsEmergencyStop)) return { attempted: 0, delivered: 0, failed: 0 };
  const pending = await db
    .select()
    .from(agentEvents)
    .where(inArray(agentEvents.status, ["pending", "retrying"]))
    .limit(limit);

  if (pending.length === 0) return { attempted: 0, delivered: 0, failed: 0 };

  const endpointIds = [...new Set(pending.map((event) => event.endpointId).filter(Boolean))] as string[];
  const endpoints = endpointIds.length
    ? await db.select().from(agentWebhookEndpoints).where(inArray(agentWebhookEndpoints.id, endpointIds))
    : [];
  const endpointById = new Map(endpoints.map((endpoint) => [endpoint.id, endpoint]));

  let delivered = 0;
  let failed = 0;
  let attempted = 0;

  for (const event of pending) {
    if (await isFlagEnabled(db, FLAG_KEYS.opsEmergencyStop)) break;
    attempted += 1;
    const endpoint = event.endpointId ? endpointById.get(event.endpointId) : undefined;
    if (!endpoint || !endpoint.active) {
      await db
        .update(agentEvents)
        .set({ status: "failed", lastError: "endpoint missing or inactive", attempts: event.attempts + 1 })
        .where(eq(agentEvents.id, event.id));
      failed += 1;
      continue;
    }

    const body = JSON.stringify({
      id: event.id,
      type: event.type,
      createdAt: event.createdAt.toISOString(),
      payload: event.payload,
    });
    const timestamp = Math.floor(Date.now() / 1000);

    try {
      const response = await fetch(endpoint.url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-academy-signature": signAgentPayload(endpoint.secret, timestamp, body),
        },
        body,
        signal: AbortSignal.timeout(8000),
      });

      if (!response.ok) throw new Error(`endpoint responded ${response.status}`);

      await db
        .update(agentEvents)
        .set({ status: "delivered", deliveredAt: new Date(), attempts: event.attempts + 1, lastError: null })
        .where(eq(agentEvents.id, event.id));
      delivered += 1;
    } catch (error) {
      const attempts = event.attempts + 1;
      await db
        .update(agentEvents)
        .set({
          status: attempts >= 3 ? "failed" : "retrying",
          attempts,
          lastError: error instanceof Error ? error.message.slice(0, 300) : "unknown error",
        })
        .where(eq(agentEvents.id, event.id));
      failed += 1;
    }
  }

  return { attempted, delivered, failed };
}

export async function listAgentEndpoints() {
  const db = await getDb();
  return db.select().from(agentWebhookEndpoints).orderBy(agentWebhookEndpoints.createdAt);
}

export async function listRecentAgentEvents(limit = 25) {
  const db = await getDb();
  return db
    .select({
      id: agentEvents.id,
      type: agentEvents.type,
      status: agentEvents.status,
      attempts: agentEvents.attempts,
      lastError: agentEvents.lastError,
      createdAt: agentEvents.createdAt,
      deliveredAt: agentEvents.deliveredAt,
    })
    .from(agentEvents)
    .orderBy(desc(agentEvents.createdAt))
    .limit(limit);
}

export async function listAgentKeys() {
  const db = await getDb();
  return db
    .select({
      id: agentApiKeys.id,
      name: agentApiKeys.name,
      agentName: agentApiKeys.agentName,
      keyPrefix: agentApiKeys.keyPrefix,
      scopes: agentApiKeys.scopes,
      rateLimitPerMinute: agentApiKeys.rateLimitPerMinute,
      createdAt: agentApiKeys.createdAt,
      lastUsedAt: agentApiKeys.lastUsedAt,
      revokedAt: agentApiKeys.revokedAt,
    })
    .from(agentApiKeys)
    .orderBy(agentApiKeys.createdAt);
}

export async function revokeAgentKey(keyId: string) {
  const db = await getDb();
  await db
    .update(agentApiKeys)
    .set({ revokedAt: new Date() })
    .where(and(eq(agentApiKeys.id, keyId)));
}
