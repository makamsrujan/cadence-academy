export type GuidedGroup = { pitches: number[] };
export type GuidedState = { index: number; remaining: number[]; wrong: number | null };

/** Treat reference note-ons within 40 ms as one chord, matching the piano analyser's grouping. */
export function groupGuidedNotes(notes: { pitch: number; startMs: number }[]): GuidedGroup[] {
  const sorted = [...notes].sort((a, b) => a.startMs - b.startMs);
  const groups: Array<GuidedGroup & { onset: number }> = [];
  for (const note of sorted) {
    const current = groups[groups.length - 1];
    if (current && note.startMs - current.onset <= 40) {
      if (!current.pitches.includes(note.pitch)) current.pitches.push(note.pitch);
    } else groups.push({ onset: note.startMs, pitches: [note.pitch] });
  }
  return groups.map(({ pitches }) => ({ pitches }));
}
export function startGuided(groups: GuidedGroup[]): GuidedState {
  return { index: 0, remaining: [...(groups[0]?.pitches ?? [])], wrong: null };
}
export function advanceGuided(groups: GuidedGroup[], state: GuidedState, pitch: number): GuidedState {
  if (state.index >= groups.length) return state;
  const match = state.remaining.indexOf(pitch);
  if (match < 0) return { ...state, wrong: pitch };
  const remaining = state.remaining.filter((_, index) => index !== match);
  if (remaining.length) return { ...state, remaining, wrong: null };
  const index = state.index + 1;
  return { index, remaining: [...(groups[index]?.pitches ?? [])], wrong: null };
}
