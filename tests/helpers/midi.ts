type NoteSpec = { pitch: number; startTicks: number; durationTicks: number; velocity?: number };

function varInt(value: number): number[] {
  const buffer = [value & 0x7f];
  let rest = value >> 7;
  while (rest > 0) {
    buffer.unshift((rest & 0x7f) | 0x80);
    rest >>= 7;
  }
  return buffer;
}

/** Builds a single-track (format 0) MIDI file for tests. */
export function buildMidi(options: {
  notes: NoteSpec[];
  division?: number;
  bpm?: number;
  timeSignature?: [number, number];
}): Uint8Array {
  const division = options.division ?? 480;
  const bpm = options.bpm ?? 120;
  const [numerator, denominator] = options.timeSignature ?? [4, 4];
  const usPerQuarter = Math.round(60_000_000 / bpm);

  const events: Array<{ tick: number; bytes: number[] }> = [];

  events.push({
    tick: 0,
    bytes: [0xff, 0x51, 0x03, (usPerQuarter >> 16) & 0xff, (usPerQuarter >> 8) & 0xff, usPerQuarter & 0xff],
  });
  events.push({
    tick: 0,
    bytes: [0xff, 0x58, 0x04, numerator, Math.log2(denominator), 24, 8],
  });

  for (const note of options.notes) {
    events.push({ tick: note.startTicks, bytes: [0x90, note.pitch, note.velocity ?? 90] });
    events.push({ tick: note.startTicks + note.durationTicks, bytes: [0x80, note.pitch, 0] });
  }

  events.sort((a, b) => a.tick - b.tick);

  const track: number[] = [];
  let lastTick = 0;
  for (const event of events) {
    track.push(...varInt(event.tick - lastTick), ...event.bytes);
    lastTick = event.tick;
  }
  track.push(0x00, 0xff, 0x2f, 0x00);

  const header = [
    0x4d, 0x54, 0x68, 0x64,
    0x00, 0x00, 0x00, 0x06,
    0x00, 0x00,
    0x00, 0x01,
    (division >> 8) & 0xff, division & 0xff,
  ];

  const trackLength = track.length;
  const trackHeader = [
    0x4d, 0x54, 0x72, 0x6b,
    (trackLength >> 24) & 0xff,
    (trackLength >> 16) & 0xff,
    (trackLength >> 8) & 0xff,
    trackLength & 0xff,
  ];

  return new Uint8Array([...header, ...trackHeader, ...track]);
}

export function sine(frequency: number, durationMs: number, sampleRate = 22_050, amplitude = 0.4): Float32Array {
  const length = Math.round((durationMs / 1000) * sampleRate);
  const samples = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    const t = i / sampleRate;
    // small fade in/out avoids clicks at the boundaries
    const fade = Math.min(1, t / 0.01, (durationMs / 1000 - t) / 0.01);
    samples[i] = Math.sin(2 * Math.PI * frequency * t) * amplitude * Math.max(0, fade);
  }
  return samples;
}

export function concat(parts: Float32Array[], gapMs = 0, sampleRate = 22_050): Float32Array {
  const gap = new Float32Array(Math.round((gapMs / 1000) * sampleRate));
  const total = parts.reduce((sum, part) => sum + part.length + gap.length, 0);
  const output = new Float32Array(total);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
    offset += gap.length;
  }
  return output;
}
