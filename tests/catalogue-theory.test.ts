import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildSystemPrompt } from "@/lib/ai/tutor";

type DbModule = typeof import("@/db/client");
type SchemaModule = typeof import("@/db/schema");
type CatalogueModule = typeof import("@/server/catalogue");
type TutorContextModule = typeof import("@/server/tutor-context");

let getDb: DbModule["getDb"];
let closeDb: DbModule["closeDb"];
let schema: SchemaModule;
let catalogue: CatalogueModule;
let tutorContext: TutorContextModule;

/** Applies the real migrations so this exercises the shipped schema, not a mock. */
async function migrate(): Promise<void> {
  const db = await getDb();
  const dir = path.resolve(process.cwd(), "drizzle");
  const files = readdirSync(dir)
    .filter((file) => file.endsWith(".sql"))
    .sort();

  for (const file of files) {
    const content = readFileSync(path.join(dir, file), "utf8");
    for (const statement of content.split("--> statement-breakpoint")) {
      const trimmed = statement.trim();
      if (trimmed) await db.execute(sql.raw(trimmed));
    }
  }
}

const THEORY_SLUG = "music-theory-grade-1";
const PIANO_SLUG = "classical-jazz-piano-grade-1";

let theoryLessonId = "";

beforeAll(async () => {
  // A private in-memory database: the test never touches .data/pglite.
  process.env.PGLITE_DATA_DIR = ":memory:";
  ({ getDb, closeDb } = await import("@/db/client"));
  schema = await import("@/db/schema");
  catalogue = await import("@/server/catalogue");
  tutorContext = await import("@/server/tutor-context");

  await migrate();
  const db = await getDb();

  const [theoryFamily] = await db
    .insert(schema.qualificationFamilies)
    .values({ code: "theory", name: "Theory of Music", verification: "verified" })
    .returning();
  const [theoryLevel] = await db
    .insert(schema.levels)
    .values({ familyId: theoryFamily!.id, code: "grade_1", name: "Grade 1", kind: "grade", ordinal: 1 })
    .returning();

  // The case under test: a subject qualification with no instrument at all.
  const [theoryCourse] = await db
    .insert(schema.courses)
    .values({
      familyId: theoryFamily!.id,
      instrumentId: null,
      levelId: theoryLevel!.id,
      title: "Music Theory - Grade 1",
      slug: THEORY_SLUG,
      status: "published",
      syllabusComplete: true,
      publishedAt: new Date(),
    })
    .returning();
  const [theoryModule] = await db
    .insert(schema.modules)
    .values({ courseId: theoryCourse!.id, title: "Foundations", ordinal: 1 })
    .returning();
  const [theoryLesson] = await db
    .insert(schema.lessons)
    .values({
      moduleId: theoryModule!.id,
      title: "Note values and time signatures",
      slug: "note-values",
      kind: "theory",
      ordinal: 1,
      status: "published",
      notesMarkdown: "A semibreve lasts four crotchets in 4/4.",
      tutorBrief: "Explain note values using the given material only.",
    })
    .returning();
  theoryLessonId = theoryLesson!.id;

  // Contrast case: an instrument course must keep resolving after the join change.
  const [instrumentFamily] = await db
    .insert(schema.qualificationFamilies)
    .values({ code: "classical_jazz", name: "Classical & Jazz", verification: "verified" })
    .returning();
  const [piano] = await db
    .insert(schema.instruments)
    .values({ familyId: instrumentFamily!.id, code: "piano", name: "Piano", category: "keyboard" })
    .returning();
  const [pianoLevel] = await db
    .insert(schema.levels)
    .values({ familyId: instrumentFamily!.id, code: "grade_1", name: "Grade 1", kind: "grade", ordinal: 1 })
    .returning();
  const [pianoCourse] = await db
    .insert(schema.courses)
    .values({
      familyId: instrumentFamily!.id,
      instrumentId: piano!.id,
      levelId: pianoLevel!.id,
      title: "Classical & Jazz Piano - Grade 1",
      slug: PIANO_SLUG,
      status: "published",
      syllabusComplete: true,
      publishedAt: new Date(),
    })
    .returning();
  const [pianoModule] = await db
    .insert(schema.modules)
    .values({ courseId: pianoCourse!.id, title: "Repertoire", ordinal: 1 })
    .returning();
  await db.insert(schema.lessons).values({
    moduleId: pianoModule!.id,
    title: "Scales",
    slug: "scales",
    kind: "practice",
    ordinal: 1,
    status: "published",
  });
});

afterAll(async () => {
  await closeDb();
});

describe("subject courses without an instrument", () => {
  it("is returned by slug with a null instrument", async () => {
    const data = await catalogue.getCourseBySlug(THEORY_SLUG);
    expect(data).not.toBeNull();
    expect(data?.course.slug).toBe(THEORY_SLUG);
    expect(data?.course.instrumentName).toBeNull();
    expect(data?.course.familyName).toBe("Theory of Music");
    expect(data?.modules).toHaveLength(1);
    expect(data?.lessons).toHaveLength(1);
  });

  it("appears in the published course list", async () => {
    const courses = await catalogue.listPublishedCourses();
    const slugs = courses.map((course) => course.slug);
    expect(slugs).toContain(THEORY_SLUG);
    expect(slugs).toContain(PIANO_SLUG);
    const theory = courses.find((course) => course.slug === THEORY_SLUG);
    expect(theory?.instrumentName).toBeNull();
    const piano = courses.find((course) => course.slug === PIANO_SLUG);
    expect(piano?.instrumentName).toBe("Piano");
  });

  it("resolves a lesson context and tutor grounding", async () => {
    const context = await catalogue.getLessonContext(theoryLessonId);
    expect(context).not.toBeNull();
    expect(context?.instrumentName).toBeNull();
    expect(context?.familyName).toBe("Theory of Music");

    const tutor = await tutorContext.getLessonForTutor(theoryLessonId);
    expect(tutor).not.toBeNull();
    expect(tutor?.grounding.course.instrumentName).toBeNull();
    expect(tutor?.grounding.course.levelName).toBe("Grade 1");
  });

  it("builds a tutor prompt without a literal null or an empty segment", () => {
    const prompt = buildSystemPrompt({
      lesson: {
        id: theoryLessonId,
        title: "Note values and time signatures",
        objectives: ["Read semibreves and crotchets."],
        notesMarkdown: "A semibreve lasts four crotchets in 4/4.",
        transcript: null,
        tutorBrief: null,
        status: "published",
      },
      course: {
        title: "Music Theory - Grade 1",
        familyName: "Theory of Music",
        instrumentName: null,
        levelName: "Grade 1",
        pathwayName: null,
      },
      requirements: [],
      persona: null,
    });

    expect(prompt).toContain("Course: Theory of Music - Grade 1.");
    expect(prompt).not.toContain("null");
    expect(prompt).not.toContain("  -  ");
  });
});

describe("instrument courses still resolve", () => {
  it("keeps the instrument name for an instrument course", async () => {
    const data = await catalogue.getCourseBySlug(PIANO_SLUG);
    expect(data?.course.instrumentName).toBe("Piano");
    expect(data?.modules).toHaveLength(1);
  });
});
