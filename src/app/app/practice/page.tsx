import Link from "next/link";
import { PracticeStudio } from "@/components/practice-studio";
import { getDb } from "@/db/client";
import { FLAG_KEYS, isFlagEnabled } from "@/lib/features";
import { listAttempts, listExercises } from "@/server/practice";
import { requireUser } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function PracticePage() {
  const user = await requireUser("/app/practice");
  const [allExercises, attempts, freePracticeEnabled] = await Promise.all([
    listExercises(),
    listAttempts(user.id, 6),
    isFlagEnabled(await getDb(), FLAG_KEYS.freePractice),
  ]);

  // The general (non-Trinity) practice experience is the only part the operator
  // flag controls; syllabus-linked exercises always follow the course gate.
  const exercises = freePracticeEnabled
    ? allExercises
    : allExercises.filter((exercise) => exercise.courseId !== null);

  const studioExercises = exercises.map((exercise) => ({
    id: exercise.id,
    title: exercise.title,
    instrumentName: exercise.instrumentName,
    analysisProfile: exercise.analysisProfile,
    reference: exercise.reference,
  }));

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Musical intelligence</div>
          <h1 style={{ fontSize: "2.1rem", marginTop: "0.3rem" }}>Practice studio</h1>
        </div>
        <Link href="/app/certificates" className="btn small ghost">
          Grade access
        </Link>
      </div>

      <div className="notice" style={{ marginBottom: "1.5rem" }}>
        <strong>What this can and cannot do.</strong> MIDI input is compared note by note. Monophonic
        audio uses pitch and onset tracking. Polyphonic audio (piano chords from a microphone) is
        deliberately not claimed, because it cannot be validated reliably - connect MIDI instead.
      </div>

      {!freePracticeEnabled && (
        <div className="notice" style={{ marginBottom: "1.5rem" }}>
          <strong>General practice is closed.</strong> Open practice on this deployment is limited
          to Trinity-aligned exercises included with a subscription.{" "}
          <Link href="/pricing">See plans</Link>.
        </div>
      )}

      <PracticeStudio exercises={studioExercises} />

      <section style={{ marginTop: "2.5rem" }}>
        <h2 style={{ fontSize: "1.4rem" }}>Your recent attempts</h2>
        {attempts.length === 0 ? (
          <p className="small muted">No attempts recorded yet.</p>
        ) : (
          <table className="data" style={{ marginTop: "0.5rem" }}>
            <thead>
              <tr>
                <th>Date</th>
                <th>Exercise</th>
                <th>Input</th>
                <th>Result</th>
                <th>Confidence</th>
              </tr>
            </thead>
            <tbody>
              {attempts.map((attempt) => (
                <tr key={attempt.sessionId}>
                  <td className="small">{attempt.startedAt.toISOString().slice(0, 16).replace("T", " ")}</td>
                  <td className="small">{attempt.exerciseTitle ?? "Deleted exercise"}</td>
                  <td className="small">{attempt.source}</td>
                  <td className="small">{attempt.summary ?? "-"}</td>
                  <td className="small">
                    {attempt.confidence ? `${Math.round(Number(attempt.confidence) * 100)}%` : "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="small muted" style={{ marginTop: "0.75rem" }}>
          Recordings are not stored by default. Attempt metrics and feedback are kept so you can see
          improvement between attempts.
        </p>
      </section>
    </>
  );
}
