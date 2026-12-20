"use server";

import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import {
  auditLogs,
  certificateReviews,
  certificates,
  gradeEntitlements,
  instruments,
  levels,
} from "@/db/schema";
import { validateDecision, type CertificateDecision } from "@/lib/certificates/state";
import { can } from "@/lib/auth/rbac";
import { deletePrivateFile, savePrivateFile } from "@/server/storage";
import { requireUser } from "@/server/session";

export async function uploadCertificateAction(formData: FormData) {
  const user = await requireUser("/app/certificates");
  if (process.env.PREVIEW_MODE === "true") redirect("/app/certificates?error=Certificate+uploads+are+disabled+in+the+preview.");
  const familyId = String(formData.get("familyId") ?? "");
  const instrumentId = String(formData.get("instrumentId") ?? "");
  const levelId = String(formData.get("levelId") ?? "");
  const examSessionDate = String(formData.get("examSessionDate") ?? "");
  const result = String(formData.get("result") ?? "");
  const file = formData.get("file");

  if (!familyId || !instrumentId || !levelId) {
    redirect("/app/certificates?error=Choose+the+qualification%2C+instrument+and+grade+on+the+certificate.");
  }
  if (!(file instanceof File) || file.size === 0) {
    redirect("/app/certificates?error=Attach+your+certificate+as+a+PDF%2C+PNG+or+JPEG.");
  }

  const db = await getDb();
  const [instrument] = await db.select().from(instruments).where(eq(instruments.id, instrumentId)).limit(1);
  const [level] = await db.select().from(levels).where(eq(levels.id, levelId)).limit(1);
  if (!instrument || !level || instrument.familyId !== familyId || level.familyId !== familyId) {
    redirect("/app/certificates?error=That+qualification%2C+instrument+and+grade+do+not+match.");
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  let stored: { storagePath: string; checksum: string; mimeType: string };
  try {
    stored = await savePrivateFile({ scope: "certificates", ownerId: user.id, bytes });
  } catch (error) {
    redirect(`/app/certificates?error=${encodeURIComponent((error as Error).message)}`);
  }

  const [certificate] = await db
    .insert(certificates)
    .values({
      userId: user.id,
      familyId,
      instrumentId,
      levelId,
      examSessionDate: examSessionDate || null,
      result: result || null,
      storagePath: stored.storagePath,
      mimeType: stored.mimeType,
      checksum: stored.checksum,
      status: "pending_review",
    })
    .returning({ id: certificates.id });

  await db.insert(auditLogs).values({
    actorUserId: user.id,
    action: "certificate.uploaded",
    targetType: "certificate",
    targetId: certificate.id,
    metadata: { familyId, instrumentId, levelId },
  });

  redirect("/app/certificates?uploaded=1");
}

export async function deleteCertificateAction(formData: FormData) {
  const user = await requireUser("/app/certificates");
  const certificateId = String(formData.get("certificateId") ?? "");
  const db = await getDb();

  const [certificate] = await db
    .select()
    .from(certificates)
    .where(and(eq(certificates.id, certificateId), eq(certificates.userId, user.id)))
    .limit(1);
  if (!certificate) redirect("/app/certificates");

  if (certificate.storagePath) await deletePrivateFile(certificate.storagePath);
  await db
    .update(certificates)
    .set({ status: "deleted", deletedAt: new Date(), storagePath: null })
    .where(eq(certificates.id, certificateId));

  await db.insert(auditLogs).values({
    actorUserId: user.id,
    action: "certificate.deleted",
    targetType: "certificate",
    targetId: certificateId,
  });

  redirect("/app/certificates?deleted=1");
}

export async function reviewCertificateAction(formData: FormData) {
  const reviewer = await requireUser("/admin/certificates");
  if (!can(reviewer.role, "certificate:review") || reviewer.role === "support") {
    redirect("/app?error=forbidden");
  }

  const certificateId = String(formData.get("certificateId") ?? "");
  const decision = String(formData.get("decision") ?? "") as CertificateDecision;
  const reason = String(formData.get("reason") ?? "").slice(0, 1000);

  const db = await getDb();
  const [certificate] = await db.select().from(certificates).where(eq(certificates.id, certificateId)).limit(1);
  if (!certificate) redirect("/admin/certificates?error=Certificate+not+found");

  const validation = validateDecision({
    status: certificate.status,
    decision,
    reason,
    actorType: "human",
    actorRole: reviewer.role === "admin" ? "admin" : "reviewer",
  });

  if (!validation.ok) {
    redirect(`/admin/certificates?error=${encodeURIComponent(validation.errors.join(" "))}`);
  }

  const nextStatus =
    decision === "approve" ? "approved" : decision === "reject" ? "rejected" : "resubmission_required";

  await db.update(certificates).set({ status: nextStatus }).where(eq(certificates.id, certificateId));
  await db.insert(certificateReviews).values({
    certificateId,
    reviewerId: reviewer.id,
    actorType: "human",
    decision,
    reason: reason || null,
  });

  if (decision === "approve" && certificate.instrumentId) {
    // The verified certificate unlocks the level it certifies plus the next level
    // whose access rule names it as the prerequisite.
    const grants = new Set<string>([certificate.levelId]);
    const allLevels = await db.select().from(levels).where(eq(levels.familyId, certificate.familyId));
    const certified = allLevels.find((level) => level.id === certificate.levelId);
    if (certified?.progressionRank !== null && certified?.progressionRank !== undefined) {
      const next = allLevels
        .filter(
          (level) =>
            level.kind === "grade" &&
            level.progressionRank !== null &&
            (level.progressionRank as number) > (certified.progressionRank as number),
        )
        .sort((a, b) => (a.progressionRank as number) - (b.progressionRank as number))[0];
      if (next) grants.add(next.id);
    }

    for (const levelId of grants) {
      await db
        .insert(gradeEntitlements)
        .values({
          userId: certificate.userId,
          familyId: certificate.familyId,
          instrumentId: certificate.instrumentId,
          levelId,
          source: "certificate",
          status: "active",
          certificateId,
          grantedBy: reviewer.id,
        })
        .onConflictDoUpdate({
          target: [
            gradeEntitlements.userId,
            gradeEntitlements.instrumentId,
            gradeEntitlements.levelId,
          ],
          set: { status: "active", revokedAt: null, certificateId, grantedBy: reviewer.id },
        });
    }
  }

  await db.insert(auditLogs).values({
    actorUserId: reviewer.id,
    action: `certificate.${decision}`,
    targetType: "certificate",
    targetId: certificateId,
    metadata: { reason },
  });

  redirect(`/admin/certificates?decided=${decision}`);
}
