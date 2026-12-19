export type Role = "student" | "guardian" | "reviewer" | "support" | "admin" | "agent";

export type Permission =
  | "catalogue:read"
  | "catalogue:write"
  | "syllabus:read"
  | "syllabus:write"
  | "syllabus:approve"
  | "syllabus:review"
  | "curriculum:write"
  | "content:publish"
  | "content:review"
  | "licence:write"
  | "certificate:review"
  | "certificate:read_own"
  | "subscriber:read"
  | "billing:manage"
  | "agent:read_coverage"
  | "agent:propose_curriculum"
  | "agent:read_metrics"
  | "agent:read_support"
  | "system:health"
  | "ops:read"
  | "ops:write"
  | "ops:approve";

const STUDENT: Permission[] = ["catalogue:read", "certificate:read_own"];

const SUPPORT: Permission[] = [
  "catalogue:read",
  "subscriber:read",
  "certificate:read_own",
  "agent:read_support",
];

const REVIEWER: Permission[] = [
  "catalogue:read",
  "syllabus:read",
  "syllabus:review",
  "content:review",
  "certificate:review",
  "agent:read_coverage",
];

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  student: STUDENT,
  guardian: STUDENT,
  support: SUPPORT,
  reviewer: REVIEWER,
  admin: [
    "catalogue:read",
    "catalogue:write",
    "syllabus:read",
    "syllabus:write",
    "syllabus:approve",
    "syllabus:review",
    "curriculum:write",
    "content:publish",
    "content:review",
    "licence:write",
    "certificate:review",
    "certificate:read_own",
    "subscriber:read",
    "billing:manage",
    "agent:read_coverage",
    "agent:propose_curriculum",
    "agent:read_metrics",
    "agent:read_support",
    "system:health",
    "ops:read",
    "ops:write",
    "ops:approve",
  ],
  // Service accounts get no implicit permissions; api keys carry explicit scopes.
  agent: [],
};

export function can(role: Role | undefined, permission: Permission): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function isStaff(role: Role | undefined): boolean {
  return role === "admin" || role === "reviewer" || role === "support";
}
