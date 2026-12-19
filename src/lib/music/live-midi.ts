/** Decode channel messages from Web MIDI. System and unrelated controller messages are ignored. */
export type LiveMidiMessage =
  | { type: "on"; pitch: number; velocity: number; channel: number }
  | { type: "off"; pitch: number; channel: number }
  | { type: "pedal"; down: boolean; channel: number };

export function decodeLiveMidi(data: ArrayLike<number> | null): LiveMidiMessage | null {
  if (!data || data.length < 3) return null;
  const status = data[0], value1 = data[1], value2 = data[2];
  if (![status, value1, value2].every(Number.isInteger) || status < 0x80 || status > 0xef || value1 < 0 || value1 > 127 || value2 < 0 || value2 > 127) return null;
  const command = status & 0xf0, channel = status & 0x0f;
  if (command === 0x90 && value2 > 0) return { type: "on", pitch: value1, velocity: value2, channel };
  if (command === 0x80 || (command === 0x90 && value2 === 0)) return { type: "off", pitch: value1, channel };
  if (command === 0xb0 && value1 === 64) return { type: "pedal", down: value2 >= 64, channel };
  return null;
}
