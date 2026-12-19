import { describe, expect, it } from "vitest";
import { planReferencePlayback } from "@/lib/music/transport";
describe("reference playback plan", () => {
  const notes = [{ pitch: 60, startMs: 0, durationMs: 400 }, { pitch: 64, startMs: 500, durationMs: 300 }];
  it("scales onset and duration consistently for slow practice", () => {
    const plan = planReferencePlayback(notes, 120, 60, false);
    expect(plan.notes).toEqual([{ pitch: 60, startMs: 0, durationMs: 800 }, { pitch: 64, startMs: 1000, durationMs: 600 }]);
    expect(plan.countInMs).toBe(0);
  });
  it("adds exactly four selected-tempo beats before the reference", () => {
    const plan = planReferencePlayback(notes, 120, 120, true);
    expect(plan.countInMs).toBe(2000); expect(plan.notes[0].startMs).toBe(2000);
  });
  it("refuses invalid tempo", () => expect(() => planReferencePlayback(notes, 120, 0, true)).toThrow());
});
