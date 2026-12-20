import { describe, expect, it } from "vitest";
import {
  evaluateCourseAccess,
  evaluateExerciseAccess,
  hasGradeAccess,
  isSubscriptionActive,
  type AccessContext,
  type CourseRef,
} from "@/lib/access";

const course: CourseRef = {
  id: "course-1",
  familyId: "family-piano",
  instrumentId: "instrument-piano",
  levelId: "level-3",
  status: "published",
};

function ctx(overrides: Partial<AccessContext> = {}): AccessContext {
  return {
    actor: { id: "user-1", role: "student" },
    subscription: {
      status: "active",
      currentPeriodEnd: new Date(Date.now() + 86_400_000),
      planActive: true,
    },
    grants: [{ familyId: "family-piano", instrumentId: "instrument-piano", levelId: "level-3", status: "active" }],
    ...overrides,
  };
}

describe("subscription state", () => {
  it("accepts an active plan inside its period", () => {
    expect(isSubscriptionActive(ctx().subscription)).toBe(true);
  });

  it("rejects an expired period even when the status still says active", () => {
    expect(
      isSubscriptionActive({
        status: "active",
        currentPeriodEnd: new Date(Date.now() - 1000),
        planActive: true,
      }),
    ).toBe(false);
  });

  it("rejects past_due, canceled and paused plans", () => {
    for (const status of ["past_due", "canceled", "paused", "incomplete", "expired"] as const) {
      expect(
        isSubscriptionActive({ status, currentPeriodEnd: new Date(Date.now() + 86_400_000), planActive: true }),
      ).toBe(false);
    }
  });

  it("rejects a subscription whose plan was retired", () => {
    expect(
      isSubscriptionActive({
        status: "active",
        currentPeriodEnd: new Date(Date.now() + 86_400_000),
        planActive: false,
      }),
    ).toBe(false);
  });

  it("rejects a missing subscription", () => {
    expect(isSubscriptionActive(null)).toBe(false);
  });

  it("rejects an active subscription without a valid period end", () => {
    expect(isSubscriptionActive({ status: "active", currentPeriodEnd: null, planActive: true })).toBe(false);
    expect(isSubscriptionActive({ status: "active", currentPeriodEnd: new Date("invalid"), planActive: true })).toBe(false);
  });
});

describe("grade entitlement", () => {
  it("requires the grant to match family, level and instrument", () => {
    expect(hasGradeAccess(ctx(), course)).toBe(true);
    expect(
      hasGradeAccess(ctx({ grants: [{ ...ctx().grants[0], instrumentId: "instrument-violin" }] }), course),
    ).toBe(false);
    expect(hasGradeAccess(ctx({ grants: [{ ...ctx().grants[0], levelId: "level-4" }] }), course)).toBe(false);
  });

  it("treats a null instrument grant as a platform-wide grant for that level", () => {
    expect(hasGradeAccess(ctx({ grants: [{ ...ctx().grants[0], instrumentId: null }] }), course)).toBe(true);
  });

  it("ignores revoked grants", () => {
    expect(hasGradeAccess(ctx({ grants: [{ ...ctx().grants[0], status: "revoked" }] }), course)).toBe(false);
  });
});

describe("course access decisions", () => {
  it("allows a paid, entitled student", () => {
    expect(evaluateCourseAccess(ctx(), course)).toMatchObject({ allowed: true, reason: "ok" });
  });

  it("blocks an anonymous visitor before revealing content", () => {
    expect(evaluateCourseAccess(ctx({ actor: null }), course)).toMatchObject({
      allowed: false,
      reason: "auth_required",
    });
  });

  it("asks an unpaid student to subscribe and shows the paywall", () => {
    expect(evaluateCourseAccess(ctx({ subscription: null }), course)).toMatchObject({
      allowed: false,
      reason: "subscription_required",
      showPaywall: true,
    });
  });

  it("blocks an entitled student whose subscription lapsed", () => {
    const decision = evaluateCourseAccess(
      ctx({
        subscription: { status: "past_due", currentPeriodEnd: new Date(Date.now() + 86_400_000), planActive: true },
      }),
      course,
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reason).toBe("subscription_required");
  });

  it("allows a premium learner to explore published grades without a separate grant", () => {
    expect(evaluateCourseAccess(ctx({ grants: [] }), course)).toMatchObject({
      allowed: true,
      reason: "ok",
      showPaywall: false,
    });
  });

  it("hides unpublished content from students but allows staff preview", () => {
    const draft: CourseRef = { ...course, status: "draft" };
    expect(evaluateCourseAccess(ctx(), draft)).toMatchObject({ allowed: false, reason: "not_published" });
    expect(
      evaluateCourseAccess(ctx({ actor: { id: "staff-1", role: "reviewer" } }), draft),
    ).toMatchObject({ allowed: true, reason: "staff_preview" });
  });

  it("does not treat support staff as content previewers", () => {
    expect(
      evaluateCourseAccess(ctx({ actor: { id: "support-1", role: "support" } }), { ...course, status: "draft" })
        .allowed,
    ).toBe(false);
  });
});

