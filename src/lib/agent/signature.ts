import { createHmac } from "node:crypto";

/**
 * Outbound agent webhook signature. Same scheme as the billing webhook:
 * `t=<unix seconds>,v1=<hex hmac of "timestamp.body">`, so receivers can reject
 * replays and tampered bodies with one code path.
 */
export function signAgentPayload(secret: string, timestamp: number, body: string): string {
  const digest = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
  return `t=${timestamp},v1=${digest}`;
}
