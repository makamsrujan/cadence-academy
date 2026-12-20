import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/server/session", () => ({ requireUser: async () => ({ id: "student", role: "student" }) }));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error(`redirect:${url}`); } }));
let db: Awaited<ReturnType<typeof import("@/db/client").getDb>>;
let closeDb: typeof import("@/db/client").closeDb;
let schema: typeof import("@/db/schema");
beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = ":memory:";
  const client = await import("@/db/client"); db = await client.getDb(); closeDb = client.closeDb; schema = await import("@/db/schema");
  for (const file of readdirSync(path.resolve("drizzle")).filter((name) => name.endsWith(".sql")).sort())
    for (const statement of readFileSync(path.resolve("drizzle", file), "utf8").split("--> statement-breakpoint")) if (statement.trim()) await db.execute(sql.raw(statement.trim()));
});
afterAll(async () => { await closeDb(); vi.unstubAllEnvs(); });

describe("temporary deployment", () => {
  it("seeds only original general exercises, without creating verified syllabus data or duplicate rows", async () => {
    const { seedPreviewPractice } = await import("@/lib/preview-seed");
    expect(await seedPreviewPractice(db)).toBe(3);
    expect(await seedPreviewPractice(db)).toBe(0);
    const exercises = await db.select().from(schema.practiceExercises);
    expect(exercises).toHaveLength(3);
    expect(exercises.every((row) => row.status === "published" && !row.courseId && !row.requirementId)).toBe(true);
    expect(await db.select().from(schema.syllabusDocuments)).toHaveLength(0);
    expect(await db.select().from(schema.qualificationFamilies)).toHaveLength(0);
  });
  it("rejects certificate uploads in preview before touching a file or database", async () => {
    vi.stubEnv("PREVIEW_MODE", "true");
    const { uploadCertificateAction } = await import("@/app/actions/certificates");
    await expect(uploadCertificateAction(new FormData())).rejects.toThrow("redirect:/app/certificates?error=Certificate+uploads+are+disabled+in+the+preview.");
  });
});
