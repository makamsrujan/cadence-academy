import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { StoredScore } from "@/lib/music/score";

/**
 * Enumerations are intentionally coarse. Business rules that must change without a
 * migration (pathway eligibility, licence terms, coverage policy) live in tables.
 */
export const userRole = pgEnum("user_role", [
  "student",
  "guardian",
  "reviewer",
  "support",
  "admin",
  "agent",
]);

export const verificationStatus = pgEnum("verification_status", [
  "unverified",
  "in_review",
  "verified",
  "rejected",
]);

export const contentStatus = pgEnum("content_status", [
  "draft",
  "in_review",
  "approved",
  "published",
  "retired",
]);

export const familyCode = pgEnum("family_code", [
  "classical_jazz",
  "rock_pop",
  "theory",
  "music_certificate",
  "performance_diploma",
  "theory_diploma",
  "teaching_diploma",
  "cme",
  "musical_development",
]);

export const levelKind = pgEnum("level_kind", ["grade", "certificate", "diploma", "award"]);

export const examFormat = pgEnum("exam_format", [
  "face_to_face",
  "digital",
  "paper",
  "on_demand",
  "recital",
  "submitted",
]);

export const requirementSection = pgEnum("requirement_section", [
  "performance",
  "technical_work",
  "supporting_test",
  "aural",
  "sight_reading",
  "improvisation",
  "musical_knowledge",
  "theory",
  "session_skills",
  "written_paper",
  "teaching_practice",
  "other",
]);

export const requirementCoverage = pgEnum("requirement_coverage", ["partial", "full"]);

/**
 * Educational sign-off is a separate axis from source verification: a
 * transcribed requirement can be doc-verified but not yet approved by a
 * music educator. Enforced in `canPublishCourse`: a course cannot publish while
 * any mandatory requirement it depends on is not `educator_approved`.
 */
export const requirementReviewStatus = pgEnum("requirement_review_status", [
  "unreviewed",
  "educator_approved",
  "flagged",
]);

export const repertoireRightsStatus = pgEnum("repertoire_rights_status", [
  "external_purchase",
  "external_link",
  "public_domain",
  "licensed",
  "unavailable",
]);

export const licenceType = pgEnum("licence_type", [
  "original",
  "creative_commons",
  "licensed",
  "written_permission",
  "link_only",
]);

export const lessonKind = pgEnum("lesson_kind", [
  "video",
  "interactive",
  "theory",
  "practice",
  "assessment",
]);

export const videoStatus = pgEnum("video_status", [
  "awaiting_upload",
  "uploading",
  "processing",
  "ready",
  "failed",
]);

export const practiceSource = pgEnum("practice_source", ["midi", "audio", "manual", "upload"]);

export const certificateStatus = pgEnum("certificate_status", [
  "pending_review",
  "approved",
  "rejected",
  "resubmission_required",
  "deleted",
]);

export const entitlementSource = pgEnum("entitlement_source", [
  "enrolment",
  "certificate",
  "admin_grant",
  "migration",
]);

export const subscriptionStatus = pgEnum("subscription_status", [
  "incomplete",
  "trialing",
  "active",
  "past_due",
  "canceled",
  "expired",
  "paused",
]);

export const billingInterval = pgEnum("billing_interval", ["month", "year"]);

export const mockItemType = pgEnum("mock_item_type", [
  "multiple_choice",
  "short_answer",
  "notation",
  "performance",
  "rubric",
]);

export const attemptStatus = pgEnum("attempt_status", [
  "in_progress",
  "submitted",
  "auto_marked",
  "awaiting_review",
  "reviewed",
  "abandoned",
]);

export const mockKind = pgEnum("mock_kind", ["theory", "performance", "mixed"]);

export const progressState = pgEnum("progress_state", [
  "not_started",
  "in_progress",
  "completed",
]);

/* ------------------------------------------------------------------ identity */

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    fullName: text("full_name").notNull(),
    role: userRole("role").notNull().default("student"),
    countryCode: text("country_code"),
    dateOfBirth: text("date_of_birth"),
    guardianEmail: text("guardian_email"),
    emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("users_email_unique").on(t.email)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    userAgent: text("user_agent"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("sessions_token_hash_unique").on(t.tokenHash),
    index("sessions_user_idx").on(t.userId),
  ],
);

