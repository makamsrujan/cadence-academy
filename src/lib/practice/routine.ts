/** A suggestion based on saved observations, never a proficiency or mastery score. */
export type RoutineAttempt = {
  exerciseId: string | null;
  source: string;
  startedAt: Date;
  confidence: string | number | null;
  issues: unknown;
};
export type RoutineExercise = { id: string; title: string };

const advice: Record<string, { label: string; instruction: string }> = {
  wrong_pitch: { label: "note choices", instruction: "Use step-by-step guidance and check each note before increasing speed." },
  missing_note: { label: "missed notes", instruction: "Play the sequence slowly with guidance and listen for each note." },
  extra_note: { label: "additional notes", instruction: "Play slowly and release each key deliberately before continuing." },
  late: { label: "late onsets", instruction: "Listen to the reference and practise with the metronome at a comfortable speed." },
  early: { label: "early onsets", instruction: "Listen to the reference and practise with the metronome at a comfortable speed." },
  uneven_rhythm: { label: "uneven rhythm", instruction: "Clap the rhythm, then replay it slowly with the reference." },
  tempo_drift: { label: "tempo changes", instruction: "Play a short sequence slowly with the metronome and aim for a steady pulse." },
  duration_error: { label: "note lengths", instruction: "Listen to the reference and practise holding notes for their full length." },
};

export function buildPracticeRoutine(exercises: RoutineExercise[], attempts: RoutineAttempt[]) {
  const accessible = new Map(exercises.map((exercise) => [exercise.id, exercise]));
  // Only compare like input sources, and count each issue once per attempt.
  const groups = new Map<string, { exercise: RoutineExercise; source: string; count: number; last: number; types: Map<string, number> }>();
  for (const attempt of attempts) {
    const exercise = attempt.exerciseId && accessible.get(attempt.exerciseId);
    const confidence = attempt.confidence === null ? NaN : Number(attempt.confidence);
    const time = attempt.startedAt.getTime();
    if (!exercise || !Number.isFinite(time) || !Number.isFinite(confidence) || confidence < 0.7 || confidence > 1 || !Array.isArray(attempt.issues)) continue;
    const key = JSON.stringify([exercise.id, attempt.source]);
    const group = groups.get(key) ?? { exercise, source: attempt.source, count: 0, last: 0, types: new Map<string, number>() };
    group.count += 1;
    group.last = Math.max(group.last, time);
    const types = new Set(attempt.issues.flatMap((issue: unknown) => {
      if (!issue || typeof issue !== "object") return [];
      const record = issue as { type?: unknown; confidence?: unknown };
      return typeof record.type === "string" && Object.hasOwn(advice, record.type) && typeof record.confidence === "number" && record.confidence >= 0.7 && record.confidence <= 1 ? [record.type] : [];
    }));
    for (const type of types) group.types.set(type, (group.types.get(type) ?? 0) + 1);
    groups.set(key, group);
  }
  const ranked = [...groups.values()].flatMap((group) => [...group.types.entries()]
    .filter(([, count]) => count >= 2)
    .map(([type, count]) => ({ ...group, type, repetitions: count })))
    .sort((a, b) => b.repetitions - a.repetitions || b.last - a.last);
  const focus = ranked[0];
  if (focus) return { exercise: focus.exercise, reason: `${advice[focus.type].label} appeared in ${focus.repetitions} saved ${focus.source === "midi" ? "keyboard/MIDI" : "audio"} attempts with sufficient signal confidence.`, instruction: advice[focus.type].instruction, basedOnHistory: true };
  const last = [...groups.values()].sort((a, b) => b.last - a.last)[0];
  const exercise = last?.exercise ?? exercises[0];
  return exercise ? { exercise, reason: last ? "Continue with your most recent eligible exercise." : "Start with an available exercise; future suggestions can use your saved attempts.", instruction: "Listen to the reference, enable guidance, then try it at a comfortable speed.", basedOnHistory: Boolean(last) } : null;
}
