/**
 * Repertoire selection rules come from the syllabus, not from us. This module
 * only checks a proposed programme against the rules that were imported with it,
 * so a lesson or mock exam cannot silently allow an invalid selection.
 */
export type RepertoireEntry = {
  id: string;
  title: string;
  listLabel: string | null;
  isDuet: boolean;
};

export type ProgrammeRules = {
  piecesRequired: number;
  /** Initial-Grade 3 and face-to-face exams draw from a single list */
  requireSingleList: boolean;
  maxDuets: number;
  ownCompositionAllowed: boolean;
  /** Grades 6-8: minimum number of pieces from each labelled group */
  groupMinimum?: Record<string, number>;
};

export type ProgrammeSelection = {
  entryId: string | null;
  isOwnComposition?: boolean;
};

export type ProgrammeCheck = {
  ok: boolean;
  errors: string[];
  warnings: string[];
};

export function validateProgramme(
  selection: ProgrammeSelection[],
  entries: RepertoireEntry[],
  rules: ProgrammeRules,
): ProgrammeCheck {
  const errors: string[] = [];
  const warnings: string[] = [];
  const byId = new Map(entries.map((entry) => [entry.id, entry]));

  if (selection.length !== rules.piecesRequired) {
    errors.push(
      `This exam requires ${rules.piecesRequired} pieces; ${selection.length} were selected.`,
    );
  }

  const seen = new Set<string>();
  let duets = 0;
  let ownCompositions = 0;
  const lists = new Set<string>();
  const groupCounts = new Map<string, number>();

  for (const item of selection) {
    if (item.isOwnComposition) {
      ownCompositions += 1;
      continue;
    }
    if (!item.entryId) {
      errors.push("A selection is missing a repertoire entry.");
      continue;
    }
    if (seen.has(item.entryId)) {
      errors.push("The same piece was selected twice.");
      continue;
    }
    seen.add(item.entryId);

    const entry = byId.get(item.entryId);
    if (!entry) {
      errors.push("A selected piece is not in this grade's repertoire list.");
      continue;
    }
    if (entry.isDuet) duets += 1;
    if (entry.listLabel) {
      lists.add(entry.listLabel);
      groupCounts.set(entry.listLabel, (groupCounts.get(entry.listLabel) ?? 0) + 1);
    }
  }

  if (duets > rules.maxDuets) {
    errors.push(`At most ${rules.maxDuets} duet(s) may be included.`);
  }

  if (ownCompositions > 0) {
    if (!rules.ownCompositionAllowed) {
      errors.push("An own composition cannot replace a listed piece for this exam.");
    }
    if (ownCompositions > 1) {
      errors.push("Only one own composition may replace a listed piece.");
    }
  }

  if (rules.requireSingleList && lists.size > 1) {
    errors.push("All selected pieces must come from a single repertoire list at this grade.");
  }

  if (rules.groupMinimum) {
    for (const [group, minimum] of Object.entries(rules.groupMinimum)) {
      const count = groupCounts.get(group) ?? 0;
      if (count < minimum) {
        errors.push(`At least ${minimum} piece(s) must be chosen from group ${group}.`);
      }
    }
  }

  if (rules.requireSingleList && entries.some((entry) => !entry.listLabel)) {
    warnings.push("Some repertoire entries have no list label, so the single-list rule cannot be fully checked.");
  }

  return { ok: errors.length === 0, errors, warnings };
}

/** Face-to-face graded exams: three pieces, one duet maximum, own composition permitted. */
export function faceToFaceRules(): ProgrammeRules {
  return {
    piecesRequired: 3,
    requireSingleList: true,
    maxDuets: 1,
    ownCompositionAllowed: true,
  };
}

/** Digital repertoire-only pathway: four pieces from a single list at Initial-Grade 3. */
export function repertoireOnlyRules(level: "initial_to_grade_3" | "grades_4_5" | "grades_6_8"): ProgrammeRules {
  if (level === "grades_6_8") {
    return {
      piecesRequired: 4,
      requireSingleList: false,
      maxDuets: 0,
      ownCompositionAllowed: true,
      groupMinimum: { A: 1, B: 1 },
    };
  }
  return {
    piecesRequired: 4,
    requireSingleList: true,
    maxDuets: level === "initial_to_grade_3" ? 1 : 0,
    ownCompositionAllowed: true,
  };
}
