"use server";

import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import {
  auditLogs,
  gradeEntitlements,
  instruments,
  levels,
  studentProfiles,
} from "@/db/schema";
import { requireUser } from "@/server/session";

/**
 * Saves a learner-selected starting level. It does not grant a paid subscription,
 * confirm course availability, or certify the learner's examination eligibility.
 */
export async function enrolAction(formData: FormData) {
  const user = await requireUser("/app/onboarding");
  const db = await getDb();

  const familyId = String(formData.get("familyId") ?? "");
  const instrumentId = String(formData.get("instrumentId") ?? "");
  const levelId = String(formData.get("levelId") ?? "");

  if (!familyId || !instrumentId || !levelId) {
    redirect("/app/onboarding?error=Choose+a+qualification%2C+instrument+and+level.");
  }

  const [instrument] = await db.select().from(instruments).where(eq(instruments.id, instrumentId)).limit(1);
  const [level] = await db.select().from(levels).where(eq(levels.id, levelId)).limit(1);
  if (!instrument || !level || instrument.familyId !== familyId || level.familyId !== familyId) {
    redirect("/app/onboarding?error=That+combination+is+not+in+the+catalogue.");
  }

  if (instrument.verification !== "verified" || level.verification !== "verified") {
    redirect("/app/onboarding?error=That+catalogue+choice+is+still+pending+verification.");
  }
  const [existing] = await db.select().from(gradeEntitlements).where(and(
    eq(gradeEntitlements.userId, user.id),
    eq(gradeEntitlements.instrumentId, instrumentId),
    eq(gradeEntitlements.levelId, levelId),
  )).limit(1);
  if (existing && (existing.status !== "active" || existing.revokedAt)) {
    redirect("/app/onboarding?error=This+selection+is+not+currently+available.+Contact+support.");
  }
  const source = "enrolment" as const;

  await db
    .insert(gradeEntitlements)
    .values({
      userId: user.id,
      familyId,
      instrumentId,
      levelId,
      source,
      status: "active",
      grantedBy: null,
    })
    .onConflictDoNothing();

  await db
    .insert(studentProfiles)
    .values({ userId: user.id, primaryInstrumentId: instrumentId })
    .onConflictDoUpdate({
      target: studentProfiles.userId,
      set: { primaryInstrumentId: instrumentId, updatedAt: new Date() },
    });

  await db.insert(auditLogs).values({
    actorUserId: user.id,
    action: "grade_entitlement.granted",
    targetType: "level",
    targetId: levelId,
    metadata: { familyId, instrumentId, source },
  });

  redirect(`/app?enrolled=${encodeURIComponent(`${instrument.name} ${level.name}`)}`);
}

export async function updateProfileAction(formData: FormData) {
  const user = await requireUser("/app/settings");
  const db = await getDb();
  const displayName = String(formData.get("displayName") ?? "").slice(0, 120);
  const timezone = String(formData.get("timezone") ?? "UTC").slice(0, 64);
  const weeklyGoal = Number(formData.get("weeklyGoalMinutes") ?? 0);
  const practiceReminders = formData.get("practiceReminders") === "on";
  const marketingOptIn = formData.get("marketingOptIn") === "on";
  const aiTutorConsent = formData.get("aiTutorConsent") === "on";
  const voiceInputConsent = formData.get("voiceInputConsent") === "on";

  await db
    .insert(studentProfiles)
    .values({
      userId: user.id,
      displayName,
      timezone,
      weeklyGoalMinutes: Number.isFinite(weeklyGoal) && weeklyGoal > 0 ? weeklyGoal : null,
      practiceReminders,
      marketingOptIn,
      aiTutorConsent,
      voiceInputConsent,
    })
    .onConflictDoUpdate({
      target: studentProfiles.userId,
      set: {
        displayName,
        timezone,
        weeklyGoalMinutes: Number.isFinite(weeklyGoal) && weeklyGoal > 0 ? weeklyGoal : null,
        practiceReminders,
        marketingOptIn,
        aiTutorConsent,
        voiceInputConsent,
        updatedAt: new Date(),
      },
    });

  redirect("/app/settings?saved=1");
}
