import { eq, and } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  auditLogs,
  instruments,
  qualificationFamilies,
  syllabusDocuments,
} from "@/db/schema";
import { agentError, authenticateAgent } from "@/server/agent-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Body = {
  familyCode?: string;
  instrumentCode?: string;
  title?: string;
  sourceUrl?: string;
  versionLabel?: string;
  edition?: string;
  documentType?: string;
  pageCount?: number;
  effectiveFrom?: string;
  effectiveUntil?: string;
  notes?: string;
};

const DOCUMENT_TYPES = new Set([
  "syllabus",
  "repertoire_list",
  "regulations",
  "assessment_criteria",
  "amendment",
]);

/**
 * AI Curriculum Researcher: submit a source record for a document it found.
 * The record is always created unverified and unpublished; a human still has to
 * open the document, confirm it and verify the edition.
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

  const familyCode = String(body.familyCode ?? "").trim();
  const title = String(body.title ?? "").trim().slice(0, 200);
  const sourceUrl = String(body.sourceUrl ?? "").trim();
  const versionLabel = String(body.versionLabel ?? "").trim().slice(0, 80);
  const documentType = String(body.documentType ?? "syllabus").trim();

  if (!familyCode) return agentError(400, "familyCode is required.");
  if (title.length < 6) return agentError(400, "title must be at least six characters.");
  if (!/^https:\/\/[^\s]+$/i.test(sourceUrl)) return agentError(400, "sourceUrl must be an https URL.");
  if (versionLabel.length < 2) return agentError(400, "versionLabel is required.");
  if (!DOCUMENT_TYPES.has(documentType)) return agentError(400, "Unknown documentType.");

  const db = await getDb();
  const [family] = await db
    .select({ id: qualificationFamilies.id })
    .from(qualificationFamilies)
    .where(eq(qualificationFamilies.code, familyCode as never))
    .limit(1);
  if (!family) return agentError(404, "Unknown qualification family.");

  let instrumentId: string | null = null;
  if (body.instrumentCode) {
    const [instrument] = await db
      .select({ id: instruments.id })
      .from(instruments)
      .where(and(eq(instruments.familyId, family.id), eq(instruments.code, String(body.instrumentCode))))
      .limit(1);
    if (!instrument) return agentError(404, "Unknown instrument for that family.");
    instrumentId = instrument.id;
  }

  try {
    const [row] = await db
      .insert(syllabusDocuments)
      .values({
        familyId: family.id,
        instrumentId,
        title,
        sourceUrl,
        documentType,
        edition: body.edition ? String(body.edition).slice(0, 40) : null,
        versionLabel,
        effectiveFrom: body.effectiveFrom ? String(body.effectiveFrom).slice(0, 40) : null,
        effectiveUntil: body.effectiveUntil ? String(body.effectiveUntil).slice(0, 40) : null,
        pageCount: Number.isFinite(body.pageCount) && Number(body.pageCount) > 0 ? Number(body.pageCount) : null,
        notes: body.notes ? String(body.notes).slice(0, 1000) : null,
        status: "draft",
        verification: "unverified",
        retrievedAt: new Date(),
        lastCheckedAt: new Date(),
      })
      .returning({ id: syllabusDocuments.id });

    await db.insert(auditLogs).values({
      actorAgentKeyId: auth.agent.keyId,
      actorLabel: auth.agent.agentName,
      action: "syllabus.document.proposed_by_agent",
      targetType: "syllabus_document",
      targetId: row.id,
      metadata: { title, versionLabel, sourceUrl, instrumentId },
    });

    return Response.json(
      {
        id: row.id,
        verification: "unverified",
        note: "Recorded for human verification. No requirement may reference this document until it is verified.",
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof Error && error.message.includes("duplicate key")) {
      return agentError(409, "A document with this title and version already exists for that instrument.");
    }
    throw error;
  }
}
