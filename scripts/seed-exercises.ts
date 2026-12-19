/**
 * Seeds original reference exercises for the reference course.
 * These are scale patterns written for this platform, not Trinity exercises.
 */
import { and, eq } from "drizzle-orm";
import { getDb, closeDb } from "../src/db/client";
import { courses, practiceExercises, syllabusRequirements } from "../src/db/schema";
import type { StoredScore } from "../src/lib/music/score";

const MAJOR = [0, 2, 4, 5, 7, 9, 11, 12];
const MINOR = [0, 2, 3, 5, 7, 8, 10, 12];

function scale(root: number, intervals: number[], stepMs = 500): StoredScore {
  return {
    tempoBpm: Math.round(60_000 / stepMs),
    timeSignature: [4, 4],
    notes: intervals.map((step, index) => ({
      pitch: root + step,
      startMs: index * stepMs,
      durationMs: Math.round(stepMs * 0.9),
      velocity: 72,
    })),
  };
}

function arpeggio(root: number, stepMs = 500): StoredScore {
  const pitches = [0, 4, 7, 12].map((step) => root + step);
  return {
    tempoBpm: Math.round(60_000 / stepMs),
    timeSignature: [4, 4],
    notes: pitches.map((pitch, index) => ({
      pitch,
      startMs: index * stepMs,
      durationMs: Math.round(stepMs * 0.9),
      velocity: 70,
    })),
  };
}

async function main() {
  const db = await getDb();
  const [requirement] = await db
    .select({ id: syllabusRequirements.id, levelId: syllabusRequirements.levelId })
    .from(syllabusRequirements)
    .where(eq(syllabusRequirements.code, "G1-F2F-T1"))
    .limit(1);
  if (!requirement) throw new Error("Run db:seed-reference first (G1-F2F-T1 missing)");

  const [course] = await db
    .select({ id: courses.id })
    .from(courses)
    .where(eq(courses.slug, "classical-jazz-piano-grade-1-face-to-face"))
    .limit(1);

  const exercises = [
    { title: "C major scale, one octave, right hand (original exercise)", score: scale(60, MAJOR) },
    { title: "F major scale, one octave, right hand (original exercise)", score: scale(65, MAJOR) },
    { title: "G major scale, one octave, right hand (original exercise)", score: scale(67, MAJOR) },
    { title: "D natural minor scale, one octave, right hand (original exercise)", score: scale(62, MINOR) },
    { title: "C major broken chord, one octave, right hand (original exercise)", score: arpeggio(60) },
  ];

  let inserted = 0;
  for (const exercise of exercises) {
    const [existing] = await db
      .select({ id: practiceExercises.id })
      .from(practiceExercises)
      .where(and(eq(practiceExercises.title, exercise.title), eq(practiceExercises.requirementId, requirement.id)))
      .limit(1);
    if (existing) continue;
    await db.insert(practiceExercises).values({
      title: exercise.title,
      levelId: requirement.levelId,
      requirementId: requirement.id,
      courseId: course?.id ?? null,
      reference: exercise.score,
      analysisProfile: "piano_midi",
      status: "published",
    });
    inserted += 1;
  }

  console.log(`Reference exercises: ${inserted} inserted, ${exercises.length - inserted} already present.`);
  await closeDb();
}

main();