export const studentProfiles = pgTable("student_profiles", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  displayName: text("display_name"),
  primaryInstrumentId: uuid("primary_instrument_id"),
  timezone: text("timezone").notNull().default("UTC"),
  weeklyGoalMinutes: integer("weekly_goal_minutes"),
  practiceReminders: boolean("practice_reminders").notNull().default(false),
  marketingOptIn: boolean("marketing_opt_in").notNull().default(false),
  /** Educational memory for the AI tutor. Audio is never stored. */
  aiTutorConsent: boolean("ai_tutor_consent").notNull().default(true),
  voiceInputConsent: boolean("voice_input_consent").notNull().default(true),
  uiNotes: jsonb("ui_notes").$type<Record<string, unknown>>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const consentRecords = pgTable(
  "consent_records",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    policyVersion: text("policy_version").notNull(),
    grantedAt: timestamp("granted_at", { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    evidence: jsonb("evidence").$type<Record<string, unknown>>(),
  },
  (t) => [index("consent_user_kind_idx").on(t.userId, t.kind)],
);

/* ------------------------------------------------------- catalogue authority */

export const qualificationFamilies = pgTable(
  "qualification_families",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: familyCode("code").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    officialSourceUrl: text("official_source_url"),
    verification: verificationStatus("verification").notNull().default("unverified"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("qualification_families_code_unique").on(t.code)],
);

export const instruments = pgTable(
  "instruments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    familyId: uuid("family_id")
      .notNull()
      .references(() => qualificationFamilies.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    name: text("name").notNull(),
    /** keyboard | strings | guitar | woodwind | brass | percussion | voice | theory | other */
    category: text("category").notNull().default("other"),
    officialSourceUrl: text("official_source_url"),
    verification: verificationStatus("verification").notNull().default("unverified"),
    /** analysed performance capability, see docs/05 */
    analysisProfile: text("analysis_profile").notNull().default("none"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [
    unique("instruments_family_code_unique").on(t.familyId, t.code),
    index("instruments_family_idx").on(t.familyId),
  ],
);

export const levels = pgTable(
  "levels",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    familyId: uuid("family_id")
      .notNull()
      .references(() => qualificationFamilies.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    name: text("name").notNull(),
    kind: levelKind("kind").notNull().default("grade"),
    ordinal: integer("ordinal").notNull(),
    /** null means "not part of a linear progression" - pathway rules decide */
    progressionRank: integer("progression_rank"),
    officialSourceUrl: text("official_source_url"),
    verification: verificationStatus("verification").notNull().default("unverified"),
  },
  (t) => [unique("levels_family_code_unique").on(t.familyId, t.code)],
);

export const examPathways = pgTable(
  "exam_pathways",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    familyId: uuid("family_id")
      .notNull()
      .references(() => qualificationFamilies.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    name: text("name").notNull(),
    format: examFormat("format").notNull(),
    description: text("description"),
    officialSourceUrl: text("official_source_url"),
    verification: verificationStatus("verification").notNull().default("unverified"),
  },
  (t) => [unique("exam_pathways_family_code_unique").on(t.familyId, t.code)],
);

/**
 * Grade access policy is platform policy, never an official requirement claim.
 * A rule row says: to unlock `levelId` in this family/instrument, one of the
 * listed evidence types is accepted.
 */
export const accessRules = pgTable(
  "access_rules",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    familyId: uuid("family_id")
      .notNull()
      .references(() => qualificationFamilies.id, { onDelete: "cascade" }),
    instrumentId: uuid("instrument_id").references(() => instruments.id, { onDelete: "cascade" }),
    levelId: uuid("level_id")
      .notNull()
      .references(() => levels.id, { onDelete: "cascade" }),
    ruleType: text("rule_type").notNull(),
    /** e.g. { "kind": "prior_level", "levelCode": "grade_2" } */
    config: jsonb("config").$type<Record<string, unknown>>().notNull(),
    isEntryPoint: boolean("is_entry_point").notNull().default(false),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("access_rules_level_idx").on(t.familyId, t.levelId)],
);

/* ------------------------------------------------------- syllabus authority */

export const syllabusDocuments = pgTable(
  "syllabus_documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    familyId: uuid("family_id")
      .notNull()
      .references(() => qualificationFamilies.id, { onDelete: "cascade" }),
    instrumentId: uuid("instrument_id").references(() => instruments.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    sourceUrl: text("source_url").notNull(),
    /** syllabus | repertoire_list | regulations | assessment_criteria | amendment */
    documentType: text("document_type").notNull().default("syllabus"),
    edition: text("edition"),
    versionLabel: text("version_label").notNull(),
    effectiveFrom: text("effective_from"),
    effectiveUntil: text("effective_until"),
    retrievedAt: timestamp("retrieved_at", { withTimezone: true }),
    lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
    checksum: text("checksum"),
    pageCount: integer("page_count"),
    storagePath: text("storage_path"),
    /** the document this one replaces, kept so history is never overwritten */
    supersedesDocumentId: uuid("supersedes_document_id"),
    /** imported corrections or amendments that apply to this edition */
    corrections: text("corrections"),
    status: contentStatus("status").notNull().default("draft"),
    /** source-verification state, tracked separately from content publication */
    verification: verificationStatus("verification").notNull().default("unverified"),
    verifiedBy: uuid("verified_by").references(() => users.id),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("syllabus_documents_identity_unique").on(
      t.familyId,
      t.instrumentId,
      t.versionLabel,
      t.title,
    ),
    index("syllabus_documents_family_idx").on(t.familyId),
  ],
);

export const syllabusRequirements = pgTable(
  "syllabus_requirements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    documentId: uuid("document_id")
      .notNull()
      .references(() => syllabusDocuments.id, { onDelete: "cascade" }),
    levelId: uuid("level_id")
      .notNull()
      .references(() => levels.id, { onDelete: "cascade" }),
    pathwayId: uuid("pathway_id").references(() => examPathways.id, { onDelete: "set null" }),
    section: requirementSection("section").notNull(),
    /** finer-grained topic, e.g. scales | broken_chords | exercises | repertoire | aural */
    category: text("category").notNull().default("other"),
    code: text("code").notNull(),
    statement: text("statement").notNull(),
    pageRef: text("page_ref"),
    isMandatory: boolean("is_mandatory").notNull().default(true),
    /** false = platform teaching material, never presented as an official requirement */
    isOfficial: boolean("is_official").notNull().default(true),
    selectionRules: jsonb("selection_rules").$type<Record<string, unknown>>(),
    learningObjectives: jsonb("learning_objectives").$type<string[]>(),
    teachingPrerequisites: jsonb("teaching_prerequisites").$type<string[]>(),
    /** how the lesson must explain it; no generated prose is stored as official text */
    teachingNotes: text("teaching_notes"),
    demoRequirements: jsonb("demo_requirements").$type<string[]>(),
    practiceGuidance: text("practice_guidance"),
    mockActivity: text("mock_activity"),
    reviewStatus: requirementReviewStatus("review_status").notNull().default("unreviewed"),
    reviewedBy: uuid("reviewed_by").references(() => users.id),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    statementChecksum: text("statement_checksum"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("syllabus_requirements_code_unique").on(t.documentId, t.levelId, t.code),
    index("syllabus_requirements_level_idx").on(t.levelId),
  ],
);

export const syllabusRevisions = pgTable(
  "syllabus_revisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    documentId: uuid("document_id")
      .notNull()
      .references(() => syllabusDocuments.id, { onDelete: "cascade" }),
    summary: text("summary").notNull(),
    /** new_edition | amendment | correction */
    revisionType: text("revision_type").notNull().default("correction"),
    diff: jsonb("diff").$type<Record<string, unknown>>(),
    affectedRequirementIds: uuid("affected_requirement_ids").array(),
    status: text("status").notNull().default("proposed"),
    proposedBy: uuid("proposed_by").references(() => users.id),
    approvedBy: uuid("approved_by").references(() => users.id),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    appliedAt: timestamp("applied_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("syllabus_revisions_document_idx").on(t.documentId)],
);

/**
 * Repertoire is its own authority surface: a piece list changes more often than
 * exam structure, and a course must be able to say exactly which list it taught
 * from. Titles and composers are metadata; no score or recording is stored here.
 */
export const repertoireEntries = pgTable(
  "repertoire_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    documentId: uuid("document_id")
      .notNull()
      .references(() => syllabusDocuments.id, { onDelete: "cascade" }),
    familyId: uuid("family_id")
      .notNull()
      .references(() => qualificationFamilies.id, { onDelete: "cascade" }),
    instrumentId: uuid("instrument_id").references(() => instruments.id, { onDelete: "cascade" }),
    levelId: uuid("level_id")
      .notNull()
      .references(() => levels.id, { onDelete: "cascade" }),
    requirementId: uuid("requirement_id").references(() => syllabusRequirements.id, {
      onDelete: "set null",
    }),
    /** position in the official list, unique per document + level */
    entryNumber: integer("entry_number").notNull(),
    title: text("title").notNull(),
    composer: text("composer").notNull(),
    arranger: text("arranger"),
    sourceBook: text("source_book"),
    publisherCode: text("publisher_code"),
    /** e.g. list A / list B / single list */
    listLabel: text("list_label"),
    isDuet: boolean("is_duet").notNull().default(false),
    restrictions: text("restrictions"),
    teachingTopics: jsonb("teaching_topics").$type<string[]>(),
    techniques: jsonb("techniques").$type<string[]>(),
    interpretationNotes: text("interpretation_notes"),
    rightsStatus: repertoireRightsStatus("rights_status").notNull().default("external_purchase"),
    externalUrl: text("external_url"),
    pageRef: text("page_ref"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("repertoire_entries_identity_unique").on(t.documentId, t.levelId, t.entryNumber),
    index("repertoire_entries_level_idx").on(t.instrumentId, t.levelId),
  ],
);

/* -------------------------------------------------------------- curriculum */

export const courses = pgTable(
  "courses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    familyId: uuid("family_id")
      .notNull()
      .references(() => qualificationFamilies.id, { onDelete: "cascade" }),
    /**
     * null = subject-based qualification (theory, teaching) where the official
     * subject is not an instrument. Instrument exam courses always set it.
     */
    instrumentId: uuid("instrument_id").references(() => instruments.id, { onDelete: "cascade" }),
    levelId: uuid("level_id")
      .notNull()
      .references(() => levels.id, { onDelete: "cascade" }),
    pathwayId: uuid("pathway_id").references(() => examPathways.id, { onDelete: "set null" }),
    syllabusDocumentId: uuid("syllabus_document_id").references(() => syllabusDocuments.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    slug: text("slug").notNull(),
    summary: text("summary"),
    status: contentStatus("status").notNull().default("draft"),
    /** cached projection of coverage; recomputed server-side, never trusted from client */
    syllabusComplete: boolean("syllabus_complete").notNull().default(false),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdBy: uuid("created_by").references(() => users.id),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("courses_slug_unique").on(t.slug),
    unique("courses_pathway_unique").on(t.instrumentId, t.levelId, t.pathwayId),
    index("courses_family_idx").on(t.familyId),
  ],
);

export const modules = pgTable(
  "modules",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    summary: text("summary"),
    ordinal: integer("ordinal").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("modules_course_ordinal_unique").on(t.courseId, t.ordinal)],
);

export const lessons = pgTable(
  "lessons",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    moduleId: uuid("module_id")
      .notNull()
      .references(() => modules.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    slug: text("slug").notNull(),
    kind: lessonKind("kind").notNull().default("video"),
    ordinal: integer("ordinal").notNull().default(1),
    durationSeconds: integer("duration_seconds"),
    objectives: jsonb("objectives").$type<string[]>(),
    notesMarkdown: text("notes_markdown"),
    transcript: text("transcript"),
    videoAssetId: uuid("video_asset_id"),
    /** AI tutor knowledge scope; empty array means "lesson-only grounding" */
    tutorBrief: text("tutor_brief"),
    status: contentStatus("status").notNull().default("draft"),
    createdBy: uuid("created_by").references(() => users.id),
    reviewedBy: uuid("reviewed_by").references(() => users.id),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("lessons_module_ordinal_unique").on(t.moduleId, t.ordinal),
    index("lessons_module_idx").on(t.moduleId),
  ],
);

export const lessonRequirementCoverage = pgTable(
  "lesson_requirement_coverage",
  {
    lessonId: uuid("lesson_id")
      .notNull()
      .references(() => lessons.id, { onDelete: "cascade" }),
    requirementId: uuid("requirement_id")
      .notNull()
      .references(() => syllabusRequirements.id, { onDelete: "cascade" }),
    coverage: requirementCoverage("coverage").notNull().default("partial"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.lessonId, t.requirementId] }),
    index("lesson_coverage_requirement_idx").on(t.requirementId),
  ],
);

export const videoAssets = pgTable("video_assets", {
  id: uuid("id").primaryKey().defaultRandom(),
  provider: text("provider").notNull().default("unconfigured"),
  providerAssetId: text("provider_asset_id"),
  playbackId: text("playback_id"),
  durationSeconds: integer("duration_seconds"),
  status: videoStatus("status").notNull().default("awaiting_upload"),
  captions: jsonb("captions").$type<Record<string, string>>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/* ---------------------------------------------------------------- resources */

export const contentLicenses = pgTable("content_licenses", {
  id: uuid("id").primaryKey().defaultRandom(),
  rightsHolder: text("rights_holder").notNull(),
  licenceType: licenceType("licence_type").notNull(),
  terms: text("terms"),
  territory: text("territory").notNull().default("worldwide"),
  validFrom: text("valid_from"),
  validTo: text("valid_to"),
  evidenceUrl: text("evidence_url"),
  downloadAllowed: boolean("download_allowed").notNull().default(false),
  requiresAttribution: boolean("requires_attribution").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const resources = pgTable(
  "resources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    kind: text("kind").notNull().default("pdf"),
    storagePath: text("storage_path"),
    externalUrl: text("external_url"),
    mimeType: text("mime_type"),
    sizeBytes: integer("size_bytes"),
    checksum: text("checksum"),
    licenseId: uuid("license_id").references(() => contentLicenses.id, { onDelete: "restrict" }),
    status: contentStatus("status").notNull().default("draft"),
    summary: text("summary"),
    pageCount: integer("page_count"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("resources_status_idx").on(t.status)],
);

export const resourceLinks = pgTable(
  "resource_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    resourceId: uuid("resource_id")
      .notNull()
      .references(() => resources.id, { onDelete: "cascade" }),
    targetType: text("target_type").notNull(),
    targetId: uuid("target_id").notNull(),
  },
  (t) => [
    unique("resource_links_unique").on(t.resourceId, t.targetType, t.targetId),
    index("resource_links_target_idx").on(t.targetType, t.targetId),
  ],
);

export const resourceBookmarks = pgTable(
  "resource_bookmarks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    resourceId: uuid("resource_id")
      .notNull()
      .references(() => resources.id, { onDelete: "cascade" }),
    page: integer("page"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("resource_bookmarks_unique").on(t.userId, t.resourceId, t.page)],
);

/* -------------------------------------------------------------- ai tutoring */

export const tutorPersonas = pgTable("tutor_personas", {
  id: uuid("id").primaryKey().defaultRandom(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  specialization: text("specialization").notNull(),
  instrumentId: uuid("instrument_id").references(() => instruments.id),
  voiceId: text("voice_id"),
  styleNotes: text("style_notes"),
  status: contentStatus("status").notNull().default("draft"),
});

export const tutorSessions = pgTable(
  "tutor_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    lessonId: uuid("lesson_id").references(() => lessons.id, { onDelete: "set null" }),
    personaId: uuid("persona_id").references(() => tutorPersonas.id),
    model: text("model"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    tokenCount: integer("token_count").notNull().default(0),
  },
  (t) => [index("tutor_sessions_user_idx").on(t.userId)],
);

export const tutorMessages = pgTable(
  "tutor_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => tutorSessions.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    content: text("content").notNull(),
    citations: jsonb("citations").$type<Array<{ requirementId?: string; lessonId?: string; label: string }>>(),
    grounded: boolean("grounded").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("tutor_messages_session_idx").on(t.sessionId)],
);

/* ----------------------------------------------------------- music practice */

export const practiceExercises = pgTable("practice_exercises", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  instrumentId: uuid("instrument_id").references(() => instruments.id),
  levelId: uuid("level_id").references(() => levels.id),
  requirementId: uuid("requirement_id").references(() => syllabusRequirements.id),
  courseId: uuid("course_id").references(() => courses.id, { onDelete: "set null" }),
  reference: jsonb("reference").$type<StoredScore>().notNull(),
  analysisProfile: text("analysis_profile").notNull().default("monophonic"),
  status: contentStatus("status").notNull().default("draft"),
  createdBy: uuid("created_by").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const practiceSessions = pgTable(
  "practice_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    exerciseId: uuid("exercise_id").references(() => practiceExercises.id, { onDelete: "set null" }),
    source: practiceSource("source").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    recordingPath: text("recording_path"),
    recordingDeletedAt: timestamp("recording_deleted_at", { withTimezone: true }),
    consentRecordId: uuid("consent_record_id").references(() => consentRecords.id),
  },
  (t) => [index("practice_sessions_user_idx").on(t.userId)],
);

export const analysisResults = pgTable(
  "analysis_results",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    practiceSessionId: uuid("practice_session_id")
      .notNull()
      .references(() => practiceSessions.id, { onDelete: "cascade" }),
    engine: text("engine").notNull(),
    engineVersion: text("engine_version").notNull(),
    confidence: numeric("confidence", { precision: 4, scale: 3 }).notNull(),
    summary: text("summary").notNull(),
    metrics: jsonb("metrics").$type<Record<string, number>>(),
    issues: jsonb("issues").$type<Array<Record<string, unknown>>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("analysis_results_session_idx").on(t.practiceSessionId)],
);

/* ------------------------------------------------------------ mock exams */

export const mockExams = pgTable("mock_exams", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** null = platform sample not tied to a Trinity-aligned course */
  courseId: uuid("course_id").references(() => courses.id, { onDelete: "cascade" }),
  isSample: boolean("is_sample").notNull().default(false),
  kind: mockKind("kind").notNull().default("theory"),
  title: text("title").notNull(),
  instructions: text("instructions"),
  durationMinutes: integer("duration_minutes"),
  totalMarks: integer("total_marks").notNull().default(0),
  status: contentStatus("status").notNull().default("draft"),
  reviewedBy: uuid("reviewed_by").references(() => users.id),
  publishedAt: timestamp("published_at", { withTimezone: true }),
});

export const mockItems = pgTable(
  "mock_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    mockExamId: uuid("mock_exam_id")
      .notNull()
      .references(() => mockExams.id, { onDelete: "cascade" }),
    ordinal: integer("ordinal").notNull(),
    type: mockItemType("type").notNull(),
    prompt: text("prompt").notNull(),
    options: jsonb("options").$type<string[]>(),
    answerKey: jsonb("answer_key").$type<Record<string, unknown>>(),
    marks: integer("marks").notNull().default(1),
    requirementId: uuid("requirement_id").references(() => syllabusRequirements.id),
  },
  (t) => [unique("mock_items_ordinal_unique").on(t.mockExamId, t.ordinal)],
);

export const mockAttempts = pgTable(
  "mock_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    mockExamId: uuid("mock_exam_id")
      .notNull()
      .references(() => mockExams.id, { onDelete: "cascade" }),
    status: attemptStatus("status").notNull().default("in_progress"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    score: integer("score"),
    maxScore: integer("max_score"),
    aiFeedback: jsonb("ai_feedback").$type<Record<string, unknown>>(),
    unofficialAcknowledged: boolean("unofficial_acknowledged").notNull().default(false),
  },
  (t) => [index("mock_attempts_user_idx").on(t.userId)],
);

export const mockAnswers = pgTable(
  "mock_answers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    attemptId: uuid("attempt_id")
      .notNull()
      .references(() => mockAttempts.id, { onDelete: "cascade" }),
    itemId: uuid("item_id")
      .notNull()
      .references(() => mockItems.id, { onDelete: "cascade" }),
    response: jsonb("response").$type<Record<string, unknown>>(),
    awardedMarks: integer("awarded_marks"),
    feedback: text("feedback"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("mock_answers_unique").on(t.attemptId, t.itemId)],
);

/* ---------------------------------------------------------------- progress */

export const progressRecords = pgTable(
  "progress_records",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    lessonId: uuid("lesson_id").references(() => lessons.id, { onDelete: "cascade" }),
    state: progressState("state").notNull().default("not_started"),
    percent: integer("percent").notNull().default(0),
    lastPositionSeconds: integer("last_position_seconds"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("progress_user_lesson_unique").on(t.userId, t.lessonId),
    index("progress_user_course_idx").on(t.userId, t.courseId),
  ],
);

export const tutorMemories = pgTable(
  "tutor_memories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    lessonId: uuid("lesson_id").references(() => lessons.id, { onDelete: "set null" }),
    /** topic | struggle | preference | goal */
    kind: text("kind").notNull().default("topic"),
    label: text("label").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("tutor_memories_user_idx").on(t.userId, t.lastSeenAt)],
);

