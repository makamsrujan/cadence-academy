import { describe, expect, it } from "vitest";
import { advanceGuided, groupGuidedNotes, startGuided } from "@/lib/music/guided";
describe("guided practice", () => {
  it("waits for the right note before advancing", () => {
    const groups = groupGuidedNotes([{ pitch: 60, startMs: 0 }, { pitch: 62, startMs: 500 }]);
    let state = startGuided(groups);
    state = advanceGuided(groups, state, 65); expect(state).toMatchObject({ index: 0, remaining: [60], wrong: 65 });
    state = advanceGuided(groups, state, 60); expect(state).toMatchObject({ index: 1, remaining: [62], wrong: null });
    state = advanceGuided(groups, state, 62); expect(state).toMatchObject({ index: 2, remaining: [] });
  });
  it("waits for all notes of a simultaneous chord in any order", () => {
    const groups = groupGuidedNotes([{ pitch: 64, startMs: 10 }, { pitch: 60, startMs: 0 }, { pitch: 67, startMs: 20 }, { pitch: 62, startMs: 500 }]);
    let state = startGuided(groups); state = advanceGuided(groups, state, 67); state = advanceGuided(groups, state, 60);
    expect(state).toMatchObject({ index: 0, remaining: [64] });
    state = advanceGuided(groups, state, 64); expect(state).toMatchObject({ index: 1, remaining: [62] });
  });
  it("collapses a duplicated simultaneous pitch like the analyser", () => {
    const groups = groupGuidedNotes([{ pitch: 60, startMs: 0 }, { pitch: 60, startMs: 10 }]);
    expect(advanceGuided(groups, startGuided(groups), 60).index).toBe(1);
  });
  it("requires repeated note events separately", () => {
    const groups = groupGuidedNotes([{ pitch: 60, startMs: 0 }, { pitch: 60, startMs: 500 }]);
    const state = advanceGuided(groups, startGuided(groups), 60);
    expect(state).toMatchObject({ index: 1, remaining: [60] });
  });
});
