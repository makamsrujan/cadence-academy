import { NextResponse } from "next/server";
import { analyzeAudioAttempt } from "@/lib/music";
import { accessReasonMessage, evaluateExerciseAccess } from "@/lib/access";
import { getDb } from "@/db/client";
import { FLAG_KEYS, isFlagEnabled } from "@/lib/features";
import { rateLimit } from "@/lib/rate-limit";
import { getAccessContext } from "@/server/access";
import { getCourseRefForExercise, getExercise, profileForAudio, recordAttempt } from "@/server/practice";
import { getCurrentUser } from "@/server/session";

const MAX_SAMPLES = 44100 * 90;

function base64ToFloat32(base64: string): Float32Array {
  const buffer = Buffer.from(base64, "base64");
  const usable = buffer.length - (buffer.length % 4);
  const view = new DataView(buffer.buffer, buffer.byteOffset, usable);
  const length = usable / 4;
  const samples = new Float32Array(length);
  for (let index = 0; index < length; index += 1) {
    samples[index] = view.getFloat32(index * 4, true);
  }
  return samples;
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to submit a recording." }, { status: 401 });

  const limit = rateLimit(`practice-audio:${user.id}`, { limit: 12, windowSeconds: 60 });
  if (!limit.allowed) {
    return NextResponse.json({ error: "Too many recordings in a minute. Pause and try again." }, { status: 429 });
  }

  let payload: {
    exerciseId?: string;
    pcmBase64?: string;
    sampleRate?: number;
    consent?: boolean;
  };
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (payload.consent !== true) {
    return NextResponse.json(
      { error: "Recording consent is required before microphone audio can be analysed." },
      { status: 400 },
    );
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

  const sampleRate = Number(payload.sampleRate ?? 44100);
  if (!Number.isFinite(sampleRate) || sampleRate < 8000 || sampleRate > 96000) {
    return NextResponse.json({ error: "Unsupported sample rate." }, { status: 400 });
  }

  const base64 = payload.pcmBase64 ?? "";
  if (!base64 || base64.length > 30_000_000) {
    return NextResponse.json({ error: "Recording is missing or too long (90 second limit)." }, { status: 400 });
  }

  let samples = base64ToFloat32(base64);
  if (samples.length === 0) {
    return NextResponse.json({ error: "The recording was empty." }, { status: 400 });
  }
  if (samples.length > MAX_SAMPLES) samples = samples.slice(0, MAX_SAMPLES);

  const profile = profileForAudio(exercise.analysisProfile);
  const analysis = analyzeAudioAttempt(exercise.reference, samples, sampleRate, { profile });

  const saved = await recordAttempt({
    userId: user.id,
    exercise,
    source: "audio",
    performed: analysis.performed,
    result: analysis.result,
    consentGiven: true,
    keepRecording: false,
  });

  return NextResponse.json({
    result: analysis.result,
    performed: analysis.performed,
    signalQuality: analysis.signalQuality,
    sessionId: saved.sessionId,
  });
}