describe("practice exercise access", () => {
  it("leaves free-standing exercises open", () => {
    expect(
      evaluateExerciseAccess(ctx({ actor: null }), { courseId: null, requirementId: null }, null).allowed,
    ).toBe(true);
  });

  it("inherits the course gate for syllabus-linked exercises", () => {
    expect(
      evaluateExerciseAccess(ctx({ subscription: null }), { courseId: "course-1", requirementId: "req-1" }, course)
        .allowed,
    ).toBe(false);
  });

  it("refuses a linked exercise whose course is missing", () => {
    expect(
      evaluateExerciseAccess(ctx(), { courseId: "course-1", requirementId: "req-1" }, null).allowed,
    ).toBe(false);
  });

  it("closes the general practice experience when the operator flag is off", () => {
    const decision = evaluateExerciseAccess(
      ctx({ actor: null }),
      { courseId: null, requirementId: null },
      null,
      { freePracticeEnabled: false },
    );
    expect(decision).toMatchObject({ allowed: false, reason: "free_practice_disabled" });
  });

  it("keeps syllabus-linked exercises on the course gate when free practice is off", () => {
    expect(
      evaluateExerciseAccess(
        ctx(),
        { courseId: "course-1", requirementId: null },
        course,
        { freePracticeEnabled: false },
      ).allowed,
    ).toBe(true);
  });
});

describe("exercise scope protection", () => {
  it("rejects a syllabus requirement without a course, including for free users", () => {
    expect(evaluateExerciseAccess(ctx({ subscription: null }), { courseId: null, requirementId: "req-1" }, null)).toMatchObject({ allowed: false, reason: "not_published" });
  });
  it("rejects a course reference that does not belong to the exercise", () => {
    expect(evaluateExerciseAccess(ctx(), { courseId: "other-course", requirementId: "req-1" }, course).allowed).toBe(false);
  });
});

describe("lesson publication and entitlement", () => {
  it("blocks draft lessons in a published course for a subscribed student", async () => {
    const { evaluateLessonAccess } = await import("@/lib/access");
    expect(evaluateLessonAccess(ctx(), course, "draft")).toMatchObject({ allowed: false, reason: "not_published" });
    expect(evaluateLessonAccess(ctx(), course, "published").allowed).toBe(true);
  });
  it("does not let a self-selected grade bypass a paid subscription", async () => {
    const { evaluateLessonAccess } = await import("@/lib/access");
    expect(evaluateLessonAccess(ctx({ subscription: null }), course, "published")).toMatchObject({ allowed: false, reason: "subscription_required" });
  });
  it("permits staff preview of unpublished lessons without publishing them", async () => {
    const { evaluateLessonAccess } = await import("@/lib/access");
    const staff = ctx({ actor: { id: "reviewer", role: "reviewer" } });
    expect(evaluateLessonAccess(staff, { ...course, status: "draft" }, "draft")).toMatchObject({ allowed: true, reason: "staff_preview" });
    expect(evaluateLessonAccess(staff, { ...course, status: "draft" }, "retired").allowed).toBe(false);
  });
});

describe("mock examination access", () => {
  it("allows only an explicitly labelled unscoped sample for free", async () => {
    const { evaluateMockAccess } = await import("@/lib/access");
    expect(evaluateMockAccess(ctx({ subscription: null }), { status: "published", courseId: null, isSample: true }, null).allowed).toBe(true);
    expect(evaluateMockAccess(ctx({ subscription: null }), { status: "published", courseId: null, isSample: false }, null).allowed).toBe(false);
  });
  it("enforces course entitlement and publication even if an exam is labelled as a sample", async () => {
    const { evaluateMockAccess } = await import("@/lib/access");
    expect(evaluateMockAccess(ctx({ subscription: null }), { status: "published", courseId: course.id, isSample: true }, course).allowed).toBe(false);
    expect(evaluateMockAccess(ctx(), { status: "published", courseId: course.id, isSample: false }, course).allowed).toBe(true);
    expect(evaluateMockAccess(ctx(), { status: "draft", courseId: course.id, isSample: false }, course).allowed).toBe(false);
  });
});
