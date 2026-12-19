import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { auditLogs, certificates } from "@/db/schema";
import { can } from "@/lib/auth/rbac";
import { getCurrentUser } from "@/server/session";
import { readPrivateFile } from "@/server/storage";

/**
 * Certificate files are never public. Access requires either ownership or the
 * certificate review permission, and every read is written to the audit log.
 */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const { id } = await context.params;
  const db = await getDb();
  const [row] = await db
    .select({
      userId: certificates.userId,
      storagePath: certificates.storagePath,
      mimeType: certificates.mimeType,
      status: certificates.status,
    })
    .from(certificates)
    .where(eq(certificates.id, id))
    .limit(1);

  if (!row || row.status === "deleted" || !row.storagePath) {
    return NextResponse.json({ error: "Certificate not found." }, { status: 404 });
  }

  const isOwner = row.userId === user.id;
  const isReviewer = can(user.role, "certificate:review") && user.role !== "support";
  if (!isOwner && !isReviewer) {
    return NextResponse.json({ error: "Not permitted." }, { status: 403 });
  }

  let bytes: Uint8Array;
  try {
    bytes = await readPrivateFile(row.storagePath);
  } catch {
    return NextResponse.json({ error: "Stored file is unavailable." }, { status: 410 });
  }

  await db.insert(auditLogs).values({
    actorUserId: user.id,
    action: isOwner ? "certificate.file.read_own" : "certificate.file.read_review",
    targetType: "certificate",
    targetId: id,
  });

  const body = new Uint8Array(bytes);
  return new NextResponse(body, {
    headers: {
      "content-type": row.mimeType ?? "application/octet-stream",
      "content-disposition": "inline",
      "cache-control": "private, no-store",
    },
  });
}
