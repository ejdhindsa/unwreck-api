import { sql } from 'drizzle-orm';
import * as p from 'drizzle-orm/pg-core';
import type { SyncRunStatusValue, SyncTriggerValue } from './enums.js';
import { repositories } from './repositories.js';

export const pullRequests = p.pgTable(
    'pull_requests',
    {
        id: p.text('id').primaryKey(),
        repositoryId: p
            .text('repository_id')
            .notNull()
            .references(() => repositories.id, { onDelete: 'cascade' }),
        number: p.integer('number').notNull(),
        title: p.text('title').notNull(),
        body: p.text('body'),
        url: p.text('url').notNull(),
        authorLogin: p.text('author_login'),
        mergedAt: p.timestamp('merged_at', { withTimezone: true }).notNull(),
        mergeCommitSha: p.text('merge_commit_sha'),
        additions: p.integer('additions').notNull().default(0),
        deletions: p.integer('deletions').notNull().default(0),
        changedFiles: p.integer('changed_files').notNull().default(0),
    },
    (table) => [
        p.uniqueIndex('pull_requests_repo_number_uidx').on(table.repositoryId, table.number),
        p.index('pull_requests_repo_merged_at_idx').on(table.repositoryId, table.mergedAt),
    ],
);

export const commits = p.pgTable(
    'commits',
    {
        repositoryId: p
            .text('repository_id')
            .notNull()
            .references(() => repositories.id, { onDelete: 'cascade' }),
        sha: p.text('sha').notNull(),
        messageHeadline: p.text('message_headline').notNull(),
        messageBody: p.text('message_body'),
        url: p.text('url').notNull(),
        authorName: p.text('author_name').notNull(),
        authorLogin: p.text('author_login'),
        additions: p.integer('additions').notNull().default(0),
        deletions: p.integer('deletions').notNull().default(0),
        committedAt: p.timestamp('committed_at', { withTimezone: true }).notNull(),
    },
    (table) => [
        p.primaryKey({ name: 'commits_pk', columns: [table.repositoryId, table.sha] }),
        p.index('commits_repo_committed_at_idx').on(table.repositoryId, table.committedAt),
    ],
);

export const syncRuns = p.pgTable(
    'sync_runs',
    {
        id: p.integer('id').generatedAlwaysAsIdentity().primaryKey(),
        status: p.text('status').$type<SyncRunStatusValue>().notNull(),
        trigger: p.text('trigger').$type<SyncTriggerValue>().notNull(),
        startedAt: p.timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
        finishedAt: p.timestamp('finished_at', { withTimezone: true }),
        reposScanned: p.integer('repos_scanned').notNull().default(0),
        reposUpserted: p.integer('repos_upserted').notNull().default(0),
        reposSkipped: p.integer('repos_skipped').notNull().default(0),
        reposPurged: p.integer('repos_purged').notNull().default(0),
        githubRateRemaining: p.integer('github_rate_remaining'),
        errorMessage: p.text('error_message'),
    },
    (table) => [
        p.index('sync_runs_started_at_idx').on(table.startedAt),
        p.check('sync_runs_status_chk', sql`${table.status} IN ('running', 'succeeded', 'failed')`),
        p.check('sync_runs_trigger_chk', sql`${table.trigger} IN ('scheduled', 'cli')`),
    ],
);

export type PullRequestRow = typeof pullRequests.$inferSelect;
export type NewPullRequestRow = typeof pullRequests.$inferInsert;
export type CommitRow = typeof commits.$inferSelect;
export type NewCommitRow = typeof commits.$inferInsert;
export type SyncRunRow = typeof syncRuns.$inferSelect;
export type NewSyncRunRow = typeof syncRuns.$inferInsert;
