import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  analysisResults,
  courses,
  gradeEntitlements,
  instruments,
  lessonBookmarks,
  levels,
  lessons,
  mockAttempts,
  mockExams,
  practiceExercises,
  practiceSessions,
  progressRecords,
  qualificationFamilies,
} from "@/db/schema";
import { requireUser } from "@/server/session";
import { comparePracticeAttempts } from "@/lib/practice/analytics";
import { getAccessContext } from "@/server/access";
import { isSubscriptionActive } from "@/lib/access";

export const dynamic = "force-dynamic";

export default async function ProgressPage() {
  const user = await requireUser("/app/progress");
  const db = await getDb();
  const access = await getAccessContext(user);
  const premium = isSubscriptionActive(access.subscription, access.now) || user.role === "admin" || user.role === "reviewer";

  const [progress, attempts, mocks, grants, bookmarks] = await Promise.all([
    db
      .select({
        id: progressRecords.id,
        state: progressRecords.state,
        percent: progressRecords.percent,
        updatedAt: progressRecords.updatedAt,
        lessonTitle: lessons.title,
        courseTitle: courses.title,
        courseSlug: courses.slug,
      })
      .from(progressRecords)
      .leftJoin(lessons, eq(lessons.id, progressRecords.lessonId))
      .leftJoin(courses, eq(courses.id, progressRecords.courseId))
      .where(eq(progressRecords.userId, user.id))
      .orderBy(desc(progressRecords.updatedAt))
      .limit(50),
    db
      .select({
        id: practiceSessions.id,
        startedAt: practiceSessions.startedAt,
        source: practiceSessions.source,
        exerciseId: practiceSessions.exerciseId,
        metrics: analysisResults.metrics,
        exerciseTitle: practiceExercises.title,
        summary: analysisResults.summary,
        confidence: analysisResults.confidence,
      })
      .from(practiceSessions)
      .leftJoin(practiceExercises, eq(practiceExercises.id, practiceSessions.exerciseId))
      .leftJoin(analysisResults, eq(analysisResults.practiceSessionId, practiceSessions.id))
      .where(eq(practiceSessions.userId, user.id))
      .orderBy(desc(practiceSessions.startedAt))
      .limit(20),
    db
      .select({
        id: mockAttempts.id,
        score: mockAttempts.score,
        maxScore: mockAttempts.maxScore,
        status: mockAttempts.status,
        submittedAt: mockAttempts.submittedAt,
        title: mockExams.title,
        isSample: mockExams.isSample,
      })
      .from(mockAttempts)
      .innerJoin(mockExams, eq(mockExams.id, mockAttempts.mockExamId))
      .where(eq(mockAttempts.userId, user.id))
      .orderBy(desc(mockAttempts.startedAt))
      .limit(20),
    db
      .select({
        levelName: levels.name,
        familyName: qualificationFamilies.name,
        instrumentName: instruments.name,
        source: gradeEntitlements.source,
        grantedAt: gradeEntitlements.grantedAt,
      })
      .from(gradeEntitlements)
      .innerJoin(levels, eq(levels.id, gradeEntitlements.levelId))
      .innerJoin(qualificationFamilies, eq(qualificationFamilies.id, gradeEntitlements.familyId))
      .leftJoin(instruments, eq(instruments.id, gradeEntitlements.instrumentId))
      .where(and(eq(gradeEntitlements.userId, user.id), eq(gradeEntitlements.status, "active")))
      .orderBy(desc(gradeEntitlements.grantedAt)),
    db
      .select({ id: lessonBookmarks.id, lessonTitle: lessons.title })
      .from(lessonBookmarks)
      .leftJoin(lessons, eq(lessons.id, lessonBookmarks.lessonId))
      .where(eq(lessonBookmarks.userId, user.id))
      .orderBy(desc(lessonBookmarks.createdAt))
      .limit(10),
  ]);

  const completed = progress.filter((row) => row.state === "completed").length;
  const visibleAttempts = premium ? attempts : attempts.slice(0, 6);
  const confidences = visibleAttempts.map((row) => row.confidence === null ? NaN : Number(row.confidence)).filter((value) => Number.isFinite(value) && value >= 0 && value <= 1);
  const averageConfidence = confidences.length
    ? Math.round((confidences.reduce((sum, value) => sum + value, 0) / confidences.length) * 100)
    : null;
  const comparisons = premium ? comparePracticeAttempts(attempts) : [];

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Account</div>
          <h1 style={{ fontSize: "2.1rem", marginTop: "0.3rem" }}>Progress</h1>
        </div>
      </div>

      <div className="grid cols-3">
        <div className="card flat">
          <div className="eyebrow">Reviewed in recent lessons</div>
          <div className="numbered">{completed}</div>
        </div>
        <div className="card flat">
          <div className="eyebrow">Recent practice attempts</div>
          <div className="numbered">{visibleAttempts.length}</div>
        </div>
        <div className="card flat">
          <div className="eyebrow">Average signal confidence</div>
          <div className="numbered">{averageConfidence === null ? "-" : `${averageConfidence}%`}</div>
          <p className="small muted" style={{ marginBottom: 0 }}>
            Based on available confidence values from the latest {premium ? 20 : 6} attempts. Confidence describes how reliable the recording was, not how good the performance was.
          </p>
        </div>
      </div>

      <section style={{ marginTop: "2rem" }}>
        <h2 style={{ fontSize: "1.3rem" }}>Lesson progress</h2>
        {progress.length === 0 ? (
          <p className="small muted">
            No lesson activity recorded yet. Progress is written when you complete a lesson, never
            pre-filled. A reviewed lesson is not a mastery assessment.
          </p>
        ) : (
          <table className="data">
            <thead>
              <tr>
                <th>Course</th>
                <th>Lesson</th>
                <th>State</th>
                <th>Completion</th>
                <th>Updated</th>
              </tr>
            </thead>
            <tbody>
              {progress.map((row) => (
                <tr key={row.id}>
                  <td className="small">{row.courseTitle ?? "-"}</td>
                  <td>{row.lessonTitle ?? "-"}</td>
                  <td className="small">{row.state === "completed" ? "reviewed" : row.state.replace("_", " ")}</td>
                  <td>
                    <div className="progress-track" style={{ width: 110 }} aria-hidden="true">
                      <span style={{ width: `${row.percent}%` }} />
                    </div>
                  </td>
                  <td className="small muted">{row.updatedAt.toISOString().slice(0, 10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section style={{ marginTop: "2rem" }}>
        <h2 style={{ fontSize: "1.3rem" }}>Practice comparisons</h2>
        <p className="small muted">From your latest 20 attempts. Comparisons use the same exercise and recorded input category, and include results with at least 70% signal confidence. MIDI, computer and on-screen keyboard attempts share one category. Note accuracy is application feedback, not an examination mark or a measure of overall musicianship.</p>
        {!premium ? <p className="small muted">Detailed comparisons are available with premium membership.</p> : comparisons.length === 0 ? (
          <p className="small muted">No comparable note-accuracy results yet. Complete a practice attempt to start tracking.</p>
        ) : (
          <div className="grid cols-3">
            {comparisons.slice(0, 6).map((item) => (
              <div className="card flat" key={`${item.exerciseId}:${item.source}`}>
                <div className="spread"><strong>{item.exerciseTitle}</strong><span className="badge">{item.source === "midi" ? "MIDI / keyboard" : item.source}</span></div>
                <div className="numbered" style={{ marginTop: "0.5rem" }}>{item.latestPercent}%</div>
                <p className="small muted" style={{ marginBottom: 0 }}>
                  Latest note accuracy · {item.latestAt.toISOString().slice(0, 10)}<br />
                  {item.previousPercent === null ? "One qualifying attempt so far." : `Previous: ${item.previousPercent}% · ${item.differencePoints! > 0 ? "+" : ""}${item.differencePoints} percentage points`}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      <section style={{ marginTop: "2rem" }}>
        <h2 style={{ fontSize: "1.3rem" }}>Practice attempts</h2>
        {attempts.length === 0 ? (
          <p className="small muted">
            Nothing recorded yet. <Link href="/app/practice">Open the practice studio</Link>.
          </p>
        ) : (
          <div className="stack">
            {visibleAttempts.map((row) => (
              <div key={row.id} className="card flat">
                <div className="spread">
                  <strong>{row.exerciseTitle ?? "Exercise removed"}</strong>
                  <span className="badge">{row.source}</span>
                </div>
                <p className="small" style={{ margin: "0.4rem 0 0" }}>
                  {row.summary ?? "No analysis stored for this attempt."}
                </p>
                <p className="small muted" style={{ marginBottom: 0 }}>
                  {row.startedAt.toISOString().slice(0, 16).replace("T", " ")} · signal confidence{" "}
                  {row.confidence ? `${Math.round(Number(row.confidence) * 100)}%` : "unknown"}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      <section style={{ marginTop: "2rem" }}>
        <h2 style={{ fontSize: "1.3rem" }}>Mock attempts</h2>
        {mocks.length === 0 ? (
          <p className="small muted">
            No mocks attempted. <Link href="/app/mocks">See available papers</Link>.
          </p>
        ) : (
          <table className="data">
            <thead>
              <tr>
                <th>Paper</th>
                <th>Score</th>
                <th>Submitted</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {mocks.map((row) => (
                <tr key={row.id}>
                  <td>
                    {row.title}
                    {row.isSample && <span className="badge" style={{ marginLeft: "0.4rem" }}>sample</span>}
                  </td>
                  <td>
                    {row.score ?? "-"} / {row.maxScore ?? "-"}
                  </td>
                  <td className="small muted">
                    {row.submittedAt ? row.submittedAt.toISOString().slice(0, 10) : "not submitted"}
                  </td>
                  <td>
                    <Link className="small" href={`/app/mocks/attempt/${row.id}`}>
                      Review
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <div className="split" style={{ marginTop: "2rem" }}>
        <div>
          <h2 style={{ fontSize: "1.3rem" }}>Selected levels</h2>
          {grants.length === 0 ? (
            <p className="small muted">None yet. Choose a starting level in onboarding.</p>
          ) : (
            <ul className="list">
              {grants.map((grant) => (
                <li key={`${grant.levelName}-${grant.instrumentName}-${grant.grantedAt.toISOString()}`} className="list-item">
                  <div>
                    <h4>
                      {grant.familyName} · {grant.instrumentName ?? "all instruments"} · {grant.levelName}
                    </h4>
                    <p>
                      Granted by {grant.source.replace("_", " ")} on {grant.grantedAt.toISOString().slice(0, 10)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h2 style={{ fontSize: "1.3rem" }}>Bookmarked lessons</h2>
          {bookmarks.length === 0 ? (
            <p className="small muted">No bookmarks yet.</p>
          ) : (
            <ul className="list">
              {bookmarks.map((bookmark) => (
                <li key={bookmark.id} className="list-item">
                  <div>
                    <h4>{bookmark.lessonTitle ?? "Lesson removed"}</h4>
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
