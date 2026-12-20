/** Create a single review-only lesson package. Never publishes or upgrades existing records. */
import { createHash } from "node:crypto";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { getDb, closeDb } from "../src/db/client";
import { contentLicenses, courses, examPathways, instruments, lessonRequirementCoverage, lessons, levels, mockExams, mockItems, modules, practiceExercises, qualificationFamilies, resourceLinks, resources, syllabusDocuments, syllabusRequirements } from "../src/db/schema";
import { loadEnv } from "./_env";

loadEnv();
const sourceTitle = "Piano syllabus - face-to-face and digital exams";
const version = "2023 (online edition February 2026)";
const courseSlug = "classical-jazz-piano-grade-1-face-to-face";
const lessonSlug = "draft-f-major-one-octave";
const exerciseTitle = "Draft original: F major right-hand ascent";
const resourceTitle = "Draft original: F major practice worksheet";
const quizTitle = "Draft original: F major knowledge check";

async function worksheet(): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const lines = [
    "F MAJOR — PRACTICE WORKSHEET (DRAFT)",
    "Original Cadence Academy supplement. Not an official examination question.",
    "",
    "1. Write the notes from F up to the next F. Mark the flattened note.",
    "   ______________________________________________________________",
    "",
    "2. Complete the major-scale pattern: tone, tone, ________, tone,",
    "   tone, tone, ________.",
    "",
    "3. Right hand: write the suggested fingers for F G A Bb | C D E F.",
    "   ______  ______  ______  ______ | ______  ______  ______  ______",
    "",
    "4. Play slowly. Which transition needs extra attention?",
    "   ______________________________________________________________",
    "",
    "5. What did the note feedback report? Did you confirm it by listening?",
    "   ______________________________________________________________",
    "   ______________________________________________________________",
    "",
    "Self-check: B-flat; semitone and semitone; 1 2 3 4 | 1 2 3 4.",
    "A practice score is not an examination mark or proof of mastery.",
    "Stop if playing hurts; adjust the exercise to your comfort.",
    "",
    "This material is a draft awaiting educational and rights review.",
  ];
  lines.forEach((line, index) => page.drawText(line.replaceAll("—", "-"), { x: 48, y: 788 - index * 25, size: index === 0 ? 15 : 10, font: index === 0 ? bold : font }));
  return pdf.save();
}

