import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { contentLicenses, resources } from "@/db/schema";
import { isSubscriptionActive } from "@/lib/access";
import { getAccessContext } from "@/server/access";
import { getCurrentUser } from "@/server/session";
import { readPrivateFile } from "@/server/storage";
import { permitsResource } from "@/lib/resource-rights";

/**
 * Resource bytes are served only to a subscriber with an active plan. The check
 * is server-side, so hiding a link in the UI is never the protection.
 */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const ctx = await getAccessContext(user);
  if (!isSubscriptionActive(ctx.subscription)) {
    return NextResponse.json({ error: "An active subscription is required." }, { status: 402 });
  }

  const { id } = await context.params;
  const db = await getDb();
  const [row] = await db
    .select({
      title: resources.title,
      storagePath: resources.storagePath,
      mimeType: resources.mimeType,
      status: resources.status,
      downloadAllowed: contentLicenses.downloadAllowed,
      licenceType: contentLicenses.licenceType,
      rightsHolder: contentLicenses.rightsHolder,
      territory: contentLicenses.territory,
      validFrom: contentLicenses.validFrom,
      validTo: contentLicenses.validTo,
      terms: contentLicenses.terms,
      evidenceUrl: contentLicenses.evidenceUrl,
    })
    .from(resources)
    .leftJoin(contentLicenses, eq(contentLicenses.id, resources.licenseId))
    .where(eq(resources.id, id))
    .limit(1);

  if (!row || row.status !== "published" || !row.storagePath) {
    return NextResponse.json({ error: "Resource not available." }, { status: 404 });
  }

  const wantsDownload = new URL(request.url).searchParams.get("download") === "1";
  if (!permitsResource(row, wantsDownload ? "download" : "view")) {
    return NextResponse.json({ error: "This resource is not available under its recorded licence." }, { status: 403 });
  }

  let bytes: Uint8Array;
  try {
    bytes = await readPrivateFile(row.storagePath);
  } catch {
    return NextResponse.json({ error: "Stored file is unavailable." }, { status: 410 });
  }

  const filename = `${row.title.replace(/[^a-zA-Z0-9-_ ]/g, "").slice(0, 60) || "resource"}.pdf`;
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "content-type": row.mimeType ?? "application/pdf",
      "content-disposition": wantsDownload ? `attachment; filename="${filename}"` : "inline",
      "cache-control": "private, no-store",
    },
  });
}
