import type { NoteEvent, ReferenceScore, TimeSignature } from "./types";

/**
 * Authoring format stored in `practice_exercises.reference`.
 * `startMs`/`durationMs` are canonical. The legacy `start`/`duration` keys are
 * accepted because early seed rows were authored in milliseconds under those
 * names; they are never interpreted as beats.
 */
export type StoredScore = {
  tempoBpm: number;
  timeSignature: [number, number];
  title?: string;
  notes: Array<{
    pitch: number;
    startMs?: number;
    durationMs?: number;
    start?: number;
    duration?: number;
    velocity?: number;
  }>;
};

export function toReferenceScore(stored: StoredScore | null | undefined): ReferenceScore {
  const tempoBpm = Number(stored?.tempoBpm);
  const signature = stored?.timeSignature;
  const timeSignature: TimeSignature =
    Array.isArray(signature) && signature.length === 2 ? [Number(signature[0]), Number(signature[1])] : [4, 4];

  const notes: NoteEvent[] = (stored?.notes ?? [])
    .map((note) => {
      const startMs = Number(note.startMs ?? note.start ?? NaN);
      const durationMs = Number(note.durationMs ?? note.duration ?? 100);
      const pitch = Number(note.pitch);
      if (!Number.isFinite(startMs) || !Number.isFinite(pitch)) return null;
      const event: NoteEvent = {
        pitch: Math.round(pitch),
        startMs: Math.max(0, Math.round(startMs)),
        durationMs: Math.max(10, Math.round(durationMs)),
      };
      if (note.velocity !== undefined) event.velocity = Math.round(Number(note.velocity));
      return event;
    })
    .filter((note): note is NoteEvent => note !== null)
    .sort((a, b) => a.startMs - b.startMs);

  return {
    tempoBpm: Number.isFinite(tempoBpm) && tempoBpm > 0 ? tempoBpm : 100,
    timeSignature,
    notes,
    title: stored?.title,
  };
}
