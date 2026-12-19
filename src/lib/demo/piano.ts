/**
 * Original scale demonstrations. These are generic major/minor scale patterns
 * authored for teaching, not transcriptions of any published exercise.
 * A demo is only offered when a lesson's verified requirement mentions it.
 */
export type DemoNote = { midi: number; beats: number; finger?: number; label?: string };
export type PianoDemo = {
  id: string;
  title: string;
  summary: string;
  hand: "right" | "left" | "both";
  notes: DemoNote[];
};

const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export function noteName(midi: number): string {
  return `${NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

export function isBlackKey(midi: number): boolean {
  return [1, 3, 6, 8, 10].includes(((midi % 12) + 12) % 12);
}

function scale(root: number, intervals: number[], fingers?: number[]): DemoNote[] {
  return intervals.map((step, index) => ({
    midi: root + step,
    beats: 1,
    finger: fingers?.[index],
  }));
}

const MAJOR = [0, 2, 4, 5, 7, 9, 11, 12];
const NATURAL_MINOR = [0, 2, 3, 5, 7, 8, 10, 12];
const RH_FINGERS = [1, 2, 3, 1, 2, 3, 4, 5];

export const PIANO_DEMOS: PianoDemo[] = [
  {
    id: "c-major-rh",
    title: "C major scale, right hand",
    summary: "One octave, ascending, with the standard 1-2-3-1-2-3-4-5 fingering.",
    hand: "right",
    notes: scale(60, MAJOR, RH_FINGERS),
  },
  {
    id: "f-major-rh",
    title: "F major scale, right hand",
    summary: "One octave with B flat, using the 1-2-3-4-1-2-3-4 fingering.",
    hand: "right",
    notes: scale(65, MAJOR, [1, 2, 3, 4, 1, 2, 3, 4]),
  },
  {
    id: "g-major-rh",
    title: "G major scale, right hand",
    summary: "One octave with F sharp, thumb-under after the third degree.",
    hand: "right",
    notes: scale(67, MAJOR, RH_FINGERS),
  },
  {
    id: "d-minor-rh",
    title: "D natural minor scale, right hand",
    summary: "One octave with B flat, showing the minor third and flattened sixth and seventh.",
    hand: "right",
    notes: scale(62, NATURAL_MINOR, RH_FINGERS),
  },
];

export function getDemo(id: string | null | undefined): PianoDemo | null {
  if (!id) return null;
  return PIANO_DEMOS.find((demo) => demo.id === id) ?? null;
}

/** Chooses a demonstration only when the lesson's requirement text supports it. */
export function suggestDemo(text: string | null | undefined): PianoDemo | null {
  if (!text) return null;
  const lower = text.toLowerCase();
  if (/f major/.test(lower)) return getDemo("f-major-rh");
  if (/g major/.test(lower)) return getDemo("g-major-rh");
  if (/d (natural )?minor/.test(lower)) return getDemo("d-minor-rh");
  if (/c major/.test(lower) && /scale/.test(lower)) return getDemo("c-major-rh");
  return null;
}

export type DemoEvent = { midi: number; startMs: number; durationMs: number; finger?: number };

/** Deterministic timeline so playback and tests agree. */
export function buildTimeline(demo: PianoDemo, bpm = 60): { events: DemoEvent[]; totalMs: number } {
  const beatMs = 60_000 / Math.max(20, Math.min(240, bpm));
  let cursor = 0;
  const events = demo.notes.map((note) => {
    const event = {
      midi: note.midi,
      startMs: Math.round(cursor),
      durationMs: Math.round(note.beats * beatMs * 0.9),
      finger: note.finger,
    };
    cursor += note.beats * beatMs;
    return event;
  });
  return { events, totalMs: Math.round(cursor) };
}
