/** Parses lesson transcripts written as "[mm:ss] text" lines. */
export type TranscriptCue = { atSeconds: number; text: string };
export type Chapter = { atSeconds: number; title: string };

export function parseCues(transcript: string | null | undefined): TranscriptCue[] {
  if (!transcript) return [];
  const cues: TranscriptCue[] = [];
  for (const line of transcript.split(/\r?\n/)) {
    const match = /^\s*\[(\d{1,2}):(\d{2})\]\s*(.+)$/.exec(line);
    if (!match) continue;
    cues.push({
      atSeconds: Number(match[1]) * 60 + Number(match[2]),
      text: match[3].trim(),
    });
  }
  return cues.sort((a, b) => a.atSeconds - b.atSeconds);
}

/** A cue that starts a paragraph-like section becomes a chapter marker. */
export function deriveChapters(cues: TranscriptCue[]): Chapter[] {
  return cues.map((cue) => ({ atSeconds: cue.atSeconds, title: cue.text.split(/[.!?]/)[0].slice(0, 80) }));
}

export function cueAt(cues: TranscriptCue[], seconds: number): TranscriptCue | null {
  let found: TranscriptCue | null = null;
  for (const cue of cues) {
    if (cue.atSeconds <= seconds) found = cue;
    else break;
  }
  return found;
}
