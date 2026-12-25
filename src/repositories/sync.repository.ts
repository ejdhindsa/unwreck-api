import { and, eq, notInArray, sql } from 'drizzle-orm';
import type { DbClient } from '../db/client.js';
import type { SyncTriggerValue } from '../db/schema/enums.js';
import {
    commits,
    pullRequests,
    repositories,
    SyncRunStatus,
    syncRuns,
} from '../db/schema/index.js';
import type { RepositoryActivity } from '../domain/repository.js';
import type {
    RepositoryUpsertInput,
    SyncRunCompletionInput,
    SyncStore,
} from '../domain/syncStore.js';
import { resolvePreviousSlugs } from '../services/sync/syncRules.js';

export function createSyncStore(db: DbClient['db']): SyncStore {
    async function createSyncRun(trigger: SyncTriggerValue) {
        const [created] = await db
            .insert(syncRuns)
            .values({
                status: SyncRunStatus.Running,
                trigger,
            })
            .returning({ id: syncRuns.id });

        if (!created) {
            throw new Error('Error inserting a sync run to the database');
        }

        return created.id;
    }

    async function completeSyncRun(runId: number, input: SyncRunCompletionInput) {
        try {
            await db
                .update(syncRuns)
                .set({
                    status: input.status,
                    finishedAt: new Date(),
                    reposScanned: input.reposScanned,
                    reposUpserted: input.reposUpserted,
                    reposSkipped: input.reposSkipped,
                    reposPurged: input.reposPurged,
                    githubRateRemaining: input.githubRateRemaining,
                    errorMessage: input.errorMessage,
                })
                .where(eq(syncRuns.id, runId));
        } catch (error) {
            throw new Error(`An error occurred while finishing the sync run: ${error}`, {
                cause: error,
            });
        }
    }

    async function upsertRepositoryWithActivity(
        repo: RepositoryUpsertInput,
        activity: RepositoryActivity,
    ) {
        await db.transaction(async (tx) => {
            const syncedAt = new Date();

            const [existing] = await tx
                .select({
                    slug: repositories.slug,
                    previousSlugs: repositories.previousSlugs,
                })
                .from(repositories)
                .where(eq(repositories.id, repo.id))
                .limit(1);

            const previousSlugs = existing
                ? resolvePreviousSlugs(existing.slug, existing.previousSlugs, repo.slug)
                : [];

            const repoFields = {
                slug: repo.slug,
                previousSlugs,
                name: repo.name,
                fullName: repo.fullName,
                description: repo.description,
                url: repo.url,
                homepageUrl: repo.homepageUrl,
                defaultBranch: repo.defaultBranch,
                defaultBranchSha: repo.defaultBranchSha,
                primaryLanguage: repo.primaryLanguage,
                primaryLanguageColor: repo.primaryLanguageColor,
                topics: repo.topics,
                licenseSpdx: repo.licenseSpdx,
                starsCount: repo.starsCount,
                forksCount: repo.forksCount,
                openIssuesCount: repo.openIssuesCount,
                totalCommitCount: repo.totalCommitCount,
                mergedPrCount: repo.mergedPrCount,
                isArchived: repo.isArchived,
                isPinned: repo.isPinned,
                readmeMarkdown: repo.readmeMarkdown,
                githubCreatedAt: repo.githubCreatedAt,
                githubUpdatedAt: repo.githubUpdatedAt,
                pushedAt: repo.pushedAt,
                syncedAt,
            };

            await tx
                .insert(repositories)
                .values({
                    id: repo.id,
                    ...repoFields,
                })
                .onConflictDoUpdate({
                    target: repositories.id,
                    set: repoFields,
                });

            if (activity.pullRequests.length === 0) {
                await tx.delete(pullRequests).where(eq(pullRequests.repositoryId, repo.id));
            } else {
                const prRows = activity.pullRequests.map((pr) => ({
                    id: pr.id,
                    repositoryId: repo.id,
                    number: pr.number,
                    title: pr.title,
                    body: pr.body,
                    url: pr.url,
                    authorLogin: pr.authorLogin,
                    mergedAt: pr.mergedAt,
                    mergeCommitSha: pr.mergeCommitSha,
                    additions: pr.additions,
                    deletions: pr.deletions,
                    changedFiles: pr.changedFiles,
                }));

                await tx
                    .insert(pullRequests)
                    .values(prRows)
                    .onConflictDoUpdate({
                        target: pullRequests.id,
                        set: {
                            number: sql`excluded.number`,
                            title: sql`excluded.title`,
                            body: sql`excluded.body`,
                            url: sql`excluded.url`,
                            authorLogin: sql`excluded.author_login`,
                            mergedAt: sql`excluded.merged_at`,
                            mergeCommitSha: sql`excluded.merge_commit_sha`,
                            additions: sql`excluded.additions`,
                            deletions: sql`excluded.deletions`,
                            changedFiles: sql`excluded.changed_files`,
                        },
                    });

                const prIds = activity.pullRequests.map((pr) => pr.id);
                await tx
                    .delete(pullRequests)
                    .where(
                        and(
                            eq(pullRequests.repositoryId, repo.id),
                            notInArray(pullRequests.id, prIds),
                        ),
                    );
            }

            if (activity.commits.length === 0) {
                await tx.delete(commits).where(eq(commits.repositoryId, repo.id));
            } else {
                const commitRows = activity.commits.map((commit) => ({
                    repositoryId: repo.id,
                    sha: commit.sha,
                    messageHeadline: commit.messageHeadline,
                    messageBody: commit.messageBody,
                    url: commit.url,
                    authorName: commit.authorName,
                    authorLogin: commit.authorLogin,
                    additions: commit.additions,
                    deletions: commit.deletions,
                    committedAt: commit.committedAt,
                }));

                await tx
                    .insert(commits)
                    .values(commitRows)
                    .onConflictDoUpdate({
                        target: [commits.repositoryId, commits.sha],
                        set: {
                            messageHeadline: sql`excluded.message_headline`,
                            messageBody: sql`excluded.message_body`,
                            url: sql`excluded.url`,
                            authorName: sql`excluded.author_name`,
                            authorLogin: sql`excluded.author_login`,
                            additions: sql`excluded.additions`,
                            deletions: sql`excluded.deletions`,
                            committedAt: sql`excluded.committed_at`,
                        },
                    });

                const commitShas = activity.commits.map((commit) => commit.sha);
                await tx
                    .delete(commits)
                    .where(
                        and(eq(commits.repositoryId, repo.id), notInArray(commits.sha, commitShas)),
                    );
            }
        });
    }

    async function purgeRepositoriesNotIn(activeRepositoryIds: readonly string[]): Promise<number> {
        if (activeRepositoryIds.length === 0) {
            const deleted = await db.delete(repositories).returning({ id: repositories.id });
            return deleted.length;
        }

        const deleted = await db
            .delete(repositories)
            .where(notInArray(repositories.id, [...activeRepositoryIds]))
            .returning({ id: repositories.id });
        return deleted.length;
    }

    return {
        createSyncRun,
        completeSyncRun,
        upsertRepositoryWithActivity,
        purgeRepositoriesNotIn,
    };
}
