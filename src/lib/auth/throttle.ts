import { createHash } from "node:crypto";
import { rateLimit } from "@/lib/rate-limit";

/**
 * Authentication throttling. Kept separate from the server action so the policy
 * is testable without a request context.
 *
 * Two buckets are consumed per attempt: one keyed on the identity (email) and one
 * on the client address. The identity bucket stops a single account being sprayed;
 * the address bucket stops one client trying many accounts. Both are consumed
 * whether or not the account exists, so the limiter itself never reveals whether
 * an email is registered.
 *
 * Known limitation: this is the in-process token bucket from src/lib/rate-limit.ts.
 * Behind a proxy the forwarded address must be overwritten by that proxy, and a
 * multi-instance deployment needs a shared store (Redis) for the limits to hold.
 */

export type ThrottleDecision =
  | { allowed: true; remaining: number }
  | { allowed: false; retryAfterSeconds: number };

const SIGN_IN_PER_IDENTITY = { limit: 8, windowSeconds: 300 };
const SIGN_IN_PER_ADDRESS = { limit: 30, windowSeconds: 300 };
const REGISTER_PER_ADDRESS = { limit: 5, windowSeconds: 3600 };
const REGISTER_PER_IDENTITY = { limit: 3, windowSeconds: 3600 };

/** Values are hashed so raw emails and addresses are not kept as map keys. */
export function throttleKey(kind: string, value: string): string {
  const digest = createHash("sha256").update(value.trim().toLowerCase()).digest("hex").slice(0, 24);
  return `${kind}:${digest}`;
}

/**
 * First hop of x-forwarded-for, else x-real-ip. Returns null when the deployment
 * exposes no client address, in which case only the identity bucket applies.
 */
export function clientAddress(headerList: { get(name: string): string | null }): string | null {
  const forwarded = headerList.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const real = headerList.get("x-real-ip")?.trim();
  return real ? real : null;
}

function worst(a: number, b: number): number {
  return Math.max(a, b);
}

export function checkSignInThrottle(email: string, address: string | null): ThrottleDecision {
  const identity = rateLimit(throttleKey("signin:id", email || "anonymous"), SIGN_IN_PER_IDENTITY);
  const byAddress = address
    ? rateLimit(throttleKey("signin:ip", address), SIGN_IN_PER_ADDRESS)
    : { allowed: true as const, remaining: SIGN_IN_PER_IDENTITY.limit, retryAfterSeconds: 0 };

  if (!identity.allowed || !byAddress.allowed) {
    return {
      allowed: false,
      retryAfterSeconds: worst(identity.retryAfterSeconds, byAddress.retryAfterSeconds),
    };
  }
  return { allowed: true, remaining: Math.min(identity.remaining, byAddress.remaining) };
}

export function checkRegistrationThrottle(email: string, address: string | null): ThrottleDecision {
  const identity = rateLimit(throttleKey("register:id", email || "anonymous"), REGISTER_PER_IDENTITY);
  const byAddress = address
    ? rateLimit(throttleKey("register:ip", address), REGISTER_PER_ADDRESS)
    : { allowed: true as const, remaining: REGISTER_PER_ADDRESS.limit, retryAfterSeconds: 0 };

  if (!identity.allowed || !byAddress.allowed) {
    return {
      allowed: false,
      retryAfterSeconds: worst(identity.retryAfterSeconds, byAddress.retryAfterSeconds),
    };
  }
  return { allowed: true, remaining: Math.min(identity.remaining, byAddress.remaining) };
}

/** Same wording for a registered and an unknown email: no account enumeration. */
export function throttleMessage(retryAfterSeconds: number): string {
  const seconds = Math.max(1, Math.ceil(retryAfterSeconds));
  return `Too many attempts. Try again in ${seconds} second${seconds === 1 ? "" : "s"}.`;
}
