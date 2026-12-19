import "server-only";
import { and, eq, gt, isNull } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createHash } from "node:crypto";
import { getDb } from "@/db/client";
import { sessions, users } from "@/db/schema";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import {
  SESSION_COOKIE,
  SESSION_TTL_DAYS,
  createSessionToken,
  hashSessionToken,
  sessionExpiry,
  type SessionUser,
} from "@/lib/auth/session";
import { can, type Permission } from "@/lib/auth/rbac";

export async function getCurrentUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const db = await getDb();
  const tokenHash = hashSessionToken(token);
  const [row] = await db
    .select({
      id: users.id,
      email: users.email,
      fullName: users.fullName,
      role: users.role,
      createdAt: users.createdAt,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(
      and(
        eq(sessions.tokenHash, tokenHash),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, new Date()),
        isNull(users.deletedAt),
      ),
    )
    .limit(1);

  return row ?? null;
}

export async function requireUser(next = "/app"): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/signin?next=${encodeURIComponent(next)}`);
  return user;
}

export async function requirePermission(permission: Permission): Promise<SessionUser> {
  const user = await requireUser("/admin");
  if (!can(user.role, permission)) redirect("/app?error=forbidden");
  return user;
}

export async function signIn(email: string, password: string): Promise<{ ok: boolean; error?: string }> {
  const db = await getDb();
  const normalized = email.trim().toLowerCase();
  const [user] = await db.select().from(users).where(eq(users.email, normalized)).limit(1);
  if (!user || user.deletedAt) return { ok: false, error: "Email or password is incorrect." };

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) return { ok: false, error: "Email or password is incorrect." };

  const { token, tokenHash } = createSessionToken();
  const headerList = await headers();
  await db.insert(sessions).values({
    userId: user.id,
    tokenHash,
    userAgent: headerList.get("user-agent")?.slice(0, 400),
    expiresAt: sessionExpiry(),
  });
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));

  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_DAYS * 24 * 60 * 60,
  });
  return { ok: true };
}

export async function registerUser(input: {
  email: string;
  password: string;
  fullName: string;
  countryCode?: string;
  acceptedTerms: boolean;
}): Promise<{ ok: boolean; error?: string; userId?: string }> {
  if (!input.acceptedTerms) return { ok: false, error: "Please accept the terms and privacy notice." };
  const db = await getDb();
  const normalized = input.email.trim().toLowerCase();
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, normalized)).limit(1);
  if (existing) return { ok: false, error: "An account with this email already exists." };

  const [created] = await db
    .insert(users)
    .values({
      email: normalized,
      passwordHash: await hashPassword(input.password),
      fullName: input.fullName.trim(),
      countryCode: input.countryCode?.slice(0, 2).toUpperCase(),
      role: "student",
    })
    .returning({ id: users.id });

  return { ok: true, userId: created.id };
}

export async function signOut(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    const db = await getDb();
    await db
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(eq(sessions.tokenHash, hashSessionToken(token)));
  }
  store.delete(SESSION_COOKIE);
}

export function fingerprint(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 16);
}
