import Link from "next/link";
import {
  decideRevisionAction,
  recordRevisionAction,
  verifySyllabusDocumentAction,
} from "@/app/actions/admin";
import { createSyllabusDocumentAction } from "@/app/actions/syllabus";
import { listSyllabusDocuments } from "@/server/admin";
import { listCatalogueOptions } from "@/server/syllabus";
import { requireUser } from "@/server/session";
import { can } from "@/lib/auth/rbac";

export const dynamic = "force-dynamic";

export default async function AdminSyllabusPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; updated?: string; revision?: string }>;
}) {
  const user = await requireUser("/admin/syllabus");
  const messages = await searchParams;
  const documents = await listSyllabusDocuments();
  const { families, instruments } = await listCatalogueOptions();
  const canWrite = can(user.role, "syllabus:write");
  const canApprove = can(user.role, "syllabus:approve");

  const verified = documents.filter((document) => document.verification === "verified").length;

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Syllabus intelligence</div>
          <h1 style={{ fontSize: "2.1rem", marginTop: "0.3rem" }}>Official sources and versions</h1>
        </div>
        <span className="badge">
          {verified} of {documents.length} verified
        </span>
      </div>

      <div className="notice" style={{ marginBottom: "1.25rem" }}>
        A document record is a pointer to an official Trinity publication - never a copy of it. Record
        the edition and validity window, verify it against the live source, then transcribe requirements
        separately. Verification expires when the edition changes.
      </div>

      {messages.error && (
        <div className="alert" role="alert">
          {messages.error}
        </div>
      )}
      {messages.updated && (
        <div className="card flat" style={{ marginBottom: "1rem" }}>
          Document verification state set to {messages.updated}.
        </div>
      )}
      {messages.revision && (
        <div className="card flat" style={{ marginBottom: "1rem" }}>
          Revision {messages.revision}.
        </div>
      )}

      {canWrite && (
        <details className="card" style={{ marginBottom: "1.25rem" }}>
          <summary><strong>Record a new official document</strong></summary>
          <form action={createSyllabusDocumentAction} className="stack" style={{ marginTop: "1rem" }}>
            <div className="row" style={{ gap: "0.6rem", flexWrap: "wrap" }}>
              <div className="field" style={{ flex: "1 1 200px" }}>
                <label htmlFor="familyId">Qualification family</label>
                <select id="familyId" name="familyId" required defaultValue="">
                  <option value="" disabled>Choose</option>
                  {families.map((family) => (
                    <option key={family.id} value={family.id}>{family.name}</option>
                  ))}
                </select>
              </div>
              <div className="field" style={{ flex: "1 1 200px" }}>
                <label htmlFor="instrumentId">Instrument (optional)</label>
                <select id="instrumentId" name="instrumentId" defaultValue="">
                  <option value="">Applies to all instruments / subject-based</option>
                  {instruments.map((instrument) => (
                    <option key={instrument.id} value={instrument.id}>{instrument.name}</option>
                  ))}
                </select>
              </div>
              <div className="field" style={{ flex: "1 1 160px" }}>
                <label htmlFor="documentType">Document type</label>
                <select id="documentType" name="documentType" defaultValue="syllabus">
                  <option value="syllabus">Syllabus</option>
                  <option value="repertoire_list">Repertoire list</option>
                  <option value="regulations">Regulations</option>
                  <option value="assessment_criteria">Assessment criteria</option>
                  <option value="amendment">Amendment</option>
                </select>
              </div>
            </div>
            <div className="field">
              <label htmlFor="title">Official document title</label>
              <input id="title" name="title" required minLength={6} />
            </div>
            <div className="field">
              <label htmlFor="sourceUrl">Official source URL (https)</label>
              <input id="sourceUrl" name="sourceUrl" type="url" required placeholder="https://www.trinitycollege.com/resource/?id=..." />
            </div>
            <div className="row" style={{ gap: "0.6rem", flexWrap: "wrap" }}>
              <div className="field" style={{ flex: "1 1 140px" }}>
                <label htmlFor="edition">Edition</label>
                <input id="edition" name="edition" placeholder="2023" />
              </div>
              <div className="field" style={{ flex: "1 1 200px" }}>
                <label htmlFor="versionLabel">Version label</label>
                <input id="versionLabel" name="versionLabel" required placeholder="2023 (online edition)" />
              </div>
              <div className="field" style={{ flex: "0 0 110px" }}>
                <label htmlFor="pageCount">Pages</label>
                <input id="pageCount" name="pageCount" type="number" min={1} />
              </div>
              <div className="field" style={{ flex: "1 1 150px" }}>
                <label htmlFor="effectiveFrom">Valid from</label>
                <input id="effectiveFrom" name="effectiveFrom" placeholder="YYYY-MM-DD" />
              </div>
              <div className="field" style={{ flex: "1 1 150px" }}>
                <label htmlFor="effectiveUntil">Valid until</label>
                <input id="effectiveUntil" name="effectiveUntil" placeholder="leave blank if current" />
              </div>
            </div>
            <div className="field">
              <label htmlFor="notes">What was retrieved and from where</label>
              <textarea id="notes" name="notes" rows={2} />
            </div>
            <button className="btn" type="submit">Record document</button>
            <p className="small muted" style={{ margin: 0 }}>
              New documents start unverified. Only a verified document can satisfy the course publication gate.
            </p>
          </form>
        </details>
      )}

      <div className="stack">
        {documents.map((document) => (
          <article key={document.id} className="card">
            <div className="spread" style={{ alignItems: "flex-start" }}>
              <div>
                <strong>
                  <Link href={`/admin/syllabus/${document.id}`}>{document.title}</Link>
                </strong>
                <div className="small muted">
                  {document.familyName} · {document.instrumentName ?? "applies to all instruments"} ·{" "}
                  {document.versionLabel}
                  {document.edition ? ` · edition ${document.edition}` : ""}
                </div>
                <div className="small muted">
                  Validity: {document.effectiveFrom ?? "not recorded"} to{" "}
                  {document.effectiveUntil ?? "current"}
                  {document.verifiedAt ? ` · verified ${document.verifiedAt.toISOString().slice(0, 10)}` : ""}
                </div>
              </div>
              <div className="row" style={{ gap: "0.4rem" }}>
                <span className={`badge ${document.verification === "verified" ? "ok" : "warn"}`}>
                  {document.verification}
                </span>
                <span className="badge">{document.requirementCount} requirements</span>
              </div>
            </div>

            <p className="small" style={{ marginTop: "0.5rem" }}>
              <a href={document.sourceUrl} target="_blank" rel="noreferrer">
                Official source
              </a>
              {document.notes ? <span className="muted"> · {document.notes}</span> : null}
            </p>

            {canApprove && (
              <form action={verifySyllabusDocumentAction} className="row" style={{ gap: "0.5rem", flexWrap: "wrap", marginTop: "0.5rem" }}>
                <input type="hidden" name="documentId" value={document.id} />
                <input
                  name="note"
                  placeholder="What you checked and where"
                  aria-label="Verification note"
                  style={{ flex: 2, minWidth: 220 }}
                />
                <button className="btn small" type="submit" name="decision" value="verify">
                  Mark verified
                </button>
                <button className="btn small ghost" type="submit" name="decision" value="reject">
                  Reject source
                </button>
                <button className="btn small ghost" type="submit" name="decision" value="reset">
                  Reset
                </button>
              </form>
            )}

            {canWrite && (
              <form action={recordRevisionAction} className="row" style={{ gap: "0.5rem", marginTop: "0.5rem", flexWrap: "wrap" }}>
                <input type="hidden" name="documentId" value={document.id} />
                <input
                  name="summary"
                  placeholder="Proposed change, e.g. new 2026 repertoire list"
                  aria-label="Revision summary"
                  required
                  minLength={10}
                  style={{ flex: 3, minWidth: 240 }}
                />
                <button className="btn small ghost" type="submit">
                  Propose revision
                </button>
              </form>
            )}

            {document.revisions.length > 0 && (
              <div style={{ marginTop: "0.75rem" }}>
                <div className="eyebrow">Revision history</div>
                <table className="data">
                  <thead>
                    <tr>
                      <th>Summary</th>
                      <th>Status</th>
                      <th>Raised</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {document.revisions.map((revision) => (
                      <tr key={revision.id}>
                        <td className="small">{revision.summary}</td>
                        <td>
                          <span className={`badge ${revision.status === "approved" ? "ok" : "warn"}`}>
                            {revision.status}
                          </span>
                        </td>
                        <td className="small muted">{revision.createdAt.toISOString().slice(0, 10)}</td>
                        <td>
                          {canApprove && revision.status === "proposed" && (
                            <form action={decideRevisionAction} className="row" style={{ gap: "0.3rem" }}>
                              <input type="hidden" name="revisionId" value={revision.id} />
                              <button className="btn small ghost" type="submit" name="decision" value="approved">
                                Approve
                              </button>
                              <button className="btn small danger" type="submit" name="decision" value="rejected">
                                Reject
                              </button>
                            </form>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="small muted">
                  Approving a revision records the decision. Requirements are never rewritten
                  automatically: an approved revision is applied by editing the affected requirements,
                  then re-running coverage for the courses that use this document.
                </p>
              </div>
            )}
          </article>
        ))}
      </div>
    </>
  );
}
