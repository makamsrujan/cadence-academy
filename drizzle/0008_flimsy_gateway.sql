CREATE TYPE "public"."ops_agent_status" AS ENUM('planned', 'active', 'paused');--> statement-breakpoint
CREATE TYPE "public"."ops_task_status" AS ENUM('queued', 'in_progress', 'blocked', 'awaiting_approval', 'done', 'failed');--> statement-breakpoint
CREATE TABLE "ops_agents" (
	"code" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"department" text NOT NULL,
	"status" "ops_agent_status" DEFAULT 'planned' NOT NULL,
	"scopes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"prompt_version" text DEFAULT 'v1' NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ops_approvals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"task_id" uuid,
	"action_type" text NOT NULL,
	"title" text NOT NULL,
	"rationale" text NOT NULL,
	"expected_impact" text,
	"risks" text,
	"cost_cents" integer,
	"status" text DEFAULT 'pending' NOT NULL,
	"requested_by" text NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"decision_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ops_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference" text NOT NULL,
	"workflow" text NOT NULL,
	"title" text NOT NULL,
	"assignee_code" text,
	"status" "ops_task_status" DEFAULT 'queued' NOT NULL,
	"priority" integer DEFAULT 2 NOT NULL,
	"requires_approval" boolean DEFAULT false NOT NULL,
	"input" jsonb,
	"output" jsonb,
	"blocked_reason" text,
	"created_by_label" text DEFAULT 'system' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ops_tasks_reference_unique" UNIQUE("reference")
);
--> statement-breakpoint
ALTER TABLE "ops_approvals" ADD CONSTRAINT "ops_approvals_task_id_ops_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."ops_tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops_approvals" ADD CONSTRAINT "ops_approvals_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops_tasks" ADD CONSTRAINT "ops_tasks_assignee_code_ops_agents_code_fk" FOREIGN KEY ("assignee_code") REFERENCES "public"."ops_agents"("code") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ops_approvals_status_idx" ON "ops_approvals" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "ops_tasks_status_idx" ON "ops_tasks" USING btree ("status","priority");