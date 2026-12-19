import Link from "next/link";
import { notFound } from "next/navigation";
import {
  createLessonAction,
  createRequirementAction,
  mapCoverageAction,
  publishCourseAction,
  recomputeCoverageAction,
  setLessonStatusAction,
  unpublishCourseAction,
} from "@/app/actions/admin";
import { generateCourseOutlineAction } from "@/app/actions/syllabus";
import { canPublishCourse } from "@/lib/syllabus/coverage";
import { getCourseCoverage } from "@/server/admin";
import { requireUser } from "@/server/session";
import { can } from "@/lib/auth/rbac";

export const dynamic = "force-dynamic";

const SECTIONS = [
  "performance",
  "technical_work",
  "supporting_test",
  "aural",
  "sight_reading",
  "improvisation",
  "musical_knowledge",
  "theory",
  "session_skills",
  "written_paper",
  "teaching_practice",
  "other",
];

export default async function CourseCoveragePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; published?: string; mapped?: string }>;
}) {
  const user = await requireUser("/admin/courses");
  const { id } = await params;
  const messages = await searchParams;
  const coverage = await getCourseCoverage(id);
  if (!coverage) notFound();

  const canWriteCurriculum = can(user.role, "curriculum:write");
  const canPublish = can(user.role, "content:publish");
  const gate = canPublishCourse(coverage.report, {
    status: coverage.course.status as "draft" | "in_review" | "approved" | "published" | "retired",
    syllabusDocumentId: coverage.course.syllabusDocumentId,
    syllabusDocumentVerification:
      (coverage.document?.verification as "unverified" | "in_review" | "verified" | "rejected") ?? null,
  });

  const mappingByRequirement = new Map<string, Array<{ lessonId: string; coverage: string }>>();
  for (const row of coverage.mapping) {
    const list = mappingByRequirement.get(row.requirementId) ?? [];
    list.push({ lessonId: row.lessonId, coverage: row.coverage });
    mappingByRequirement.set(row.requirementId, list);
  }

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">
            {coverage.course.familyName} · {coverage.course.instrumentName ?? "subject-based"} ·{" "}
            {coverage.course.levelName}
          </div>
          <h1 style={{ fontSize: "2rem", marginTop: "0.3rem" }}>{coverage.course.title}</h1>
        </div>
        <div className="row" style={{ gap: "0.5rem" }}>
          <span className={`badge ${coverage.course.status === "published" ? "ok" : "warn"}`}>
            {coverage.course.status.replace("_", " ")}
          </span>
          <span className={`badge ${coverage.report.complete ? "ok" : "bad"}`}>
            {coverage.report.percent}% mandatory coverage
          </span>
        </div>
      </div>

      {messages.error && (
        <div className="alert" role="alert">
          {messages.error}
        </div>
      )}
      {messages.published && <div className="card flat" style={{ marginBottom: "1rem" }}>Course published.</div>}
      {messages.mapped && (
        <div className="card flat" style={{ marginBottom: "1rem" }}>
          Coverage mapping saved. Recompute to refresh the cached completeness flag.
        </div>
      )}

      <div className="split">
        <div>
          <h2 style={{ fontSize: "1.25rem" }}>Coverage by requirement</h2>
          {coverage.requirements.length === 0 ? (
            <p className="small muted">
              No requirements are recorded for this course. Transcribe them from the official document
              below - the platform will not invent them.
            </p>
          ) : (
            <div className="stack" style={{ marginTop: "0.75rem" }}>
              {coverage.requirements.map((requirement) => {
                const state = coverage.report.states.find((entry) => entry.requirement.id === requirement.id);
                const mappings = mappingByRequirement.get(requirement.id) ?? [];
                return (
                  <article key={requirement.id} className="card flat">
                    <div className="spread" style={{ alignItems: "flex-start" }}>
                      <div style={{ maxWidth: "70%" }}>
                        <strong>
                          {requirement.code}
                          <span className="muted" style={{ fontWeight: 400 }}>
                            {" "}
                            · {requirement.section.replace("_", " ")}
                            {requirement.isMandatory ? "" : " · optional"}
                          </span>
                        </strong>
                        <p className="small" style={{ margin: "0.35rem 0 0" }}>
                          {requirement.statement}
                        </p>
                      </div>
                      <div className="row" style={{ gap: "0.4rem", flexWrap: "wrap", justifyContent: "flex-end" }}>
                        <span className={`badge ${state?.satisfied ? "ok" : requirement.isMandatory ? "bad" : ""}`}>
                          {state?.satisfied
                            ? `${state.fullLessons.length} published lesson${state.fullLessons.length === 1 ? "" : "s"}`
                            : requirement.isMandatory
                              ? "uncovered"
                              : "optional, uncovered"}
                        </span>
                        <span
                          className={`badge ${requirement.reviewStatus === "educator_approved" ? "ok" : requirement.isMandatory ? "warn" : ""}`}
                          title="Educator sign-off is required before this course can publish"
                        >
                          {requirement.reviewStatus === "educator_approved"
                            ? "educator approved"
                            : requirement.reviewStatus.replace("_", " ")}
                        </span>
                      </div>
                    </div>

                    {mappings.length > 0 && (
                      <p className="small muted" style={{ margin: "0.5rem 0 0" }}>
                        Mapped:{" "}
                        {mappings
                          .map((mapping) => {
                            const lesson = coverage.lessons.find((row) => row.id === mapping.lessonId);
                            return `${lesson?.title ?? "lesson"} (${mapping.coverage}, ${lesson?.status ?? "draft"})`;
                          })
                          .join("; ")}
                      </p>
                    )}

                    {canWriteCurriculum && coverage.lessons.length > 0 && (
                      <form action={mapCoverageAction} className="row" style={{ gap: "0.5rem", marginTop: "0.6rem", flexWrap: "wrap" }}>
                        <input type="hidden" name="courseId" value={coverage.course.id} />
                        <input type="hidden" name="requirementId" value={requirement.id} />
                        <select name="lessonId" aria-label="Lesson" required style={{ flex: 2, minWidth: 180 }}>
                          <option value="">Choose lesson…</option>
                          {coverage.lessons.map((lesson) => (
                            <option key={lesson.id} value={lesson.id}>
                              {lesson.moduleTitle} · {lesson.ordinal}. {lesson.title} ({lesson.status})
                            </option>
                          ))}
                        </select>
                        <select name="coverage" aria-label="Coverage" style={{ flex: 1, minWidth: 120 }}>
                          <option value="full">Full coverage</option>
                          <option value="partial">Partial</option>
                        </select>
                        <button className="btn small ghost" type="submit">
                          Map
                        </button>
                      </form>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          <h2 style={{ fontSize: "1.25rem", marginTop: "1.75rem" }}>Lessons</h2>
          {coverage.lessons.length === 0 ? (
            <p className="small muted">No lessons yet. A lesson stays invisible to students until reviewed and published.</p>
          ) : (
            <table className="data">
              <thead>
                <tr>
                  <th>Module</th>
                  <th>Lesson</th>
                  <th>Status</th>
                  <th>Review</th>
                </tr>
              </thead>
              <tbody>
                {coverage.lessons.map((lesson) => (
                  <tr key={lesson.id}>
                    <td className="small">{lesson.moduleTitle}</td>
                    <td>
                      {lesson.ordinal}. {lesson.title}
                    </td>
                    <td>
                      <span className={`badge ${lesson.status === "published" ? "ok" : ""}`}>{lesson.status}</span>
                    </td>
                    <td>
                      {can(user.role, "content:review") && (
                        <form action={setLessonStatusAction} className="row" style={{ gap: "0.35rem" }}>
                          <input type="hidden" name="courseId" value={coverage.course.id} />
                          <input type="hidden" name="lessonId" value={lesson.id} />
                          <select name="status" aria-label="New status" defaultValue={lesson.status}>
                            <option value="draft">draft</option>
                            <option value="in_review">in review</option>
                            <option value="approved">approved</option>
                            <option value="published">published</option>
                          </select>
                          <button className="btn small ghost" type="submit">
                            Set
                          </button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div>
          <div className="card">
            <div className="eyebrow">Publication gate</div>
            {gate.ok ? (
              <p className="small" style={{ marginTop: "0.5rem" }}>
                Every mandatory requirement is covered by a published lesson and the syllabus source is
                verified. This course may be published.
              </p>
            ) : (
              <ul className="list small" style={{ marginTop: "0.5rem" }}>
                {gate.reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            )}
            <div className="row" style={{ gap: "0.5rem", marginTop: "0.75rem", flexWrap: "wrap" }}>
              {canPublish && !gate.ok && coverage.course.status !== "published" && (
                <form action={publishCourseAction}>
                  <input type="hidden" name="courseId" value={coverage.course.id} />
                  <button className="btn small" type="submit">
                    Attempt publish
                  </button>
                </form>
              )}
              {canPublish && gate.ok && coverage.course.status !== "published" && (
                <form action={publishCourseAction}>
                  <input type="hidden" name="courseId" value={coverage.course.id} />
                  <button className="btn small" type="submit">
                    Publish course
                  </button>
                </form>
              )}
              {canPublish && coverage.course.status === "published" && (
                <form action={unpublishCourseAction} className="stack">
                  <input type="hidden" name="courseId" value={coverage.course.id} />
                  <input name="reason" placeholder="Reason for unpublishing" aria-label="Reason" required minLength={10} />
                  <button className="btn small danger" type="submit">
                    Unpublish
                  </button>
                </form>
              )}
              {canWriteCurriculum && coverage.lessons.length === 0 && (
                <form action={generateCourseOutlineAction}>
                  <input type="hidden" name="courseId" value={coverage.course.id} />
                  <button className="btn small ghost" type="submit">
                    Generate outline from verified requirements
                  </button>
                </form>
              )}
              {canWriteCurriculum && (
                <form action={recomputeCoverageAction}>
                  <input type="hidden" name="courseId" value={coverage.course.id} />
                  <button className="btn small ghost" type="submit">
                    Recompute completeness
                  </button>
                </form>
              )}
            </div>
            <p className="small muted" style={{ marginTop: "0.75rem", marginBottom: 0 }}>
              {coverage.report.satisfiedCount} of {coverage.report.mandatoryCount} mandatory requirements
              satisfied
              {coverage.report.partialOnly.length > 0
                ? ` · ${coverage.report.partialOnly.length} have partial coverage only`
                : ""}
              .
            </p>
          </div>

          <div className="card flat" style={{ marginTop: "1rem" }}>
            <div className="eyebrow">Official source</div>
            {coverage.document ? (
              <>
                <p className="small" style={{ marginTop: "0.4rem" }}>
                  {coverage.document.title} · {coverage.document.versionLabel}
                </p>
                <p className="small muted">
                  Verification: {coverage.document.verification} · status {coverage.document.status}
                </p>
                <a href={coverage.document.sourceUrl} target="_blank" rel="noreferrer" className="small">
                  Open official document
                </a>
              </>
            ) : (
              <p className="small muted" style={{ marginTop: "0.4rem" }}>
                No official document is linked. Requirements cannot be recorded until one is attached.{" "}
                <Link href="/admin/courses">Edit the course</Link> or{" "}
                <Link href="/admin/syllabus">add a source</Link>.
              </p>
            )}
          </div>

          {canWriteCurriculum && (
            <>
              <form action={createRequirementAction} className="card" style={{ marginTop: "1rem" }}>
                <div className="eyebrow">Transcribe a requirement</div>
                <div className="row" style={{ gap: "0.5rem", flexWrap: "wrap", marginTop: "0.5rem" }}>
                  <div className="field" style={{ flex: 1, minWidth: 90 }}>
                    <label htmlFor="code">Code</label>
                    <input id="code" name="code" required maxLength={40} placeholder="A1" />
                  </div>
                  <div className="field" style={{ flex: 2, minWidth: 140 }}>
                    <label htmlFor="section">Section</label>
                    <select id="section" name="section" defaultValue="performance">
                      {SECTIONS.map((section) => (
                        <option key={section} value={section}>
                          {section.replace("_", " ")}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field" style={{ flex: 1, minWidth: 90 }}>
                    <label htmlFor="pageRef">Page</label>
                    <input id="pageRef" name="pageRef" maxLength={40} placeholder="14" />
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="statement">Requirement as printed in the official document</label>
                  <textarea id="statement" name="statement" rows={3} required minLength={10} />
                  <span className="small muted">
                    Copy the wording you can verify. Path and pathway come from the course record.
                  </span>
                </div>
                <label className="check">
                  <input type="checkbox" name="isMandatory" defaultChecked /> Mandatory for this pathway
                </label>
                <button className="btn" type="submit" style={{ marginTop: "0.6rem" }}>
                  Record requirement
                </button>
              </form>

              <form action={createLessonAction} className="card" style={{ marginTop: "1rem" }}>
                <div className="eyebrow">Create a draft lesson</div>
                <div className="field">
                  <label htmlFor="moduleTitle">Module</label>
                  <input id="moduleTitle" name="moduleTitle" required maxLength={160} placeholder="Technical work" />
                </div>
                <div className="field">
                  <label htmlFor="lessonTitle">Lesson title</label>
                  <input id="lessonTitle" name="title" required maxLength={160} placeholder="Fingering for the A major scale" />
                </div>
                <div className="field">
                  <label htmlFor="kind">Lesson type</label>
                  <select id="kind" name="kind" defaultValue="video">
                    <option value="video">video</option>
                    <option value="interactive">interactive</option>
                    <option value="theory">theory</option>
                    <option value="practice">practice</option>
                    <option value="assessment">assessment</option>
                  </select>
                </div>
                <button className="btn" type="submit">
                  Create lesson
                </button>
                <p className="small muted" style={{ marginTop: "0.6rem", marginBottom: 0 }}>
                  Publishing requires objectives and teaching notes, so an empty placeholder can never
                  appear to students as a finished lesson.
                </p>
              </form>
            </>
          )}
        </div>
      </div>

      <p className="small muted" style={{ marginTop: "1.5rem" }}>
        <Link href="/admin/courses">Back to courses</Link>
      </p>
    </>
  );
}
