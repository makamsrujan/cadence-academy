import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { courses, mockAttempts, mockExams } from "@/db/schema";
import { requireUser } from "@/server/session";
import { getAccessContext } from "@/server/access";
import { evaluateMockAccess } from "@/lib/access";

export const dynamic = "force-dynamic";

export default async function MocksPage() {
  const user = await requireUser("/app/mocks");
  const db = await getDb();
  const ctx = await getAccessContext(user);

  const exams = await db
    .select({
      id: mockExams.id,
      title: mockExams.title,
      kind: mockExams.kind,
      isSample: mockExams.isSample,
      durationMinutes: mockExams.durationMinutes,
      totalMarks: mockExams.totalMarks,
      courseTitle: courses.title,
      courseId: mockExams.courseId,
      status: mockExams.status,
      course: { id: courses.id, familyId: courses.familyId, instrumentId: courses.instrumentId, levelId: courses.levelId, status: courses.status },
    })
    .from(mockExams)
    .leftJoin(courses, eq(courses.id, mockExams.courseId))
    .where(eq(mockExams.status, "published"))
    .orderBy(desc(mockExams.publishedAt));

  const availableExams = exams.filter((exam) => evaluateMockAccess(ctx, exam, exam.course).allowed);
  const attempts = await db
    .select({
      id: mockAttempts.id,
      score: mockAttempts.score,
      maxScore: mockAttempts.maxScore,
      submittedAt: mockAttempts.submittedAt,
      status: mockAttempts.status,
      title: mockExams.title,
    })
    .from(mockAttempts)
    .innerJoin(mockExams, eq(mockExams.id, mockAttempts.mockExamId))
    .where(eq(mockAttempts.userId, user.id))
    .orderBy(desc(mockAttempts.startedAt))
    .limit(10);

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Unofficial practice</div>
          <h1 style={{ fontSize: "2.1rem", marginTop: "0.3rem" }}>Mock examinations</h1>
        </div>
      </div>

      <div className="notice" style={{ marginBottom: "1.5rem" }}>
        <strong>Not a Trinity examination.</strong> Mock papers and feedback are produced by the
        academy for preparation. They are marked against our own criteria, are not examined or
        endorsed by Trinity College London, and do not predict an official result.
      </div>

      {availableExams.length === 0 ? (
        <div className="card flat">
          <h3>No mocks published yet</h3>
          <p className="small muted" style={{ marginBottom: 0 }}>
            A mock paper appears here when its course is published and every item has been reviewed
            against the mapped syllabus requirements.
          </p>
        </div>
      ) : (
        <div className="grid cols-2">
          {availableExams.map((exam) => (
            <div key={exam.id} className="card" style={{ display: "flex", flexDirection: "column" }}>
              <div className="spread">
                <h3 style={{ fontSize: "1.15rem" }}>{exam.title}</h3>
                {exam.isSample ? <span className="badge warn">Platform sample</span> : <span className="badge">{exam.kind}</span>}
              </div>
              <p className="small muted" style={{ marginTop: "0.4rem" }}>
                {exam.courseTitle ?? "Not tied to a course"} · {exam.totalMarks} marks
                {exam.durationMinutes ? ` · suggested ${exam.durationMinutes} min` : ""}
              </p>
              <Link href={`/app/mocks/${exam.id}`} className="btn small" style={{ marginTop: "auto", alignSelf: "start" }}>
                Attempt
              </Link>
            </div>
          ))}
        </div>
      )}

      <section style={{ marginTop: "2.5rem" }}>
        <h2 style={{ fontSize: "1.4rem" }}>Attempt history</h2>
        {attempts.length === 0 ? (
          <p className="small muted">No attempts yet.</p>
        ) : (
          <table className="data" style={{ marginTop: "0.5rem" }}>
            <thead>
              <tr>
                <th>Paper</th>
                <th>Submitted</th>
                <th>Score</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {attempts.map((attempt) => (
                <tr key={attempt.id}>
                  <td className="small">{attempt.title}</td>
                  <td className="small">
                    {attempt.submittedAt ? attempt.submittedAt.toISOString().slice(0, 16).replace("T", " ") : "in progress"}
                  </td>
                  <td className="small">
                    {attempt.score ?? "-"} / {attempt.maxScore ?? "-"}
                  </td>
                  <td>
                    <Link href={`/app/mocks/attempt/${attempt.id}`} className="small">
                      Review
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
