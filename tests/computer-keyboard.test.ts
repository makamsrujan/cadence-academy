import { describe, expect, it } from "vitest";
import { COMPUTER_KEYS, computerKeyPitch } from "@/lib/music/computer-keyboard";

describe("computer keyboard pitch mapping", () => {
  it("maps consecutive physical keys to a chromatic octave at middle C", () => {
    expect(COMPUTER_KEYS.map(([code]) => computerKeyPitch(code, 4)))
      .toEqual(Array.from({ length: 13 }, (_, index) => 60 + index));
  });

  it("moves the whole range by an octave and stays within MIDI bounds", () => {
    expect(computerKeyPitch("KeyA", 0)).toBe(12);
    expect(computerKeyPitch("KeyK", 8)).toBe(120);
    expect(computerKeyPitch("KeyW", 5)).toBe(73);
  });

  it("ignores unrelated keys and invalid octaves", () => {
    expect(computerKeyPitch("KeyQ", 4)).toBeNull();
    expect(computerKeyPitch("KeyA", -1)).toBeNull();
    expect(computerKeyPitch("KeyA", 9)).toBeNull();
    expect(computerKeyPitch("KeyA", 4.5)).toBeNull();
  });
});
