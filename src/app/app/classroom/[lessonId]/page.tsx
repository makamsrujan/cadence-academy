import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import { FLAG_KEYS, isFlagEnabled } from "@/lib/features";
import { listLessonExercises } from "@/server/practice";
import { lessonNotes, lessonRequirementCoverage, mockExams, mockItems, progressRecords, resources, resourceLinks, studentProfiles, syllabusRequirements, videoAssets } from "@/db/schema";
import { accessReasonMessage, evaluateLessonAccess, evaluateMockAccess } from "@/lib/access";
import { LessonPlayer } from "@/components/lesson-player";
import { TutorPanel } from "@/components/tutor-panel";
import { DemoKeyboard } from "@/components/demo-keyboard";
import { getDemo, suggestDemo } from "@/lib/demo/piano";
import { deriveChapters, parseCues } from "@/lib/media/transcript";
import { markLessonAction, saveNoteAction } from "@/app/actions/progress";
import { getLessonContext } from "@/server/catalogue";
import { getAccessContext } from "@/server/access";
import { requireUser } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function LessonPage({ params }: { params: Promise<{ lessonId: string }> }) {
  const user = await requireUser();
  const { lessonId } = await params;
  const context = await getLessonContext(lessonId);
  if (!context) notFound();

  const { lesson, course, module: lessonModule, familyName, instrumentName, levelName } = context;
  const accessContext = await getAccessContext(user);
  const access = evaluateLessonAccess(accessContext, {
    id: course.id,
    familyId: course.familyId,
    instrumentId: course.instrumentId,
    levelId: course.levelId,
    status: course.status,
  }, lesson.status);

  if (!access.allowed) {
    return (
      <div className="card" style={{ maxWidth: 620 }}>
        <div className="eyebrow">Lesson locked</div>
        <h2 style={{ marginTop: "0.4rem" }}>{lesson.title}</h2>
        <p className="small muted">{accessReasonMessage(access.reason)}</p>
        <div className="row">
          <Link href="/app/subscription" className="btn">
            View plans
          </Link>
          <Link href="/app/courses" className="btn ghost">
            My courses
          </Link>
        </div>
      </div>
    );
  }

  const db = await getDb();
  const [video] = lesson.videoAssetId
    ? await db.select().from(videoAssets).where(eq(videoAssets.id, lesson.videoAssetId)).limit(1)
    : [];
  const [note] = await db
    .select()
    .from(lessonNotes)
    .where(and(eq(lessonNotes.userId, user.id), eq(lessonNotes.lessonId, lesson.id)))
    .limit(1);
  const [progress] = await db
    .select()
    .from(progressRecords)
    .where(and(eq(progressRecords.userId, user.id), eq(progressRecords.lessonId, lesson.id)))
    .limit(1);
  const [profile] = await db.select({ voiceInputConsent: studentProfiles.voiceInputConsent }).from(studentProfiles).where(eq(studentProfiles.userId, user.id)).limit(1);

  const linkedRequirements = await db
    .select({ id: syllabusRequirements.id, statement: syllabusRequirements.statement, category: syllabusRequirements.category })
    .from(lessonRequirementCoverage)
    .innerJoin(syllabusRequirements, eq(syllabusRequirements.id, lessonRequirementCoverage.requirementId))
    .where(eq(lessonRequirementCoverage.lessonId, lesson.id));

  const freePracticeEnabled = await isFlagEnabled(db, FLAG_KEYS.freePractice);
  const linkedExercises = await listLessonExercises(accessContext, freePracticeEnabled, course.id, linkedRequirements.map((requirement) => requirement.id));

  const linkedQuizRows = linkedRequirements.length ? await db.selectDistinct({ exam: mockExams }).from(mockItems)
    .innerJoin(mockExams, eq(mockExams.id, mockItems.mockExamId))
    .where(and(eq(mockExams.courseId, course.id), inArray(mockItems.requirementId, linkedRequirements.map((requirement) => requirement.id)))) : [];
  const linkedQuizzes = linkedQuizRows.map((row) => row.exam).filter((exam) => evaluateMockAccess(accessContext, exam, course).allowed);

  const demoIds = instrumentName?.toLowerCase() === "piano" ? Array.from(
    new Set(
      linkedRequirements
        .map((row) => suggestDemo(row.statement)?.id)
        .filter((id): id is string => Boolean(id)),
    ),
  ) : [];

  const lessonResources =
    linkedRequirements.length > 0
      ? await db
          .select({
            id: resources.id,
            title: resources.title,
            kind: resources.kind,
            licenseId: resources.licenseId,
          })
          .from(resourceLinks)
          .innerJoin(resources, eq(resources.id, resourceLinks.resourceId))
          .where(
            and(
              eq(resourceLinks.targetType, "requirement"),
              eq(resources.status, "published"),
              inArray(resourceLinks.targetId, linkedRequirements.map((row) => row.id)),
            ),
          )
      : [];

  const cues = parseCues(lesson.transcript);
  const chapters = deriveChapters(cues);

  return (
    <>
      <div className="row small muted" style={{ marginBottom: "0.5rem" }}>
        <Link href={`/app/courses/${course.slug}`}>{course.title}</Link>
        <span>/</span>
        <span>{lessonModule.title}</span>
      </div>
      <div className="page-head">
        <div>
          <div className="eyebrow">
            {familyName} · {instrumentName ?? "Subject exam"} · {levelName}
          </div>
          <h1 style={{ fontSize: "2rem", marginTop: "0.3rem" }}>{lesson.title}</h1>
        </div>
        <div className="row">
          {progress?.state === "completed" && <span className="badge ok">Reviewed</span>}
          {lesson.status !== "published" && <span className="badge warn">Staff preview</span>}
        </div>
      </div>

      <nav className="card flat" aria-label="Lesson sequence" style={{ marginBottom: "1.5rem" }}>
        <div className="eyebrow">Lesson sequence</div>
        <ol className="small" style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem 1.8rem", paddingLeft: "1.2rem", marginBottom: 0 }}>
          {Boolean(lesson.objectives?.length) && <li><a href="#objectives">Objectives</a></li>}
          <li><a href="#lesson-notes">Learn</a></li>
          {demoIds.length > 0 && <li><a href="#demonstration">Demonstration</a></li>}
          <li><a href="#lesson-practice">Guided practice</a></li>
          {linkedQuizzes.length > 0 && <li><a href="#knowledge-check">Knowledge check</a></li>}
          <li><a href="#lesson-review">Review</a></li>
        </ol>
      </nav>

      <div className="split">
        <div className="stack">
          <LessonPlayer
            lessonId={lesson.id}
            src={null}
            startSeconds={progress?.lastPositionSeconds ?? 0}
            chapters={chapters}
            transcriptCues={cues}
            videoState={video?.status === "ready" ? "no_provider" : "missing"}
          />

          {video && video.status === "ready" ? (
            <div className="piano-roll" style={{ display: "grid", placeItems: "center", minHeight: 280 }}>
              <p className="small" style={{ color: "var(--paper)", margin: 0, padding: "1rem" }}>
                Video asset is ready, but no playback provider is configured for this deployment.
                Set VIDEO_PROVIDER and the signing key to stream this lesson.
              </p>
            </div>
          ) : (
            <div className="card flat" style={{ borderStyle: "dashed" }}>
              <div className="row">
                <span className="badge warn">No video published</span>
              </div>
              <p className="small muted" style={{ marginTop: "0.6rem", marginBottom: 0 }}>
                This lesson has no published video yet. Notes, objectives and the tutor still work;
                a lesson is never marked as an AI video until the reviewed video asset exists.
              </p>
            </div>
          )}

          {lessonResources.length > 0 && (
            <div className="card">
              <div className="eyebrow">Resources for this lesson</div>
              <ul className="small" style={{ marginTop: "0.6rem", marginBottom: 0, paddingLeft: "1.1rem" }}>
                {lessonResources.map((resource) => (
                  <li key={resource.id}>
                    <Link href={`/app/library/${resource.id}`}>{resource.title}</Link>{" "}
                    <span className="muted">({resource.kind.replace("_", " ")})</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {demoIds.length > 0 && <div id="demonstration">{demoIds.map((id) => {
            const demo = getDemo(id);
            return demo ? <DemoKeyboard key={id} demo={demo} /> : null;
          })}</div>}

          <div className="card flat" id="lesson-practice">
            <div className="eyebrow">Before you play</div>
            <p className="small muted" style={{ margin: "0.5rem 0" }}>
              Practice feedback is educational and is not an examination mark. Exercises shown here
              are the ones explicitly linked to this lesson’s requirements.
            </p>
            {linkedExercises.length ? <ul className="list">{linkedExercises.map((exercise) => (
              <li key={exercise.id}><Link className="btn small ghost" href={`/app/practice?exercise=${encodeURIComponent(exercise.id)}&lesson=${encodeURIComponent(lesson.id)}`}>{exercise.title}{exercise.status !== "published" ? " (staff preview)" : ""} →</Link></li>
            ))}</ul> : <p className="small muted">No approved practice exercises are linked to this lesson yet.</p>}
          </div>

          {lesson.objectives && lesson.objectives.length > 0 && (
            <div className="card" id="objectives">
              <div className="eyebrow">Learning objectives</div>
              <ul className="small" style={{ marginTop: "0.6rem", marginBottom: 0, paddingLeft: "1.1rem" }}>
                {lesson.objectives.map((objective) => (
                  <li key={objective}>{objective}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="card" id="lesson-notes">
            <div className="eyebrow">Lesson notes</div>
            {lesson.notesMarkdown ? (
              <div className="small" style={{ marginTop: "0.6rem", whiteSpace: "pre-wrap" }}>
                {lesson.notesMarkdown}
              </div>
            ) : (
              <p className="small muted" style={{ marginTop: "0.6rem", marginBottom: 0 }}>
                No notes have been approved for this lesson.
              </p>
            )}
          </div>

          {linkedQuizzes.length > 0 && <div className="card" id="knowledge-check"><div className="eyebrow">Check your understanding</div><p className="small muted">Original, unofficial questions. A quiz score alone does not establish mastery.</p><ul className="list">{linkedQuizzes.map((quiz) => <li key={quiz.id}><Link className="btn small ghost" href={`/app/mocks/${quiz.id}`}>{quiz.title}{quiz.status !== "published" ? " (staff preview)" : ""} →</Link></li>)}</ul></div>}

          <form action={saveNoteAction} className="card">
            <input type="hidden" name="lessonId" value={lesson.id} />
            <div className="field">
              <label htmlFor="body">My notes for this lesson</label>
              <textarea
                id="body"
                name="body"
                defaultValue={note?.body ?? ""}
                placeholder="Fingering reminder: 4-3-2 on the descending scale…"
              />
            </div>
            <button className="btn small ghost" type="submit">
              Save notes
            </button>
          </form>

          <form action={markLessonAction} className="row" id="lesson-review">
            <input type="hidden" name="courseId" value={course.id} />
            <input type="hidden" name="lessonId" value={lesson.id} />
            <input type="hidden" name="percent" value="35" />
            <button className="btn small ghost" type="submit">
              Mark in progress
            </button>
          </form>
          <p className="small muted">Marking this lesson reviewed records your place; it does not establish mastery.</p>
          <form action={markLessonAction} className="row">
            <input type="hidden" name="courseId" value={course.id} />
            <input type="hidden" name="lessonId" value={lesson.id} />
            <input type="hidden" name="percent" value="100" />
            <button className="btn small" type="submit">
              Mark lesson reviewed
            </button>
          </form>
        </div>

        <div className="stack">
          {lesson.status === "published" && course.status === "published" ? <TutorPanel lessonId={lesson.id} lessonTitle={lesson.title} demoIds={demoIds} voiceAllowed={profile?.voiceInputConsent !== false} /> : <div className="card flat"><strong>AI tutor unavailable for drafts</strong><p className="small muted">This preview contains material awaiting review. Tutor access requires published lessons and reviewed, verified sources.</p></div>}
          <Link href="/app/practice" className="card">
            <div className="eyebrow">Playing feedback</div>
            <p className="small" style={{ margin: "0.4rem 0 0" }}>
              Explore the practice studio; linked lesson exercises are listed under “Before you play”.
            </p>
            <span className="small">&rarr; Practice studio</span>
          </Link>
        </div>
      </div>
    </>
  );
}
