import { createHash, randomBytes } from "node:crypto";

export const SESSION_COOKIE = "cadence_session";
export const SESSION_TTL_DAYS = 30;

export type SessionUser = {
  id: string;
  email: string;
  fullName: string;
  role: "student" | "guardian" | "reviewer" | "support" | "admin" | "agent";
  createdAt: Date;
};

export function createSessionToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashSessionToken(token) };
}

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function sessionExpiry(from: Date = new Date()): Date {
  return new Date(from.getTime() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);
}

export function cookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSeconds,
  };
}
