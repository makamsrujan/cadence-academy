/**
 * Syllabus change detection. A new edition is compared against the stored
 * requirement set before anyone is allowed to teach it; the diff drives the
 * approval workflow and the "which lessons are affected" report.
 */
export type RequirementSnapshot = {
  code: string;
  statement: string;
  section: string;
  category: string;
  pageRef: string | null;
  isMandatory: boolean;
};

export type ChangedField = "statement" | "section" | "category" | "pageRef" | "isMandatory";

export type RequirementDiff = {
  added: RequirementSnapshot[];
  removed: RequirementSnapshot[];
  changed: Array<{ code: string; fields: ChangedField[]; current: RequirementSnapshot; proposed: RequirementSnapshot }>;
  unchanged: number;
  hasChanges: boolean;
};

const COMPARED_FIELDS: ChangedField[] = ["statement", "section", "category", "pageRef", "isMandatory"];

function normalise(value: string): string {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}

export function diffRequirements(
  current: RequirementSnapshot[],
  proposed: RequirementSnapshot[],
): RequirementDiff {
  const currentByCode = new Map(current.map((row) => [row.code, row]));
  const proposedByCode = new Map(proposed.map((row) => [row.code, row]));

  const added = proposed.filter((row) => !currentByCode.has(row.code));
  const removed = current.filter((row) => !proposedByCode.has(row.code));

  const changed: RequirementDiff["changed"] = [];
  let unchanged = 0;

  for (const row of proposed) {
    const existing = currentByCode.get(row.code);
    if (!existing) continue;
    const fields = COMPARED_FIELDS.filter((field) => {
      if (field === "isMandatory") return existing.isMandatory !== row.isMandatory;
      return normalise(String(existing[field] ?? "")) !== normalise(String(row[field] ?? ""));
    });
    if (fields.length === 0) {
      unchanged += 1;
    } else {
      changed.push({ code: row.code, fields, current: existing, proposed: row });
    }
  }

  return {
    added,
    removed,
    changed,
    unchanged,
    hasChanges: added.length > 0 || removed.length > 0 || changed.length > 0,
  };
}

export type LessonImpact = { requirementCode: string; lessonId: string };

/**
 * Lessons that map a removed or changed requirement must be re-reviewed before
 * the new edition can be published. Mapping is by requirement id in the database
 * and by code in a proposed edition, so both are supplied here.
 */
export function affectedLessons(
  diff: RequirementDiff,
  coverage: Array<{ requirementId: string; lessonId: string }>,
  requirementIdByCode: Record<string, string>,
): LessonImpact[] {
  const codes = [...diff.removed.map((r) => r.code), ...diff.changed.map((r) => r.code)];
  const impacts: LessonImpact[] = [];
  for (const code of codes) {
    const requirementId = requirementIdByCode[code];
    if (!requirementId) continue;
    for (const row of coverage.filter((c) => c.requirementId === requirementId)) {
      impacts.push({ requirementCode: code, lessonId: row.lessonId });
    }
  }
  return impacts;
}

export function describeDiff(diff: RequirementDiff): string {
  if (!diff.hasChanges) return "No requirement changes detected.";
  const parts = [
    `${diff.added.length} added`,
    `${diff.removed.length} removed`,
    `${diff.changed.length} changed`,
    `${diff.unchanged} unchanged`,
  ];
  return parts.join(", ") + ".";
}
