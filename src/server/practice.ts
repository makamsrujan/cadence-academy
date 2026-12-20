import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  analysisResults,
  consentRecords,
  courses,
  practiceExercises,
  practiceSessions,
  instruments,
  levels,
} from "@/db/schema";
import type { AnalysisResult, AnalysisProfile, NoteEvent, ReferenceScore } from "@/lib/music/types";
import { evaluateExerciseAccess, type AccessContext, type CourseRef } from "@/lib/access";
import { analyzeAudioAttempt, analyzeMidiAttempt } from "@/lib/music";
import { toReferenceScore } from "@/lib/music/score";

export type ExerciseRow = {
  id: string;
  title: string;
  instrumentName: string | null;
  levelName: string | null;
  courseId: string | null;
  requirementId: string | null;
  course: CourseRef | null;
  courseSlug: string | null;
  analysisProfile: string;
  reference: ReferenceScore;
  status: string;
};

export async function listExercises(includeDraftForStaff = false): Promise<ExerciseRow[]> {
  const db = await getDb();
  const rows = await db
    .select({
      id: practiceExercises.id,
      title: practiceExercises.title,
      instrumentName: instruments.name,
      levelName: levels.name,
      courseId: practiceExercises.courseId,
      requirementId: practiceExercises.requirementId,
      course: { id: courses.id, familyId: courses.familyId, instrumentId: courses.instrumentId, levelId: courses.levelId, status: courses.status },
      courseSlug: courses.slug,
      analysisProfile: practiceExercises.analysisProfile,
      reference: practiceExercises.reference,
      status: practiceExercises.status,
    })
    .from(practiceExercises)
    .leftJoin(instruments, eq(instruments.id, practiceExercises.instrumentId))
    .leftJoin(levels, eq(levels.id, practiceExercises.levelId))
    .leftJoin(courses, eq(courses.id, practiceExercises.courseId))
    .where(includeDraftForStaff ? inArray(practiceExercises.status, ["published", "draft", "in_review", "approved"]) : eq(practiceExercises.status, "published"))
    .orderBy(desc(practiceExercises.createdAt));
  return rows.map((row) => ({ ...row, reference: toReferenceScore(row.reference) }));
}

export async function listAccessibleExercises(ctx: AccessContext, freePracticeEnabled: boolean): Promise<ExerciseRow[]> {
  const staff = ctx.actor?.role === "admin" || ctx.actor?.role === "reviewer";
  const all = await listExercises(staff);
  return all.filter((exercise) => (exercise.status === "published" || staff) && evaluateExerciseAccess(ctx, exercise, exercise.course, { freePracticeEnabled }).allowed);
}

/** Return only exercises linked to this lesson's course and syllabus requirements. */
export async function listLessonExercises(ctx: AccessContext, freePracticeEnabled: boolean, courseId: string, requirementIds: string[]): Promise<ExerciseRow[]> {
  if (!requirementIds.length) return [];
  const allowed = await listAccessibleExercises(ctx, freePracticeEnabled);
  const requirements = new Set(requirementIds);
  return allowed.filter((exercise) => exercise.courseId === courseId && !!exercise.requirementId && requirements.has(exercise.requirementId));
}

export async function getExercise(id: string, includeDraftForStaff = false): Promise<ExerciseRow | null> {
  const all = await listExercises(includeDraftForStaff);
  return all.find((exercise) => exercise.id === id) ?? null;
}

export async function getCourseRefForExercise(exerciseId: string) {
  const db = await getDb();
  const [row] = await db
    .select({
      courseId: courses.id,
      familyId: courses.familyId,
      instrumentId: courses.instrumentId,
      levelId: courses.levelId,
      status: courses.status,
    })
    .from(practiceExercises)
    .innerJoin(courses, eq(courses.id, practiceExercises.courseId))
    .where(eq(practiceExercises.id, exerciseId))
    .limit(1);
  return row ?? null;
}

export function profileForAudio(profile: string): AnalysisProfile {
  if (profile === "percussion") return "percussion";
  if (profile === "piano_midi") return "polyphonic_audio";
  if (profile === "voice") return "voice";
  return "monophonic";
}

export async function recordAttempt(input: {
  userId: string;
  exercise: ExerciseRow;
  source: "midi" | "audio";
  performed: NoteEvent[];
  result: AnalysisResult;
  consentGiven: boolean;
  keepRecording: boolean;
  recordingPath?: string | null;
}): Promise<{ sessionId: string; analysisId: string }> {
  const db = await getDb();

  let consentId: string | null = null;
  if (input.consentGiven) {
    const [consent] = await db
      .insert(consentRecords)
      .values({
        userId: input.userId,
        kind: "recording",
        policyVersion: "2026-11-01",
        evidence: { source: input.source, exerciseId: input.exercise.id },
      })
      .returning({ id: consentRecords.id });
    consentId = consent.id;
  }

  const [session] = await db
    .insert(practiceSessions)
    .values({
      userId: input.userId,
      exerciseId: input.exercise.id,
      source: input.source,
      completedAt: new Date(),
      consentRecordId: consentId,
      recordingPath: input.keepRecording ? (input.recordingPath ?? null) : null,
    })
    .returning({ id: practiceSessions.id });

  const [analysis] = await db
    .insert(analysisResults)
    .values({
      practiceSessionId: session.id,
      engine: input.result.engine,
      engineVersion: input.result.engineVersion,
      confidence: input.result.confidence.toFixed(3),
      summary: input.result.summary,
      metrics: input.result.metrics as unknown as Record<string, number>,
      issues: input.result.issues as unknown as Array<Record<string, unknown>>,
    })
    .returning({ id: analysisResults.id });

  return { sessionId: session.id, analysisId: analysis.id };
}

export async function listAttempts(userId: string, limit = 10) {
  const db = await getDb();
  return db
    .select({
      sessionId: practiceSessions.id,
      startedAt: practiceSessions.startedAt,
      source: practiceSessions.source,
      exerciseId: practiceSessions.exerciseId,
      exerciseTitle: practiceExercises.title,
      summary: analysisResults.summary,
      confidence: analysisResults.confidence,
      metrics: analysisResults.metrics,
      issues: analysisResults.issues,
      recordingPath: practiceSessions.recordingPath,
    })
    .from(practiceSessions)
    .leftJoin(practiceExercises, eq(practiceExercises.id, practiceSessions.exerciseId))
    .leftJoin(analysisResults, eq(analysisResults.practiceSessionId, practiceSessions.id))
    .where(eq(practiceSessions.userId, userId))
    .orderBy(desc(practiceSessions.startedAt))
    .limit(limit);
}

export async function deleteRecording(userId: string, sessionId: string) {
  const db = await getDb();
  await db
    .update(practiceSessions)
    .set({ recordingPath: null, recordingDeletedAt: new Date() })
    .where(and(eq(practiceSessions.id, sessionId), eq(practiceSessions.userId, userId)));
}
