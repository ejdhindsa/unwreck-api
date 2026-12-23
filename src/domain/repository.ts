export interface DiscoveredRepository {
    id: string;
    name: string;
    fullName: string;
    description: string | null;
    url: string;
    homepageUrl: string | null;
    defaultBranch: string | null;
    defaultBranchSha: string | null;
    primaryLanguage: string | null;
    primaryLanguageColor: string | null;
    mergedPrCount: number;
    topics: string[];
    licenseSpdx: string | null;
    starsCount: number;
    forksCount: number;
    openIssuesCount: number;
    totalCommitCount: number;
    isFork: boolean;
    isTemplate: boolean;
    isArchived: boolean;
    githubCreatedAt: Date;
    githubUpdatedAt: Date;
    pushedAt: Date | null;
}

export interface DiscoveredCommit {
    sha: string;
    messageHeadline: string;
    url: string;
    authorName: string;
    authorLogin: string | null;
    messageBody: string | null;
    additions: number;
    deletions: number;
    committedAt: Date;
}

export interface DiscoveredPullRequest {
    id: string;
    number: number;
    title: string;
    url: string;
    authorLogin: string | null;
    body: string | null;
    changedFiles: number;
    mergedAt: Date;
    mergeCommitSha: string | null;
    additions: number;
    deletions: number;
}

export interface RepositoryActivity {
    pullRequests: DiscoveredPullRequest[];
    commits: DiscoveredCommit[];
}
