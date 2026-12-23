import { sql } from 'drizzle-orm';
import * as p from 'drizzle-orm/pg-core';

export const repositories = p.pgTable(
    'repositories',
    {
        id: p.text('id').primaryKey(),
        slug: p.text('slug').notNull(),
        previousSlugs: p.text('previous_slugs').array().notNull().default([]),
        name: p.text('name').notNull(),
        fullName: p.text('full_name').notNull(),
        description: p.text('description'),
        url: p.text('url').notNull(),
        homepageUrl: p.text('homepage_url'),
        defaultBranch: p.text('default_branch').notNull(),
        defaultBranchSha: p.text('default_branch_sha').notNull(),
        primaryLanguage: p.text('primary_language'),
        primaryLanguageColor: p.text('primary_language_color'),
        topics: p.text('topics').array().notNull().default([]),
        licenseSpdx: p.text('license_spdx'),
        starsCount: p.integer('stars_count').notNull().default(0),
        forksCount: p.integer('forks_count').notNull().default(0),
        openIssuesCount: p.integer('open_issues_count').notNull().default(0),
        totalCommitCount: p.integer('total_commit_count').notNull().default(0),
        mergedPrCount: p.integer('merged_pr_count').notNull().default(0),
        isArchived: p.boolean('is_archived').notNull().default(false),
        isPinned: p.boolean('is_pinned').notNull().default(false),
        readmeMarkdown: p.text('readme_markdown'),
        githubCreatedAt: p.timestamp('github_created_at', { withTimezone: true }).notNull(),
        githubUpdatedAt: p.timestamp('github_updated_at', { withTimezone: true }).notNull(),
        pushedAt: p.timestamp('pushed_at', { withTimezone: true }).notNull(),
        syncedAt: p.timestamp('synced_at', { withTimezone: true }).notNull().defaultNow(),
    },
    (table) => [
        p.uniqueIndex('repositories_slug_uidx').on(table.slug),
        p.check('repositories_slug_lowercase_chk', sql`${table.slug} = lower(${table.slug})`),
        p.index('repositories_pushed_at_idx').on(table.pushedAt),
        p.index('repositories_primary_language_idx').on(table.primaryLanguage),
    ],
);

export type RepositoryRow = typeof repositories.$inferSelect;
export type NewRepositoryRow = typeof repositories.$inferInsert;
