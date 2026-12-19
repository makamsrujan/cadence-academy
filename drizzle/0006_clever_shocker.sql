CREATE TYPE "public"."repertoire_rights_status" AS ENUM('external_purchase', 'external_link', 'public_domain', 'licensed', 'unavailable');--> statement-breakpoint
CREATE TYPE "public"."requirement_review_status" AS ENUM('unreviewed', 'educator_approved', 'flagged');--> statement-breakpoint
CREATE TABLE "repertoire_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"document_id" uuid NOT NULL,
	"family_id" uuid NOT NULL,
	"instrument_id" uuid,
	"level_id" uuid NOT NULL,
	"requirement_id" uuid,
	"entry_number" integer NOT NULL,
	"title" text NOT NULL,
	"composer" text NOT NULL,
	"arranger" text,
	"source_book" text,
	"publisher_code" text,
	"list_label" text,
	"is_duet" boolean DEFAULT false NOT NULL,
	"restrictions" text,
	"teaching_topics" jsonb,
	"techniques" jsonb,
	"interpretation_notes" text,
	"rights_status" "repertoire_rights_status" DEFAULT 'external_purchase' NOT NULL,
	"external_url" text,
	"page_ref" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "repertoire_entries_identity_unique" UNIQUE("document_id","level_id","entry_number")
);
--> statement-breakpoint
ALTER TABLE "syllabus_documents" ADD COLUMN "document_type" text DEFAULT 'syllabus' NOT NULL;--> statement-breakpoint
ALTER TABLE "syllabus_documents" ADD COLUMN "last_checked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "syllabus_documents" ADD COLUMN "page_count" integer;--> statement-breakpoint
ALTER TABLE "syllabus_documents" ADD COLUMN "supersedes_document_id" uuid;--> statement-breakpoint
ALTER TABLE "syllabus_documents" ADD COLUMN "corrections" text;--> statement-breakpoint
ALTER TABLE "syllabus_requirements" ADD COLUMN "category" text DEFAULT 'other' NOT NULL;--> statement-breakpoint
ALTER TABLE "syllabus_requirements" ADD COLUMN "is_official" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "syllabus_requirements" ADD COLUMN "learning_objectives" jsonb;--> statement-breakpoint
ALTER TABLE "syllabus_requirements" ADD COLUMN "teaching_prerequisites" jsonb;--> statement-breakpoint
ALTER TABLE "syllabus_requirements" ADD COLUMN "teaching_notes" text;--> statement-breakpoint
ALTER TABLE "syllabus_requirements" ADD COLUMN "demo_requirements" jsonb;--> statement-breakpoint
ALTER TABLE "syllabus_requirements" ADD COLUMN "practice_guidance" text;--> statement-breakpoint
ALTER TABLE "syllabus_requirements" ADD COLUMN "mock_activity" text;--> statement-breakpoint
ALTER TABLE "syllabus_requirements" ADD COLUMN "review_status" "requirement_review_status" DEFAULT 'unreviewed' NOT NULL;--> statement-breakpoint
ALTER TABLE "syllabus_requirements" ADD COLUMN "reviewed_by" uuid;--> statement-breakpoint
ALTER TABLE "syllabus_requirements" ADD COLUMN "reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "syllabus_revisions" ADD COLUMN "revision_type" text DEFAULT 'correction' NOT NULL;--> statement-breakpoint
ALTER TABLE "syllabus_revisions" ADD COLUMN "affected_requirement_ids" uuid[];--> statement-breakpoint
ALTER TABLE "syllabus_revisions" ADD COLUMN "applied_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "repertoire_entries" ADD CONSTRAINT "repertoire_entries_document_id_syllabus_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."syllabus_documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repertoire_entries" ADD CONSTRAINT "repertoire_entries_family_id_qualification_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."qualification_families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repertoire_entries" ADD CONSTRAINT "repertoire_entries_instrument_id_instruments_id_fk" FOREIGN KEY ("instrument_id") REFERENCES "public"."instruments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repertoire_entries" ADD CONSTRAINT "repertoire_entries_level_id_levels_id_fk" FOREIGN KEY ("level_id") REFERENCES "public"."levels"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repertoire_entries" ADD CONSTRAINT "repertoire_entries_requirement_id_syllabus_requirements_id_fk" FOREIGN KEY ("requirement_id") REFERENCES "public"."syllabus_requirements"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "repertoire_entries_level_idx" ON "repertoire_entries" USING btree ("instrument_id","level_id");--> statement-breakpoint
ALTER TABLE "syllabus_requirements" ADD CONSTRAINT "syllabus_requirements_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resource_links" ADD CONSTRAINT "resource_links_unique" UNIQUE("resource_id","target_type","target_id");