import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  courses,
  examPathways,
  instruments,
  levels,
  modules,
  lessons,
  plans,
  qualificationFamilies,
  syllabusDocuments,
} from "@/db/schema";

export type FamilySummary = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  sourceUrl: string | null;
  verification: string;
  instrumentCount: number;
  levelNames: string[];
  publishedCourses: number;
};

export async function listFamilies(): Promise<FamilySummary[]> {
  const db = await getDb();
  const [families, allInstruments, allLevels, publishedCourses] = await Promise.all([
    db.select().from(qualificationFamilies).orderBy(asc(qualificationFamilies.sortOrder)),
    db.select({ familyId: instruments.familyId }).from(instruments),
    db.select({ familyId: levels.familyId, name: levels.name, ordinal: levels.ordinal }).from(levels),
    db
      .select({ familyId: courses.familyId })
      .from(courses)
      .where(eq(courses.status, "published")),
  ]);

  return families.map((family) => ({
    id: family.id,
    code: family.code,
    name: family.name,
    description: family.description,
    sourceUrl: family.officialSourceUrl,
    verification: family.verification,
    instrumentCount: allInstruments.filter((row) => row.familyId === family.id).length,
    levelNames: allLevels
      .filter((row) => row.familyId === family.id)
      .sort((a, b) => a.ordinal - b.ordinal)
      .map((row) => row.name),
    publishedCourses: publishedCourses.filter((row) => row.familyId === family.id).length,
  }));
}

export async function getFamilyDetail(code: string) {
  const db = await getDb();
  const [family] = await db
    .select()
    .from(qualificationFamilies)
    .where(eq(qualificationFamilies.code, code as never))
    .limit(1);
  if (!family) return null;

  const [familyInstruments, familyLevels, pathways, docs, familyCourses] = await Promise.all([
    db
      .select()
      .from(instruments)
      .where(eq(instruments.familyId, family.id))
      .orderBy(asc(instruments.sortOrder)),
    db.select().from(levels).where(eq(levels.familyId, family.id)).orderBy(asc(levels.ordinal)),
    db.select().from(examPathways).where(eq(examPathways.familyId, family.id)),
    db
      .select()
      .from(syllabusDocuments)
      .where(eq(syllabusDocuments.familyId, family.id))
      .orderBy(asc(syllabusDocuments.title)),
    db.select().from(courses).where(eq(courses.familyId, family.id)),
  ]);

  return { family, instruments: familyInstruments, levels: familyLevels, pathways, documents: docs, courses: familyCourses };
}

export async function listPublishedPlans() {
  const db = await getDb();
  return db.select().from(plans).where(eq(plans.active, true)).orderBy(asc(plans.sortOrder));
}

export async function listPublishedCourses() {
  const db = await getDb();
  return db
    .select({
      id: courses.id,
      title: courses.title,
      slug: courses.slug,
      summary: courses.summary,
      status: courses.status,
      syllabusComplete: courses.syllabusComplete,
      familyName: qualificationFamilies.name,
      instrumentName: instruments.name,
      levelName: levels.name,
    })
      .from(courses)
      .innerJoin(qualificationFamilies, eq(qualificationFamilies.id, courses.familyId))
      .leftJoin(instruments, eq(instruments.id, courses.instrumentId))
      .innerJoin(levels, eq(levels.id, courses.levelId))
      .where(eq(courses.status, "published"))
      .orderBy(desc(courses.publishedAt))
      .limit(50);
  }

export async function getCourseBySlug(slug: string) {
  const db = await getDb();
  const [course] = await db
    .select({
      id: courses.id,
      title: courses.title,
      slug: courses.slug,
      summary: courses.summary,
      status: courses.status,
      syllabusComplete: courses.syllabusComplete,
      familyId: courses.familyId,
      instrumentId: courses.instrumentId,
      levelId: courses.levelId,
      pathwayId: courses.pathwayId,
      syllabusDocumentId: courses.syllabusDocumentId,
      familyName: qualificationFamilies.name,
      familyCode: qualificationFamilies.code,
      instrumentName: instruments.name,
      levelName: levels.name,
    })
    .from(courses)
    .innerJoin(qualificationFamilies, eq(qualificationFamilies.id, courses.familyId))
    .leftJoin(instruments, eq(instruments.id, courses.instrumentId))
    .innerJoin(levels, eq(levels.id, courses.levelId))
    .where(eq(courses.slug, slug))
    .limit(1);

  if (!course) return null;

  const courseModules = await db
    .select()
    .from(modules)
    .where(eq(modules.courseId, course.id))
    .orderBy(asc(modules.ordinal));

  const moduleIds = courseModules.map((module) => module.id);
  const courseLessons = moduleIds.length
    ? await db
        .select()
        .from(lessons)
        .where(inArray(lessons.moduleId, moduleIds))
        .orderBy(asc(lessons.ordinal))
    : [];

  return { course, modules: courseModules, lessons: courseLessons };
}

export async function getLessonContext(lessonId: string) {
  const db = await getDb();
  const [row] = await db
    .select({
      lesson: lessons,
      module: modules,
      course: courses,
      familyName: qualificationFamilies.name,
      instrumentName: instruments.name,
      levelName: levels.name,
    })
    .from(lessons)
    .innerJoin(modules, eq(modules.id, lessons.moduleId))
    .innerJoin(courses, eq(courses.id, modules.courseId))
    .innerJoin(qualificationFamilies, eq(qualificationFamilies.id, courses.familyId))
    .leftJoin(instruments, eq(instruments.id, courses.instrumentId))
    .innerJoin(levels, eq(levels.id, courses.levelId))
    .where(and(eq(lessons.id, lessonId)))
    .limit(1);
  return row ?? null;
}
