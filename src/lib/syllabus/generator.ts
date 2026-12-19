/**
 * Course outline generation is deterministic and traceable: every lesson exists
 * because one verified requirement exists, and every lesson starts as a draft.
 * Nothing here invents musical content, repertoire or assessment criteria; the
 * generator only proposes structure that a human or an agent must then fill in
 * and a reviewer must approve.
 */
import type { ContentStatus } from "./coverage";

export type GeneratorRequirement = {
  id: string;
  code: string;
  section: string;
  category: string;
  statement: string;
  isOfficial: boolean;
  isMandatory: boolean;
  pathwayId: string | null;
  reviewStatus: "unreviewed" | "educator_approved" | "flagged";
};

export type PlannedLesson = {
  requirementId: string;
  title: string;
  kind: "video" | "interactive" | "theory" | "practice" | "assessment";
  objectives: string[];
  sourceStatement: string;
  status: ContentStatus;
  needsEducatorReview: boolean;
};

export type PlannedModule = {
  title: string;
  ordinal: number;
  lessons: PlannedLesson[];
};

export type OutlinePlan = {
  ok: boolean;
  blockers: string[];
  modules: PlannedModule[];
  lessonCount: number;
  /** requirements that belong to a different exam pathway and were skipped */
  excludedCount: number;
};

const SECTION_PLAN: Array<{ key: string; title: string; kind: PlannedLesson["kind"]; order: number }> = [
  { key: "performance", title: "Repertoire and performance", kind: "video", order: 1 },
  { key: "technical_work", title: "Technical work", kind: "practice", order: 2 },
  { key: "supporting_test", title: "Supporting tests", kind: "interactive", order: 3 },
  { key: "aural", title: "Aural", kind: "interactive", order: 3 },
  { key: "sight_reading", title: "Sight reading", kind: "interactive", order: 3 },
  { key: "improvisation", title: "Improvisation", kind: "interactive", order: 3 },
  { key: "musical_knowledge", title: "Musical knowledge", kind: "theory", order: 3 },
  { key: "theory", title: "Theory and musical knowledge", kind: "theory", order: 4 },
  { key: "written_paper", title: "Written paper", kind: "assessment", order: 4 },
  { key: "teaching_practice", title: "Teaching practice", kind: "assessment", order: 5 },
  { key: "session_skills", title: "Session skills", kind: "interactive", order: 3 },
  { key: "other", title: "Additional requirements", kind: "video", order: 6 },
];

function labelFor(category: string): string {
  return category.replace(/[_-]+/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

export function buildCourseOutline(input: {
  documentVerification: "unverified" | "in_review" | "verified" | "rejected";
  pathwayId: string | null;
  requirements: GeneratorRequirement[];
}): OutlinePlan {
  const blockers: string[] = [];

  if (input.documentVerification !== "verified") {
    blockers.push(
      "The linked syllabus document is not verified, so no course structure may be generated from it.",
    );
  }

  const official = input.requirements.filter((requirement) => requirement.isOfficial);

  if (official.length === 0) {
    blockers.push("No official requirements are imported for this course yet.");
  }

  const scoped = official
    .filter((requirement) => !input.pathwayId || !requirement.pathwayId || requirement.pathwayId === input.pathwayId)
    .sort((a, b) => {
      const sectionA = SECTION_PLAN.find((s) => s.key === a.section)?.order ?? 99;
      const sectionB = SECTION_PLAN.find((s) => s.key === b.section)?.order ?? 99;
      if (sectionA !== sectionB) return sectionA - sectionB;
      if (a.category !== b.category) return a.category.localeCompare(b.category);
      return a.code.localeCompare(b.code);
    });

  const excludedCount = official.length - scoped.length;

  if (input.pathwayId && scoped.length === 0) {
    blockers.push("No verified requirements apply to this exam pathway yet.");
  }

  if (blockers.length > 0) {
    return { ok: false, blockers, modules: [], lessonCount: 0, excludedCount };
  }

  const bySection = new Map<string, GeneratorRequirement[]>();
  for (const requirement of scoped) {
    const key = requirement.section;
    bySection.set(key, [...(bySection.get(key) ?? []), requirement]);
  }

  const modules: PlannedModule[] = [];
  for (const plan of SECTION_PLAN) {
    const rows = bySection.get(plan.key);
    if (!rows || rows.length === 0) continue;
    modules.push({
      title: plan.title,
      ordinal: modules.length + 1,
      lessons: rows.map((requirement) => ({
        requirementId: requirement.id,
        title: `${labelFor(requirement.category)} - ${requirement.code}`,
        kind: plan.kind,
        objectives: [requirement.statement],
        sourceStatement: requirement.statement,
        status: "draft" as ContentStatus,
        needsEducatorReview: requirement.reviewStatus !== "educator_approved",
      })),
    });
  }

  return {
    ok: modules.length > 0,
    blockers,
    modules,
    lessonCount: modules.reduce((total, module) => total + module.lessons.length, 0),
    excludedCount,
  };
}
