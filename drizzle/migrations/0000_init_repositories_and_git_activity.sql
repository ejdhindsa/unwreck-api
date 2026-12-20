CREATE TABLE "commits" (
	"repository_id" text NOT NULL,
	"sha" text NOT NULL,
	"message_headline" text NOT NULL,
	"url" text NOT NULL,
	"author_name" text NOT NULL,
	"author_login" text,
	"committed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "commits_pk" PRIMARY KEY("repository_id","sha")
);
--> statement-breakpoint
CREATE TABLE "pull_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"repository_id" text NOT NULL,
	"number" integer NOT NULL,
	"title" text NOT NULL,
	"url" text NOT NULL,
	"author_login" text,
	"merged_at" timestamp with time zone NOT NULL,
	"additions" integer DEFAULT 0 NOT NULL,
	"deletions" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sync_runs" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "sync_runs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"status" text NOT NULL,
	"trigger" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"repos_scanned" integer DEFAULT 0 NOT NULL,
	"repos_upserted" integer DEFAULT 0 NOT NULL,
	"repos_skipped" integer DEFAULT 0 NOT NULL,
	"repos_purged" integer DEFAULT 0 NOT NULL,
	"error_message" text,
	CONSTRAINT "sync_runs_status_chk" CHECK ("sync_runs"."status" IN ('running', 'succeeded', 'failed')),
	CONSTRAINT "sync_runs_trigger_chk" CHECK ("sync_runs"."trigger" IN ('scheduled', 'cli'))
);
--> statement-breakpoint
CREATE TABLE "repositories" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"previous_slugs" text[] DEFAULT '{}' NOT NULL,
	"name" text NOT NULL,
	"full_name" text NOT NULL,
	"description" text,
	"url" text NOT NULL,
	"homepage_url" text,
	"default_branch" text NOT NULL,
	"default_branch_sha" text NOT NULL,
	"primary_language" text,
	"primary_language_color" text,
	"topics" text[] DEFAULT '{}' NOT NULL,
	"license_spdx" text,
	"stars_count" integer DEFAULT 0 NOT NULL,
	"forks_count" integer DEFAULT 0 NOT NULL,
	"open_issues_count" integer DEFAULT 0 NOT NULL,
	"total_commit_count" integer DEFAULT 0 NOT NULL,
	"is_archived" boolean DEFAULT false NOT NULL,
	"is_pinned" boolean DEFAULT false NOT NULL,
	"readme_markdown" text,
	"github_created_at" timestamp with time zone NOT NULL,
	"github_updated_at" timestamp with time zone NOT NULL,
	"pushed_at" timestamp with time zone NOT NULL,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "repositories_slug_lowercase_chk" CHECK ("repositories"."slug" = lower("repositories"."slug"))
);
--> statement-breakpoint
ALTER TABLE "commits" ADD CONSTRAINT "commits_repository_id_repositories_id_fk" FOREIGN KEY ("repository_id") REFERENCES "public"."repositories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pull_requests" ADD CONSTRAINT "pull_requests_repository_id_repositories_id_fk" FOREIGN KEY ("repository_id") REFERENCES "public"."repositories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "commits_repo_committed_at_idx" ON "commits" USING btree ("repository_id","committed_at");--> statement-breakpoint
CREATE UNIQUE INDEX "pull_requests_repo_number_uidx" ON "pull_requests" USING btree ("repository_id","number");--> statement-breakpoint
CREATE INDEX "pull_requests_repo_merged_at_idx" ON "pull_requests" USING btree ("repository_id","merged_at");--> statement-breakpoint
CREATE INDEX "sync_runs_started_at_idx" ON "sync_runs" USING btree ("started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "repositories_slug_uidx" ON "repositories" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "repositories_pushed_at_idx" ON "repositories" USING btree ("pushed_at");--> statement-breakpoint
CREATE INDEX "repositories_primary_language_idx" ON "repositories" USING btree ("primary_language");