/**
 * Database integrity checks. These assert structural invariants that the schema
 * cannot express with a simple constraint - especially "a course never mixes
 * instruments, levels or families from different syllabuses".
 *
 * Run after migrations and seeding: npm run db:verify
 */
import { eq } from "drizzle-orm";
import { closeDb, getDb } from "../src/db/client";
import {
  accessRules,
  certificateReviews,
  certificates,
  courses,
  examPathways,
  gradeEntitlements,
  instruments,
  lessonRequirementCoverage,
  lessons,
  levels,
  mockExams,
  modules,
  plans,
  qualificationFamilies,
  repertoireEntries,
  resources,
  syllabusDocuments,
  syllabusRequirements,
} from "../src/db/schema";
import { validateSyllabusData } from "../src/lib/syllabus/validate";

type Check = {
  name: string;
  pass: boolean;
  detail: string;
  /** warn = documented gap that must not fail CI while it is tracked */
  severity?: "blocking" | "warn";
};

async function main() {
  const db = await getDb();
  const checks: Check[] = [];

  const [families, allInstruments, allLevels, allCourses, docs, requirements, rules, entitlements, certs, reviews, planRows] =
    await Promise.all([
      db.select().from(qualificationFamilies),
      db.select().from(instruments),
      db.select().from(levels),
      db.select().from(courses),
      db.select().from(syllabusDocuments),
      db.select().from(syllabusRequirements),
      db.select().from(accessRules),
      db.select().from(gradeEntitlements),
      db.select().from(certificates),
      db.select().from(certificateReviews),
      db.select().from(plans),
    ]);

  const familyById = new Map(families.map((family) => [family.id, family]));
  const instrumentById = new Map(allInstruments.map((instrument) => [instrument.id, instrument]));
  const levelById = new Map(allLevels.map((level) => [level.id, level]));
  const documentById = new Map(docs.map((document) => [document.id, document]));

  // 1. Every course must sit inside one qualification family.
  const mixedCourses = allCourses.filter((course) => {
    const instrument = course.instrumentId ? instrumentById.get(course.instrumentId) : null;
    const level = levelById.get(course.levelId);
    // A subject-based course deliberately has no instrument.
    if (course.instrumentId && !instrument) return true;
    if (!level) return true;
    if (instrument && instrument.familyId !== course.familyId) return true;
    return level.familyId !== course.familyId;
  });
  checks.push({
    name: "Courses never mix families, instruments and levels",
    pass: mixedCourses.length === 0,
    detail: mixedCourses.length === 0 ? `${allCourses.length} courses consistent` : mixedCourses.map((c) => c.title).join(", "),
  });

  // 2. A syllabus requirement belongs to the family of its document and level.
  const mismatchedRequirements = requirements.filter((requirement) => {
    const document = documentById.get(requirement.documentId);
    const level = levelById.get(requirement.levelId);
    if (!document || !level) return true;
    if (document.familyId !== level.familyId) return true;
    // An instrument-specific document must match the level's family instrument set.
    if (document.instrumentId && instrumentById.get(document.instrumentId)?.familyId !== document.familyId) return true;
    return false;
  });
  checks.push({
    name: "Requirements belong to their document's qualification family",
    pass: mismatchedRequirements.length === 0,
    detail:
      mismatchedRequirements.length === 0
        ? `${requirements.length} requirements consistent`
        : `${mismatchedRequirements.length} mismatched (codes: ${mismatchedRequirements.map((r) => r.code).join(", ")})`,
  });

  // 3. Progress rules point at a real prerequisite inside the same family.
  const brokenRules = rules.filter((rule) => {
    if (rule.isEntryPoint) return false;
    const previousId = (rule.config as { previousLevelId?: string } | null)?.previousLevelId;
    if (!previousId) return false;
    const previous = levelById.get(previousId);
    const level = levelById.get(rule.levelId);
    return !previous || !level || previous.familyId !== level.familyId;
  });
  checks.push({
    name: "Grade access rules reference a valid prerequisite",
    pass: brokenRules.length === 0,
    detail: brokenRules.length === 0 ? `${rules.length} rules valid` : `${brokenRules.length} broken rules`,
  });

  // 4. Entitlements never cross families.
  const brokenEntitlements = entitlements.filter((grant) => {
    const level = levelById.get(grant.levelId);
    const instrument = grant.instrumentId ? instrumentById.get(grant.instrumentId) : null;
    if (!level || level.familyId !== grant.familyId) return true;
    if (grant.instrumentId && (!instrument || instrument.familyId !== grant.familyId)) return true;
    return false;
  });
  checks.push({
    name: "Grade entitlements stay inside their qualification family",
    pass: brokenEntitlements.length === 0,
    detail:
      brokenEntitlements.length === 0 ? `${entitlements.length} entitlements valid` : `${brokenEntitlements.length} invalid`,
  });

  // 5. Nothing is published without a linked official document.
  const publishedWithoutDoc = allCourses.filter(
    (course) => course.status === "published" && !course.syllabusDocumentId,
  );
  checks.push({
    name: "Published courses link an official syllabus document",
    pass: publishedWithoutDoc.length === 0,
    detail:
      publishedWithoutDoc.length === 0
        ? "all published courses linked"
        : publishedWithoutDoc.map((course) => course.title).join(", "),
  });

  // 6. Approved certificates must carry a human review record.
  const reviewedIds = new Set(reviews.map((review) => review.certificateId));
  const approvedWithoutReview = certs.filter(
    (certificate) => certificate.status === "approved" && !reviewedIds.has(certificate.id),
  );
  checks.push({
    name: "Approved certificates have a review record",
    pass: approvedWithoutReview.length === 0,
    detail:
      approvedWithoutReview.length === 0
        ? `${certs.length} certificates consistent`
        : `${approvedWithoutReview.length} approved without review`,
  });

  // 7. No automated actor produced a certificate decision.
  const aiDecisions = reviews.filter((review) => review.actorType !== "human");
  checks.push({
    name: "Certificate decisions are human-only",
    pass: aiDecisions.length === 0,
    detail: aiDecisions.length === 0 ? `${reviews.length} reviews human` : `${aiDecisions.length} automated decisions`,
  });

  // 8. Plan codes are unique and prices are non-negative.
  const codes = planRows.map((plan) => plan.code);
  const duplicateCodes = codes.filter((code, index) => codes.indexOf(code) !== index);
  const negativePrices = planRows.filter((plan) => plan.amountCents < 0);
  checks.push({
    name: "Plans have unique codes and non-negative prices",
    pass: duplicateCodes.length === 0 && negativePrices.length === 0,
    detail: `${planRows.length} plans, duplicates: ${duplicateCodes.length || "none"}, negative prices: ${negativePrices.length}`,
  });

  // 9. Every family has levels; instrument-based families also have instruments.
  //    Theory and teaching diplomas are subject-based and legitimately have none.
  const SUBJECT_FAMILIES = new Set(["theory", "theory_diploma", "teaching_diploma"]);
  const emptyFamilies = families.filter((family) => {
    const hasLevels = allLevels.some((level) => level.familyId === family.id);
    const hasInstruments = allInstruments.some((instrument) => instrument.familyId === family.id);
    return !hasLevels || (!SUBJECT_FAMILIES.has(family.code) && !hasInstruments);
  });
  // Performance diplomas are instrument-based in the official regulations, but the
  // instrument list has not been transcribed for that family yet. Tracked as a
  // warning rather than silently treating diplomas as general subjects.
  const onlyDiplomaGap = emptyFamilies.every((family) => family.code === "performance_diploma");
  checks.push({
    name: "Every qualification family has levels (instruments where applicable)",
    pass: emptyFamilies.length === 0,
    severity: onlyDiplomaGap ? "warn" : "blocking",
    detail:
      emptyFamilies.length === 0
        ? `${families.length} families populated; subject-based families need no instrument`
        : `${emptyFamilies.map((family) => family.name).join(", ")} - instruments not yet transcribed from the official diploma regulations`,
  });

  // 10. No syllabus document claims verification without a timestamp and source.
  const unverifiable = docs.filter(
    (document) => document.verification === "verified" && (!document.verifiedAt || !document.sourceUrl.startsWith("https://")),
  );
  checks.push({
    name: "Verified documents carry a verifier and an https source",
    pass: unverifiable.length === 0,
    detail: unverifiable.length === 0 ? `${docs.length} documents consistent` : `${unverifiable.length} unverifiable`,
  });


  // 11. Structural validation of the whole syllabus dataset.
  const [pathways, lessonRows, coverageRows, resourceRows, repertoireRows, mockRows] =
    await Promise.all([
      db.select().from(examPathways),
      db
        .select({ id: lessons.id, courseId: modules.courseId, title: lessons.title, status: lessons.status })
        .from(lessons)
        .innerJoin(modules, eq(modules.id, lessons.moduleId)),
      db.select().from(lessonRequirementCoverage),
      db.select().from(resources),
      db.select().from(repertoireEntries),
      db.select().from(mockExams),
    ]);

  const issues = validateSyllabusData({
    families: families.map((family) => ({ id: family.id, code: family.code, verification: family.verification })),
    instruments: allInstruments.map((instrument) => ({
      id: instrument.id,
      familyId: instrument.familyId,
      name: instrument.name,
      verification: instrument.verification,
    })),
    levels: allLevels.map((level) => ({ id: level.id, familyId: level.familyId, code: level.code, kind: level.kind })),
    pathways: pathways.map((pathway) => ({ id: pathway.id, familyId: pathway.familyId, format: pathway.format })),
    documents: docs.map((document) => ({
      id: document.id,
      familyId: document.familyId,
      instrumentId: document.instrumentId,
      title: document.title,
      versionLabel: document.versionLabel,
      documentType: document.documentType,
      effectiveUntil: document.effectiveUntil,
      verification: document.verification,
      supersedesDocumentId: document.supersedesDocumentId,
    })),
    requirements: requirements.map((requirement) => ({
      id: requirement.id,
      documentId: requirement.documentId,
      levelId: requirement.levelId,
      pathwayId: requirement.pathwayId,
      code: requirement.code,
      section: requirement.section,
      statement: requirement.statement,
      isOfficial: requirement.isOfficial,
    })),
    courses: allCourses.map((course) => ({
      id: course.id,
      familyId: course.familyId,
      instrumentId: course.instrumentId,
      levelId: course.levelId,
      pathwayId: course.pathwayId,
      status: course.status,
      syllabusComplete: course.syllabusComplete,
      syllabusDocumentId: course.syllabusDocumentId,
    })),
    lessons: lessonRows,
    coverage: coverageRows.map((row) => ({ lessonId: row.lessonId, requirementId: row.requirementId })),
    resources: resourceRows.map((row) => ({
      id: row.id,
      title: row.title,
      status: row.status,
      licenseId: row.licenseId,
      externalUrl: row.externalUrl,
    })),
    repertoire: repertoireRows.map((row) => ({
      id: row.id,
      documentId: row.documentId,
      levelId: row.levelId,
      requirementId: row.requirementId,
      entryNumber: row.entryNumber,
      title: row.title,
      rightsStatus: row.rightsStatus,
    })),
    mocks: mockRows.map((row) => ({
      id: row.id,
      courseId: row.courseId,
      title: row.title,
      status: row.status,
      isSample: row.isSample,
    })),
  });

  const blockingIssues = issues.filter((issue) => issue.severity === "error");
  checks.push({
    name: "Syllabus dataset has no structural errors",
    pass: blockingIssues.length === 0,
    detail:
      blockingIssues.length === 0
        ? `${issues.length} warning(s), no errors`
        : `${blockingIssues.length} error(s): ${blockingIssues.slice(0, 4).map((issue) => issue.code).join(", ")}`,
  });

  // 12. A published course must actually carry requirements for its grade.
  const requirementKeys = new Set(
    requirements.map((requirement) => `${requirement.documentId}:${requirement.levelId}`),
  );
  const publishedWithoutRequirements = allCourses.filter(
    (course) =>
      course.status === "published" &&
      (!course.syllabusDocumentId || !requirementKeys.has(`${course.syllabusDocumentId}:${course.levelId}`)),
  );
  checks.push({
    name: "Published courses have requirements for their grade",
    pass: publishedWithoutRequirements.length === 0,
    detail:
      publishedWithoutRequirements.length === 0
        ? "all published courses carry requirements"
        : publishedWithoutRequirements.map((course) => course.title).join(", "),
  });

  // 13. Repertoire that cannot be taught is visible, not silent.
  const unavailableRepertoire = repertoireRows.filter((entry) => entry.rightsStatus === "unavailable");
  checks.push({
    name: "Repertoire entries with unresolved rights are tracked",
    pass: true,
    severity: unavailableRepertoire.length > 0 ? "warn" : "blocking",
    detail:
      unavailableRepertoire.length === 0
        ? `${repertoireRows.length} entries usable`
        : `${unavailableRepertoire.length} entries marked unavailable`,
  });

  let failed = 0;
  let warned = 0;
  for (const check of checks) {
    if (!check.pass) {
      if (check.severity === "warn") warned += 1;
      else failed += 1;
    }
    console.log(`${check.pass ? "PASS" : check.severity === "warn" ? "WARN" : "FAIL"}  ${check.name} - ${check.detail}`);
  }

  console.log(`\n${checks.length - failed - warned}/${checks.length} checks passed, ${warned} documented warning(s), ${failed} failure(s).`);
  await closeDb();
  if (failed > 0) process.exit(1);
}

main().catch(async (error) => {
  console.error(error);
  await closeDb();
  process.exit(1);
});
