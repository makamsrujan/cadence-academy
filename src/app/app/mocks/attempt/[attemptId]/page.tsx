import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { courses, mockAnswers, mockAttempts, mockExams, mockItems } from "@/db/schema";
import { evaluateMockAccess } from "@/lib/access";
import { getAccessContext } from "@/server/access";
import { requireUser } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function MockResultPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  const user = await requireUser();
  const { attemptId } = await params;
  const db = await getDb();

  const [row] = await db
    .select({ attempt: mockAttempts, exam: mockExams })
    .from(mockAttempts)
    .innerJoin(mockExams, eq(mockExams.id, mockAttempts.mockExamId))
    .where(and(eq(mockAttempts.id, attemptId), eq(mockAttempts.userId, user.id)))
    .limit(1);

  if (!row) notFound();
  const [course] = row.exam.courseId ? await db.select().from(courses).where(eq(courses.id, row.exam.courseId)).limit(1) : [];
  const access = evaluateMockAccess(await getAccessContext(user), row.exam, course ?? null);
  if (!access.allowed) notFound();

  const answers = await db
    .select({
      awarded: mockAnswers.awardedMarks,
      feedback: mockAnswers.feedback,
      response: mockAnswers.response,
      prompt: mockItems.prompt,
      ordinal: mockItems.ordinal,
      marks: mockItems.marks,
      options: mockItems.options,
    })
    .from(mockAnswers)
    .innerJoin(mockItems, eq(mockItems.id, mockAnswers.itemId))
    .where(eq(mockAnswers.attemptId, attemptId))
    .orderBy(asc(mockItems.ordinal));

  const { attempt, exam } = row;
  const percent =
    attempt.maxScore && attempt.maxScore > 0 ? Math.round(((attempt.score ?? 0) / attempt.maxScore) * 100) : 0;

  return (
    <div style={{ maxWidth: 800 }}>
      <Link href="/app/mocks" className="small muted">
        &larr; Mock examinations
      </Link>

      <div className="page-head" style={{ marginTop: "1rem" }}>
        <div>
          <div className="eyebrow">Unofficial result</div>
          <h1 style={{ fontSize: "2rem", marginTop: "0.3rem" }}>{exam.title}</h1>
        </div>
        <div className="row"><span className="badge warn">Not a Trinity result</span>{access.reason === "staff_preview" && <span className="badge warn">Staff preview · draft</span>}</div>
      </div>

      <div className="grid cols-3">
        <div className="card">
          <div className="eyebrow">Score</div>
          <div className="numbered">
            {attempt.score ?? 0}/{attempt.maxScore ?? 0}
          </div>
          <p className="small muted" style={{ marginBottom: 0 }}>
            {percent}% of available marks
          </p>
        </div>
        <div className="card">
          <div className="eyebrow">Marking method</div>
          <p className="small" style={{ marginTop: "0.6rem", marginBottom: 0 }}>
            {(attempt.aiFeedback as { method?: string } | null)?.method ?? "authored answer key"}
          </p>
        </div>
        <div className="card">
          <div className="eyebrow">Submitted</div>
          <p className="small" style={{ marginTop: "0.6rem", marginBottom: 0 }}>
            {attempt.submittedAt?.toISOString().slice(0, 16).replace("T", " ") ?? "-"}
          </p>
        </div>
      </div>

      <div className="notice" style={{ marginTop: "1.5rem" }}>
        <strong>Read this as practice, not prediction.</strong> This paper was written by the academy.
        It is not set, marked or moderated by Trinity College London, and the score is not a Trinity
        mark or grade.
      </div>

      <h2 style={{ marginTop: "2rem", fontSize: "1.4rem" }}>Item review</h2>
      <div className="stack" style={{ marginTop: "0.75rem" }}>
        {answers.map((answer) => {
          const selected = (answer.response as { selectedIndex?: number } | null)?.selectedIndex;
          return (
            <div key={answer.ordinal} className="card flat">
              <div className="spread">
                <strong className="small">Question {answer.ordinal}</strong>
                <span className={`badge ${answer.awarded && answer.awarded > 0 ? "ok" : "warn"}`}>
                  {answer.awarded ?? 0}/{answer.marks}
                </span>
              </div>
              <p className="small" style={{ marginTop: "0.5rem" }}>{answer.prompt}</p>
              {selected !== undefined && selected !== null && answer.options?.[selected] && (
                <p className="small muted" style={{ marginBottom: "0.35rem" }}>
                  Your answer: {answer.options[selected]}
                </p>
              )}
              <p className="small" style={{ marginBottom: 0 }}>{answer.feedback}</p>
            </div>
          );
        })}
      </div>

      <div className="row" style={{ marginTop: "1.5rem" }}>
        <Link href={`/app/mocks/${exam.id}`} className="btn small ghost">
          Attempt again
        </Link>
        <Link href="/app/practice" className="btn small">
          Practise the weak spots
        </Link>
      </div>
    </div>
  );
}
