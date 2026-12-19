import { describe, expect, it } from "vitest";
import { computeUnlockState, nextLevel, type AccessRuleRow, type LevelRow } from "@/lib/gradeUnlock";

const grades: LevelRow[] = [
  { id: "l-initial", code: "initial", name: "Initial", kind: "grade", progressionRank: 0 },
  { id: "l-1", code: "grade_1", name: "Grade 1", kind: "grade", progressionRank: 1 },
  { id: "l-2", code: "grade_2", name: "Grade 2", kind: "grade", progressionRank: 2 },
  { id: "l-3", code: "grade_3", name: "Grade 3", kind: "grade", progressionRank: 3 },
];

const diploma: LevelRow = { id: "l-atcl", code: "atcl", name: "ATCL", kind: "diploma", progressionRank: null };

const rules: AccessRuleRow[] = [
  { levelId: "l-initial", isEntryPoint: true, ruleType: "entry", config: {} },
  { levelId: "l-1", isEntryPoint: true, ruleType: "entry", config: {} },
  { levelId: "l-2", isEntryPoint: false, ruleType: "certificate", config: { previousLevelId: "l-1" } },
  { levelId: "l-3", isEntryPoint: false, ruleType: "certificate", config: { previousLevelId: "l-2" } },
];

function states(certificates: Parameters<typeof computeUnlockState>[0]["certificates"], levels = grades) {
  return computeUnlockState({
    levels,
    rules,
    certificates,
    adminGrantedLevelIds: [],
    familyId: "family-classical",
    instrumentId: "instrument-piano",
  });
}

describe("grade unlock policy", () => {
  it("opens entry-point levels without a certificate", () => {
    const result = states([]);
    expect(result.find((state) => state.level.id === "l-initial")).toMatchObject({ unlocked: true, unlockedBy: "entry_point" });
    expect(result.find((state) => state.level.id === "l-1")).toMatchObject({ unlocked: true, unlockedBy: "entry_point" });
  });

  it("locks the next grade until the previous certificate is approved", () => {
    const locked = states([]).find((state) => state.level.id === "l-2");
    expect(locked).toMatchObject({ unlocked: false, unlockedBy: "locked" });
    expect(locked?.requires?.id).toBe("l-1");
  });

  it("unlocks the next grade once the previous certificate is approved", () => {
    const result = states([
      { levelId: "l-1", familyId: "family-classical", instrumentId: "instrument-piano", status: "approved" },
    ]);
    expect(result.find((state) => state.level.id === "l-2")).toMatchObject({
      unlocked: true,
      unlockedBy: "certificate",
    });
  });

  it("does not accept a certificate for a different instrument", () => {
    const result = states([
      { levelId: "l-1", familyId: "family-classical", instrumentId: "instrument-violin", status: "approved" },
    ]);
    expect(result.find((state) => state.level.id === "l-2")?.unlocked).toBe(false);
  });

  it("does not accept a certificate from another qualification family", () => {
    const result = states([
      { levelId: "l-1", familyId: "family-rock-pop", instrumentId: "instrument-piano", status: "approved" },
    ]);
    expect(result.find((state) => state.level.id === "l-3" as never)?.unlocked).toBe(false);
  });

  it("does not chain a diploma from Grade 8", () => {
    const levels = [...grades, diploma];
    const result = states([{ levelId: "l-3", familyId: "family-classical", instrumentId: "instrument-piano", status: "approved" }], levels);
    const state = result.find((entry) => entry.level.id === "l-atcl");
    expect(state).toMatchObject({ unlocked: false, unlockedBy: "not_applicable" });
    expect(state?.explanation).toMatch(/does not follow the graded progression/);
  });

  it("honours an explicit administrator grant", () => {
    const result = computeUnlockState({
      levels: grades,
      rules,
      certificates: [],
      adminGrantedLevelIds: ["l-3"],
      familyId: "family-classical",
      instrumentId: "instrument-piano",
    });
    expect(result.find((state) => state.level.id === "l-3")).toMatchObject({
      unlocked: true,
      unlockedBy: "admin_grant",
    });
  });

  it("finds the next level for certificate approval", () => {
    expect(nextLevel(grades, grades[1])?.id).toBe("l-2");
    expect(nextLevel(grades, grades[3])).toBeNull();
    expect(nextLevel([...grades, diploma], grades[3])).toBeNull();
  });
});
