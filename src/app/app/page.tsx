import Link from "next/link";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  certificates,
  gradeEntitlements,
  instruments,
  levels,
  mockAttempts,
  progressRecords,
  qualificationFamilies,
} from "@/db/schema";
import { listPublishedCourses } from "@/server/catalogue";
import { getAccessContext } from "@/server/access";
import { requireUser } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await requireUser();
  const db = await getDb();
  const [ctx, courses] = await Promise.all([getAccessContext(user), listPublishedCourses()]);

  const grants = await db
    .select({
      levelName: levels.name,
      instrumentName: instruments.name,
      familyName: qualificationFamilies.name,
      grantedAt: gradeEntitlements.grantedAt,
      source: gradeEntitlements.source,
    })
    .from(gradeEntitlements)
    .innerJoin(levels, eq(levels.id, gradeEntitlements.levelId))
    .innerJoin(qualificationFamilies, eq(qualificationFamilies.id, gradeEntitlements.familyId))
    .leftJoin(instruments, eq(instruments.id, gradeEntitlements.instrumentId))
    .where(and(eq(gradeEntitlements.userId, user.id), eq(gradeEntitlements.status, "active")))
    .orderBy(desc(gradeEntitlements.grantedAt));

  const recentProgress = await db
    .select()
    .from(progressRecords)
    .where(eq(progressRecords.userId, user.id))
    .orderBy(desc(progressRecords.updatedAt))
    .limit(4);

  const recentAttempts = await db
    .select()
    .from(mockAttempts)
    .where(eq(mockAttempts.userId, user.id))
    .orderBy(desc(mockAttempts.startedAt))
    .limit(3);

  const pendingCertificates = await db
    .select({ id: certificates.id, status: certificates.status })
    .from(certificates)
    .where(and(eq(certificates.userId, user.id), inArray(certificates.status, ["pending_review", "resubmission_required"])));

  const subscriptionLabel = !ctx.subscription
    ? "No plan"
    : ctx.subscription.status === "active" || ctx.subscription.status === "trialing"
      ? "Premium active"
      : ctx.subscription.status.replace("_", " ");

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Academy overview</div>
          <h1 style={{ fontSize: "2.3rem", marginTop: "0.3rem" }}>
            {user.fullName.split(" ")[0]}, your next step
          </h1>
        </div>
        <div className="row">
          <span className={`badge ${ctx.subscription && (ctx.subscription.status === "active" || ctx.subscription.status === "trialing") ? "ok" : "warn"}`}>
            {subscriptionLabel}
          </span>
          <Link href="/app/practice" className="btn small">
            Open practice studio
          </Link>
        </div>
      </div>

      <div className="grid cols-3">
        <div className="card">
          <div className="eyebrow">Unlocked grades</div>
          <div className="numbered" style={{ marginTop: "0.4rem" }}>{grants.length}</div>
          <p className="small muted" style={{ marginBottom: 0 }}>
            {grants.length === 0
              ? "No grade access yet. Complete onboarding to enrol in an eligible starting grade."
              : grants
                  .slice(0, 2)
                  .map((grant) => `${grant.familyName} · ${grant.instrumentName ?? "all instruments"} · ${grant.levelName}`)
                  .join(" · ")}
          </p>
          <Link href="/app/certificates" className="small" style={{ display: "inline-block", marginTop: "0.6rem" }}>
            Manage grade access &rarr;
          </Link>
        </div>
        <div className="card">
          <div className="eyebrow">Published courses</div>
          <div className="numbered" style={{ marginTop: "0.4rem" }}>{courses.length}</div>
          <p className="small muted" style={{ marginBottom: 0 }}>
            Courses become visible when their syllabus coverage is complete and reviewed.
          </p>
        </div>
        <div className="card">
          <div className="eyebrow">Awaiting review</div>
          <div className="numbered" style={{ marginTop: "0.4rem" }}>{pendingCertificates.length}</div>
          <p className="small muted" style={{ marginBottom: 0 }}>
            Certificates in the verification queue.
          </p>
        </div>
      </div>

      <section style={{ marginTop: "2.5rem" }}>
        <div className="spread">
          <h2 style={{ fontSize: "1.5rem" }}>Continue learning</h2>
          <Link href="/app/courses" className="small">
            All courses &rarr;
          </Link>
        </div>
        {recentProgress.length === 0 ? (
          <div className="card flat" style={{ marginTop: "0.75rem" }}>
            <p style={{ marginBottom: "0.35rem" }}>No lesson activity yet.</p>
            <p className="small muted" style={{ marginBottom: 0 }}>
              {courses.length === 0
                ? "Courses are being built. In the meantime you can use the practice studio with original exercises, or complete onboarding to set your pathway."
                : "Open a course to start your first lesson."}
            </p>
            <div className="row" style={{ marginTop: "0.9rem" }}>
              <Link href="/app/onboarding" className="btn small ghost">
                Complete onboarding
              </Link>
              <Link href="/app/practice" className="btn small">
                Practise now
              </Link>
            </div>
          </div>
        ) : (
          <div className="list" style={{ marginTop: "0.5rem" }}>
            {recentProgress.map((record) => (
              <div key={record.id} className="list-item">
                <span className="ord">{record.percent}%</span>
                <div>
                  <h4>Lesson progress</h4>
                  <p>
                    {record.state.replace("_", " ")} · updated {record.updatedAt.toISOString().slice(0, 10)}
                  </p>
                </div>
                <div className="progress-track" style={{ width: 120 }} aria-hidden="true">
                  <span style={{ width: `${record.percent}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section style={{ marginTop: "2.5rem" }}>
        <h2 style={{ fontSize: "1.5rem" }}>Recent mock attempts</h2>
        {recentAttempts.length === 0 ? (
          <p className="small muted">
            No attempts yet. Mock exams are unofficial practice and never produce Trinity results.
          </p>
        ) : (
          <table className="data" style={{ marginTop: "0.5rem" }}>
            <thead>
              <tr>
                <th>Started</th>
                <th>Status</th>
                <th>Score</th>
              </tr>
            </thead>
            <tbody>
              {recentAttempts.map((attempt) => (
                <tr key={attempt.id}>
                  <td>{attempt.startedAt.toISOString().slice(0, 10)}</td>
                  <td>{attempt.status.replace("_", " ")}</td>
                  <td>
                    {attempt.score ?? "-"} / {attempt.maxScore ?? "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <div className="notice" style={{ marginTop: "2.5rem" }}>
        <strong>Independent platform.</strong> Cadence Academy is not affiliated with Trinity College
        London. Mock feedback is generated by software and is not an examiner decision.
      </div>
    </>
  );
}
