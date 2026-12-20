import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { courses, mockExams, mockItems } from "@/db/schema";
import { evaluateMockAccess } from "@/lib/access";
import { getAccessContext } from "@/server/access";
import { submitMockAction } from "@/app/actions/mocks";
import { requireUser } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function MockAttemptPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;
  const { error } = await searchParams;
  const db = await getDb();

  const [exam] = await db.select().from(mockExams).where(eq(mockExams.id, id)).limit(1);
  if (!exam) notFound();
  const [course] = exam.courseId ? await db.select().from(courses).where(eq(courses.id, exam.courseId)).limit(1) : [];
  const access = evaluateMockAccess(await getAccessContext(user), exam, course ?? null);
  if (!access.allowed) notFound();

  const items = await db
    .select()
    .from(mockItems)
    .where(eq(mockItems.mockExamId, exam.id))
    .orderBy(asc(mockItems.ordinal));

  return (
    <div style={{ maxWidth: 780 }}>
      <Link href="/app/mocks" className="small muted">
        &larr; Mock examinations
      </Link>
      <div className="page-head" style={{ marginTop: "1rem" }}>
        <div>
          <div className="eyebrow">{exam.isSample ? "Platform sample" : "Course mock"}</div>
          <h1 style={{ fontSize: "2rem", marginTop: "0.3rem" }}>{exam.title}</h1>
        </div>
        <div className="row"><span className="badge warn">Unofficial</span>{access.reason === "staff_preview" && <span className="badge warn">Staff preview · draft</span>}</div>
      </div>

      {exam.instructions && <p className="small muted">{exam.instructions}</p>}
      {error && <div className="alert" role="alert">{error}</div>}

      {exam.isSample && (
        <div className="notice" style={{ marginBottom: "1.25rem" }}>
          This sample is not aligned to any Trinity syllabus. It exists to demonstrate the
          assessment engine, and its questions are original to this platform.
        </div>
      )}

      <form action={submitMockAction} className="stack">
        <input type="hidden" name="mockId" value={exam.id} />
        {items.map((item) => (
          <fieldset key={item.id} className="card" style={{ border: "1px solid var(--paper-line)" }}>
            <legend className="small muted">
              Question {item.ordinal} · {item.marks} mark{item.marks === 1 ? "" : "s"}
            </legend>
            <p style={{ marginTop: "0.5rem" }}>{item.prompt}</p>
            {item.type === "multiple_choice" ? (
              <div className="stack" style={{ gap: "0.4rem" }}>
                {(item.options ?? []).map((option, index) => (
                  <label key={index} className="check" style={{ marginBottom: 0 }}>
                    <input type="radio" name={`item-${item.id}`} value={index} required />
                    <span>{option}</span>
                  </label>
                ))}
              </div>
            ) : (
              <div className="field">
                <label htmlFor={`item-${item.id}`}>Your answer</label>
                <textarea id={`item-${item.id}`} name={`item-${item.id}`} />
              </div>
            )}
          </fieldset>
        ))}

        <label className="check">
          <input type="checkbox" name="acknowledge" required />
          <span>
            I understand this is an unofficial mock, marked automatically against the academy&rsquo;s
            answer key, and is not a Trinity examination or examiner decision.
          </span>
        </label>

        <div className="row">
          <button className="btn" type="submit">
            Submit for marking
          </button>
          <Link href="/app/mocks" className="btn ghost">
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
