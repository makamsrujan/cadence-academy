import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { contentLicenses, resources, resourceLinks } from "@/db/schema";
import { isSubscriptionActive } from "@/lib/access";
import { getAccessContext } from "@/server/access";
import { requireUser } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function ResourceViewerPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("/app/library");
  const { id } = await params;
  const db = await getDb();

  const [row] = await db
    .select({
      id: resources.id,
      title: resources.title,
      kind: resources.kind,
      summary: resources.summary,
      pageCount: resources.pageCount,
      status: resources.status,
      externalUrl: resources.externalUrl,
      storagePath: resources.storagePath,
      licenceType: contentLicenses.licenceType,
      rightsHolder: contentLicenses.rightsHolder,
      downloadAllowed: contentLicenses.downloadAllowed,
      requiresAttribution: contentLicenses.requiresAttribution,
      terms: contentLicenses.terms,
    })
    .from(resources)
    .leftJoin(contentLicenses, eq(contentLicenses.id, resources.licenseId))
    .where(eq(resources.id, id))
    .limit(1);

  if (!row || row.status !== "published") notFound();

  const links = await db
    .select({ targetType: resourceLinks.targetType, targetId: resourceLinks.targetId })
    .from(resourceLinks)
    .where(eq(resourceLinks.resourceId, row.id));

  const ctx = await getAccessContext(user);
  const subscribed = isSubscriptionActive(ctx.subscription);

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Resource library</div>
          <h1 style={{ fontSize: "1.9rem", marginTop: "0.3rem" }}>
            {row.title}
          </h1>
        </div>
        {row.downloadAllowed ? <span className="badge ok">Download permitted</span> : <span className="badge">View only</span>}
      </div>

      <p className="small muted">
        <Link href="/app/library">Library</Link> / {row.kind}
        {row.pageCount ? ` · ${row.pageCount} pages` : ""}
      </p>

      {!subscribed && (
        <div className="alert" role="alert">
          An active subscription is required to open this resource.{" "}
          <Link href="/app/subscription">Choose a plan</Link>.
        </div>
      )}

      {row.summary && <p style={{ maxWidth: "68ch" }}>{row.summary}</p>}

      {row.externalUrl ? (
        <div className="card">
          <p style={{ marginBottom: "0.5rem" }}>This resource lives with its publisher, not on our servers.</p>
          <a className="btn small" href={row.externalUrl} target="_blank" rel="noreferrer noopener">
            Open externally
          </a>
        </div>
      ) : subscribed ? (
        <div className="card" style={{ padding: "0.5rem" }}>
          <object
            data={`/api/resources/${row.id}`}
            type="application/pdf"
            style={{ width: "100%", height: "78vh", borderRadius: 6, background: "#fff" }}
            aria-label={`${row.title} document`}
          >
            <p className="small">
              Your browser cannot embed PDFs.{" "}
              <a href={`/api/resources/${row.id}`} target="_blank" rel="noreferrer">
                Open the document in a new tab
              </a>
              .
            </p>
          </object>
        </div>
      ) : (
        <div className="card flat">
          <p className="small" style={{ marginBottom: 0 }}>
            The document is withheld because your subscription is not active. Nothing is cached in the
            page for a lapsed account.
          </p>
        </div>
      )}

      <div className="split" style={{ marginTop: "1.25rem" }}>
        <div className="card flat">
          <div className="eyebrow">Rights</div>
          <dl className="kv" style={{ marginTop: "0.4rem" }}>
            <div>
              <dt>Licence</dt>
              <dd>{row.licenceType?.replace("_", " ") ?? "unrecorded"}</dd>
            </div>
            <div>
              <dt>Rights holder</dt>
              <dd>{row.rightsHolder ?? "not recorded"}</dd>
            </div>
            <div>
              <dt>Download</dt>
              <dd>{row.downloadAllowed ? "permitted by licence" : "not permitted"}</dd>
            </div>
            {row.requiresAttribution && (
              <div>
                <dt>Attribution</dt>
                <dd>Required by the licence</dd>
              </div>
            )}
            {row.terms && (
              <div>
                <dt>Terms</dt>
                <dd className="small">{row.terms}</dd>
              </div>
            )}
          </dl>
          {row.downloadAllowed && subscribed && (
            <a
              className="btn small ghost"
              style={{ marginTop: "0.75rem", display: "inline-block" }}
              href={`/api/resources/${row.id}?download=1`}
            >
              Download permitted copy
            </a>
          )}
        </div>

        <div className="card flat">
          <div className="eyebrow">Linked study</div>
          {links.length === 0 ? (
            <p className="small muted" style={{ marginTop: "0.4rem" }}>
              Not yet linked to a lesson. Resources are mapped to a qualification, instrument, grade and
              lesson before students rely on them.
            </p>
          ) : (
            <ul className="list">
              {links.map((link) => (
                <li key={`${link.targetType}-${link.targetId}`} className="list-item">
                  <div>
                    <h4>{link.targetType}</h4>
                    <p className="small muted">{link.targetId.slice(0, 8)}…</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}
