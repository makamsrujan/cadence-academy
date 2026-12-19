"use server";

import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { auditLogs, practiceSessions } from "@/db/schema";
import { deletePrivateFile } from "@/server/storage";
import { requireUser } from "@/server/session";

/**
 * Deletes a retained recording from private storage and clears the path. The
 * analysis result is preserved (it contains no audio), and the deletion is
 * audited so the erasure is provable.
 */
export async function deleteRecordingAction(formData: FormData) {
  const user = await requireUser("/app/settings");
  const sessionId = String(formData.get("sessionId") ?? "");
  const db = await getDb();

  const [row] = await db
    .select({ id: practiceSessions.id, recordingPath: practiceSessions.recordingPath })
    .from(practiceSessions)
    .where(and(eq(practiceSessions.id, sessionId), eq(practiceSessions.userId, user.id)))
    .limit(1);

  if (!row) redirect("/app/settings?error=Recording not found.");

  if (row.recordingPath) await deletePrivateFile(row.recordingPath);

  await db
    .update(practiceSessions)
    .set({ recordingPath: null, recordingDeletedAt: new Date() })
    .where(eq(practiceSessions.id, sessionId));

  await db.insert(auditLogs).values({
    actorUserId: user.id,
    action: "practice.recording.deleted",
    targetType: "practice_session",
    targetId: sessionId,
  });

  redirect("/app/settings?deleted=1");
}
