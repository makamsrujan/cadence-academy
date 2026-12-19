import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { agentApiKeys, auditLogs } from "@/db/schema";
import { hasScope, type AgentScope } from "@/lib/agent/scopes";
import { rateLimit } from "@/lib/rate-limit";

export type AgentIdentity = {
  keyId: string;
  agentName: string;
  scopes: string[];
  keyPrefix: string;
};

export type AgentAuthResult =
  | { ok: true; agent: AgentIdentity }
  | { ok: false; status: number; error: string };

function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

export function generateAgentKey(): { key: string; keyPrefix: string; keyHash: string } {
  const secret = randomBytes(24).toString("base64url");
  const keyPrefix = `agt_${randomBytes(4).toString("hex")}`;
  const key = `${keyPrefix}.${secret}`;
  return { key, keyPrefix, keyHash: hashKey(key) };
}

export async function authenticateAgent(
  request: Request,
  requiredScope: AgentScope,
): Promise<AgentAuthResult> {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) {
    return { ok: false, status: 401, error: "Missing bearer token." };
  }
  const key = header.slice(7).trim();
  if (!key.startsWith("agt_") || !key.includes(".")) {
    return { ok: false, status: 401, error: "Malformed agent key." };
  }

  const keyPrefix = key.split(".")[0] ?? "";
  const db = await getDb();
  const [row] = await db
    .select()
    .from(agentApiKeys)
    .where(eq(agentApiKeys.keyPrefix, keyPrefix))
    .limit(1);

  if (!row) return { ok: false, status: 401, error: "Unknown agent key." };
  if (row.revokedAt) return { ok: false, status: 401, error: "Agent key revoked." };
  if (row.keyHash !== hashKey(key)) return { ok: false, status: 401, error: "Unknown agent key." };

  if (!hasScope(row.scopes, requiredScope)) {
    return { ok: false, status: 403, error: `Key does not carry the ${requiredScope} scope.` };
  }

  const limit = rateLimit(`agent:${row.id}`, {
    limit: row.rateLimitPerMinute,
    windowSeconds: 60,
  });
  if (!limit.allowed) {
    return { ok: false, status: 429, error: "Agent rate limit exceeded." };
  }

  await db.update(agentApiKeys).set({ lastUsedAt: new Date() }).where(eq(agentApiKeys.id, row.id));
  await db.insert(auditLogs).values({
    actorAgentKeyId: row.id,
    actorLabel: row.agentName,
    action: "agent.request",
    targetType: "scope",
    targetId: requiredScope,
  });

  return {
    ok: true,
    agent: {
      keyId: row.id,
      agentName: row.agentName,
      scopes: row.scopes,
      keyPrefix: row.keyPrefix,
    },
  };
}

export function agentError(status: number, error: string) {
  return Response.json({ error }, { status });
}
