import Link from "next/link";
import { notFound } from "next/navigation";
import {
  createRepertoireEntryAction,
  importRequirementsAction,
  openRevisionDocumentAction,
  reviewRequirementAction,
} from "@/app/actions/syllabus";
import { verifySyllabusDocumentAction } from "@/app/actions/admin";
import { can } from "@/lib/auth/rbac";
import { getDocumentDetail, getDocumentFamily, listLevelsForFamily } from "@/server/syllabus";
import { requireUser } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function SyllabusDocumentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; imported?: string; reviewed?: string; created?: string; successor?: string; repertoire?: string }>;
}) {
  const user = await requireUser("/admin/syllabus");
  const { id } = await params;
  const messages = await searchParams;
  const detail = await getDocumentDetail(id);
  if (!detail) notFound();

  const family = await getDocumentFamily(id);
  const levels = family ? await listLevelsForFamily(family.familyId) : [];
  const canWrite = can(user.role, "syllabus:write");
  const canApprove = can(user.role, "syllabus:approve");
  const canReview = can(user.role, "syllabus:review");

  const reviewed = detail.requirements.filter((row) => row.reviewStatus === "educator_approved").length;
  const official = detail.requirements.filter((row) => row.isOfficial).length;

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">
            <Link href="/admin/syllabus">Syllabus sources</Link> / {detail.document.familyName}
          </div>
          <h1 style={{ fontSize: "2rem", marginTop: "0.3rem" }}>{detail.document.title}</h1>
          <p className="small muted" style={{ marginBottom: 0 }}>
            {detail.document.instrumentName ?? "Applies to all instruments"} · version{" "}
            {detail.document.versionLabel}
            {detail.document.edition ? ` · edition ${detail.document.edition}` : ""} ·{" "}
            {detail.document.documentType}
          </p>
        </div>
        <div className="row" style={{ gap: "0.4rem" }}>
          <span className={`badge ${detail.document.verification === "verified" ? "ok" : "warn"}`}>
            {detail.document.verification}
          </span>
          <span className="badge">{official} official requirements</span>
          <span className="badge">{reviewed} educator-approved</span>
        </div>
      </div>

      {messages.error && <div className="alert" role="alert">{messages.error}</div>}
      {messages.created && <div className="card flat" style={{ marginBottom: "1rem" }}>Document recorded. Verify the source and import its requirements.</div>}
      {messages.imported && <div className="card flat" style={{ marginBottom: "1rem" }}>Imported {messages.imported} requirements as unverified teaching records.</div>}
      {messages.reviewed && <div className="card flat" style={{ marginBottom: "1rem" }}>Requirement review recorded.</div>}
      {messages.repertoire && <div className="card flat" style={{ marginBottom: "1rem" }}>Repertoire entry saved.</div>}
      {messages.successor && <div className="card flat" style={{ marginBottom: "1rem" }}>New edition opened. It starts unverified and must be imported and reviewed again.</div>}

      <div className="card" style={{ marginBottom: "1.25rem" }}>
        <div className="spread" style={{ alignItems: "flex-start", flexWrap: "wrap", gap: "1rem" }}>
          <div>
            <div className="eyebrow">Source record</div>
            <p className="small" style={{ marginBottom: "0.35rem" }}>
              <a href={detail.document.sourceUrl} target="_blank" rel="noreferrer">
                Official document
              </a>
              {detail.document.pageCount ? ` · ${detail.document.pageCount} pages` : ""}
              {detail.document.effectiveFrom || detail.document.effectiveUntil
                ? ` · valid ${detail.document.effectiveFrom ?? "?"} to ${detail.document.effectiveUntil ?? "current"}`
                : " · no published validity window recorded"}
            </p>
            <p className="small muted" style={{ marginBottom: 0 }}>
              {detail.document.checksum ? `SHA-256 ${detail.document.checksum.slice(0, 16)}…` : "No file checksum recorded"}
              {detail.document.lastCheckedAt
                ? ` · last checked ${detail.document.lastCheckedAt.toISOString().slice(0, 10)}`
                : ""}
            </p>
            {detail.document.notes && <p className="small muted" style={{ marginTop: "0.4rem" }}>{detail.document.notes}</p>}
          </div>
          {canApprove && (
            <form action={verifySyllabusDocumentAction} className="row" style={{ gap: "0.4rem", flexWrap: "wrap" }}>
              <input type="hidden" name="documentId" value={detail.document.id} />
              <input name="note" placeholder="What you checked" aria-label="Verification note" style={{ minWidth: 240, flex: "1 1 240px" }} />
              <button className="btn small" type="submit" name="decision" value="verify">Mark verified</button>
              <button className="btn small ghost" type="submit" name="decision" value="reject">Reject</button>
              <button className="btn small ghost" type="submit" name="decision" value="reset">Reset</button>
            </form>
          )}
        </div>
      </div>

      <section className="card" style={{ marginBottom: "1.25rem" }}>
        <div className="spread">
          <h2 style={{ fontSize: "1.15rem", margin: 0 }}>Requirements</h2>
          <span className="small muted">Transcriptions only. Approve a requirement only if it matches the cited page.</span>
        </div>

        {detail.requirements.length === 0 ? (
          <p className="small muted" style={{ marginTop: "0.75rem" }}>
            No requirements imported for this document yet. Nothing can be generated, published or taught
            from this document until verified requirements exist.
          </p>
        ) : (
          <table className="data" style={{ marginTop: "0.75rem" }}>
            <thead>
              <tr>
                <th>Code</th>
                <th>Section</th>
                <th>Statement</th>
                <th>Page</th>
                <th>Pathway</th>
                <th>Review</th>
              </tr>
            </thead>
            <tbody>
              {detail.requirements.map((row) => (
                <tr key={row.id}>
                  <td className="small"><strong>{row.code}</strong></td>
                  <td className="small">
                    {row.section}
                    <div className="muted">{row.category}</div>
                  </td>
                  <td className="small">
                    {row.statement}
                    {(row.learningObjectives?.length || row.mockActivity) && (
                      <details style={{ marginTop: "0.3rem" }}>
                        <summary className="muted">Teaching design</summary>
                        {row.learningObjectives && row.learningObjectives.length > 0 && (
                          <ul style={{ paddingLeft: "1.1rem", margin: "0.3rem 0" }}>
                            {row.learningObjectives.map((objective) => (
                              <li key={objective}>{objective}</li>
                            ))}
                          </ul>
                        )}
                        {row.mockActivity ? (
                          <p className="muted" style={{ margin: 0 }}>Mock: {row.mockActivity}</p>
                        ) : null}
                      </details>
                    )}
                  </td>
                  <td className="small muted">{row.pageRef ?? "-"}</td>
                  <td className="small muted">{row.pathwayName ?? "all"}</td>
                  <td>
                    <span className={`badge ${row.reviewStatus === "educator_approved" ? "ok" : "warn"}`}>
                      {row.reviewStatus}
                    </span>
                    {canReview && row.reviewStatus !== "educator_approved" && (
                      <form action={reviewRequirementAction} className="row" style={{ gap: "0.3rem", marginTop: "0.35rem" }}>
                        <input type="hidden" name="requirementId" value={row.id} />
                        <input type="hidden" name="documentId" value={detail.document.id} />
                        <button className="btn small ghost" type="submit" name="decision" value="educator_approved">
                          Approve
                        </button>
                        <input name="reason" placeholder="Reason" aria-label="Flag reason" style={{ width: 110 }} />
                        <button className="btn small danger" type="submit" name="decision" value="flagged">
                          Flag
                        </button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {canWrite && (
          <details style={{ marginTop: "1rem" }}>
            <summary className="small">Import requirements from a transcription batch</summary>
            <form action={importRequirementsAction} style={{ marginTop: "0.75rem" }}>
              <input type="hidden" name="documentId" value={detail.document.id} />
              <div className="field">
                <label htmlFor="levelId">Grade / level</label>
                <select id="levelId" name="levelId" required defaultValue="">
                  <option value="" disabled>Choose a grade</option>
                  {levels.map((level) => (
                    <option key={level.id} value={level.id}>{level.name}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="payload">JSON array of requirements</label>
                <textarea
                  id="payload"
                  name="payload"
                  rows={10}
                  required
                  spellCheck={false}
                  placeholder={'[{"code":"...","section":"technical_work","category":"scales","statement":"...","pageRef":"p.100","pathway":"face_to_face","isMandatory":true}]'}
                  style={{ fontFamily: "ui-monospace, monospace", fontSize: "0.8rem" }}
                />
                <span className="small muted">
                  Rows are stored as unreviewed teaching records. Valid sections: performance, technical_work,
                  supporting_test, aural, sight_reading, improvisation, musical_knowledge, theory, session_skills,
                  written_paper, teaching_practice, other.
                </span>
              </div>
              <button className="btn" type="submit">Import requirements</button>
            </form>
          </details>
        )}
      </section>

      <section className="card" style={{ marginBottom: "1.25rem" }}>
        <div className="spread">
          <h2 style={{ fontSize: "1.15rem", margin: 0 }}>Repertoire</h2>
          <span className="small muted">{detail.repertoire.length} entries · metadata only, no scores stored</span>
        </div>

        {detail.repertoire.length > 0 && (
          <table className="data" style={{ marginTop: "0.75rem" }}>
            <thead>
              <tr>
                <th>#</th>
                <th>Piece</th>
                <th>Composer</th>
                <th>Book</th>
                <th>Page</th>
                <th>Rights</th>
              </tr>
            </thead>
            <tbody>
              {detail.repertoire.map((row) => (
                <tr key={row.id}>
                  <td className="small muted">{row.entryNumber}</td>
                  <td className="small">
                    {row.title}
                    {row.isDuet ? <span className="badge" style={{ marginLeft: "0.4rem" }}>duet</span> : null}
                  </td>
                  <td className="small">
                    {row.composer}
                    {row.arranger ? <div className="muted">arr. {row.arranger}</div> : null}
                  </td>
                  <td className="small muted">
                    {row.sourceBook ?? "-"}
                    {row.publisherCode ? <div>{row.publisherCode}</div> : null}
                  </td>
                  <td className="small muted">{row.pageRef ?? "-"}</td>
                  <td className="small">{row.rightsStatus}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {canWrite && (
          <details style={{ marginTop: "1rem" }}>
            <summary className="small">Add or correct a repertoire entry</summary>
            <form action={createRepertoireEntryAction} className="stack" style={{ marginTop: "0.75rem" }}>
              <input type="hidden" name="documentId" value={detail.document.id} />
              <div className="row" style={{ gap: "0.6rem", flexWrap: "wrap" }}>
                <div className="field" style={{ flex: "1 1 180px" }}>
                  <label htmlFor="repLevel">Grade</label>
                  <select id="repLevel" name="levelId" required defaultValue="">
                    <option value="" disabled>Choose</option>
                    {levels.map((level) => (
                      <option key={level.id} value={level.id}>{level.name}</option>
                    ))}
                  </select>
                </div>
                <div className="field" style={{ flex: "0 0 90px" }}>
                  <label htmlFor="entryNumber">No.</label>
                  <input id="entryNumber" name="entryNumber" type="number" min={1} required />
                </div>
                <div className="field" style={{ flex: "2 1 240px" }}>
                  <label htmlFor="repTitle">Title</label>
                  <input id="repTitle" name="title" required />
                </div>
                <div className="field" style={{ flex: "2 1 200px" }}>
                  <label htmlFor="composer">Composer</label>
                  <input id="composer" name="composer" required />
                </div>
              </div>
              <div className="row" style={{ gap: "0.6rem", flexWrap: "wrap" }}>
                <div className="field" style={{ flex: "1 1 200px" }}>
                  <label htmlFor="arranger">Arranger (optional)</label>
                  <input id="arranger" name="arranger" />
                </div>
                <div className="field" style={{ flex: "1 1 200px" }}>
                  <label htmlFor="sourceBook">Book / source</label>
                  <input id="sourceBook" name="sourceBook" />
                </div>
                <div className="field" style={{ flex: "1 1 160px" }}>
                  <label htmlFor="publisherCode">Publisher code</label>
                  <input id="publisherCode" name="publisherCode" />
                </div>
                <div className="field" style={{ flex: "0 0 120px" }}>
                  <label htmlFor="repPage">Page ref</label>
                  <input id="repPage" name="pageRef" placeholder="p.6" />
                </div>
              </div>
              <label className="check">
                <input type="checkbox" name="isDuet" />
                <span>Duet</span>
              </label>
              <button className="btn" type="submit">Save entry</button>
            </form>
          </details>
        )}
      </section>

      {detail.revisions.length > 0 && (
        <section className="card">
          <h2 style={{ fontSize: "1.15rem", marginTop: 0 }}>Revisions</h2>
          <table className="data">
            <thead>
              <tr>
                <th>Summary</th>
                <th>Type</th>
                <th>Status</th>
                <th>Raised</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {detail.revisions.map((revision) => (
                <tr key={revision.id}>
                  <td className="small">{revision.summary}</td>
                  <td className="small muted">{revision.revisionType}</td>
                  <td>
                    <span className={`badge ${revision.status === "approved" ? "ok" : "warn"}`}>{revision.status}</span>
                  </td>
                  <td className="small muted">{revision.createdAt.toISOString().slice(0, 10)}</td>
                  <td>
                    {canApprove && revision.status === "approved" && (
                      <form action={openRevisionDocumentAction}>
                        <input type="hidden" name="revisionId" value={revision.id} />
                        <button className="btn small ghost" type="submit">Open new edition</button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}
