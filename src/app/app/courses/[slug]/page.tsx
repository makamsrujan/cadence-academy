import Link from "next/link";
import { notFound } from "next/navigation";
import { accessReasonMessage } from "@/lib/access";
import { getCourseBySlug } from "@/server/catalogue";
import { canOpenCourse } from "@/server/access";
import { requireUser } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function CoursePage({ params }: { params: Promise<{ slug: string }> }) {
  const user = await requireUser();
  const { slug } = await params;
  const data = await getCourseBySlug(slug);
  if (!data) notFound();

  const { course, modules, lessons } = data;
  const access = await canOpenCourse(user, course);

  return (
    <>
      <Link href="/app/courses" className="small muted">
        &larr; My courses
      </Link>

      <div className="page-head" style={{ marginTop: "1rem" }}>
        <div>
          <div className="eyebrow">
            {course.familyName} · {course.instrumentName ?? "Subject exam"} · {course.levelName}
          </div>
          <h1 style={{ fontSize: "2.2rem", marginTop: "0.3rem" }}>{course.title}</h1>
          {course.summary && <p className="lede" style={{ marginTop: "0.75rem" }}>{course.summary}</p>}
        </div>
        <div className="row">
          <span className={`badge ${course.syllabusComplete ? "ok" : "warn"}`}>
            {course.syllabusComplete ? "Syllabus complete" : "Coverage incomplete"}
          </span>
          {access.reason === "staff_preview" && <span className="badge warn">Staff preview</span>}
        </div>
      </div>

      {!access.allowed ? (
        <div className="card" style={{ maxWidth: 620 }}>
          <h3>{access.reason === "grade_locked" ? "Grade not yet unlocked" : "Premium content"}</h3>
          <p className="small muted">{accessReasonMessage(access.reason)}</p>
          <div className="row">
            {access.showPaywall ? (
              <Link href="/app/subscription" className="btn">
                View plans
              </Link>
            ) : (
              <Link href="/app/onboarding" className="btn">
                Choose a starting level
              </Link>
            )}
            <Link href="/app/practice" className="btn ghost">
              Practice studio
            </Link>
          </div>
        </div>
      ) : modules.length === 0 ? (
        <div className="card flat">
          <h3>Course outline not published</h3>
          <p className="small muted" style={{ marginBottom: 0 }}>
            This course exists but has no modules yet. Lessons are authored against specific
            syllabus requirements and only appear here once reviewed.
          </p>
        </div>
      ) : (
        <div className="stack" style={{ marginTop: "1.5rem" }}>
          {modules.map((module) => {
            const moduleLessons = lessons
              .filter((lesson) => lesson.moduleId === module.id)
              .filter((lesson) => lesson.status === "published" || access.reason === "staff_preview");
            return (
              <section key={module.id} className="card">
                <div className="spread">
                  <h3>
                    <span className="muted small" style={{ marginRight: "0.5rem" }}>
                      {String(module.ordinal).padStart(2, "0")}
                    </span>
                    {module.title}
                  </h3>
                  <span className="small muted">{moduleLessons.length} lessons</span>
                </div>
                {module.summary && <p className="small muted">{module.summary}</p>}
                <div className="list" style={{ marginTop: "0.75rem" }}>
                  {moduleLessons.map((lesson) => (
                    <Link
                      key={lesson.id}
                      href={`/app/classroom/${lesson.id}`}
                      className="list-item"
                      style={{ gridTemplateColumns: "2.5rem minmax(0,1fr) auto" }}
                    >
                      <span className="ord">{lesson.ordinal}</span>
                      <div>
                        <h4>{lesson.title}</h4>
                        <p>
                          {lesson.kind.replace("_", " ")}
                          {lesson.durationSeconds ? ` · ${Math.round(lesson.durationSeconds / 60)} min` : ""}
                          {lesson.status !== "published" ? " · draft" : ""}
                        </p>
                      </div>
                      <span className="btn small ghost">Open</span>
                    </Link>
                  ))}
                  {moduleLessons.length === 0 && (
                    <p className="small muted" style={{ padding: "0.75rem 0" }}>
                      No lessons in this module yet.
                    </p>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
