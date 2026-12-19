import { describe, expect, it } from "vitest";
import { decodeLiveMidi } from "@/lib/music/live-midi";

describe("live MIDI messages", () => {
  it("maps note-on including velocity and channel", () => expect(decodeLiveMidi(new Uint8Array([0x93, 72, 95]))).toEqual({ type: "on", pitch: 72, velocity: 95, channel: 3 }));
  it("handles both note-off encodings", () => {
    expect(decodeLiveMidi(new Uint8Array([0x80, 60, 10]))).toEqual({ type: "off", pitch: 60, channel: 0 });
    expect(decodeLiveMidi(new Uint8Array([0x90, 60, 0]))).toEqual({ type: "off", pitch: 60, channel: 0 });
  });
  it("detects pedal transitions and ignores unrelated controllers", () => {
    expect(decodeLiveMidi(new Uint8Array([0xb2, 64, 127]))).toEqual({ type: "pedal", down: true, channel: 2 });
    expect(decodeLiveMidi(new Uint8Array([0xb2, 64, 0]))).toEqual({ type: "pedal", down: false, channel: 2 });
    expect(decodeLiveMidi(new Uint8Array([0xb2, 1, 127]))).toBeNull();
  });
  it("ignores incomplete and invalid messages", () => {
    expect(decodeLiveMidi(null)).toBeNull();
    expect(decodeLiveMidi([0x90, 60])).toBeNull();
    expect(decodeLiveMidi([0x90, 128, 30])).toBeNull();
  });
});
