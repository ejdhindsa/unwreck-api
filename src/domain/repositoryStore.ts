export const RepositorySort = {
    Updated: 'updated',
    Commits: 'commits',
} as const;

export type RepositorySortValue = (typeof RepositorySort)[keyof typeof RepositorySort];

export interface ListRepositoriesFilter {
    sort: RepositorySortValue;
    language?: string;
    includeArchived: boolean;
    pinned?: boolean;
}

export interface RepositorySummary {
    id: string;
    slug: string;
    name: string;
    fullName: string;
    description: string | null;
    url: string;
    homepageUrl: string | null;
    defaultBranch: string;
    primaryLanguage: string | null;
    primaryLanguageColor: string | null;
    topics: string[];
    licenseSpdx: string | null;
    starsCount: number;
    forksCount: number;
    openIssuesCount: number;
    totalCommitCount: number;
    mergedPrCount: number;
    isArchived: boolean;
    isPinned: boolean;
    githubCreatedAt: Date;
    githubUpdatedAt: Date;
    pushedAt: Date;
    syncedAt: Date;
}

export interface RepositoryPullRequest {
    id: string;
    number: number;
    title: string;
    body: string | null;
    url: string;
    authorLogin: string | null;
    mergedAt: Date;
    mergeCommitSha: string | null;
    additions: number;
    deletions: number;
    changedFiles: number;
}

export interface RepositoryCommit {
    sha: string;
    messageHeadline: string;
    messageBody: string | null;
    url: string;
    authorName: string;
    authorLogin: string | null;
    additions: number;
    deletions: number;
    committedAt: Date;
}

export interface RepositoryDossier extends RepositorySummary {
    readmeMarkdown: string | null;
    pullRequests: RepositoryPullRequest[];
    commits: RepositoryCommit[];
}

export interface RepositoryStore {
    listRepositories(filter: ListRepositoriesFilter): Promise<RepositorySummary[]>;
    getRepositoryBySlug(slug: string): Promise<RepositoryDossier | null>;
    findCurrentSlugByPreviousSlug(previousSlug: string): Promise<string | null>;
}
