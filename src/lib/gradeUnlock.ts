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
  unlockedBy: "entry_point" | "certificate" | "admin_grant" | "not_applicable" | "locked";
  requires: LevelRow | null;
  explanation: string;
};

/**
 * Levels without a progression rank (diplomas, certificates, awards) are never
 * auto-chained from Grade 8. They are unlocked by their own explicit rule.
 */
export function computeUnlockState(input: {
  levels: LevelRow[];
  rules: AccessRuleRow[];
  certificates: VerifiedCertificate[];
  adminGrantedLevelIds: string[];
  familyId: string;
  instrumentId: string;
}): UnlockState[] {
  const byId = new Map(input.levels.map((level) => [level.id, level]));
  const approvedLinks = new Set(
    input.certificates
      .filter(
        (cert) =>
          cert.status === "approved" &&
          cert.familyId === input.familyId &&
          (cert.instrumentId === null || cert.instrumentId === input.instrumentId),
      )
      .map((cert) => cert.levelId),
  );
  const granted = new Set(input.adminGrantedLevelIds);

  return input.levels.map((level) => {
    if (granted.has(level.id)) {
      return {
        level,
        unlocked: true,
        unlockedBy: "admin_grant",
        requires: null,
        explanation: "Granted directly by an administrator.",
      };
    }

    if (level.kind !== "grade" || level.progressionRank === null) {
      const rule = input.rules.find((r) => r.levelId === level.id);
      if (rule?.isEntryPoint) {
        return {
          level,
          unlocked: true,
          unlockedBy: "entry_point",
          requires: null,
          explanation: "Open entry qualification.",
        };
      }
      return {
        level,
        unlocked: false,
        unlockedBy: "not_applicable",
        requires: null,
        explanation:
          "This qualification does not follow the graded progression. Ask support to confirm eligibility.",
      };
    }

    const rule = input.rules.find((r) => r.levelId === level.id);
    if (rule?.isEntryPoint) {
      return {
        level,
        unlocked: true,
        unlockedBy: "entry_point",
        requires: null,
        explanation: "Eligible starting grade.",
      };
    }

    const previous = input.levels
      .filter((candidate) => candidate.kind === "grade" && candidate.progressionRank !== null)
      .filter((candidate) => (candidate.progressionRank as number) < (level.progressionRank as number))
      .sort((a, b) => (b.progressionRank as number) - (a.progressionRank as number))[0];

    if (!previous) {
      return {
        level,
        unlocked: true,
        unlockedBy: "entry_point",
        requires: null,
        explanation: "First grade in the progression.",
      };
    }

    const previousLevelId = (rule?.config?.previousLevelId as string | undefined) ?? previous.id;
    const requires = byId.get(previousLevelId) ?? previous;

    if (approvedLinks.has(requires.id)) {
      return {
        level,
        unlocked: true,
        unlockedBy: "certificate",
        requires,
        explanation: `Unlocked by an approved ${requires.name} certificate.`,
      };
    }

    return {
      level,
      unlocked: false,
      unlockedBy: "locked",
      requires,
      explanation: `Upload your ${requires.name} certificate to request access.`,
    };
  });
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
