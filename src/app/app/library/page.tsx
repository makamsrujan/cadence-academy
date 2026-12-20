import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { contentLicenses, resources } from "@/db/schema";
import { requireUser } from "@/server/session";
import { getAccessContext } from "@/server/access";
import { isSubscriptionActive } from "@/lib/access";
import { isSafeExternalResource, permitsResource } from "@/lib/resource-rights";

export const dynamic = "force-dynamic";

export default async function LibraryPage() {
  const user = await requireUser("/app/library");
  const access = await getAccessContext(user);
  if (!isSubscriptionActive(access.subscription)) return <div className="card"><h1>Resource library</h1><p>An active subscription is required to access the educational library.</p><Link href="/app/subscription" className="btn">View plans</Link></div>;
  const db = await getDb();

  const rows = await db
    .select({
      id: resources.id,
      title: resources.title,
      kind: resources.kind,
      summary: resources.summary,
      status: resources.status,
      externalUrl: resources.externalUrl,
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
    .where(eq(resources.status, "published"))
    .orderBy(desc(resources.createdAt))
    .limit(100);

  const permitted = rows.filter((row) => permitsResource(row, row.externalUrl ? "link" : "view") && (!row.externalUrl || isSafeExternalResource(row.externalUrl)));
  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Resources</div>
          <h1 style={{ fontSize: "2.1rem", marginTop: "0.3rem" }}>Resource library</h1>
        </div>
      </div>

      <div className="notice" style={{ marginBottom: "1.5rem" }}>
        <strong>Rights first.</strong> Official Trinity books, graded repertoire and commercial
        recordings are not reproduced here. Resources appear only when the academy owns them or holds
        a licence that permits distribution; download buttons are disabled when a licence does not
        allow it.
      </div>

      {permitted.length === 0 ? (
        <div className="card flat">
          <h3>No approved resources yet</h3>
          <p className="small muted" style={{ maxWidth: "62ch", marginBottom: 0 }}>
            Grade-specific workbooks, notation and aural material appear after licence review. The
            library is intentionally empty rather than populated with unlicensed PDFs.
          </p>
        </div>
      ) : (
        <table className="data">
          <thead>
            <tr>
              <th>Resource</th>
              <th>Type</th>
              <th>Licence</th>
              <th>Access</th>
            </tr>
          </thead>
          <tbody>
            {permitted.map((row) => (
              <tr key={row.id}>
                <td>
                  <strong>{row.title}</strong>
                  {row.summary && <div className="small muted">{row.summary}</div>}
                </td>
                <td className="small">{row.kind}</td>
                <td className="small">
                  {row.licenceType ?? "unrecorded"}
                  <div className="muted">{row.rightsHolder ?? ""}</div>
                </td>
                <td className="small">
                  {row.externalUrl ? (
                    <a href={row.externalUrl} target="_blank" rel="noreferrer noopener">
                      External link &nearr;
                    </a>
                  ) : row.downloadAllowed ? (
                    <Link href={`/app/library/${row.id}`}>Open</Link>
                  ) : (
                    <span className="muted">In-app view only</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="small muted" style={{ marginTop: "1rem" }}>
        Need a specific book? Ask support - we can often link to an authorised retailer instead.
      </p>
    </>
  );
}
