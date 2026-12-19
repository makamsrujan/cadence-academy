import { describe, expect, it } from "vitest";
import { hashPassword, passwordProblems, verifyPassword } from "@/lib/auth/password";
import { ROLE_PERMISSIONS, can, isStaff } from "@/lib/auth/rbac";
import { createSessionToken, hashSessionToken, sessionExpiry, SESSION_TTL_DAYS } from "@/lib/auth/session";

describe("password hashing", () => {
  it("verifies the correct password", async () => {
    const hash = await hashPassword("CorrectHorse9");
    expect(await verifyPassword("CorrectHorse9", hash)).toBe(true);
  });

  it("rejects an incorrect password", async () => {
    const hash = await hashPassword("CorrectHorse9");
    expect(await verifyPassword("CorrectHorse8", hash)).toBe(false);
  });

  it("produces a different hash per call (salted)", async () => {
    const a = await hashPassword("CorrectHorse9");
    const b = await hashPassword("CorrectHorse9");
    expect(a).not.toBe(b);
  });

  it("never stores the plaintext password", async () => {
    const hash = await hashPassword("CorrectHorse9");
    expect(hash).not.toContain("CorrectHorse9");
    expect(hash.startsWith("scrypt$")).toBe(true);
  });

  it("rejects malformed stored hashes instead of throwing", async () => {
    expect(await verifyPassword("x", "")).toBe(false);
    expect(await verifyPassword("x", "bcrypt$abc$def")).toBe(false);
    expect(await verifyPassword("x", "scrypt$only-salt")).toBe(false);
  });

  it("rejects weak passwords at registration", () => {
    expect(passwordProblems("short1")).not.toEqual([]);
    expect(passwordProblems("allletters")).not.toEqual([]);
    expect(passwordProblems("1234567890")).not.toEqual([]);
    expect(passwordProblems("Password123")).not.toEqual([]);
    expect(passwordProblems("Cadence2026")).toEqual([]);
  });
});

describe("session tokens", () => {
  it("stores only a hash of the token", () => {
    const { token, tokenHash } = createSessionToken();
    expect(token).not.toBe(tokenHash);
    expect(hashSessionToken(token)).toBe(tokenHash);
    expect(tokenHash).toHaveLength(64);
  });

  it("issues unique tokens", () => {
    const first = createSessionToken().token;
    const second = createSessionToken().token;
    expect(first).not.toBe(second);
  });

  it("expires after the configured window", () => {
    const from = new Date("2026-01-01T00:00:00Z");
    expect(sessionExpiry(from).getTime() - from.getTime()).toBe(SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);
  });
});

describe("role-based permissions", () => {
  it("gives students no staff permissions", () => {
    expect(can("student", "content:publish")).toBe(false);
    expect(can("student", "certificate:review")).toBe(false);
    expect(can("student", "subscriber:read")).toBe(false);
    expect(can("student", "catalogue:read")).toBe(true);
  });

  it("prevents support from reviewing certificates or publishing content", () => {
    expect(can("support", "certificate:review")).toBe(false);
    expect(can("support", "content:publish")).toBe(false);
    expect(can("support", "subscriber:read")).toBe(true);
  });

  it("lets reviewers read syllabus and review content but not publish", () => {
    expect(can("reviewer", "content:review")).toBe(true);
    expect(can("reviewer", "syllabus:read")).toBe(true);
    expect(can("reviewer", "content:publish")).toBe(false);
    expect(can("reviewer", "billing:manage")).toBe(false);
  });

  it("gives administrators the full operational set", () => {
    for (const permission of ["content:publish", "syllabus:approve", "billing:manage", "system:health"] as const) {
      expect(can("admin", permission)).toBe(true);
    }
  });

  it("gives service accounts no implicit permissions", () => {
    expect(ROLE_PERMISSIONS.agent).toEqual([]);
    expect(can("agent", "catalogue:read")).toBe(false);
  });

  it("returns false for an absent role", () => {
    expect(can(undefined, "catalogue:read")).toBe(false);
  });

  it("classifies staff roles", () => {
    expect(isStaff("admin")).toBe(true);
    expect(isStaff("reviewer")).toBe(true);
    expect(isStaff("support")).toBe(true);
    expect(isStaff("student")).toBe(false);
    expect(isStaff("agent")).toBe(false);
  });
});
