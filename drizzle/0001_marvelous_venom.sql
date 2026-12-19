ALTER TABLE "mock_exams" ALTER COLUMN "course_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "mock_exams" ADD COLUMN "is_sample" boolean DEFAULT false NOT NULL;