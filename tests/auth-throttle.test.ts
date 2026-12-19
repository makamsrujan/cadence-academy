import { beforeEach, describe, expect, it } from "vitest";
import { resetRateLimits } from "@/lib/rate-limit";
import {
  checkRegistrationThrottle,
  checkSignInThrottle,
  clientAddress,
  throttleKey,
  throttleMessage,
} from "@/lib/auth/throttle";

function headers(values: Record<string, string>) {
  return { get: (name: string) => values[name.toLowerCase()] ?? null };
}

describe("sign-in throttling", () => {
  beforeEach(() => {
    resetRateLimits();
  });

  it("allows the first attempts and then locks the identity out", () => {
    const email = "student@example.com";
    const decisions = Array.from({ length: 8 }, () => checkSignInThrottle(email, "203.0.113.7"));
    expect(decisions.every((decision) => decision.allowed)).toBe(true);

    const blocked = checkSignInThrottle(email, "203.0.113.7");
    expect(blocked.allowed).toBe(false);
    if (!blocked.allowed) expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("throttles an unknown email exactly like a registered one", () => {
    const attempts = (email: string) => {
      resetRateLimits();
      return Array.from({ length: 9 }, () => checkSignInThrottle(email, "198.51.100.9"));
    };

    const known = attempts("registered@example.com");
    const unknown = attempts("nobody@example.com");

    // Same number allowed, same number blocked: the limiter leaks no account existence.
    expect(known.map((decision) => decision.allowed)).toEqual(unknown.map((decision) => decision.allowed));
    expect(known.at(-1)?.allowed).toBe(false);
    expect(unknown.at(-1)?.allowed).toBe(false);
  });

  it("limits one address across many accounts", () => {
    const address = "192.0.2.44";
    let blockedAt = -1;
    for (let index = 0; index < 40; index += 1) {
      const decision = checkSignInThrottle(`user${index}@example.com`, address);
      if (!decision.allowed) {
        blockedAt = index;
        break;
      }
    }
    // The per-address bucket is 30 attempts, so a spray is stopped well inside 40.
    expect(blockedAt).toBeGreaterThanOrEqual(30);
    expect(blockedAt).toBeLessThan(40);
  });

  it("still limits by identity when no client address is available", () => {
    const email = "no-address@example.com";
    for (let index = 0; index < 8; index += 1) {
      expect(checkSignInThrottle(email, null).allowed).toBe(true);
    }
    expect(checkSignInThrottle(email, null).allowed).toBe(false);
    // A different identity is unaffected by the first one's lockout.
    expect(checkSignInThrottle("other@example.com", null).allowed).toBe(true);
  });
});

describe("registration throttling", () => {
  beforeEach(() => {
    resetRateLimits();
  });

  it("limits repeated sign-ups from one address", () => {
    const address = "203.0.113.55";
    const decisions = Array.from({ length: 6 }, (_, index) =>
      checkRegistrationThrottle(`new${index}@example.com`, address),
    );
    expect(decisions.slice(0, 5).every((decision) => decision.allowed)).toBe(true);
    expect(decisions[5]?.allowed).toBe(false);
  });

  it("limits one email address across client addresses", () => {
    const email = "repeat@example.com";
    expect(checkRegistrationThrottle(email, "203.0.113.1").allowed).toBe(true);
    expect(checkRegistrationThrottle(email, "203.0.113.2").allowed).toBe(true);
    expect(checkRegistrationThrottle(email, "203.0.113.3").allowed).toBe(true);
    expect(checkRegistrationThrottle(email, "203.0.113.4").allowed).toBe(false);
  });
});

describe("throttle plumbing", () => {
  it("hashes keys so raw addresses are not held in memory", () => {
    const key = throttleKey("signin:id", "Student@Example.com");
    expect(key).not.toContain("student");
    expect(key).not.toContain("@");
    // Normalised, so casing cannot bypass a limit.
    expect(throttleKey("signin:id", "  STUDENT@example.com ")).toBe(key);
  });

  it("reads the first forwarded hop and falls back to x-real-ip", () => {
    expect(clientAddress(headers({ "x-forwarded-for": "198.51.100.4, 10.0.0.1" }))).toBe("198.51.100.4");
    expect(clientAddress(headers({ "x-real-ip": "198.51.100.5" }))).toBe("198.51.100.5");
    expect(clientAddress(headers({}))).toBeNull();
  });

  it("uses one message for lockout and never names the account", () => {
    const message = throttleMessage(37);
    expect(message).toMatch(/Too many attempts/);
    expect(message).toMatch(/37 second/);
    expect(message).not.toMatch(/account|password|email/i);
  });
});
