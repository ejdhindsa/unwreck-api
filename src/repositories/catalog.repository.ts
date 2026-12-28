import { and, desc, eq, getTableColumns, type SQL, sql } from 'drizzle-orm';
import type { DbClient } from '../db/client.js';
import { commits, pullRequests, repositories } from '../db/schema/index.js';
import {
    type ListRepositoriesFilter,
    type RepositoryDossier,
    RepositorySort,
    type RepositoryStore,
    type RepositorySummary,
} from '../domain/repositoryStore.js';

const MAX_DOSSIER_PULL_REQUESTS = 10;
const MAX_DOSSIER_COMMITS = 5;

const repositorySummaryColumns = {
    id: repositories.id,
    slug: repositories.slug,
    name: repositories.name,
    fullName: repositories.fullName,
    description: repositories.description,
    url: repositories.url,
    homepageUrl: repositories.homepageUrl,
    defaultBranch: repositories.defaultBranch,
    primaryLanguage: repositories.primaryLanguage,
    primaryLanguageColor: repositories.primaryLanguageColor,
    topics: repositories.topics,
    licenseSpdx: repositories.licenseSpdx,
    starsCount: repositories.starsCount,
    forksCount: repositories.forksCount,
    openIssuesCount: repositories.openIssuesCount,
    totalCommitCount: repositories.totalCommitCount,
    mergedPrCount: repositories.mergedPrCount,
    isArchived: repositories.isArchived,
    isPinned: repositories.isPinned,
    githubCreatedAt: repositories.githubCreatedAt,
    githubUpdatedAt: repositories.githubUpdatedAt,
    pushedAt: repositories.pushedAt,
    syncedAt: repositories.syncedAt,
};

const { repositoryId: _pullRequestRepositoryId, ...pullRequestColumns } =
    getTableColumns(pullRequests);
const { repositoryId: _commitRepositoryId, ...commitColumns } = getTableColumns(commits);

export function createRepositoryStore(db: DbClient['db']): RepositoryStore {
    function listRepositories(filter: ListRepositoriesFilter): Promise<RepositorySummary[]> {
        const conditions: SQL[] = [];

        if (!filter.includeArchived) {
            conditions.push(eq(repositories.isArchived, false));
        }

        if (filter.pinned !== undefined) {
            conditions.push(eq(repositories.isPinned, filter.pinned));
        }

        const trimmedLanguage = filter.language?.trim();
        if (trimmedLanguage) {
            conditions.push(
                sql`lower(${repositories.primaryLanguage}) = ${trimmedLanguage.toLowerCase()}`,
            );
        }

        const orderBy =
            filter.sort === RepositorySort.Commits
                ? [desc(repositories.totalCommitCount), desc(repositories.pushedAt)]
                : [desc(repositories.pushedAt)];

        return db
            .select(repositorySummaryColumns)
            .from(repositories)
            .where(conditions.length > 0 ? and(...conditions) : undefined)
            .orderBy(...orderBy);
    }

    async function getRepositoryBySlug(slug: string): Promise<RepositoryDossier | null> {
        const [repo] = await db
            .select({ ...repositorySummaryColumns, readmeMarkdown: repositories.readmeMarkdown })
            .from(repositories)
            .where(eq(repositories.slug, slug))
            .limit(1);

        if (!repo) return null;

        const [repoPullRequests, repoCommits] = await Promise.all([
            db
                .select(pullRequestColumns)
                .from(pullRequests)
                .where(eq(pullRequests.repositoryId, repo.id))
                .orderBy(desc(pullRequests.mergedAt))
                .limit(MAX_DOSSIER_PULL_REQUESTS),
            db
                .select(commitColumns)
                .from(commits)
                .where(eq(commits.repositoryId, repo.id))
                .orderBy(desc(commits.committedAt))
                .limit(MAX_DOSSIER_COMMITS),
        ]);

        return {
            ...repo,
            pullRequests: repoPullRequests,
            commits: repoCommits,
        };
    }

    async function findCurrentSlugByPreviousSlug(previousSlug: string): Promise<string | null> {
        const [match] = await db
            .select({ slug: repositories.slug })
            .from(repositories)
            .where(sql`${previousSlug} = ANY(${repositories.previousSlugs})`)
            .orderBy(desc(repositories.pushedAt))
            .limit(1);
        return match?.slug ?? null;
    }

    return {
        listRepositories,
        getRepositoryBySlug,
        findCurrentSlugByPreviousSlug,
    };
}
