/** One chromatic octave, addressed by physical key position on a QWERTY keyboard. */
export const COMPUTER_KEYS = [
  ["KeyA", "A"], ["KeyW", "W"], ["KeyS", "S"], ["KeyE", "E"], ["KeyD", "D"],
  ["KeyF", "F"], ["KeyT", "T"], ["KeyG", "G"], ["KeyY", "Y"], ["KeyH", "H"],
  ["KeyU", "U"], ["KeyJ", "J"], ["KeyK", "K"],
] as const;

export function computerKeyPitch(code: string, octave: number): number | null {
  if (!Number.isInteger(octave) || octave < 0 || octave > 8) return null;
  const offset = COMPUTER_KEYS.findIndex(([key]) => key === code);
  return offset < 0 ? null : (octave + 1) * 12 + offset;
}
