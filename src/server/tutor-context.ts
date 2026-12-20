import "server-only";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  courses,
  examPathways,
  instruments,
  lessonRequirementCoverage,
  lessons,
  levels,
  modules,
  qualificationFamilies,
  syllabusRequirements,
  syllabusDocuments,
  tutorPersonas,
} from "@/db/schema";
import type { TutorGrounding } from "@/lib/ai/tutor";

export async function getLessonForTutor(lessonId: string) {
  const db = await getDb();
  const [row] = await db
    .select({
      lesson: lessons,
      course: courses,
      familyName: qualificationFamilies.name,
      instrumentName: instruments.name,
      levelName: levels.name,
      pathwayName: examPathways.name,
      moduleTitle: modules.title,
    })
    .from(lessons)
    .innerJoin(modules, eq(modules.id, lessons.moduleId))
    .innerJoin(courses, eq(courses.id, modules.courseId))
    .innerJoin(qualificationFamilies, eq(qualificationFamilies.id, courses.familyId))
    .leftJoin(instruments, eq(instruments.id, courses.instrumentId))
    .innerJoin(levels, eq(levels.id, courses.levelId))
    .leftJoin(examPathways, eq(examPathways.id, courses.pathwayId))
    .where(eq(lessons.id, lessonId))
    .limit(1);

  if (!row) return null;

  const requirements = await db
    .select({
      id: syllabusRequirements.id,
      code: syllabusRequirements.code,
      section: syllabusRequirements.section,
      statement: syllabusRequirements.statement,
      pageRef: syllabusRequirements.pageRef,
      reviewStatus: syllabusRequirements.reviewStatus,
      isOfficial: syllabusRequirements.isOfficial,
      documentVerification: syllabusDocuments.verification,
    })
    .from(lessonRequirementCoverage)
    .innerJoin(syllabusRequirements, eq(syllabusRequirements.id, lessonRequirementCoverage.requirementId))
    .innerJoin(syllabusDocuments, eq(syllabusDocuments.id, syllabusRequirements.documentId))
    .where(eq(lessonRequirementCoverage.lessonId, lessonId));

  const [persona] = await db
    .select()
    .from(tutorPersonas)
    .where(eq(tutorPersonas.status, "published"))
    .orderBy(asc(tutorPersonas.name))
    .limit(1);

  const grounding: TutorGrounding = {
    lesson: {
      id: row.lesson.id,
      title: row.lesson.title,
      objectives: row.lesson.objectives,
      notesMarkdown: row.lesson.notesMarkdown,
      transcript: row.lesson.transcript,
      tutorBrief: row.lesson.tutorBrief,
      status: row.lesson.status,
    },
    course: {
      title: row.course.title,
      familyName: row.familyName,
      instrumentName: row.instrumentName,
      levelName: row.levelName,
      pathwayName: row.pathwayName ?? null,
    },
    requirements,
    persona: persona ? { name: persona.name, styleNotes: persona.styleNotes } : null,
  };

  return { row, grounding, requirements };
}
