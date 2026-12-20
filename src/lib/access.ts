import type { Role } from "@/lib/auth/rbac";

export type SubscriptionSnapshot = {
  status: "incomplete" | "trialing" | "active" | "past_due" | "canceled" | "expired" | "paused";
  currentPeriodEnd: Date | null;
  planActive: boolean;
} | null;

export type GradeGrant = {
  familyId: string;
  instrumentId: string | null;
  levelId: string;
  status: string;
};

export type CourseRef = {
  id: string;
  familyId: string;
  /** null for subject-based qualifications such as theory or teaching */
  instrumentId: string | null;
  levelId: string;
  status: "draft" | "in_review" | "approved" | "published" | "retired";
};

export type AccessActor = { id: string; role: Role } | null;

export type AccessContext = {
  actor: AccessActor;
  subscription: SubscriptionSnapshot;
  grants: GradeGrant[];
  now?: Date;
};

export type AccessReason =
  | "ok"
  | "auth_required"
  | "subscription_required"
  | "grade_locked"
  | "not_published"
  | "staff_preview"
  | "free_practice_disabled";

export type AccessDecision = {
  allowed: boolean;
  reason: AccessReason;
  /** true when a human-readable lock screen should be shown rather than a redirect */
  showPaywall: boolean;
};

const ACTIVE_STATUSES = new Set(["active", "trialing"]);

export function isSubscriptionActive(
  subscription: SubscriptionSnapshot,
  now: Date = new Date(),
): boolean {
  if (!subscription || !subscription.planActive) return false;
  if (!ACTIVE_STATUSES.has(subscription.status)) return false;
  if (!subscription.currentPeriodEnd || !Number.isFinite(subscription.currentPeriodEnd.getTime()) || subscription.currentPeriodEnd.getTime() <= now.getTime()) {
    return false;
  }
  return true;
}

export function hasGradeAccess(ctx: AccessContext, course: CourseRef): boolean {
  const wantedLevel = course.levelId;
  return ctx.grants.some((grant) => {
    if (grant.status !== "active") return false;
    if (grant.familyId !== course.familyId) return false;
    if (grant.levelId !== wantedLevel) return false;
    // A null instrument grant is an explicit platform-wide grant for that level.
    return grant.instrumentId === null || grant.instrumentId === course.instrumentId;
  });
}

/**
 * Single source of truth for course-level access. Called by pages, API routes and
 * server actions so the UI can never be the only gate.
 */
export function evaluateCourseAccess(ctx: AccessContext, course: CourseRef): AccessDecision {
  const now = ctx.now ?? new Date();

  if (course.status !== "published") {
    const staff = ctx.actor?.role === "admin" || ctx.actor?.role === "reviewer";
    return staff
      ? { allowed: true, reason: "staff_preview", showPaywall: false }
      : { allowed: false, reason: "not_published", showPaywall: false };
  }

  if (!ctx.actor) {
    return { allowed: false, reason: "auth_required", showPaywall: false };
  }

  if (!isSubscriptionActive(ctx.subscription, now)) {
    return { allowed: false, reason: "subscription_required", showPaywall: true };
  }

  // Premium membership covers published courses across instruments and levels.
  // Chosen levels remain useful for personalisation, not as a paywall.
  return { allowed: true, reason: "ok", showPaywall: false };
}

/** A published course does not make its draft or retired lessons public. */
export function evaluateLessonAccess(ctx: AccessContext, course: CourseRef, lessonStatus: string): AccessDecision {
  const access = evaluateCourseAccess(ctx, course);
  if (!access.allowed) return access;
  if (lessonStatus === "published") return access;
  if ((ctx.actor?.role === "admin" || ctx.actor?.role === "reviewer") && lessonStatus !== "retired") {
    return { allowed: true, reason: "staff_preview", showPaywall: false };
  }
  return { allowed: false, reason: "not_published", showPaywall: false };
}

/** Only clearly labelled general samples are free; all course mocks inherit course access. */
export function evaluateMockAccess(ctx: AccessContext, exam: { status: string; courseId: string | null; isSample: boolean }, course: CourseRef | null): AccessDecision {
  if (exam.courseId) {
    if (!course || course.id !== exam.courseId) return { allowed: false, reason: "not_published", showPaywall: false };
    const access = evaluateCourseAccess(ctx, course);
    if (!access.allowed) return access;
    if (exam.status === "published") return access;
    if (exam.status !== "retired" && (ctx.actor?.role === "admin" || ctx.actor?.role === "reviewer")) return { allowed: true, reason: "staff_preview", showPaywall: false };
    return { allowed: false, reason: "not_published", showPaywall: false };
  }
  if (exam.status !== "published") return { allowed: false, reason: "not_published", showPaywall: false };
  if (!exam.isSample) return { allowed: false, reason: "not_published", showPaywall: false };
  return ctx.actor ? { allowed: true, reason: "ok", showPaywall: false } : { allowed: false, reason: "auth_required", showPaywall: false };
}

/**
 * Practice exercises tied to a syllabus requirement inherit the course gate.
 * Exercises with no course and no requirement are the general, non-Trinity
 * practice experience, which is switched on or off by an operator flag rather
 * than by a subscription.
 */
export function evaluateExerciseAccess(
  ctx: AccessContext,
  exercise: { courseId: string | null; requirementId: string | null },
  course: CourseRef | null,
  options: { freePracticeEnabled: boolean } = { freePracticeEnabled: true },
): AccessDecision {
  if (!exercise.requirementId && !exercise.courseId) {
    if (!options.freePracticeEnabled) {
      return { allowed: false, reason: "free_practice_disabled", showPaywall: true };
    }
    return { allowed: true, reason: "ok", showPaywall: false };
  }
  if (!course || !exercise.courseId || course.id !== exercise.courseId) {
    return { allowed: false, reason: "not_published", showPaywall: false };
  }
  return evaluateCourseAccess(ctx, course);
}

export function accessReasonMessage(reason: AccessReason): string {
  switch (reason) {
    case "auth_required":
      return "Sign in to open this course.";
    case "subscription_required":
      return "This course is part of the premium academy. Choose a plan to continue.";
    case "grade_locked":
      return "This grade is not unlocked on your account yet.";
    case "not_published":
      return "This course is still in production and is not available yet.";
    case "staff_preview":
      return "Staff preview - unpublished content. Do not share.";
    case "free_practice_disabled":
      return "The general practice studio is currently closed. Trinity-aligned practice stays available with a subscription.";
    default:
      return "";
  }
}
