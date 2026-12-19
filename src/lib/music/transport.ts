export type TransportNote = { pitch: number; startMs: number; durationMs: number };

/** Transform the authored millisecond score; count-in is four beats at the selected tempo. */
export function planReferencePlayback(notes: TransportNote[], originalBpm: number, targetBpm: number, countIn: boolean) {
  if (!Number.isFinite(originalBpm) || originalBpm <= 0 || !Number.isFinite(targetBpm) || targetBpm < 40 || targetBpm > 240) throw new RangeError("Invalid tempo");
  const factor = originalBpm / targetBpm;
  const beatMs = 60_000 / targetBpm;
  const countInMs = countIn ? 4 * beatMs : 0;
  return {
    beatMs,
    countInMs,
    notes: notes.map((note) => ({ pitch: note.pitch, startMs: countInMs + note.startMs * factor, durationMs: Math.max(20, note.durationMs * factor) })),
  };
}
