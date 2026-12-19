import { listLicencesWithResources } from "@/server/admin";
import { requireUser } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function AdminResourcesPage() {
  await requireUser("/admin/resources");
  const { licences, resources } = await listLicencesWithResources();

  const licenceById = new Map(licences.map((licence) => [licence.id, licence]));
  const unlicensed = resources.filter((resource) => !resource.licenseId);

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Rights</div>
          <h1 style={{ fontSize: "2.1rem", marginTop: "0.3rem" }}>Licences and resources</h1>
        </div>
        <span className={`badge ${unlicensed.length ? "warn" : "ok"}`}>{unlicensed.length} without a licence</span>
      </div>

      <div className="notice" style={{ marginBottom: "1.25rem" }}>
        Only original, openly licensed, or written-permission material may be served to learners. Trinity
        books, graded repertoire, commercial scores and recordings are never uploaded - link to the
        publisher instead. A resource with no licence record is not servable to a paying learner.
      </div>

      <h2 style={{ fontSize: "1.25rem" }}>Licences</h2>
      {licences.length === 0 ? (
        <p className="small muted">
          No licences recorded. Add a rights record before any third-party resource is published.
        </p>
      ) : (
        <table className="data">
          <thead>
            <tr>
              <th>Rights holder</th>
              <th>Type</th>
              <th>Territory</th>
              <th>Validity</th>
              <th>Download</th>
              <th>Evidence</th>
            </tr>
          </thead>
          <tbody>
            {licences.map((licence) => (
              <tr key={licence.id}>
                <td>{licence.rightsHolder}</td>
                <td className="small">{licence.licenceType.replace("_", " ")}</td>
                <td className="small">{licence.territory}</td>
                <td className="small">
                  {licence.validFrom ?? "?"} to {licence.validTo ?? "open"}
                </td>
                <td className="small">{licence.downloadAllowed ? "permitted" : "view only"}</td>
                <td className="small">
                  {licence.evidenceUrl ? (
                    <a href={licence.evidenceUrl} target="_blank" rel="noreferrer">
                      document
                    </a>
                  ) : (
                    <span className="muted">missing</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2 style={{ fontSize: "1.25rem", marginTop: "1.75rem" }}>Resources</h2>
      {resources.length === 0 ? (
        <p className="small muted">
          No resources uploaded. Lesson notes are authored in the lesson record itself; this library is
          for PDFs, workbooks and external links.
        </p>
      ) : (
        <table className="data">
          <thead>
            <tr>
              <th>Title</th>
              <th>Kind</th>
              <th>Status</th>
              <th>Licence</th>
              <th>Location</th>
            </tr>
          </thead>
          <tbody>
            {resources.map((resource) => {
              const licence = resource.licenseId ? licenceById.get(resource.licenseId) : null;
              return (
                <tr key={resource.id}>
                  <td>{resource.title}</td>
                  <td className="small">{resource.kind}</td>
                  <td>
                    <span className={`badge ${resource.status === "published" ? "ok" : ""}`}>{resource.status}</span>
                  </td>
                  <td className="small">
                    {licence ? `${licence.rightsHolder} (${licence.licenceType})` : <span className="badge bad">none</span>}
                  </td>
                  <td className="small muted">
                    {resource.externalUrl ? "external link" : resource.storagePath ? "private storage" : "not stored"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}
