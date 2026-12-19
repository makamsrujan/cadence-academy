import Link from "next/link";
import { asc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import { courses, lessons, modules } from "@/db/schema";
import { requireUser } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function ClassroomIndexPage() {
  await requireUser("/app/classroom");
  const db = await getDb();

  const published = await db
    .select({ id: courses.id, title: courses.title, slug: courses.slug })
    .from(courses)
    .where(eq(courses.status, "published"));

  const courseIds = published.map((course) => course.id);
  const rows = courseIds.length
    ? await db
        .select({
          lessonId: lessons.id,
          lessonTitle: lessons.title,
          courseTitle: courses.title,
          courseSlug: courses.slug,
          moduleTitle: modules.title,
          kind: lessons.kind,
        })
        .from(lessons)
        .innerJoin(modules, eq(modules.id, lessons.moduleId))
        .innerJoin(courses, eq(courses.id, modules.courseId))
        .where(inArray(modules.courseId, courseIds))
        .orderBy(asc(modules.ordinal), asc(lessons.ordinal))
    : [];

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Study</div>
          <h1 style={{ fontSize: "2.1rem", marginTop: "0.3rem" }}>AI classroom</h1>
        </div>
        <Link href="/app/practice" className="btn small ghost">
          Practice studio
        </Link>
      </div>

      {rows.length === 0 ? (
        <div className="card flat">
          <h3>No lessons published yet</h3>
          <p className="small muted" style={{ maxWidth: "62ch" }}>
            The classroom shows published lessons from published courses. Each lesson carries its
            syllabus mapping, so the tutor can answer within scope. Until the reference course is
            reviewed, this room is intentionally empty rather than filled with sample videos.
          </p>
          <Link href="/qualifications" className="btn small ghost">
            See the catalogue
          </Link>
        </div>
      ) : (
        <div className="list">
          {rows.map((row) => (
            <Link key={row.lessonId} href={`/app/classroom/${row.lessonId}`} className="list-item">
              <span className="ord">{row.kind === "video" ? "▶" : "•"}</span>
              <div>
                <h4>{row.lessonTitle}</h4>
                <p>
                  {row.courseTitle} · {row.moduleTitle}
                </p>
              </div>
              <span className="btn small ghost">Open</span>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
