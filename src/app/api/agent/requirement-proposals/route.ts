import { and, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  auditLogs,
  levels,
  syllabusDocuments,
  syllabusRequirements,
  syllabusRevisions,
} from "@/db/schema";
import { requirementSection } from "@/db/schema";
import { diffRequirements, describeDiff, type RequirementSnapshot } from "@/lib/syllabus/diff";
import { agentError, authenticateAgent } from "@/server/agent-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SECTIONS = new Set<string>(requirementSection.enumValues);

type ProposedRequirement = {
  code?: string;
  statement?: string;
  section?: string;
  category?: string;
  pageRef?: string;
  isMandatory?: boolean;
};

type Body = {
  documentId?: string;
  levelCode?: string;
  summary?: string;
  revisionType?: string;
  requirements?: ProposedRequirement[];
};

/**
 * AI Curriculum Architect / Researcher: propose a requirement set for a grade.
 * The endpoint only creates a revision proposal with a computed diff. It cannot
 * insert, edit or approve a requirement, and it cannot touch a verified document.
 */
export async function POST(request: Request) {
  const auth = await authenticateAgent(request, "syllabus:propose");
  if (!auth.ok) return agentError(auth.status, auth.error);

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return agentError(400, "Expected a JSON body.");
  }

  const documentId = String(body.documentId ?? "").trim();
  const levelCode = String(body.levelCode ?? "").trim();
  const summary = String(body.summary ?? "").trim().slice(0, 500);
  const revisionType = ["new_edition", "amendment", "correction"].includes(String(body.revisionType))
    ? String(body.revisionType)
    : "correction";

  if (!documentId) return agentError(400, "documentId is required.");
  if (!levelCode) return agentError(400, "levelCode is required, e.g. grade_1.");
  if (summary.length < 10) return agentError(400, "summary must describe the proposed change.");
  if (!Array.isArray(body.requirements) || body.requirements.length === 0) {
    return agentError(400, "requirements must be a non-empty array.");
  }
  if (body.requirements.length > 200) return agentError(400, "At most 200 requirements per proposal.");

  const db = await getDb();
  const [document] = await db
    .select({
      id: syllabusDocuments.id,
      familyId: syllabusDocuments.familyId,
      title: syllabusDocuments.title,
      verification: syllabusDocuments.verification,
    })
    .from(syllabusDocuments)
    .where(eq(syllabusDocuments.id, documentId))
    .limit(1);
  if (!document) return agentError(404, "Unknown syllabus document.");

  const [level] = await db
    .select({ id: levels.id, familyId: levels.familyId })
    .from(levels)
    .where(and(eq(levels.familyId, document.familyId), eq(levels.code, levelCode)))
    .limit(1);
  if (!level) return agentError(404, "Unknown level for this document's family.");

  const proposed: RequirementSnapshot[] = [];
  const codes = new Set<string>();
  for (const [index, raw] of body.requirements.entries()) {
    const code = String(raw.code ?? "").trim().slice(0, 40);
    const statement = String(raw.statement ?? "").trim();
    const section = String(raw.section ?? "").trim();
    if (!code || statement.length < 10) {
      return agentError(400, `Requirement ${index + 1} needs a code and a statement.`);
    }
    if (!SECTIONS.has(section)) {
      return agentError(400, `Requirement ${index + 1} has an unknown section "${section}".`);
    }
    if (codes.has(code)) return agentError(400, `Duplicate requirement code ${code} in the proposal.`);
    codes.add(code);
    proposed.push({
      code,
      statement,
      section,
      category: String(raw.category ?? "other").slice(0, 40),
      pageRef: raw.pageRef ? String(raw.pageRef).slice(0, 40) : null,
      isMandatory: raw.isMandatory ?? true,
    });
  }

  const currentRows = await db
    .select({
      id: syllabusRequirements.id,
      code: syllabusRequirements.code,
      statement: syllabusRequirements.statement,
      section: syllabusRequirements.section,
      category: syllabusRequirements.category,
      pageRef: syllabusRequirements.pageRef,
      isMandatory: syllabusRequirements.isMandatory,
    })
    .from(syllabusRequirements)
    .where(
      and(eq(syllabusRequirements.documentId, documentId), eq(syllabusRequirements.levelId, level.id)),
    );

  const current: RequirementSnapshot[] = currentRows.map((row) => ({
    code: row.code,
    statement: row.statement,
    section: row.section,
    category: row.category,
    pageRef: row.pageRef,
    isMandatory: row.isMandatory,
  }));

  const diff = diffRequirements(current, proposed);
  const idByCode = new Map(currentRows.map((row) => [row.code, row.id]));
  const affectedRequirementIds = [...diff.removed, ...diff.changed.map((row) => row.proposed)]
    .map((row) => idByCode.get(row.code))
    .filter((id): id is string => Boolean(id));

  const [revision] = await db
    .insert(syllabusRevisions)
    .values({
      documentId,
      summary,
      revisionType,
      status: "proposed",
      diff: {
        levelCode,
        documentTitle: document.title,
        proposedCount: proposed.length,
        ...diff,
      },
      affectedRequirementIds,
    })
    .returning({ id: syllabusRevisions.id });

  await db.insert(auditLogs).values({
    actorAgentKeyId: auth.agent.keyId,
    actorLabel: auth.agent.agentName,
    action: "syllabus.revision.proposed_by_agent",
    targetType: "syllabus_revision",
    targetId: revision.id,
    metadata: {
      documentId,
      levelCode,
      summary,
      added: diff.added.length,
      removed: diff.removed.length,
      changed: diff.changed.length,
    },
  });

  return Response.json(
    {
      revisionId: revision.id,
      status: "proposed",
      summary: describeDiff(diff),
      added: diff.added.map((row) => row.code),
      removed: diff.removed.map((row) => row.code),
      changed: diff.changed.map((row) => ({ code: row.code, fields: row.fields })),
      affectedRequirementIds,
      note: "Stored as a proposal. Nothing was applied; an authorised human must approve and import it.",
    },
    { status: 201 },
  );
}
