import { and, eq, isNull } from "drizzle-orm";
import type { Database } from "@/db/client";
import { practiceExercises } from "@/db/schema";
import type { StoredScore } from "@/lib/music/score";

/** Original, general practice only: no syllabus records or claims of verification. */
const exercises: Array<{ title: string; profile: string; score: StoredScore }> = [
  { title: "Original: C major scale, one octave (hands separately)", profile: "piano_midi", score: { tempoBpm: 120, timeSignature: [4, 4], notes: [60, 62, 64, 65, 67, 69, 71, 72].map((pitch, i) => ({ pitch, startMs: i * 500, durationMs: 450 })) } },
  { title: "Original: five-note legato phrase", profile: "monophonic", score: { tempoBpm: 100, timeSignature: [4, 4], notes: [60, 62, 64, 65, 67].map((pitch, i) => ({ pitch, startMs: i * 600, durationMs: 500 })) } },
  { title: "Original: steady quarter-note pulse", profile: "percussion", score: { tempoBpm: 90, timeSignature: [4, 4], notes: Array.from({ length: 8 }, (_, i) => ({ pitch: 36, startMs: i * 667, durationMs: 60 })) } },
];

export async function seedPreviewPractice(db: Database): Promise<number> {
  let inserted = 0;
  for (const exercise of exercises) {
    const [existing] = await db.select({ id: practiceExercises.id }).from(practiceExercises).where(and(eq(practiceExercises.title, exercise.title), isNull(practiceExercises.courseId), isNull(practiceExercises.requirementId))).limit(1);
    if (existing) continue;
    await db.insert(practiceExercises).values({ title: exercise.title, reference: exercise.score, analysisProfile: exercise.profile, status: "published" });
    inserted += 1;
  }
  return inserted;
}