export const lessonNotes = pgTable(
  "lesson_notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    lessonId: uuid("lesson_id")
      .notNull()
      .references(() => lessons.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("lesson_notes_unique").on(t.userId, t.lessonId)],
);

export const lessonBookmarks = pgTable(
  "lesson_bookmarks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    lessonId: uuid("lesson_id")
      .notNull()
      .references(() => lessons.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("lesson_bookmarks_unique").on(t.userId, t.lessonId)],
);

/* ------------------------------------------------------------ certificates */

export const certificates = pgTable(
  "certificates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    familyId: uuid("family_id")
      .notNull()
      .references(() => qualificationFamilies.id),
    instrumentId: uuid("instrument_id").references(() => instruments.id),
    levelId: uuid("level_id")
      .notNull()
      .references(() => levels.id),
    examSessionDate: text("exam_session_date"),
    result: text("result"),
    storagePath: text("storage_path"),
    mimeType: text("mime_type"),
    checksum: text("checksum"),
    status: certificateStatus("status").notNull().default("pending_review"),
    aiSuggestion: jsonb("ai_suggestion").$type<Record<string, unknown>>(),
    uploadedAt: timestamp("uploaded_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [index("certificates_user_idx").on(t.userId), index("certificates_status_idx").on(t.status)],
);

export const certificateReviews = pgTable(
  "certificate_reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    certificateId: uuid("certificate_id")
      .notNull()
      .references(() => certificates.id, { onDelete: "cascade" }),
    reviewerId: uuid("reviewer_id").references(() => users.id),
    actorType: text("actor_type").notNull().default("human"),
    decision: text("decision").notNull(),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("certificate_reviews_cert_idx").on(t.certificateId)],
);