async function main() {
  if (process.env.DATABASE_URL) throw new Error("This draft seed is restricted to a local PGlite database.");
  const db = await getDb();
  const [family] = await db.select().from(qualificationFamilies).where(eq(qualificationFamilies.code, "classical_jazz")).limit(1);
  if (!family) throw new Error("Run the base catalogue seed first.");
  const [instrument] = await db.select().from(instruments).where(and(eq(instruments.familyId, family.id), eq(instruments.code, "piano"))).limit(1);
  const [level] = await db.select().from(levels).where(and(eq(levels.familyId, family.id), eq(levels.code, "grade_1"))).limit(1);
  const [pathway] = await db.select().from(examPathways).where(and(eq(examPathways.familyId, family.id), eq(examPathways.code, "face_to_face"))).limit(1);
  if (!instrument || !level || !pathway) throw new Error("Piano, Grade 1 or the face-to-face pathway is missing.");
  const [existingCourse] = await db.select().from(courses).where(and(eq(courses.instrumentId, instrument.id), eq(courses.levelId, level.id), eq(courses.pathwayId, pathway.id))).limit(1);
  if (existingCourse && (existingCourse.slug !== courseSlug || existingCourse.status !== "draft")) throw new Error("An existing course is not the expected draft; no changes were made.");

  let [document] = await db.select().from(syllabusDocuments).where(and(eq(syllabusDocuments.familyId, family.id), eq(syllabusDocuments.instrumentId, instrument.id), eq(syllabusDocuments.title, sourceTitle), eq(syllabusDocuments.versionLabel, version))).limit(1);
  if (!document && existingCourse) throw new Error("The existing draft course uses a different syllabus source; no curriculum content was modified.");
  if (!document) [document] = await db.insert(syllabusDocuments).values({ familyId: family.id, instrumentId: instrument.id, title: sourceTitle, sourceUrl: "https://www.trinitycollege.com/resource?id=9079", edition: "2023", versionLabel: version, pageCount: 131, status: "draft", verification: "unverified", lastCheckedAt: new Date("2026-12-19T00:00:00Z"), notes: "Official PDF title and selected Grade 1 pages checked on 2026-12-19. Human source verification and full transcription review are pending." }).returning();
  if (existingCourse && existingCourse.syllabusDocumentId !== document.id) throw new Error("The existing draft course uses a different syllabus source; no curriculum content was modified.");

  let [requirement] = await db.select().from(syllabusRequirements).where(and(eq(syllabusRequirements.documentId, document.id), eq(syllabusRequirements.levelId, level.id), eq(syllabusRequirements.code, "G1-F2F-T1"))).limit(1);
  if (!requirement) [requirement] = await db.insert(syllabusRequirements).values({ documentId: document.id, levelId: level.id, pathwayId: pathway.id, section: "technical_work", category: "scales", code: "G1-F2F-T1", statement: "Piano Grade 1 face-to-face technical work includes specified scales selected by the examiner; consult the cited source for the full set and conditions.", pageRef: "p.100", isMandatory: true, isOfficial: true, reviewStatus: "unreviewed", learningObjectives: ["Locate F major notes", "Practise an original right-hand scale pattern", "Recognise the limits of automated practice feedback"] }).returning();
  const course = existingCourse ?? (await db.insert(courses).values({ familyId: family.id, instrumentId: instrument.id, levelId: level.id, pathwayId: pathway.id, syllabusDocumentId: document.id, title: "Classical & Jazz Piano - Grade 1 (Face-to-face)", slug: courseSlug, summary: "Draft course; syllabus, learning materials and rights await review.", status: "draft", syllabusComplete: false }).returning())[0];
  let [module] = await db.select().from(modules).where(and(eq(modules.courseId, course.id), eq(modules.title, "Technical foundations — draft"))).limit(1);
  if (!module) {
    const existingModules = await db.select().from(modules).where(eq(modules.courseId, course.id));
    [module] = await db.insert(modules).values({ courseId: course.id, title: "Technical foundations — draft", ordinal: Math.max(0, ...existingModules.map((row) => row.ordinal)) + 1 }).returning();
  }
  let [lesson] = await db.select().from(lessons).where(and(eq(lessons.moduleId, module.id), eq(lessons.slug, lessonSlug))).limit(1);
  if (!lesson) {
    const notesMarkdown = await readFile(path.join(process.cwd(), "content/lessons/piano-grade-1-f-major-draft.md"), "utf8");
    const existingLessons = await db.select().from(lessons).where(eq(lessons.moduleId, module.id));
    [lesson] = await db.insert(lessons).values({ moduleId: module.id, title: "F major: finding the pattern and moving comfortably", slug: lessonSlug, kind: "practice", ordinal: Math.max(0, ...existingLessons.map((row) => row.ordinal)) + 1, objectives: ["Identify the notes of F major", "Practise a slow right-hand ascent", "Interpret practice feedback cautiously"], notesMarkdown, status: "draft" }).returning();
    await db.insert(lessonRequirementCoverage).values({ lessonId: lesson.id, requirementId: requirement.id, coverage: "partial", note: "Draft supplementary lesson covers only one small part of this requirement." }).onConflictDoNothing();
  }
  let [exercise] = await db.select().from(practiceExercises).where(and(eq(practiceExercises.courseId, course.id), eq(practiceExercises.title, exerciseTitle))).limit(1);
  if (!exercise) [exercise] = await db.insert(practiceExercises).values({ title: exerciseTitle, instrumentId: instrument.id, levelId: level.id, courseId: course.id, requirementId: requirement.id, analysisProfile: "piano_midi", status: "draft", reference: { tempoBpm: 60, timeSignature: [4, 4], notes: [65, 67, 69, 70, 72, 74, 76, 77].map((pitch, i) => ({ pitch, startMs: i * 1000, durationMs: 900 })) } }).returning();

  let [quiz] = await db.select().from(mockExams).where(and(eq(mockExams.courseId, course.id), eq(mockExams.title, quizTitle))).limit(1);
  if (!quiz) {
    [quiz] = await db.insert(mockExams).values({ courseId: course.id, title: quizTitle, kind: "theory", isSample: false, status: "draft", totalMarks: 4, instructions: "Original supplementary questions for review. Unofficial practice only; not a Trinity assessment or proof of mastery." }).returning();
    const questions = [
      { prompt: "Which note is flattened in F major?", options: ["B", "E", "A", "D"], correctIndex: 0, explanation: "F major contains B-flat; its major-scale interval pattern requires that note." },
      { prompt: "How many semitones make one whole tone?", options: ["One", "Two", "Three", "Four"], correctIndex: 1, explanation: "Two adjacent semitone steps make a whole tone." },
      { prompt: "In the suggested ascending right-hand fingering, which note follows B-flat?", options: ["B natural", "D", "C", "F"], correctIndex: 2, explanation: "The suggested route moves from B-flat with finger 4 to C with the thumb." },
      { prompt: "Which feature can MIDI note data directly report?", options: ["Finger used", "Posture", "Note number and timing", "Musical intention"], correctIndex: 2, explanation: "MIDI can report note messages and timing, but cannot establish fingering, posture or artistic intention." },
    ];
    await db.insert(mockItems).values(questions.map((question, index) => ({ mockExamId: quiz.id, ordinal: index + 1, type: "multiple_choice" as const, prompt: question.prompt, options: question.options, marks: 1, requirementId: requirement.id, answerKey: { correctIndex: question.correctIndex, explanation: question.explanation } })));
  }

  let [resource] = await db.select().from(resources).where(eq(resources.title, resourceTitle)).limit(1);
  if (!resource) {
    const [licence] = await db.insert(contentLicenses).values({ rightsHolder: "Cadence Academy", licenceType: "original", territory: "worldwide", terms: "Original draft worksheet authored for Cadence Academy; no Trinity score or recording is included.", downloadAllowed: true }).returning();
    const root = path.resolve(process.cwd(), process.env.UPLOAD_DIR ?? ".data/uploads");
    const relative = "resources/piano-f-major-worksheet-draft.pdf", target = path.join(root, relative);
    await mkdir(path.dirname(target), { recursive: true });
    let bytes: Uint8Array;
    try { bytes = await readFile(target); } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      bytes = await worksheet(); await writeFile(target, bytes, { flag: "wx", mode: 0o600 });
    }
    [resource] = await db.insert(resources).values({ title: resourceTitle, kind: "pdf", storagePath: relative, mimeType: "application/pdf", sizeBytes: bytes.length, checksum: createHash("sha256").update(bytes).digest("hex"), licenseId: licence.id, status: "draft", pageCount: 1, summary: "Original supplementary F-major worksheet; pending educational and rights review." }).returning();
    await db.insert(resourceLinks).values({ resourceId: resource.id, targetType: "requirement", targetId: requirement.id }).onConflictDoNothing();
  }
  console.log(`Draft package ready: source ${document.id}, requirement ${requirement.id}, course ${course.id}, lesson ${lesson.id}, exercise ${exercise.id}, quiz ${quiz.id}, worksheet ${resource.id}. Nothing was verified, approved, or published by this script.`);
}
main().then(() => closeDb()).catch(async (error) => { console.error(error); await closeDb().catch(() => undefined); process.exitCode = 1; });
