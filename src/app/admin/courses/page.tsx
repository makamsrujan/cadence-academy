import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  examPathways,
  instruments,
  levels,
  qualificationFamilies,
  syllabusDocuments,
} from "@/db/schema";
import { createCourseShellAction } from "@/app/actions/admin";
import { listCoursesForAdmin } from "@/server/admin";
import { requireUser } from "@/server/session";
import { can } from "@/lib/auth/rbac";

export const dynamic = "force-dynamic";

export default async function AdminCoursesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await requireUser("/admin/courses");
  const { error } = await searchParams;
  const db = await getDb();

  const [courses, families, allInstruments, allLevels, pathways, documents] = await Promise.all([
    listCoursesForAdmin(),
    db.select().from(qualificationFamilies).orderBy(asc(qualificationFamilies.sortOrder)),
    db.select().from(instruments).orderBy(asc(instruments.sortOrder)),
    db.select().from(levels).orderBy(asc(levels.ordinal)),
    db.select().from(examPathways),
    db
      .select({
        id: syllabusDocuments.id,
        title: syllabusDocuments.title,
        versionLabel: syllabusDocuments.versionLabel,
        familyId: syllabusDocuments.familyId,
        instrumentId: syllabusDocuments.instrumentId,
        verification: syllabusDocuments.verification,
      })
      .from(syllabusDocuments)
      .orderBy(asc(syllabusDocuments.title)),
  ]);

  const canWrite = can(user.role, "curriculum:write");

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Curriculum</div>
          <h1 style={{ fontSize: "2.1rem", marginTop: "0.3rem" }}>Courses and syllabus coverage</h1>
        </div>
        <span className="badge">{courses.length} courses</span>
      </div>

      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}

      <div className="notice" style={{ marginBottom: "1.25rem" }}>
        Requirements are transcribed from a verified official document and mapped to published lessons.
        The platform never generates syllabus requirements itself, and a course cannot be published
        until every mandatory requirement is fully covered by published lessons.
      </div>

      {courses.length === 0 ? (
        <p className="small muted">
          No courses exist yet. Create a course shell for one instrument and grade, link the official
          syllabus document, then transcribe its requirements.
        </p>
      ) : (
        <table className="data">
          <thead>
            <tr>
              <th>Course</th>
              <th>Qualification</th>
              <th>Status</th>
              <th>Document</th>
              <th>Syllabus complete</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {courses.map((course) => (
              <tr key={course.id}>
                <td>
                  <Link href={`/admin/courses/${course.id}`}>{course.title}</Link>
                </td>
                <td className="small">
                  {course.familyName}
                  <div className="muted">
                    {course.instrumentName ?? "subject-based"} · {course.levelName}
                  </div>
                </td>
                <td>
                  <span className={`badge ${course.status === "published" ? "ok" : "warn"}`}>
                    {course.status.replace("_", " ")}
                  </span>
                </td>
                <td className="small">{course.documentLabel ?? "not linked"}</td>
                <td>
                  <span className={`badge ${course.syllabusComplete ? "ok" : "bad"}`}>
                    {course.syllabusComplete ? "verified complete" : "not verified"}
                  </span>
                </td>
                <td>
                  <Link className="btn small ghost" href={`/admin/courses/${course.id}`}>
                    Open
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {canWrite && (
        <section style={{ marginTop: "2rem" }}>
          <h2 style={{ fontSize: "1.3rem" }}>Create a course shell</h2>
          <p className="small muted">
            A shell is a draft with no content. It exists so requirements can be transcribed against a
            specific instrument, grade and pathway - never a blend of several syllabuses.
          </p>
          <form action={createCourseShellAction} className="card" style={{ maxWidth: 720 }}>
            <div className="field">
              <label htmlFor="title">Course title</label>
              <input id="title" name="title" type="text" required maxLength={160} placeholder="Classical Piano Grade 3" />
            </div>
            <div className="row" style={{ gap: "0.75rem", flexWrap: "wrap" }}>
              <div className="field" style={{ flex: 1, minWidth: 180 }}>
                <label htmlFor="familyId">Family</label>
                <select id="familyId" name="familyId" required>
                  {families.map((family) => (
                    <option key={family.id} value={family.id}>
                      {family.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field" style={{ flex: 1, minWidth: 180 }}>
                <label htmlFor="instrumentId">Instrument or subject</label>
                <select id="instrumentId" name="instrumentId">
                  <option value="">Subject-based (theory, teaching) - no instrument</option>
                  {families.map((family) => (
                    <optgroup key={family.id} label={family.name}>
                      {allInstruments
                        .filter((instrument) => instrument.familyId === family.id)
                        .map((instrument) => (
                          <option key={instrument.id} value={instrument.id}>
                            {instrument.name}
                          </option>
                        ))}
                    </optgroup>
                  ))}
                </select>
              </div>
              <div className="field" style={{ flex: 1, minWidth: 180 }}>
                <label htmlFor="levelId">Level</label>
                <select id="levelId" name="levelId" required>
                  {families.map((family) => (
                    <optgroup key={family.id} label={family.name}>
                      {allLevels
                        .filter((level) => level.familyId === family.id)
                        .map((level) => (
                          <option key={level.id} value={level.id}>
                            {level.name}
                          </option>
                        ))}
                    </optgroup>
                  ))}
                </select>
              </div>
            </div>
            <div className="row" style={{ gap: "0.75rem", flexWrap: "wrap" }}>
              <div className="field" style={{ flex: 1, minWidth: 200 }}>
                <label htmlFor="pathwayId">Pathway (optional)</label>
                <select id="pathwayId" name="pathwayId">
                  <option value="">No pathway-specific requirements</option>
                  {pathways.map((pathway) => (
                    <option key={pathway.id} value={pathway.id}>
                      {pathway.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field" style={{ flex: 1, minWidth: 240 }}>
                <label htmlFor="syllabusDocumentId">Official syllabus document</label>
                <select id="syllabusDocumentId" name="syllabusDocumentId">
                  <option value="">Link later</option>
                  {documents.map((document) => (
                    <option key={document.id} value={document.id}>
                      {document.title} ({document.versionLabel}) · {document.verification}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <button className="btn" type="submit">
              Create draft course
            </button>
          </form>
        </section>
      )}
    </>
  );
}
