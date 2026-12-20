import Link from "next/link";
import { getPlatformHealth, listCoursesForAdmin, listPendingCertificates, listSyllabusDocuments } from "@/server/admin";
import { can } from "@/lib/auth/rbac";
import { requireUser } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  const user = await requireUser("/admin");
  const canReviewCertificates = can(user.role, "certificate:review");
  const [health, courses, documents, certificates] = await Promise.all([
    getPlatformHealth(),
    listCoursesForAdmin(),
    listSyllabusDocuments(),
    canReviewCertificates ? listPendingCertificates() : Promise.resolve([]),
  ]);

  const pending = certificates.filter((certificate) => certificate.status === "pending_review");
  const unverifiedDocs = documents.filter((document) => document.verification !== "verified");
  const blockedCourses = courses.filter((course) => course.status !== "published");

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Administration</div>
          <h1 style={{ fontSize: "2.1rem", marginTop: "0.3rem" }}>Academy overview</h1>
        </div>
        <span className={`badge ${health.counts.pendingCertificates > 0 ? "warn" : "ok"}`}>
          {health.counts.pendingCertificates} certificate{health.counts.pendingCertificates === 1 ? "" : "s"} awaiting review
        </span>
      </div>

      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
        <Metric label="Students and staff" value={health.counts.users} href="/admin/subscribers" />
        <Metric label="Active subscriptions" value={health.counts.activeSubscriptions} href="/admin/subscribers" />
        <Metric label="Published courses" value={health.counts.publishedCourses} href="/admin/courses" />
        <Metric label="Verified syllabus sources" value={health.counts.verifiedSyllabusDocuments} href="/admin/syllabus" />
        <Metric label="Syllabus requirements" value={health.counts.syllabusRequirements} href="/admin/courses" />
        <Metric label="Lessons authored" value={health.counts.lessons} href="/admin/courses" />
      </div>

      <section style={{ marginTop: "1.75rem" }}>
        <h2 style={{ fontSize: "1.3rem" }}>What is blocking publication</h2>
        <p className="small muted">
          A course is only marked syllabus-complete when every mandatory requirement for its level and
          pathway is covered by a published lesson, and the linked syllabus source is verified against
          the official document.
        </p>

        <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))" }}>
          <div className="card flat">
            <div className="spread">
              <strong>Unverified syllabus sources</strong>
              <span className="badge warn">{unverifiedDocs.length}</span>
            </div>
            {unverifiedDocs.length === 0 ? (
              <p className="small muted" style={{ marginTop: "0.5rem" }}>
                Every recorded syllabus document has been verified. Verification is only valid for the
                edition you recorded.
              </p>
            ) : (
              <ul className="list small" style={{ marginTop: "0.5rem" }}>
                {unverifiedDocs.slice(0, 5).map((document) => (
                  <li key={document.id}>
                    {document.familyName} · {document.instrumentName ?? "all instruments"} ·{" "}
                    {document.versionLabel}
                  </li>
                ))}
              </ul>
            )}
            <Link className="btn small ghost" href="/admin/syllabus" style={{ marginTop: "0.75rem" }}>
              Review sources
            </Link>
          </div>

          <div className="card flat">
            <div className="spread">
              <strong>Courses in production</strong>
              <span className="badge">{blockedCourses.length}</span>
            </div>
            {blockedCourses.length === 0 ? (
              <p className="small muted" style={{ marginTop: "0.5rem" }}>
                No courses are waiting on curriculum work. Create a course shell to begin mapping a
                verified syllabus.
              </p>
            ) : (
              <ul className="list small" style={{ marginTop: "0.5rem" }}>
                {blockedCourses.slice(0, 5).map((course) => (
                  <li key={course.id}>
                    <Link href={`/admin/courses/${course.id}`}>{course.title}</Link>{" "}
                    <span className="muted">({course.status.replace("_", " ")})</span>
                  </li>
                ))}
              </ul>
            )}
            <Link className="btn small ghost" href="/admin/courses" style={{ marginTop: "0.75rem" }}>
              Open curriculum
            </Link>
          </div>

          <div className="card flat">
            <div className="spread">
              <strong>Certificate queue</strong>
              <span className={`badge ${pending.length ? "warn" : "ok"}`}>{pending.length}</span>
            </div>
            {!canReviewCertificates ? <p className="small muted">Certificate details are restricted to authorised reviewers.</p> : pending.length === 0 ? (
              <p className="small muted" style={{ marginTop: "0.5rem" }}>
                No certificate is waiting for a human decision.
              </p>
            ) : (
              <ul className="list small" style={{ marginTop: "0.5rem" }}>
                {pending.slice(0, 4).map((certificate) => (
                  <li key={certificate.id}>
                    {certificate.studentName} · {certificate.familyName} {certificate.levelName}
                  </li>
                ))}
              </ul>
            )}
            {canReviewCertificates && <Link className="btn small ghost" href="/admin/certificates" style={{ marginTop: "0.75rem" }}>
              Review certificates
            </Link>}
          </div>
        </div>
      </section>

      <section style={{ marginTop: "1.75rem" }}>
        <h2 style={{ fontSize: "1.3rem" }}>Integration status</h2>
        <div className="card flat">
          <table className="data">
            <tbody>
              <tr>
                <th>Database</th>
                <td>
                  {health.dbDriver === "pglite" ? "Embedded PostgreSQL (development / single process)" : "Managed PostgreSQL"} ·{" "}
                  {health.dbReachable ? "reachable" : "unreachable"}
                </td>
              </tr>
              <tr>
                <th>Billing</th>
                <td>{health.integrations.billing ? "Stripe credentials present" : "Not configured - checkout is disabled"}</td>
              </tr>
              <tr>
                <th>AI tutor</th>
                <td>{health.integrations.aiTutor ? "Chat provider configured" : "Not configured - tutor reports unavailable"}</td>
              </tr>
              <tr>
                <th>Video delivery</th>
                <td>{health.integrations.video ? "Provider configured" : "Not configured - no signed playback"}</td>
              </tr>
              <tr>
                <th>Private storage</th>
                <td>{health.integrations.storage}</td>
              </tr>
            </tbody>
          </table>
          <p className="small muted" style={{ marginTop: "0.75rem", marginBottom: 0 }}>
            Unconfigured integrations never fall back to simulated results.{" "}
            <Link href="/admin/system">Open system health</Link>.
          </p>
        </div>
      </section>
    </>
  );
}

function Metric({ label, value, href }: { label: string; value: number; href: string }) {
  return (
    <Link href={href} className="card flat" style={{ display: "block" }}>
      <div className="eyebrow">{label}</div>
      <div style={{ fontSize: "1.9rem", fontFamily: "var(--font-display, serif)", marginTop: "0.2rem" }}>
        {value}
      </div>
    </Link>
  );
}
