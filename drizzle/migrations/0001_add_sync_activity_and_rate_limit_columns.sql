ALTER TABLE "commits" ADD COLUMN "message_body" text;--> statement-breakpoint
ALTER TABLE "commits" ADD COLUMN "additions" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "commits" ADD COLUMN "deletions" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "pull_requests" ADD COLUMN "body" text;--> statement-breakpoint
ALTER TABLE "pull_requests" ADD COLUMN "merge_commit_sha" text;--> statement-breakpoint
ALTER TABLE "pull_requests" ADD COLUMN "changed_files" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "sync_runs" ADD COLUMN "github_rate_remaining" integer;--> statement-breakpoint
ALTER TABLE "repositories" ADD COLUMN "merged_pr_count" integer DEFAULT 0 NOT NULL;