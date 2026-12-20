export type LevelRow = {
  id: string;
  code: string;
  name: string;
  kind: "grade" | "certificate" | "diploma" | "award";
  progressionRank: number | null;
};

export type AccessRuleRow = {
  levelId: string;
  isEntryPoint: boolean;
  ruleType: string;
  config: Record<string, unknown>;
};

export type VerifiedCertificate = {
  levelId: string;
  familyId: string;
  instrumentId: string | null;
  status: "approved";
};

export type UnlockState = {
  level: LevelRow;
  unlocked: boolean;
  unlockedBy: "entry_point" | "certificate" | "admin_grant" | "not_applicable" | "locked" | "self_selected";
  requires: LevelRow | null;
  explanation: string;
};

/**
 * Every catalogued level may be selected without a previous certificate. This is
 * a learning preference, not exam eligibility, a published course, or payment.
 */
export function computeUnlockState(input: {
  levels: LevelRow[];
  rules: AccessRuleRow[];
  certificates: VerifiedCertificate[];
  adminGrantedLevelIds: string[];
  familyId: string;
  instrumentId: string;
}): UnlockState[] {
  const granted = new Set(input.adminGrantedLevelIds);
  return input.levels.map((level) => granted.has(level.id)
    ? { level, unlocked: true, unlockedBy: "admin_grant", requires: null, explanation: "Granted directly by an administrator." }
    : { level, unlocked: true, unlockedBy: "self_selected", requires: null, explanation: "Choose this starting level without uploading a certificate. Course availability and paid access are checked separately." });
}

export function nextLevel(levels: LevelRow[], current: LevelRow): LevelRow | null {
  if (current.progressionRank === null) return null;
  return (
    levels
      .filter((level) => level.kind === "grade" && level.progressionRank !== null)
      .filter((level) => (level.progressionRank as number) > (current.progressionRank as number))
      .sort((a, b) => (a.progressionRank as number) - (b.progressionRank as number))[0] ?? null
  );
}
