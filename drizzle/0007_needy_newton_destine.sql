CREATE TABLE "tutor_memories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"lesson_id" uuid,
	"kind" text DEFAULT 'topic' NOT NULL,
	"label" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "student_profiles" ADD COLUMN "ai_tutor_consent" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "student_profiles" ADD COLUMN "voice_input_consent" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "tutor_memories" ADD CONSTRAINT "tutor_memories_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tutor_memories" ADD CONSTRAINT "tutor_memories_lesson_id_lessons_id_fk" FOREIGN KEY ("lesson_id") REFERENCES "public"."lessons"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tutor_memories_user_idx" ON "tutor_memories" USING btree ("user_id","last_seen_at");