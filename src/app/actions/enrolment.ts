"use server";

import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import {
  accessRules,
  auditLogs,
  certificates,
  gradeEntitlements,
  instruments,
  levels,
  studentProfiles,
} from "@/db/schema";
import { requireUser } from "@/server/session";

/**
 * Enrols the signed-in learner in a level, enforcing the platform access policy
 * on the server. Entry-point levels are granted immediately; everything else
 * needs an approved certificate for the level named by the rule.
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

  const [rule] = await db
    .select()
    .from(accessRules)
    .where(and(eq(accessRules.levelId, levelId), eq(accessRules.familyId, familyId)))
    .limit(1);

  const previousLevelId = (rule?.config as { previousLevelId?: string } | null)?.previousLevelId;
  let source: "enrolment" | "certificate" = "enrolment";

  if (!rule?.isEntryPoint) {
    if (!previousLevelId) {
      redirect(
        "/app/onboarding?error=This+qualification+does+not+follow+the+standard+grade+progression.+Upload+a+certificate+and+our+team+will+review+eligibility.",
      );
    }
    const [approved] = await db
      .select({ id: certificates.id })
      .from(certificates)
      .where(
        and(
          eq(certificates.userId, user.id),
          eq(certificates.levelId, previousLevelId),
          eq(certificates.instrumentId, instrumentId),
          eq(certificates.status, "approved"),
        ),
      )
      .limit(1);

    if (!approved) {
      const [previousLevel] = await db.select().from(levels).where(eq(levels.id, previousLevelId)).limit(1);
      redirect(
        `/app/certificates?error=${encodeURIComponent(
          `Upload your ${previousLevel?.name ?? "previous grade"} certificate for ${instrument.name} to request access to ${level.name}.`,
        )}`,
      );
    }
    source = "certificate";
  }

  await db
    .insert(gradeEntitlements)
    .values({
      userId: user.id,
      familyId,
      instrumentId,
      levelId,
      source,
      status: "active",
      grantedBy: source === "enrolment" ? null : user.id,
    })
    .onConflictDoUpdate({
      target: [gradeEntitlements.userId, gradeEntitlements.instrumentId, gradeEntitlements.levelId],
      set: { status: "active", revokedAt: null },
    });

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
