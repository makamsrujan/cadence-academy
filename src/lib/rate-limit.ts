type Bucket = { tokens: number; updatedAt: number };

const buckets = new Map<string, Bucket>();

/**
 * In-process token bucket. Adequate for a single instance and for tests; a
 * multi-instance deployment must swap this for Redis so limits are shared.
 */
export function rateLimit(
  key: string,
  options: { limit: number; windowSeconds: number },
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const now = Date.now();
  const windowMs = options.windowSeconds * 1000;
  const refillPerMs = options.limit / windowMs;
  const bucket = buckets.get(key) ?? { tokens: options.limit, updatedAt: now };

  const elapsed = now - bucket.updatedAt;
  const tokens = Math.min(options.limit, bucket.tokens + elapsed * refillPerMs);

  if (tokens < 1) {
    buckets.set(key, { tokens, updatedAt: now });
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil((1 - tokens) / (refillPerMs * 1000)),
    };
  }

  buckets.set(key, { tokens: tokens - 1, updatedAt: now });
  return { allowed: true, remaining: Math.floor(tokens - 1), retryAfterSeconds: 0 };
}

export function resetRateLimits(): void {
  buckets.clear();
}
