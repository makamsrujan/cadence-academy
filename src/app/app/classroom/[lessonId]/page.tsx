import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import { lessonNotes, lessonRequirementCoverage, progressRecords, resources, resourceLinks, syllabusRequirements, videoAssets } from "@/db/schema";
import { accessReasonMessage } from "@/lib/access";
import { LessonPlayer } from "@/components/lesson-player";
import { TutorPanel } from "@/components/tutor-panel";
import { PIANO_DEMOS, suggestDemo } from "@/lib/demo/piano";
import { deriveChapters, parseCues } from "@/lib/media/transcript";
import { markLessonAction, saveNoteAction } from "@/app/actions/progress";
import { getLessonContext } from "@/server/catalogue";
import { canOpenCourse } from "@/server/access";
import { requireUser } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function LessonPage({ params }: { params: Promise<{ lessonId: string }> }) {
  const user = await requireUser();
  const { lessonId } = await params;
  const context = await getLessonContext(lessonId);
  if (!context) notFound();

  const { lesson, course, module: lessonModule, familyName, instrumentName, levelName } = context;
  const access = await canOpenCourse(user, {
    id: course.id,
    familyId: course.familyId,
    instrumentId: course.instrumentId,
    levelId: course.levelId,
    status: course.status,
  });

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

  const linkedRequirements = await db
    .select({ id: syllabusRequirements.id, statement: syllabusRequirements.statement, category: syllabusRequirements.category })
    .from(lessonRequirementCoverage)
    .innerJoin(syllabusRequirements, eq(syllabusRequirements.id, lessonRequirementCoverage.requirementId))
    .where(eq(lessonRequirementCoverage.lessonId, lesson.id));

  const demoIds = Array.from(
    new Set(
      linkedRequirements
        .map((row) => suggestDemo(row.statement)?.id)
        .filter((id): id is string => Boolean(id)),
    ),
  );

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
          {progress?.state === "completed" && <span className="badge ok">Completed</span>}
          {lesson.status !== "published" && <span className="badge warn">Staff preview</span>}
        </div>
      </div>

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

          <div className="card flat">
            <div className="eyebrow">Before you play</div>
            <p className="small muted" style={{ margin: "0.5rem 0" }}>
              Practise with your instrument, then use the practice studio to record a MIDI or audio
              attempt. Note detection is not part of this phase: practice attempts are stored and
              reviewed, not automatically marked.
            </p>
            <Link href="/app/practice" className="btn small ghost">
              Open practice studio
            </Link>
          </div>

          {lesson.objectives && lesson.objectives.length > 0 && (
            <div className="card">
              <div className="eyebrow">Learning objectives</div>
              <ul className="small" style={{ marginTop: "0.6rem", marginBottom: 0, paddingLeft: "1.1rem" }}>
                {lesson.objectives.map((objective) => (
                  <li key={objective}>{objective}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="card">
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

          <form action={markLessonAction} className="row">
            <input type="hidden" name="courseId" value={course.id} />
            <input type="hidden" name="lessonId" value={lesson.id} />
            <input type="hidden" name="percent" value="35" />
            <button className="btn small ghost" type="submit">
              Mark in progress
            </button>
          </form>
          <form action={markLessonAction} className="row">
            <input type="hidden" name="courseId" value={course.id} />
            <input type="hidden" name="lessonId" value={lesson.id} />
            <input type="hidden" name="percent" value="100" />
            <button className="btn small" type="submit">
              Mark lesson complete
            </button>
          </form>
        </div>

        <div className="stack">
          <TutorPanel lessonId={lesson.id} lessonTitle={lesson.title} demoIds={demoIds} />
          <Link href="/app/practice" className="card">
            <div className="eyebrow">Playing feedback</div>
            <p className="small" style={{ margin: "0.4rem 0 0" }}>
              Open the practice studio to play this material and get note-by-note feedback.
            </p>
            <span className="small">&rarr; Practice studio</span>
          </Link>
        </div>
      </div>
    </>
  );
}
