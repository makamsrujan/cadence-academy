import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { AccessContext } from "@/lib/access";

const fixtures = vi.hoisted(() => ({ user: null as { id: string; role: "student" } | null, context: null as unknown }));
vi.mock("@/server/session", () => ({ getCurrentUser: async () => fixtures.user, requireUser: async () => fixtures.user }));
vi.mock("@/server/access", () => ({ getAccessContext: async () => fixtures.context }));
vi.mock("@/server/storage", () => ({ readPrivateFile: async () => new Uint8Array([37, 80, 68, 70]) }));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error(`redirect:${url}`); }, notFound: () => { throw new Error("not-found"); } }));
let db: Awaited<ReturnType<typeof import("@/db/client").getDb>>;
let closeDb: typeof import("@/db/client").closeDb;
let schema: typeof import("@/db/schema");
let progressPost: typeof import("@/app/api/progress/route").POST;
let resourceGet: typeof import("@/app/api/resources/[id]/route").GET;
let tutorPost: typeof import("@/app/api/tutor/route").POST;
let voicePost: typeof import("@/app/api/tutor/voice/route").POST;
let speakPost: typeof import("@/app/api/tutor/speak/route").POST;
let markLesson: typeof import("@/app/actions/progress").markLessonAction;
let enrol: typeof import("@/app/actions/enrolment").enrolAction;
let submitMock: typeof import("@/app/actions/mocks").submitMockAction;
let mockPage: typeof import("@/app/app/mocks/[id]/page").default;
let paid: AccessContext, expired: AccessContext, userId = "", lessonId = "", courseId = "", resourceId = "", licenceId = "", familyId = "", instrumentId = "", gradeTwoId = "", mockId = "", itemId = "", orphanMockId = "";

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = ":memory:";
  const dbModule = await import("@/db/client"); db = await dbModule.getDb(); closeDb = dbModule.closeDb; schema = await import("@/db/schema");
  for (const file of readdirSync(path.resolve("drizzle")).filter((name) => name.endsWith(".sql")).sort())
    for (const statement of readFileSync(path.resolve("drizzle", file), "utf8").split("--> statement-breakpoint")) if (statement.trim()) await db.execute(sql.raw(statement.trim()));
  const [user] = await db.insert(schema.users).values({ email: "test@example.invalid", passwordHash: "test", fullName: "Test" }).returning(); userId = user.id;
  const [family] = await db.insert(schema.qualificationFamilies).values({ code: "classical_jazz", name: "Test" }).returning();
  familyId = family.id;
  const [instrument] = await db.insert(schema.instruments).values({ familyId, code: "piano", name: "Piano", verification: "verified" }).returning(); instrumentId = instrument.id;
  const [gradeTwo] = await db.insert(schema.levels).values({ familyId, code: "grade_2", name: "Grade 2", ordinal: 2, verification: "verified" }).returning(); gradeTwoId = gradeTwo.id;
  const [level] = await db.insert(schema.levels).values({ familyId: family.id, code: "grade_1", name: "Grade 1", ordinal: 1 }).returning();
  const [course] = await db.insert(schema.courses).values({ familyId: family.id, levelId: level.id, title: "Test", slug: "test", status: "published" }).returning(); courseId = course.id;
  const [module] = await db.insert(schema.modules).values({ courseId, title: "Test", ordinal: 1 }).returning();
  const [lesson] = await db.insert(schema.lessons).values({ moduleId: module.id, title: "Draft", slug: "draft", ordinal: 1, status: "draft" }).returning(); lessonId = lesson.id;
  const [exam] = await db.insert(schema.mockExams).values({ courseId, title: "Private practice quiz", kind: "theory", isSample: false, status: "published", totalMarks: 1 }).returning(); mockId = exam.id;
  const [item] = await db.insert(schema.mockItems).values({ mockExamId: mockId, ordinal: 1, type: "multiple_choice", prompt: "Select the note", options: ["F", "G"], answerKey: { correctIndex: 0, explanation: "This checks note names." }, marks: 1 }).returning(); itemId = item.id;
  const [orphan] = await db.insert(schema.mockExams).values({ title: "Orphaned non-sample", kind: "theory", isSample: false, status: "published" }).returning(); orphanMockId = orphan.id;
  const [licence] = await db.insert(schema.contentLicenses).values({ rightsHolder: "Cadence", licenceType: "original", territory: "worldwide", downloadAllowed: false }).returning(); licenceId = licence.id;
  const [resource] = await db.insert(schema.resources).values({ title: "Test", status: "published", storagePath: "test.pdf", mimeType: "application/pdf" }).returning(); resourceId = resource.id;
  fixtures.user = { id: userId, role: "student" };
  paid = { actor: fixtures.user, subscription: { status: "active", currentPeriodEnd: new Date(Date.now() + 3600000), planActive: true }, grants: [{ familyId: family.id, instrumentId: null, levelId: level.id, status: "active" }] };
  expired = { ...paid, subscription: { status: "active", currentPeriodEnd: new Date(Date.now() - 1000), planActive: true } };
  ({ POST: progressPost } = await import("@/app/api/progress/route"));
  ({ GET: resourceGet } = await import("@/app/api/resources/[id]/route"));
  ({ markLessonAction: markLesson } = await import("@/app/actions/progress"));
  ({ POST: tutorPost } = await import("@/app/api/tutor/route"));
  ({ POST: voicePost } = await import("@/app/api/tutor/voice/route"));
  ({ POST: speakPost } = await import("@/app/api/tutor/speak/route"));
  ({ enrolAction: enrol } = await import("@/app/actions/enrolment"));
  ({ submitMockAction: submitMock } = await import("@/app/actions/mocks"));
  ({ default: mockPage } = await import("@/app/app/mocks/[id]/page"));
});
afterAll(async () => { await closeDb(); });
const resourceRequest = (query = "") => new Request(`http://localhost/api/resources/id${query}`);
const resourceContext = () => ({ params: Promise.resolve({ id: resourceId }) });
const progressRequest = () => new Request("http://localhost/api/progress", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lessonId, positionSeconds: 2 }) });

