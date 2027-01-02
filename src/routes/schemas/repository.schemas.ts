import { z } from 'zod';
import type { RepositorySummary } from '../../domain/repositoryStore.js';
import { stripInternalSyncTopics } from '../../services/sync/syncRules.js';

export const repositorySummarySchema = z.object({
    id: z.string(),
    slug: z.string(),
    name: z.string(),
    fullName: z.string(),
    description: z.string().nullable(),
    url: z.string(),
    homepageUrl: z.string().nullable(),
    defaultBranch: z.string(),
    primaryLanguage: z.string().nullable(),
    primaryLanguageColor: z.string().nullable(),
    topics: z.array(z.string()),
    licenseSpdx: z.string().nullable(),
    starsCount: z.number().int(),
    forksCount: z.number().int(),
    openIssuesCount: z.number().int(),
    totalCommitCount: z.number().int(),
    mergedPrCount: z.number().int(),
    isArchived: z.boolean(),
    isPinned: z.boolean(),
    githubCreatedAt: z.iso.datetime(),
    githubUpdatedAt: z.iso.datetime(),
    pushedAt: z.iso.datetime(),
    syncedAt: z.iso.datetime(),
});

export function serializeRepositorySummary(repo: RepositorySummary) {
    return {
        ...repo,
        topics: stripInternalSyncTopics(repo.topics),
        githubCreatedAt: repo.githubCreatedAt.toISOString(),
        githubUpdatedAt: repo.githubUpdatedAt.toISOString(),
        pushedAt: repo.pushedAt.toISOString(),
        syncedAt: repo.syncedAt.toISOString(),
    };
}
