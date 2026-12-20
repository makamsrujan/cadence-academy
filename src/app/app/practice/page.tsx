import Link from "next/link";
import { PracticeStudio } from "@/components/practice-studio";
import { getDb } from "@/db/client";
import { FLAG_KEYS, isFlagEnabled } from "@/lib/features";
import { listAttempts, listAccessibleExercises } from "@/server/practice";
import { getAccessContext } from "@/server/access";
import { requireUser } from "@/server/session";
import { buildPracticeRoutine } from "@/lib/practice/routine";
import { isSubscriptionActive } from "@/lib/access";

export const dynamic = "force-dynamic";

export default async function PracticePage({ searchParams }: { searchParams: Promise<{ exercise?: string; lesson?: string }> }) {
  const user = await requireUser("/app/practice");
  const { exercise: requestedExercise, lesson: returnLesson } = await searchParams;
  const [ctx, attempts, freePracticeEnabled] = await Promise.all([
    getAccessContext(user),
    listAttempts(user.id, 20),
    isFlagEnabled(await getDb(), FLAG_KEYS.freePractice),
  ]);
  // Filter on the server before passing exercise references to the client component.
  const exercises = await listAccessibleExercises(ctx, freePracticeEnabled);
  const personalised = isSubscriptionActive(ctx.subscription, ctx.now) || ctx.actor?.role === "admin" || ctx.actor?.role === "reviewer";
  const routine = buildPracticeRoutine(exercises, personalised ? attempts : []);

  const studioExercises = exercises.map((exercise) => ({
    id: exercise.id,
    title: exercise.title,
    instrumentName: exercise.instrumentName,
    analysisProfile: exercise.analysisProfile,
    status: exercise.status,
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
      {returnLesson && /^[0-9a-f-]{36}$/i.test(returnLesson) && <p className="small"><Link href={`/app/classroom/${returnLesson}`}>← Return to lesson</Link></p>}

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

      {routine && <section className="card flat" aria-labelledby="practice-plan-heading" style={{ marginBottom: "1.5rem" }}>
        <div className="eyebrow">Your practice plan</div>
        <h2 id="practice-plan-heading" style={{ fontSize: "1.3rem", margin: "0.4rem 0" }}>{routine.exercise.title}</h2>
        <p className="small muted">{routine.reason} {personalised ? "Suggestions use up to your last 20 saved attempts and are not a mastery assessment." : "Personalised suggestions are available with a subscription."}</p>
        <ol className="small" style={{ paddingLeft: "1.2rem", lineHeight: 1.8 }}>
          <li>Listen to the reference and review the notes.</li>
          <li>{routine.instruction}</li>
          <li>Record another attempt and compare the feedback below.</li>
        </ol>
        <Link className="btn small ghost" href={`/app/practice?exercise=${encodeURIComponent(routine.exercise.id)}#studio`}>Open this exercise</Link>
      </section>}
      <div id="studio"><PracticeStudio key={requestedExercise ?? "all"} exercises={studioExercises} initialExerciseId={requestedExercise} /></div>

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
              {attempts.slice(0, 6).map((attempt) => (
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
