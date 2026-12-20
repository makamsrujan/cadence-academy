import { describe, expect, it } from "vitest";
import { computeUnlockState, nextLevel, type LevelRow } from "@/lib/gradeUnlock";
const levels: LevelRow[] = [
  { id: "initial", code: "initial", name: "Initial", kind: "grade", progressionRank: 0 },
  { id: "g1", code: "grade_1", name: "Grade 1", kind: "grade", progressionRank: 1 },
  { id: "g2", code: "grade_2", name: "Grade 2", kind: "grade", progressionRank: 2 },
  { id: "atcl", code: "atcl", name: "ATCL", kind: "diploma", progressionRank: null },
];
describe("self-selected learning level", () => {
  const input = { levels, rules: [], certificates: [], adminGrantedLevelIds: [], familyId: "family", instrumentId: "piano" };
  it("allows selecting a level without a prior certificate", () => {
    const result = computeUnlockState(input);
    expect(result.every((state) => state.unlocked && state.requires === null)).toBe(true);
    expect(result[2]).toMatchObject({ unlockedBy: "self_selected" });
    expect(result[2].explanation).toContain("paid access");
  });
  it("preserves recorded administrator grants", () => {
    expect(computeUnlockState({ ...input, adminGrantedLevelIds: ["g2"] })[2].unlockedBy).toBe("admin_grant");
  });
  it("does not infer a diploma as the next grade", () => {
    expect(nextLevel(levels, levels[1])?.id).toBe("g2");
    expect(nextLevel(levels, levels[2])).toBeNull();
  });
});
