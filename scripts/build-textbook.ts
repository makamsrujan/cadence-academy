/**
 * Builds the reference course study book and registers it as a resource.
 * Original prose authored for this platform; requirements transcribed with page refs.
 */
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, asc, eq } from "drizzle-orm";
import { getDb, closeDb } from "../src/db/client";
import {
  contentLicenses,
  courses,
  qualificationFamilies,
  instruments,
  levels,
  resources,
  resourceLinks,
  syllabusDocuments,
  syllabusRequirements,
} from "../src/db/schema";
import { buildTextbookPdf } from "../src/lib/docs/textbook";

async function main() {
  const db = await getDb();
  const [row] = await db
    .select({
      courseId: courses.id,
      title: courses.title,
      levelName: levels.name,
      instrumentName: instruments.name,
      familyName: qualificationFamilies.name,
      documentId: syllabusDocuments.id,
      documentTitle: syllabusDocuments.title,
      versionLabel: syllabusDocuments.versionLabel,
    })
    .from(courses)
    .innerJoin(levels, eq(levels.id, courses.levelId))
    .innerJoin(qualificationFamilies, eq(qualificationFamilies.id, courses.familyId))
    .leftJoin(instruments, eq(instruments.id, courses.instrumentId))
    .leftJoin(syllabusDocuments, eq(syllabusDocuments.id, courses.syllabusDocumentId))
    .where(eq(courses.slug, "classical-jazz-piano-grade-1-face-to-face"))
    .limit(1);
  if (!row) throw new Error("Reference course missing; run db:seed-reference first");
  if (!row.documentId) throw new Error("Reference course has no verified syllabus document");

  const requirements = await db
    .select({
      code: syllabusRequirements.code,
      section: syllabusRequirements.section,
      statement: syllabusRequirements.statement,
      pageRef: syllabusRequirements.pageRef,
    })
    .from(syllabusRequirements)
    .where(
      and(
        eq(syllabusRequirements.documentId, row.documentId as string),
        eq(syllabusRequirements.levelId, (await db.select({ id: courses.levelId }).from(courses).where(eq(courses.id, row.courseId)).limit(1))[0].id),
      ),
    )
    .orderBy(asc(syllabusRequirements.code));

  const faceToFace = requirements.filter((requirement) => !requirement.code.startsWith("G1-DTW") && !requirement.code.startsWith("G1-RO"));

  const pdf = await buildTextbookPdf({
    courseTitle: row.title,
    qualification: row.familyName,
    instrument: row.instrumentName ?? "Piano",
    level: row.levelName,
    pathway: "Face-to-face examination",
    edition: "0.1 (platform original, educational review pending)",
    sourceLabel: `Source: ${row.documentTitle} - ${row.versionLabel}. Requirements transcribed with page references.`,
    requirements: faceToFace,
    sections: [
      {
        heading: "How this course works",
        body: [
          "Each lesson in this course is built from one or more verified requirements of the syllabus named on the cover. Every requirement appears in the appendix with the page it came from, so you can always check the source.",
          "Lessons are self-paced. Watch the explanation, study the notes, then practise with the exercise attached to that requirement. Nothing in this book is an official Trinity exercise, and completing the course does not advance your Trinity grade.",
        ],
      },
      {
        heading: "Technical work: scales, broken chords and exercises",
        body: [
          "The face-to-face examination asks for scales and broken chords from memory, and three exercises chosen from three groups. The exact keys, ranges, tempi and markings are listed in the appendix; use those, not a remembered version from another grade.",
          "Practise slowly enough that every note is even, then raise the metronome only when two consecutive attempts are clean. When a passage fails, reduce the tempo by 20 bpm and repeat that passage alone rather than restarting the whole scale.",
        ],
      },
      {
        heading: "Pieces and your own composition",
        body: [
          "You perform three pieces at this grade, drawn from the current repertoire list for the qualification. One duet is permitted. A candidate may instead offer an own composition of comparable demand, lasting about a minute.",
          "The repertoire list itself is published separately by Trinity; this book does not reproduce it and does not choose pieces for you. Choose with your teacher, and check the current list before your examination.",
        ],
      },
      {
        heading: "Supporting tests",
        body: [
          "Two of the four supporting tests are chosen by the candidate. The syllabus states the parameters for each: sight reading preparation time, the shape of the aural example, the improvisation stimuli and the musical knowledge questions.",
          "The aural tasks are specific at this grade - a four-bar melody in a major key, in 2 or 3 time. Practise with short examples rather than long ones, and answer in the vocabulary the syllabus uses.",
        ],
      },
      {
        heading: "Preparing for the mock examination",
        body: [
          "The mock in this course follows the structure and mark weighting published for this examination: three pieces, technical work and supporting tests. It is an unofficial preparation tool. It is not set, marked or moderated by Trinity College London and produces no Trinity result.",
          "Treat the mock as a rehearsal of the order of events, not as a prediction of your grade. Use its feedback to choose what to practise next, then return to the lessons it points to.",
        ],
      },
    ],
  });

  const dir = path.resolve(process.cwd(), process.env.UPLOAD_DIR ?? ".data/uploads", "textbooks");
  await mkdir(dir, { recursive: true });
  const filename = `piano-grade-1-study-book-${new Date().toISOString().slice(0, 10)}.pdf`;
  const fullPath = path.join(dir, filename);
  await writeFile(fullPath, pdf);

  const checksum = createHash("sha256").update(pdf).digest("hex");
  const title = "Piano Grade 1 study book (original)";

  const [existing] = await db.select({ id: resources.id }).from(resources).where(eq(resources.title, title)).limit(1);
  let resourceId = existing?.id;

  if (!resourceId) {
    const [license] = await db
      .insert(contentLicenses)
      .values({
        rightsHolder: "Cadence Academy",
        licenceType: "original",
        terms: "Authored for this platform. Distribution inside the platform permitted; not an official Trinity publication.",
        downloadAllowed: true,
      })
      .returning({ id: contentLicenses.id });

    const [created] = await db
      .insert(resources)
      .values({
        title,
        kind: "pdf",
        storagePath: path.relative(path.resolve(process.cwd(), process.env.UPLOAD_DIR ?? ".data/uploads"), fullPath),
        mimeType: "application/pdf",
        sizeBytes: pdf.byteLength,
        checksum,
        licenseId: license.id,
        status: "published",
        summary:
          "Original study book generated from the verified Grade 1 requirements. Educational review pending; edition 0.1.",
        pageCount: undefined,
      })
      .returning({ id: resources.id });
    resourceId = created.id;
  }

  await db
    .insert(resourceLinks)
    .values({ resourceId, targetType: "course", targetId: row.courseId })
    .onConflictDoNothing();

  console.log(
    JSON.stringify({
      resourceId,
      file: fullPath,
      bytes: pdf.byteLength,
      pages: pdf.byteLength > 0 ? "generated" : 0,
      requirements: faceToFace.length,
      checksum: checksum.slice(0, 16),
    }),
  );
  await closeDb();
}

main();
