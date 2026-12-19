/** Practice comparisons are informative, not exam marks or evidence of mastery. */
export type PracticeAttempt = {
  id: string;
  exerciseId: string | null;
  exerciseTitle: string | null;
  source: string;
  startedAt: Date;
  confidence: string | number | null;
  metrics: unknown;
};
export type PracticeComparison = {
  exerciseId: string;
  exerciseTitle: string;
  source: string;
  latestAt: Date;
  latestPercent: number;
  previousPercent: number | null;
  differencePoints: number | null;
  attemptCount: number;
};

/** Compare only the same exercise and input type, using sufficiently confident stored results. */
export function comparePracticeAttempts(attempts: PracticeAttempt[]): PracticeComparison[] {
  const groups = new Map<string, { exerciseId: string; title: string; source: string; at: Date; accuracy: number }[]>();
  for (const row of attempts) {
    if (!row.exerciseId || !row.exerciseTitle || row.confidence === null || !Number.isFinite(row.startedAt.getTime())) continue;
    const confidence = Number(row.confidence);
    if (!Number.isFinite(confidence) || confidence < 0.7 || confidence > 1) continue;
    if (!row.metrics || typeof row.metrics !== "object" || Array.isArray(row.metrics)) continue;
    const accuracy = (row.metrics as Record<string, unknown>).noteAccuracy;
    if (typeof accuracy !== "number" || !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 1) continue;
    const key = JSON.stringify([row.exerciseId, row.source]);
    const group = groups.get(key) ?? [];
    group.push({ exerciseId: row.exerciseId, title: row.exerciseTitle, source: row.source, at: row.startedAt, accuracy });
    groups.set(key, group);
  }
  return [...groups.values()].map((items) => {
    items.sort((a, b) => b.at.getTime() - a.at.getTime());
    const [latest, previous] = items;
    const latestPercent = Math.round(latest.accuracy * 100);
    const previousPercent = previous ? Math.round(previous.accuracy * 100) : null;
    return { exerciseId: latest.exerciseId, exerciseTitle: latest.title, source: latest.source, latestAt: latest.at, latestPercent, previousPercent, differencePoints: previousPercent === null ? null : latestPercent - previousPercent, attemptCount: items.length };
  }).sort((a, b) => b.latestAt.getTime() - a.latestAt.getTime());
}
