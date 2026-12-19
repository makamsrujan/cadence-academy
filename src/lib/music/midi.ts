import type { NoteEvent, ReferenceScore, TimeSignature } from "./types";

export class MidiParseError extends Error {}

export type ParsedMidi = {
  format: number;
  division: number;
  notes: NoteEvent[];
  tempoBpm: number;
  timeSignature: TimeSignature;
  durationMs: number;
  trackCount: number;
};

type RawNote = {
  channel: number;
  pitch: number;
  velocity: number;
  startTick: number;
  endTick: number;
};

function readUint32(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) >>> 0) +
    (bytes[offset + 1] << 16) +
    (bytes[offset + 2] << 8) +
    bytes[offset + 3]
  );
}

function readUint16(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
  let out = "";
  for (let i = 0; i < length; i += 1) out += String.fromCharCode(bytes[offset + i]);
  return out;
}

/** Variable-length quantity used by every MIDI delta time. */
function readVarInt(bytes: Uint8Array, offset: number): { value: number; offset: number } {
  let value = 0;
  let cursor = offset;
  for (let i = 0; i < 4; i += 1) {
    const byte = bytes[cursor];
    if (byte === undefined) throw new MidiParseError("Unexpected end of track data");
    cursor += 1;
    value = (value << 7) | (byte & 0x7f);
    if ((byte & 0x80) === 0) return { value, offset: cursor };
  }
  throw new MidiParseError("Invalid variable-length quantity");
}

/**
 * Minimal Standard MIDI File parser: format 0 and 1, ticks-per-quarter division,
 * tempo map and time signature. Enough to treat an exported MIDI file as a
 * reference score without shipping a general-purpose MIDI library.
 */
export function parseMidi(input: Uint8Array | ArrayBuffer): ParsedMidi {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.length < 14) throw new MidiParseError("File is too small to be a MIDI file");
  if (readAscii(bytes, 0, 4) !== "MThd") throw new MidiParseError("Missing MThd header");

  const headerLength = readUint32(bytes, 4);
  if (headerLength < 6) throw new MidiParseError("Invalid header length");
  const format = readUint16(bytes, 8);
  const trackCount = readUint16(bytes, 10);
  const division = readUint16(bytes, 12);
  if (division & 0x8000) throw new MidiParseError("SMPTE time division is not supported");

  const notes: RawNote[] = [];
  const tempos: Array<{ tick: number; usPerQuarter: number }> = [{ tick: 0, usPerQuarter: 500000 }];
  let timeSignature: TimeSignature = [4, 4];

  let cursor = 8 + headerLength;
  let tracksParsed = 0;

  while (cursor + 8 <= bytes.length && tracksParsed < trackCount) {
    const chunkId = readAscii(bytes, cursor, 4);
    const chunkLength = readUint32(bytes, cursor + 4);
    const chunkStart = cursor + 8;
    const chunkEnd = chunkStart + chunkLength;
    if (chunkEnd > bytes.length) throw new MidiParseError("Truncated track chunk");
    if (chunkId !== "MTrk") {
      cursor = chunkEnd;
      continue;
    }

    let pos = chunkStart;
    let tick = 0;
    let runningStatus = 0;
    const openNotes = new Map<string, Array<{ startTick: number; velocity: number }>>();

    while (pos < chunkEnd) {
      const delta = readVarInt(bytes, pos);
      tick += delta.value;
      pos = delta.offset;
      if (pos >= chunkEnd) break;

      let status = bytes[pos];
      if (status & 0x80) {
        pos += 1;
        if (status < 0xf0) runningStatus = status;
      } else {
        if (!runningStatus) throw new MidiParseError("Running status without prior status byte");
        status = runningStatus;
      }

      if (status === 0xff) {
        const metaType = bytes[pos];
        pos += 1;
        const length = readVarInt(bytes, pos);
        pos = length.offset;
        const dataStart = pos;
        pos += length.value;
        if (metaType === 0x51 && length.value === 3) {
          const usPerQuarter =
            (bytes[dataStart] << 16) | (bytes[dataStart + 1] << 8) | bytes[dataStart + 2];
          tempos.push({ tick, usPerQuarter });
        } else if (metaType === 0x58 && length.value >= 2) {
          timeSignature = [bytes[dataStart], 2 ** bytes[dataStart + 1]];
        }
        continue;
      }

      if (status === 0xf0 || status === 0xf7) {
        const length = readVarInt(bytes, pos);
        pos = length.offset + length.value;
        continue;
      }

      const command = status & 0xf0;
      const channel = status & 0x0f;
      const dataLength = command === 0xc0 || command === 0xd0 ? 1 : 2;
      const data1 = bytes[pos];
      const data2 = dataLength === 2 ? bytes[pos + 1] : 0;
      pos += dataLength;

      if (command === 0x90 && data2 > 0) {
        const key = `${channel}:${data1}`;
        const stack = openNotes.get(key) ?? [];
        stack.push({ startTick: tick, velocity: data2 });
        openNotes.set(key, stack);
      } else if (command === 0x80 || (command === 0x90 && data2 === 0)) {
        const key = `${channel}:${data1}`;
        const stack = openNotes.get(key);
        const started = stack?.shift();
        if (started) {
          notes.push({
            channel,
            pitch: data1,
            velocity: started.velocity,
            startTick: started.startTick,
            endTick: tick,
          });
        }
      }
    }

    for (const [key, stack] of openNotes) {
      const pitch = Number(key.split(":")[1]);
      for (const started of stack) {
        notes.push({ channel: 0, pitch, velocity: started.velocity, startTick: started.startTick, endTick: tick });
      }
    }

    tracksParsed += 1;
    cursor = chunkEnd;
  }

  tempos.sort((a, b) => a.tick - b.tick);
  const toMs = (targetTick: number): number => {
    let ms = 0;
    let lastTick = 0;
    let usPerQuarter = tempos[0].usPerQuarter;
    for (const tempo of tempos) {
      if (tempo.tick > targetTick) break;
      ms += ((tempo.tick - lastTick) * usPerQuarter) / division / 1000;
      lastTick = tempo.tick;
      usPerQuarter = tempo.usPerQuarter;
    }
    ms += ((targetTick - lastTick) * usPerQuarter) / division / 1000;
    return ms;
  };

  const noteEvents: NoteEvent[] = notes
    .map((note) => ({
      pitch: note.pitch,
      startMs: Math.round(toMs(note.startTick)),
      durationMs: Math.max(10, Math.round(toMs(note.endTick) - toMs(note.startTick))),
      velocity: note.velocity,
    }))
    .sort((a, b) => a.startMs - b.startMs || a.pitch - b.pitch);

  const durationMs = noteEvents.reduce((max, note) => Math.max(max, note.startMs + note.durationMs), 0);
  const initialTempo = tempos[0].usPerQuarter;

  return {
    format,
    division,
    notes: noteEvents,
    tempoBpm: Math.round((60_000_000 / initialTempo) * 100) / 100,
    timeSignature,
    durationMs,
    trackCount,
  };
}

export function toReferenceScore(parsed: ParsedMidi, title?: string): ReferenceScore {
  return {
    tempoBpm: parsed.tempoBpm,
    timeSignature: parsed.timeSignature,
    notes: parsed.notes,
    title,
  };
}
