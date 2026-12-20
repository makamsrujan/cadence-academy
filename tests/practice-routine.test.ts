import { describe, expect, it } from "vitest";
import { buildPracticeRoutine, type RoutineAttempt } from "@/lib/practice/routine";

const exercises = [{ id: "a", title: "First exercise" }, { id: "b", title: "Second exercise" }];
const attempt = (overrides: Partial<RoutineAttempt> = {}): RoutineAttempt => ({ exerciseId: "a", source: "midi", startedAt: new Date("2026-01-02"), confidence: 0.9, issues: [{ type: "wrong_pitch", confidence: 0.9 }], ...overrides });

describe("practice routine", () => {
  it("suggests a real accessible exercise when no history exists", () => {
    expect(buildPracticeRoutine([], [])).toBeNull();
    expect(buildPracticeRoutine(exercises, [])).toMatchObject({ exercise: exercises[0], basedOnHistory: false });
  });
  it("suggests targeted work only for a repeated observation with sufficient confidence", () => {
    const plan = buildPracticeRoutine(exercises, [attempt(), attempt({ startedAt: new Date("2026-01-03") })]);
    expect(plan?.reason).toMatch(/note choices appeared in 2 saved keyboard\/MIDI attempts/);
    expect(plan?.instruction).toMatch(/step-by-step/);
  });
  it("does not combine sources, count duplicate issues or include inaccessible history", () => {
    const rows = [attempt({ issues: [{ type: "wrong_pitch", confidence: 0.9 }, { type: "wrong_pitch", confidence: 0.9 }] }), attempt({ source: "audio" }), attempt({ exerciseId: "private" }), attempt({ confidence: 0.2 })];
    expect(buildPracticeRoutine(exercises, rows)?.reason).not.toMatch(/appeared in/);
    expect(buildPracticeRoutine([{ id: "b", title: "Second exercise" }], rows)?.exercise.id).toBe("b");
  });
  it("ignores invalid observations and unmeasured characteristics", () => {
    const rows = [attempt({ issues: [{ type: "dynamics", confidence: 1 }, { type: "wrong_pitch", confidence: 0.1 }] }), attempt({ issues: [{ type: "dynamics", confidence: 1 }] })];
    expect(buildPracticeRoutine(exercises, rows)?.reason).not.toMatch(/appeared in/);
  });
});
