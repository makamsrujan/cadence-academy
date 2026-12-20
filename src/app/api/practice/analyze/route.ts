import { NextResponse } from "next/server";
import { analyzeMidiAttempt } from "@/lib/music";
import type { AnalysisProfile, NoteEvent } from "@/lib/music/types";
import { accessReasonMessage, evaluateExerciseAccess, isSubscriptionActive } from "@/lib/access";
import { explainAnalysis, fallbackExplanation } from "@/lib/ai/feedback";
import { analyzePianoPerformance, type PedalEvent } from "@/lib/music/piano";
import { getDb } from "@/db/client";
import { FLAG_KEYS, isFlagEnabled } from "@/lib/features";
import { rateLimit } from "@/lib/rate-limit";
import { getAccessContext } from "@/server/access";
import { getCourseRefForExercise, getExercise, recordAttempt } from "@/server/practice";
import { getCurrentUser } from "@/server/session";

function parseNotes(input: unknown): NoteEvent[] {
  if (!Array.isArray(input)) return [];
  const notes: NoteEvent[] = [];
  for (const item of input.slice(0, 4000)) {
    if (!item || typeof item !== "object") continue;
    const candidate = item as Partial<NoteEvent>;
    const pitch = Number(candidate.pitch);
    const startMs = Number(candidate.startMs);
    const durationMs = Number(candidate.durationMs ?? 100);
    if (!Number.isFinite(pitch) || !Number.isFinite(startMs)) continue;
    if (pitch < 0 || pitch > 127 || startMs < 0 || startMs > 30 * 60 * 1000) continue;
    const note: NoteEvent = {
      pitch: Math.round(pitch),
      startMs: Math.round(startMs),
      durationMs: Math.max(10, Math.min(30_000, Math.round(durationMs))),
    };
    const velocity = Number(candidate.velocity);
    if (Number.isFinite(velocity)) note.velocity = Math.round(velocity);
    notes.push(note);
  }
  return notes.sort((a, b) => a.startMs - b.startMs);
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to submit an attempt." }, { status: 401 });

  const limit = rateLimit(`practice:${user.id}`, { limit: 30, windowSeconds: 60 });
  if (!limit.allowed) {
    return NextResponse.json({ error: "Too many attempts in a minute. Pause and try again." }, { status: 429 });
  }

  let payload: {
    exerciseId?: string;
    notes?: unknown;
    pedals?: unknown;
    consent?: boolean;
    keepRecording?: boolean;
  };
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const exercise = payload.exerciseId ? await getExercise(payload.exerciseId, user.role === "admin" || user.role === "reviewer") : null;
  if (!exercise) return NextResponse.json({ error: "Exercise not found." }, { status: 404 });

  const ctx = await getAccessContext(user);
  const courseRef = exercise.courseId ? await getCourseRefForExercise(exercise.id) : null;
  const course = courseRef
    ? {
        id: courseRef.courseId,
        familyId: courseRef.familyId,
        instrumentId: courseRef.instrumentId,
        levelId: courseRef.levelId,
        status: courseRef.status,
      }
    : null;
  const freePracticeEnabled = await isFlagEnabled(await getDb(), FLAG_KEYS.freePractice);
  const access = evaluateExerciseAccess(
    ctx,
    { courseId: exercise.courseId, requirementId: exercise.requirementId },
    course,
    { freePracticeEnabled },
  );
  if (!access.allowed) {
    return NextResponse.json({ error: accessReasonMessage(access.reason) }, { status: 403 });
  }

  const notes = parseNotes(payload.notes);
  if (notes.length === 0) {
    return NextResponse.json(
      { error: "No notes were received. Play a few notes on your MIDI instrument and try again." },
      { status: 400 },
    );
  }

  const profile: AnalysisProfile = exercise.analysisProfile === "piano_midi" ? "piano_midi" : "monophonic";
  const pedals: PedalEvent[] = Array.isArray(payload.pedals)
    ? payload.pedals
        .filter((event): event is PedalEvent =>
          Boolean(event) && typeof event === "object" && typeof (event as PedalEvent).atMs === "number",
        )
        .slice(0, 200)
    : [];

  const result =
    profile === "piano_midi"
      ? analyzePianoPerformance(exercise.reference, notes, { pedals })
      : analyzeMidiAttempt(exercise.reference, notes, { profile });

  const canUseAi = isSubscriptionActive(ctx.subscription, ctx.now);
  const explanation = canUseAi ? await explainAnalysis(result, {
    lessonTitle: exercise.title,
    levelName: exercise.levelName ?? null,
    instrumentName: exercise.instrumentName ?? null,
  }) : { text: fallbackExplanation(result), source: "engine" as const };

  const saved = await recordAttempt({
    userId: user.id,
    exercise,
    source: "midi",
    performed: notes,
    result,
    consentGiven: payload.consent === true,
    keepRecording: false,
  });

  return NextResponse.json({
    result,
    explanation,
    performed: notes,
    sessionId: saved.sessionId,
    analysisId: saved.analysisId,
  });
}
