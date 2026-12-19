import Link from "next/link";
import { reviewCertificateAction } from "@/app/actions/certificates";
import { CERTIFICATE_STATUS_LABEL } from "@/lib/certificates/state";
import { listPendingCertificates } from "@/server/admin";
import { requireUser } from "@/server/session";
import { can } from "@/lib/auth/rbac";

export const dynamic = "force-dynamic";

export default async function AdminCertificatesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; decided?: string }>;
}) {
  const reviewer = await requireUser("/admin/certificates");
  const { error, decided } = await searchParams;
  const canReview = can(reviewer.role, "certificate:review") && reviewer.role !== "support";

  const rows = await listPendingCertificates();
  const pending = rows.filter((row) => row.status === "pending_review");
  const decided_rows = rows.filter((row) => row.status !== "pending_review").slice(0, 30);

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Grade access</div>
          <h1 style={{ fontSize: "2.1rem", marginTop: "0.3rem" }}>Certificate review</h1>
        </div>
        <span className="badge">{pending.length} pending</span>
      </div>

      <div className="notice" style={{ marginBottom: "1.25rem" }}>
        Grade unlocking is our own policy, not a Trinity requirement. Approval grants access to the
        certified level and the next level in the same instrument pathway; the learner still needs an
        active subscription. AI classification may assist, but only a human reviewer can approve.
      </div>

      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}
      {decided && (
        <div className="card flat" style={{ marginBottom: "1rem" }}>
          Decision recorded and the student has been granted or declined access accordingly.
        </div>
      )}

      {!canReview && (
        <div className="alert" role="alert">
          Your role can view this queue but cannot decide. Ask an administrator or reviewer to complete
          the decision.
        </div>
      )}

      <h2 style={{ fontSize: "1.3rem" }}>Awaiting verification</h2>
      {pending.length === 0 ? (
        <p className="small muted">Nothing is waiting. New uploads appear here immediately.</p>
      ) : (
        <div className="stack" style={{ marginTop: "0.75rem" }}>
          {pending.map((row) => (
            <article key={row.id} className="card">
              <div className="spread" style={{ alignItems: "flex-start" }}>
                <div>
                  <strong>
                    {row.familyName} · {row.instrumentName ?? "all instruments"} · {row.levelName}
                  </strong>
                  <div className="small muted">
                    {row.studentName} ({row.studentEmail}) · uploaded{" "}
                    {row.uploadedAt.toISOString().slice(0, 10)}
                    {row.examSessionDate ? ` · exam ${row.examSessionDate}` : ""}
                    {row.result ? ` · result ${row.result}` : ""}
                  </div>
                  <div className="small muted" style={{ marginTop: "0.25rem" }}>
                    {row.mimeType ?? "unknown type"} · checksum {row.checksum?.slice(0, 16) ?? "n/a"}…
                  </div>
                </div>
                <a
                  className="btn small ghost"
                  href={`/api/certificates/${row.id}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open document
                </a>
              </div>

              {row.aiSuggestion && (
                <p className="small" style={{ marginTop: "0.6rem" }}>
                  Assistant classification (advisory only): {String(row.aiSuggestion.label ?? "unlabelled")}
                  {row.aiSuggestion.confidence ? ` · confidence ${row.aiSuggestion.confidence}` : ""}
                </p>
              )}

              {canReview && (
                <form action={reviewCertificateAction} style={{ marginTop: "0.75rem" }}>
                  <input type="hidden" name="certificateId" value={row.id} />
                  <div className="field">
                    <label htmlFor={`reason-${row.id}`}>Decision note (required for reject and resubmission)</label>
                    <textarea
                      id={`reason-${row.id}`}
                      name="reason"
                      rows={2}
                      placeholder="Compared with the issuing body's certificate layout and the student's stated exam date."
                    />
                  </div>
                  <div className="row" style={{ gap: "0.5rem", flexWrap: "wrap" }}>
                    <button className="btn small" type="submit" name="decision" value="approve">
                      Approve and unlock
                    </button>
                    <button className="btn small ghost" type="submit" name="decision" value="resubmission">
                      Request resubmission
                    </button>
                    <button className="btn small danger" type="submit" name="decision" value="reject">
                      Reject
                    </button>
                  </div>
                </form>
              )}
            </article>
          ))}
        </div>
      )}

      <h2 style={{ fontSize: "1.3rem", marginTop: "2rem" }}>Recent decisions</h2>
      {decided_rows.length === 0 ? (
        <p className="small muted">No decisions recorded yet.</p>
      ) : (
        <table className="data">
          <thead>
            <tr>
              <th>Student</th>
              <th>Qualification</th>
              <th>Status</th>
              <th>Last decision</th>
              <th>Note</th>
            </tr>
          </thead>
          <tbody>
            {decided_rows.map((row) => (
              <tr key={row.id}>
                <td>{row.studentName}</td>
                <td>
                  {row.familyName} · {row.instrumentName ?? "all"} · {row.levelName}
                </td>
                <td>
                  <span
                    className={`badge ${
                      row.status === "approved" ? "ok" : row.status === "pending_review" ? "warn" : "bad"
                    }`}
                  >
                    {CERTIFICATE_STATUS_LABEL[row.status as keyof typeof CERTIFICATE_STATUS_LABEL]}
                  </span>
                </td>
                <td>{row.lastDecision ?? "-"}</td>
                <td className="small muted">{row.lastReason ?? "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <p className="small muted" style={{ marginTop: "1.5rem" }}>
        Documents are stored privately and are only readable by the owning student and staff with the
        certificate review permission. Every decision is written to the audit log.{" "}
        <Link href="/admin">Back to overview</Link>
      </p>
    </>
  );
}