export const gradeEntitlements = pgTable(
  "grade_entitlements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    familyId: uuid("family_id")
      .notNull()
      .references(() => qualificationFamilies.id),
    instrumentId: uuid("instrument_id").references(() => instruments.id),
    levelId: uuid("level_id")
      .notNull()
      .references(() => levels.id),
    source: entitlementSource("source").notNull(),
    status: text("status").notNull().default("active"),
    certificateId: uuid("certificate_id").references(() => certificates.id),
    grantedBy: uuid("granted_by").references(() => users.id),
    grantedAt: timestamp("granted_at", { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [
    unique("grade_entitlements_unique").on(t.userId, t.instrumentId, t.levelId),
    index("grade_entitlements_user_idx").on(t.userId),
  ],
);

/* ------------------------------------------------------------ billing */

export const plans = pgTable(
  "plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    interval: billingInterval("interval").notNull(),
    amountCents: integer("amount_cents").notNull(),
    currency: text("currency").notNull().default("USD"),
    providerPriceId: text("provider_price_id"),
    features: jsonb("features").$type<string[]>(),
    active: boolean("active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("plans_code_unique").on(t.code)],
);

export const subscriptions = pgTable(
  "subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    planId: uuid("plan_id").references(() => plans.id),
    provider: text("provider").notNull().default("stripe"),
    providerCustomerId: text("provider_customer_id"),
    providerSubscriptionId: text("provider_subscription_id"),
    status: subscriptionStatus("status").notNull().default("incomplete"),
    currentPeriodStart: timestamp("current_period_start", { withTimezone: true }),
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
    cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("subscriptions_provider_id_unique").on(t.providerSubscriptionId),
    index("subscriptions_user_idx").on(t.userId),
  ],
);

export const subscriptionEvents = pgTable(
  "subscription_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    subscriptionId: uuid("subscription_id").references(() => subscriptions.id, {
      onDelete: "set null",
    }),
    providerEventId: text("provider_event_id").notNull(),
    type: text("type").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>(),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("subscription_events_provider_id_unique").on(t.providerEventId)],
);