describe("curriculum and library enforcement", () => {
  it("lets a learner choose Grade 2 without a certificate and without granting a subscription", async () => {
    fixtures.context = { ...paid, subscription: null };
    const form = new FormData(); form.set("familyId", familyId); form.set("instrumentId", instrumentId); form.set("levelId", gradeTwoId);
    await expect(enrol(form)).rejects.toThrow("redirect:/app?enrolled=");
    const rows = await db.select().from(schema.gradeEntitlements).where(eq(schema.gradeEntitlements.userId, userId));
    expect(rows).toHaveLength(1); expect(rows[0]).toMatchObject({ levelId: gradeTwoId, source: "enrolment", status: "active" });
    expect((await db.select().from(schema.subscriptions).where(eq(schema.subscriptions.userId, userId)))).toHaveLength(0);
  });
  it("does not reactivate a revoked level through self-selection", async () => {
    await db.update(schema.gradeEntitlements).set({ status: "revoked", revokedAt: new Date() }).where(eq(schema.gradeEntitlements.userId, userId));
    const form = new FormData(); form.set("familyId", familyId); form.set("instrumentId", instrumentId); form.set("levelId", gradeTwoId);
    await expect(enrol(form)).rejects.toThrow("redirect:/app/onboarding?error=");
    const [row] = await db.select().from(schema.gradeEntitlements).where(eq(schema.gradeEntitlements.userId, userId));
    expect(row.status).toBe("revoked");
  });
  it("rejects draft lesson progress and forged lesson completion", async () => {
    fixtures.context = paid;
    expect((await progressPost(progressRequest())).status).toBe(403);
    const form = new FormData(); form.set("courseId", courseId); form.set("lessonId", lessonId); form.set("percent", "100");
    await markLesson(form);
    expect(await db.select().from(schema.progressRecords).where(eq(schema.progressRecords.userId, userId))).toHaveLength(0);
  });
  it("permits only published lessons for an active subscriber and prevents a forged course ID", async () => {
    await db.update(schema.lessons).set({ status: "published" }).where(eq(schema.lessons.id, lessonId));
    fixtures.context = expired; expect((await progressPost(progressRequest())).status).toBe(403);
    fixtures.context = paid; expect((await progressPost(progressRequest())).status).toBe(200);
    const form = new FormData(); form.set("courseId", "incorrect"); form.set("lessonId", lessonId); form.set("percent", "100");
    await markLesson(form);
    const [progress] = await db.select().from(schema.progressRecords).where(eq(schema.progressRecords.userId, userId));
    expect(progress.state).toBe("in_progress"); expect(progress.percent).toBeLessThan(100);
  });
  it("preserves a reviewed lesson when playback resumes", async () => {
    fixtures.context = paid;
    await db.update(schema.progressRecords).set({ state: "completed", percent: 100 }).where(eq(schema.progressRecords.userId, userId));
    expect((await progressPost(progressRequest())).status).toBe(200);
    const [progress] = await db.select().from(schema.progressRecords).where(eq(schema.progressRecords.userId, userId));
    expect(progress.state).toBe("completed");
    expect(progress.percent).toBe(100);
  });
  it("blocks tutor voice services for expired subscriptions and unreviewed tutor grounding", async () => {
    fixtures.user = { id: userId, role: "student" }; fixtures.context = expired;
    expect((await voicePost(new Request("http://localhost/api/tutor/voice", { method: "POST" }))).status).toBe(403);
    expect((await speakPost(new Request("http://localhost/api/tutor/speak", { method: "POST" }))).status).toBe(403);
    fixtures.context = paid;
    const request = new Request("http://localhost/api/tutor", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lessonId, question: "Explain this" }) });
    expect((await tutorPost(request)).status).toBe(403);
  });
  it("never reuses a tutor session from another lesson", async () => {
    vi.stubEnv("AI_TUTOR_ENABLED", "false");
    fixtures.context = paid;
    const [course] = await db.select().from(schema.courses).where(eq(schema.courses.id, courseId));
    const [lesson] = await db.select().from(schema.lessons).where(eq(schema.lessons.id, lessonId));
    const [document] = await db.insert(schema.syllabusDocuments).values({ familyId, title: "Synthetic source", sourceUrl: "https://example.invalid/test", versionLabel: "test", verification: "verified" }).returning();
    const [requirement] = await db.insert(schema.syllabusRequirements).values({ documentId: document.id, levelId: course.levelId, section: "theory", code: "TEST", statement: "Synthetic test requirement", isOfficial: true, reviewStatus: "educator_approved" }).returning();
    await db.insert(schema.lessonRequirementCoverage).values({ lessonId, requirementId: requirement.id });
    const [otherLesson] = await db.insert(schema.lessons).values({ moduleId: lesson.moduleId, title: "Other", slug: "other", ordinal: 2, status: "published" }).returning();
    const [otherSession] = await db.insert(schema.tutorSessions).values({ userId, lessonId: otherLesson.id }).returning();
    const ask = (sessionId: string) => new Request("http://localhost/api/tutor", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lessonId, question: "Explain this", sessionId }) });
    const first = await tutorPost(ask(otherSession.id));
    const firstBody = await first.json();
    expect(first.status).toBe(200); expect(firstBody.sessionId).not.toBe(otherSession.id);
    const secondBody = await (await tutorPost(ask(firstBody.sessionId))).json();
    expect(secondBody.sessionId).toBe(firstBody.sessionId);
    vi.unstubAllEnvs();
  });
  it("does not expose or grade a paid quiz for an expired subscriber", async () => {
    fixtures.context = expired;
    await expect(mockPage({ params: Promise.resolve({ id: mockId }), searchParams: Promise.resolve({}) })).rejects.toThrow("not-found");
    const form = new FormData(); form.set("mockId", mockId); form.set("acknowledge", "on"); form.set(`item-${itemId}`, "0");
    await expect(submitMock(form)).rejects.toThrow("redirect:");
    expect(await db.select().from(schema.mockAttempts).where(eq(schema.mockAttempts.userId, userId))).toHaveLength(0);
    await expect(mockPage({ params: Promise.resolve({ id: orphanMockId }), searchParams: Promise.resolve({}) })).rejects.toThrow("not-found");
  });
  it("marks a published original quiz only after paid access and records the explanation", async () => {
    fixtures.context = paid;
    const form = new FormData(); form.set("mockId", mockId); form.set("acknowledge", "on"); form.set(`item-${itemId}`, "0");
    await expect(submitMock(form)).rejects.toThrow("redirect:/app/mocks/attempt/");
    const [attempt] = await db.select().from(schema.mockAttempts).where(eq(schema.mockAttempts.userId, userId));
    expect(attempt.score).toBe(1);
    const [answer] = await db.select().from(schema.mockAnswers).where(eq(schema.mockAnswers.attemptId, attempt.id));
    expect(answer.feedback).toContain("This checks note names.");
  });
  it("protects resource files from unauthenticated, expired and unlicensed access", async () => {
    fixtures.user = null; expect((await resourceGet(resourceRequest(), resourceContext())).status).toBe(401);
    fixtures.user = { id: userId, role: "student" }; fixtures.context = expired; expect((await resourceGet(resourceRequest(), resourceContext())).status).toBe(402);
    fixtures.context = paid; expect((await resourceGet(resourceRequest(), resourceContext())).status).toBe(403);
    await db.update(schema.resources).set({ licenseId: licenceId }).where(eq(schema.resources.id, resourceId));
    expect((await resourceGet(resourceRequest(), resourceContext())).status).toBe(200);
    expect((await resourceGet(resourceRequest("?download=1"), resourceContext())).status).toBe(403);
    await db.update(schema.contentLicenses).set({ validTo: "2020-01-01" }).where(eq(schema.contentLicenses.id, licenceId));
    expect((await resourceGet(resourceRequest(), resourceContext())).status).toBe(403);
  });
});
