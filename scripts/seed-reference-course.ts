/**
 * Seeds the reference course: Trinity Classical & Jazz Piano, Grade 1.
 *
 * Run after `npm run db:seed` (which creates the catalogue) and after
 * `npm run db:migrate`. Re-running is safe: documents, requirements, repertoire,
 * modules, lessons, the mock blueprint and the sample resource are all upserted.
 *
 * What this script does NOT do: it does not publish anything, does not write
 * official prose as if it were ours, and does not store any score, recording or
 * book. Every requirement is a transcription with a page reference; teaching
 * notes are platform-authored and flagged as such.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { getDb, closeDb } from "../src/db/client";
import {
  contentLicenses,
  courses,
  examPathways,
  instruments,
  lessonRequirementCoverage,
  lessons,
  levels,
  mockExams,
  mockItems,
  modules,
  qualificationFamilies,
  repertoireEntries,
  resources,
  resourceLinks,
  syllabusDocuments,
  syllabusRequirements,
} from "../src/db/schema";
import {
  PIANO_GRADE_1_REPERTOIRE,
  PIANO_GRADE_1_REQUIREMENTS,
  PIANO_GRADE_1_SOURCES,
} from "../src/lib/catalogue/piano-grade-1";
import { buildCourseOutline } from "../src/lib/syllabus/generator";

function checksum(fileName: string): string | null {
  try {
    const buffer = readFileSync(path.join(process.cwd(), ".data", "sources", fileName));
    return createHash("sha256").update(buffer).digest("hex");
  } catch {
    return null;
  }
}

async function main() {
  const db = await getDb();

  const [family] = await db
    .select()
    .from(qualificationFamilies)
    .where(eq(qualificationFamilies.code, "classical_jazz"))
    .limit(1);
  if (!family) throw new Error("Run npm run db:seed first: classical_jazz family is missing.");

  const [instrument] = await db
    .select()
    .from(instruments)
    .where(and(eq(instruments.familyId, family.id), eq(instruments.code, "piano")))
    .limit(1);
  if (!instrument) throw new Error("Piano instrument is missing. Run npm run db:seed.");

  const [gradeOne] = await db
    .select()
    .from(levels)
    .where(and(eq(levels.familyId, family.id), eq(levels.code, "grade_1")))
    .limit(1);
  if (!gradeOne) throw new Error("Grade 1 level is missing. Run npm run db:seed.");

  const pathwayRows = await db
    .select()
    .from(examPathways)
    .where(eq(examPathways.familyId, family.id));
  const pathwayByCode = new Map(pathwayRows.map((row) => [row.code, row]));
  const faceToFace = pathwayByCode.get("face_to_face");
  const digitalTechnical = pathwayByCode.get("digital_technical_work");
  const digitalRepertoire = pathwayByCode.get("digital_repertoire_only");
  if (!faceToFace || !digitalTechnical || !digitalRepertoire) {
    throw new Error("Classical & Jazz pathways are missing. Run npm run db:seed.");
  }

  const checksumByKey: Record<string, string | null> = {
    piano_syllabus: checksum("piano-9079.pdf"),
    piano_repertoire: checksum("piano-repertoire-10125.pdf"),
  };

  const now = new Date();
  const documentIds = new Map<string, string>();

  for (const source of PIANO_GRADE_1_SOURCES) {
    const [existing] = await db
      .select({ id: syllabusDocuments.id })
      .from(syllabusDocuments)
      .where(
        and(
          eq(syllabusDocuments.familyId, family.id),
          eq(syllabusDocuments.instrumentId, instrument.id),
          eq(syllabusDocuments.versionLabel, source.versionLabel),
          eq(syllabusDocuments.title, source.title),
        ),
      )
      .limit(1);

    const values = {
      familyId: family.id,
      instrumentId: instrument.id,
      title: source.title,
      sourceUrl: source.sourceUrl,
      documentType: source.documentType,
      edition: source.edition,
      versionLabel: source.versionLabel,
      effectiveFrom: source.effectiveFrom,
      effectiveUntil: source.effectiveUntil,
      pageCount: source.pageCount,
      retrievedAt: now,
      lastCheckedAt: now,
      checksum: checksumByKey[source.key],
      storagePath: null,
      // Source identity was checked against the live Trinity site; educational
      // sign-off is tracked per requirement and stays "unreviewed" until a
      // music educator approves it.
      status: "approved" as const,
      verification: "verified" as const,
      verifiedAt: now,
      notes: source.notes,
    };

    if (existing) {
      await db.update(syllabusDocuments).set(values).where(eq(syllabusDocuments.id, existing.id));
      documentIds.set(source.key, existing.id);
    } else {
      const [row] = await db.insert(syllabusDocuments).values(values).returning({ id: syllabusDocuments.id });
      documentIds.set(source.key, row.id);
    }
  }

  const syllabusId = documentIds.get("piano_syllabus")!;
  const repertoireDocId = documentIds.get("piano_repertoire")!;

  const requirementIdByCode = new Map<string, string>();
  for (const seed of PIANO_GRADE_1_REQUIREMENTS) {
    const pathwayId =
      seed.pathway === "face_to_face"
        ? faceToFace.id
        : seed.pathway === "digital_technical_work"
          ? digitalTechnical.id
          : seed.pathway === "digital_repertoire_only"
            ? digitalRepertoire.id
            : null;

    const [row] = await db
      .insert(syllabusRequirements)
      .values({
        documentId: syllabusId,
        levelId: gradeOne.id,
        pathwayId,
        section: seed.section,
        category: seed.category,
        code: seed.code,
        statement: seed.statement,
        pageRef: seed.pageRef,
        isMandatory: seed.isMandatory,
        isOfficial: true,
        learningObjectives: seed.learningObjectives,
        teachingPrerequisites: null,
        teachingNotes: seed.teachingNotes,
        demoRequirements: seed.demoRequirements,
        practiceGuidance: seed.practiceGuidance,
        mockActivity: seed.mockActivity,
        reviewStatus: "unreviewed",
      })
      .onConflictDoUpdate({
        target: [syllabusRequirements.documentId, syllabusRequirements.levelId, syllabusRequirements.code],
        set: {
          pathwayId,
          section: seed.section,
          category: seed.category,
          statement: seed.statement,
          pageRef: seed.pageRef,
          isMandatory: seed.isMandatory,
          learningObjectives: seed.learningObjectives,
          teachingNotes: seed.teachingNotes,
          demoRequirements: seed.demoRequirements,
          practiceGuidance: seed.practiceGuidance,
          mockActivity: seed.mockActivity,
        },
      })
      .returning({ id: syllabusRequirements.id });

    requirementIdByCode.set(seed.code, row.id);
  }

  for (const entry of PIANO_GRADE_1_REPERTOIRE) {
    await db
      .insert(repertoireEntries)
      .values({
        documentId: repertoireDocId,
        familyId: family.id,
        instrumentId: instrument.id,
        levelId: gradeOne.id,
        requirementId: null,
        entryNumber: entry.entryNumber,
        title: entry.title,
        composer: entry.composer,
        arranger: entry.arranger ?? null,
        sourceBook: entry.sourceBook,
        publisherCode: entry.publisherCode,
        listLabel: "single",
        isDuet: entry.isDuet ?? false,
        restrictions: null,
        teachingTopics: null,
        techniques: null,
        interpretationNotes: null,
        rightsStatus: "external_purchase",
        externalUrl: null,
        pageRef: entry.pageRef,
      })
      .onConflictDoUpdate({
        target: [repertoireEntries.documentId, repertoireEntries.levelId, repertoireEntries.entryNumber],
        set: {
          title: entry.title,
          composer: entry.composer,
          arranger: entry.arranger ?? null,
          sourceBook: entry.sourceBook,
          publisherCode: entry.publisherCode,
          isDuet: entry.isDuet ?? false,
          pageRef: entry.pageRef,
        },
      });
  }

  const courseSpecs = [
    {
      pathwayId: faceToFace.id,
      slug: "classical-jazz-piano-grade-1-face-to-face",
      title: "Classical & Jazz Piano - Grade 1 (Face-to-face)",
      summary:
        "Grade 1 piano course architecture built from the verified Trinity Piano syllabus (2023, online edition February 2026). Three pieces, technical work and two supporting tests. Teaching content is still in production.",
      buildOutline: true,
    },
    {
      pathwayId: digitalTechnical.id,
      slug: "classical-jazz-piano-grade-1-digital-technical-work",
      title: "Classical & Jazz Piano - Grade 1 (Digital - Technical Work)",
      summary:
        "Digital technical work pathway for Grade 1: three pieces, one scales and broken chords set, and two exercises. Curriculum structure is designed; lesson production has not started.",
      buildOutline: false,
    },
    {
      pathwayId: digitalRepertoire.id,
      slug: "classical-jazz-piano-grade-1-digital-repertoire-only",
      title: "Classical & Jazz Piano - Grade 1 (Digital - Repertoire-only)",
      summary:
        "Digital repertoire-only pathway for Grade 1: four pieces from a single list. Curriculum structure is designed; lesson production has not started.",
      buildOutline: false,
    },
  ];

  let lessonTotal = 0;

  for (const spec of courseSpecs) {
    const [existing] = await db
      .select({ id: courses.id })
      .from(courses)
      .where(eq(courses.slug, spec.slug))
      .limit(1);

    let courseId = existing?.id;
    if (!courseId) {
      const [row] = await db
        .insert(courses)
        .values({
          familyId: family.id,
          instrumentId: instrument.id,
          levelId: gradeOne.id,
          pathwayId: spec.pathwayId,
          syllabusDocumentId: syllabusId,
          title: spec.title,
          slug: spec.slug,
          summary: spec.summary,
          status: "draft",
          syllabusComplete: false,
        })
        .returning({ id: courses.id });
      courseId = row.id;
    } else {
      await db
        .update(courses)
        .set({ syllabusDocumentId: syllabusId, summary: spec.summary })
        .where(eq(courses.id, courseId));
    }

    if (!spec.buildOutline) continue;

    const existingModules = await db
      .select({ id: modules.id })
      .from(modules)
      .where(eq(modules.courseId, courseId));
    if (existingModules.length > 0) {
      lessonTotal += (
        await db.select({ id: lessons.id }).from(lessons).innerJoin(modules, eq(modules.id, lessons.moduleId)).where(eq(modules.courseId, courseId))
      ).length;
      continue;
    }

    const rows = await db
      .select()
      .from(syllabusRequirements)
      .where(
        and(
          eq(syllabusRequirements.documentId, syllabusId),
          eq(syllabusRequirements.levelId, gradeOne.id),
        ),
      );

    const plan = buildCourseOutline({
      documentVerification: "verified",
      pathwayId: spec.pathwayId,
      requirements: rows.map((row) => ({
        id: row.id,
        code: row.code,
        section: row.section,
        category: row.category,
        statement: row.statement,
        isOfficial: row.isOfficial,
        isMandatory: row.isMandatory,
        pathwayId: row.pathwayId,
        reviewStatus: row.reviewStatus,
      })),
    });

    if (!plan.ok) {
      throw new Error(`Outline generation failed for ${spec.slug}: ${plan.blockers.join(" ")}`);
    }

    for (const module of plan.modules) {
      const [moduleRow] = await db
        .insert(modules)
        .values({ courseId, title: module.title, ordinal: module.ordinal, summary: null })
        .returning({ id: modules.id });

      let ordinal = 1;
      for (const lesson of module.lessons) {
        const [lessonRow] = await db
          .insert(lessons)
          .values({
            moduleId: moduleRow.id,
            title: lesson.title,
            slug: `${spec.slug}-${lesson.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${ordinal}`,
            kind: lesson.kind,
            ordinal,
            objectives: lesson.objectives,
            tutorBrief: `Ground every answer in syllabus requirement ${lesson.requirementId}. Do not add repertoire or assessment claims that are not in the linked requirement.`,
            status: "draft",
          })
          .returning({ id: lessons.id });

        await db.insert(lessonRequirementCoverage).values({
          lessonId: lessonRow.id,
          requirementId: lesson.requirementId,
          coverage: "full",
          note: "Structure only: lesson content not produced yet.",
        });

        ordinal += 1;
        lessonTotal += 1;
      }
    }
  }

  const [primaryCourse] = await db
    .select({ id: courses.id })
    .from(courses)
    .where(eq(courses.slug, "classical-jazz-piano-grade-1-face-to-face"))
    .limit(1);

  let mockCreated = false;
  if (primaryCourse) {
    const [existingMock] = await db
      .select({ id: mockExams.id })
      .from(mockExams)
      .where(eq(mockExams.courseId, primaryCourse.id))
      .limit(1);

    if (!existingMock) {
      const [mock] = await db
        .insert(mockExams)
        .values({
          courseId: primaryCourse.id,
          isSample: false,
          kind: "performance",
          title: "Unofficial mock - Piano Grade 1 (face-to-face format)",
          instructions:
            "Practice mock only. It follows the published structure of the Trinity Grade 1 face-to-face exam (three pieces, technical work, two supporting tests) but it is not a Trinity examination, is not marked by Trinity, and produces no Trinity result. Pieces 66 marks, technical work 14 marks, supporting tests 20 marks.",
          durationMinutes: null,
          totalMarks: 100,
          status: "draft",
        })
        .returning({ id: mockExams.id });

      const items = [
        { ordinal: 1, type: "performance" as const, prompt: "Perform three prepared pieces in programme order.", marks: 66, code: "G1-F2F-P1" },
        { ordinal: 2, type: "performance" as const, prompt: "Perform the examiner-selected scales, broken chords and two prepared exercises.", marks: 14, code: "G1-F2F-T1" },
        { ordinal: 3, type: "rubric" as const, prompt: "Perform the two chosen supporting tests (sight reading, aural, improvisation, musical knowledge).", marks: 20, code: "G1-F2F-S1" },
      ];

      for (const item of items) {
        await db.insert(mockItems).values({
          mockExamId: mock.id,
          ordinal: item.ordinal,
          type: item.type,
          prompt: item.prompt,
          marks: item.marks,
          requirementId: requirementIdByCode.get(item.code) ?? null,
        });
      }
      mockCreated = true;
    }
  }

  let resourceCreated = false;
  if (primaryCourse) {
    const [existingLicence] = await db
      .select({ id: contentLicenses.id })
      .from(contentLicenses)
      .where(eq(contentLicenses.rightsHolder, "Cadence Academy"))
      .limit(1);
    const licenceId =
      existingLicence?.id ??
      (
        await db
          .insert(contentLicenses)
          .values({
            rightsHolder: "Cadence Academy",
            licenceType: "original",
            terms: "Original teaching material created for this platform. No third-party score, recording or book is included.",
            territory: "worldwide",
            downloadAllowed: true,
          })
          .returning({ id: contentLicenses.id })
      )[0].id;

    const [existingResource] = await db
      .select({ id: resources.id })
      .from(resources)
      .where(eq(resources.title, "Grade 1 practice plan - original platform notes"))
      .limit(1);

    if (!existingResource) {
      const [resource] = await db
        .insert(resources)
        .values({
          title: "Grade 1 practice plan - original platform notes",
          kind: "markdown",
          licenseId: licenceId,
          status: "in_review",
          summary:
            "Original practice plan for Piano Grade 1: weekly structure across pieces, technical work and supporting tests. Contains no Trinity text and no copyrighted music.",
          pageCount: null,
        })
        .returning({ id: resources.id });

      await db.insert(resourceLinks).values({
        resourceId: resource.id,
        targetType: "course",
        targetId: primaryCourse.id,
      });
      resourceCreated = true;
    }
  }

  const requirementCount = (
    await db.select({ id: syllabusRequirements.id }).from(syllabusRequirements).where(eq(syllabusRequirements.documentId, syllabusId))
  ).length;
  const repertoireCount = (
    await db
      .select({ id: repertoireEntries.id })
      .from(repertoireEntries)
      .where(eq(repertoireEntries.documentId, repertoireDocId))
  ).length;

  console.log(
    [
      `Documents: 2 (syllabus ${checksumByKey.piano_syllabus ? "checksummed" : "no local copy"}, repertoire list)`,
      `Requirements: ${requirementCount} rows for Grade 1 across 3 pathways`,
      `Repertoire: ${repertoireCount} entries`,
      `Curriculum: ${lessonTotal} draft lessons in the face-to-face course`,
      `Mock blueprint: ${mockCreated ? "created" : "already present"}`,
      `Sample resource: ${resourceCreated ? "created (in_review)" : "already present"}`,
      "Nothing was published. Requirements are unreviewed until an educator approves them.",
    ].join("\n"),
  );

  await closeDb();
}

// This legacy importer overwrites curriculum and self-verifies sources. Keep
// its implementation for a future rewrite, but never call it as it stands.
void main;
console.error("The legacy reference-course importer is disabled pending a non-destructive, reviewer-controlled rewrite. Use db:seed-piano-draft for the original draft lesson.");
process.exitCode = 1;