/* --------------------------------------------------------- ai workforce */

export const opsAgentStatus = pgEnum("ops_agent_status", ["planned", "active", "paused"]);
export const opsTaskStatus = pgEnum("ops_task_status", [
  "queued",
  "in_progress",
  "blocked",
  "awaiting_approval",
  "done",
  "failed",
]);

export const opsAgents = pgTable("ops_agents", {
  code: text("code").primaryKey(),
  name: text("name").notNull(),
  department: text("department").notNull(),
  status: opsAgentStatus("status").notNull().default("planned"),
  /** API scopes this employee may use; empty means no application access yet */
  scopes: jsonb("scopes").$type<string[]>().notNull().default([]),
  promptVersion: text("prompt_version").notNull().default("v1"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const opsTasks = pgTable(
  "ops_tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reference: text("reference").notNull(),
    workflow: text("workflow").notNull(),
    title: text("title").notNull(),
    assigneeCode: text("assignee_code").references(() => opsAgents.code, { onDelete: "set null" }),
    status: opsTaskStatus("status").notNull().default("queued"),
    priority: integer("priority").notNull().default(2),
    requiresApproval: boolean("requires_approval").notNull().default(false),
    input: jsonb("input").$type<Record<string, unknown>>(),
    output: jsonb("output").$type<Record<string, unknown>>(),
    blockedReason: text("blocked_reason"),
    createdByLabel: text("created_by_label").notNull().default("system"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("ops_tasks_reference_unique").on(t.reference),
    index("ops_tasks_status_idx").on(t.status, t.priority),
  ],
);

export const opsApprovals = pgTable(
  "ops_approvals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    taskId: uuid("task_id").references(() => opsTasks.id, { onDelete: "cascade" }),
    actionType: text("action_type").notNull(),
    title: text("title").notNull(),
    rationale: text("rationale").notNull(),
    expectedImpact: text("expected_impact"),
    risks: text("risks"),
    costCents: integer("cost_cents"),
    status: text("status").notNull().default("pending"),
    requestedBy: text("requested_by").notNull(),
    decidedBy: uuid("decided_by").references(() => users.id, { onDelete: "set null" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decisionNote: text("decision_note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ops_approvals_status_idx").on(t.status, t.createdAt)],
);

/* ------------------------------------------------------ flags & governance */

export const featureFlags = pgTable("feature_flags", {
  key: text("key").primaryKey(),
  enabled: boolean("enabled").notNull().default(false),
  description: text("description"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    actorAgentKeyId: uuid("actor_agent_key_id"),
    actorLabel: text("actor_label"),
    action: text("action").notNull(),
    targetType: text("target_type"),
    targetId: text("target_id"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    ip: text("ip"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_logs_created_idx").on(t.createdAt), index("audit_logs_action_idx").on(t.action)],
);

export const agentApiKeys = pgTable(
  "agent_api_keys",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    agentName: text("agent_name").notNull(),
    keyPrefix: text("key_prefix").notNull(),
    keyHash: text("key_hash").notNull(),
    scopes: text("scopes").array().notNull(),
    rateLimitPerMinute: integer("rate_limit_per_minute").notNull().default(60),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("agent_api_keys_prefix_unique").on(t.keyPrefix)],
);

export const agentWebhookEndpoints = pgTable("agent_webhook_endpoints", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  url: text("url").notNull(),
  secret: text("secret").notNull(),
  events: text("events").array().notNull(),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const agentEvents = pgTable(
  "agent_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    type: text("type").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    endpointId: uuid("endpoint_id").references(() => agentWebhookEndpoints.id, {
      onDelete: "cascade",
    }),
    status: text("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
  },
  (t) => [index("agent_events_status_idx").on(t.status)],
);
