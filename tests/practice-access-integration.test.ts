import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { AccessContext } from "@/lib/access";

const mocks = vi.hoisted(() => ({ context: null as unknown }));
vi.mock("@/server/session", () => ({ getCurrentUser: async () => ({ id: "test-user", role: "student" }) }));
vi.mock("@/server/access", () => ({ getAccessContext: async () => mocks.context }));

let closeDb: typeof import("@/db/client").closeDb;
let listAccessibleExercises: typeof import("@/server/practice").listAccessibleExercises;
let listLessonExercises: typeof import("@/server/practice").listLessonExercises;
let midiPost: typeof import("@/app/api/practice/analyze/route").POST;
let audioPost: typeof import("@/app/api/practice/analyze-audio/route").POST;
let generalId = "", linkedId = "", orphanId = "", draftId = "", courseId = "", requirementId = "";
let paid: AccessContext, free: AccessContext;

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = ":memory:";
  const dbModule = await import("@/db/client"); closeDb = dbModule.closeDb;
  const schema = await import("@/db/schema");
  const db = await dbModule.getDb();
  for (const file of readdirSync(path.resolve("drizzle")).filter((name) => name.endsWith(".sql")).sort()) {
    for (const statement of readFileSync(path.resolve("drizzle", file), "utf8").split("--> statement-breakpoint")) if (statement.trim()) await db.execute(sql.raw(statement.trim()));
  }
  const [family] = await db.insert(schema.qualificationFamilies).values({ code: "classical_jazz", name: "Test family" }).returning();
  const [level] = await db.insert(schema.levels).values({ familyId: family.id, code: "test", name: "Test", ordinal: 1 }).returning();
  const [course] = await db.insert(schema.courses).values({ familyId: family.id, levelId: level.id, title: "Test course", slug: "test-course", status: "published" }).returning();
  const [doc] = await db.insert(schema.syllabusDocuments).values({ familyId: family.id, title: "Test source", sourceUrl: "https://example.invalid/source", versionLabel: "test" }).returning();
  const [requirement] = await db.insert(schema.syllabusRequirements).values({ documentId: doc.id, levelId: level.id, section: "technical_work", code: "test-requirement", statement: "Test only" }).returning();
  courseId = course.id; requirementId = requirement.id;
  const reference = { tempoBpm: 80, timeSignature: [4, 4] as [number, number], notes: [{ pitch: 60, startMs: 0, durationMs: 500 }] };
  const rows = await db.insert(schema.practiceExercises).values([
    { title: "General", reference, status: "published" },
    { title: "Paid", reference, status: "published", courseId: course.id, requirementId: requirement.id },
    { title: "Orphan", reference, status: "published", requirementId: requirement.id },
    { title: "Draft preview", reference, status: "draft", courseId: course.id, requirementId: requirement.id },
  ]).returning();
  [generalId, linkedId, orphanId, draftId] = rows.map((row: { id: string }) => row.id);
  free = { actor: { id: "test-user", role: "student" }, subscription: null, grants: [] };
  paid = { ...free, subscription: { status: "active", currentPeriodEnd: new Date(Date.now() + 3600000), planActive: true }, grants: [{ familyId: family.id, instrumentId: null, levelId: level.id, status: "active" }] };
  ({ listAccessibleExercises, listLessonExercises } = await import("@/server/practice"));
  ({ POST: midiPost } = await import("@/app/api/practice/analyze/route"));
  ({ POST: audioPost } = await import("@/app/api/practice/analyze-audio/route"));
});
afterAll(async () => { await closeDb(); });

describe("practice exercise authorisation on real database rows", () => {
  it("does not deliver protected references to free students or orphaned requirements to paid users", async () => {
    expect((await listAccessibleExercises(free, true)).map((row) => row.id)).toEqual([generalId]);
    expect(new Set((await listAccessibleExercises(paid, true)).map((row) => row.id))).toEqual(new Set([generalId, linkedId]));
    expect(await listAccessibleExercises(free, false)).toEqual([]);
  });
  it("allows draft exercises only as a staff preview, never to a paid student", async () => {
    expect((await listAccessibleExercises(paid, true)).some((row) => row.id === draftId)).toBe(false);
    const reviewer = { ...paid, actor: { id: "reviewer", role: "reviewer" as const } };
    expect((await listAccessibleExercises(reviewer, true)).some((row) => row.id === draftId)).toBe(true);
  });
  it("matches lesson exercises by exact course, requirement and entitlement", async () => {
    expect(await listLessonExercises(free, true, courseId, [requirementId])).toEqual([]);
    expect((await listLessonExercises(paid, true, courseId, [requirementId])).map((row) => row.id)).toEqual([linkedId]);
    expect(await listLessonExercises(paid, true, courseId, [])).toEqual([]);
    expect(await listLessonExercises(paid, true, "other", [requirementId])).toEqual([]);
  });
  it("rejects both MIDI and audio analysis of course-linked and orphaned requirement exercises", async () => {
    mocks.context = free;
    for (const id of [linkedId, orphanId]) {
      const request = () => new Request("http://localhost/api/practice", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ exerciseId: id, notes: [{ pitch: 60, startMs: 0, durationMs: 100 }], consent: true }) });
      expect((await midiPost(request())).status).toBe(403);
      expect((await audioPost(request())).status).toBe(403);
    }
  });
});
