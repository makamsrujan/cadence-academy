import Link from "next/link";
import { listPublishedCourses } from "@/server/catalogue";
import { getAccessContext } from "@/server/access";
import { requireUser } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function CoursesPage() {
  const user = await requireUser("/app/courses");
  const [courses, ctx] = await Promise.all([listPublishedCourses(), getAccessContext(user)]);

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Study</div>
          <h1 style={{ fontSize: "2.1rem", marginTop: "0.3rem" }}>My courses</h1>
        </div>
        <Link href="/app/onboarding" className="btn small ghost">
          Add a pathway
        </Link>
      </div>

      {!ctx.subscription && (
        <div className="notice" style={{ marginBottom: "1.5rem" }}>
          <strong>No active plan.</strong> Courses open with an active premium subscription and a
          grade entitlement. <Link href="/app/subscription">See plans</Link>.
        </div>
      )}

      {courses.length === 0 ? (
        <div className="card flat">
          <h3>No published courses yet</h3>
          <p className="small muted" style={{ maxWidth: "62ch" }}>
            A course is published only when its syllabus document is verified, every mandatory
            requirement is mapped to a reviewed lesson, and the coverage dashboard reports complete.
            The catalogue and syllabus registry are live; the reference course is the next
            milestone.
          </p>
          <div className="row">
            <Link href="/qualifications" className="btn small ghost">
              Browse catalogue
            </Link>
            <Link href="/app/practice" className="btn small">
              Use the practice studio
            </Link>
          </div>
        </div>
      ) : (
        <table className="data">
          <thead>
            <tr>
              <th>Course</th>
              <th>Qualification</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {courses.map((course) => (
              <tr key={course.id}>
                <td>
                  <strong>{course.title}</strong>
                  <div className="small muted">{course.instrumentName ?? "Subject exam"} · {course.levelName}</div>
                </td>
                <td className="small">{course.familyName}</td>
                <td>
                  <span className={`badge ${course.syllabusComplete ? "ok" : "warn"}`}>
                    {course.syllabusComplete ? "Syllabus complete" : "Coverage incomplete"}
                  </span>
                </td>
                <td>
                  <Link href={`/app/courses/${course.slug}`} className="btn small ghost">
                    Open
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
