import type { GitHubClient, GitHubClientOptions } from '../../domain/githubClient.js';
import type {
    DiscoveredCommit,
    DiscoveredPullRequest,
    DiscoveredRepository,
    RepositoryActivity,
} from '../../domain/repository.js';
import { GitHubApiError, GitHubErrorCode, type GitHubErrorCodeValue } from './errors.js';
import {
    LIST_REPOSITORIES_QUERY,
    type ListRepositoriesData,
    type RawCommitNode,
    type RawPullRequestNode,
    type RawRepositoryNode,
    REPOSITORY_ACTIVITY_QUERY,
    type RepositoryActivityData,
} from './githubGraphQl.queries.js';

const GITHUB_GRAPHQL_URL = 'https://api.github.com/graphql';
const REQUEST_TIMEOUT_MS = 15_000;
const REPOS_PAGE_SIZE = 50;
const COMMIT_LIMIT = 5;
const PR_FETCH_LIMIT = 30;
const PR_KEEP_LIMIT = 10;
const GITHUB_REST_API_URL = 'https://api.github.com';
const GITHUB_API_VERSION = '2022-11-28';
const GITHUB_RAW_ACCEPT = 'application/vnd.github.raw+json';

interface GraphQlResponse<T> {
    data?: T;
    errors?: Array<{ message: string }>;
}

function classifyHttpError(response: Response): GitHubErrorCodeValue {
    if (response.status === 401) {
        return GitHubErrorCode.Unauthorized;
    }

    const isRateLimited =
        response.status === 429 ||
        (response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0');

    if (isRateLimited) {
        return GitHubErrorCode.RateLimited;
    }

    return GitHubErrorCode.HttpError;
}

function parseRateLimitRemaining(response: Response): number | null {
    const header = response.headers.get('x-ratelimit-remaining');
    if (header === null || header.trim() === '') {
        return null;
    }

    const parsed = Number(header);
    return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
}

function normalizeOptionalText(value: string | null): string | null {
    const trimmed = value?.trim();
    return trimmed ? trimmed : null;
}

function normalizeLicenseSpdx(spdxId: string | null | undefined): string | null {
    const trimmed = spdxId?.trim();
    if (!trimmed || trimmed === 'NOASSERTION') {
        return null;
    }
    return trimmed;
}

function mapRepository(raw: RawRepositoryNode): DiscoveredRepository {
    const topics = (raw.repositoryTopics.nodes ?? [])
        .map((node) => node?.topic.name)
        .filter((topic): topic is string => Boolean(topic));

    return {
        id: raw.id,
        name: raw.name,
        fullName: raw.nameWithOwner,
        description: normalizeOptionalText(raw.description),
        url: raw.url,
        homepageUrl: normalizeOptionalText(raw.homepageUrl),
        defaultBranch: raw.defaultBranchRef?.name ?? null,
        defaultBranchSha: raw.defaultBranchRef?.target?.oid ?? null,
        primaryLanguage: raw.primaryLanguage?.name ?? null,
        primaryLanguageColor: raw.primaryLanguage?.color ?? null,
        mergedPrCount: raw.pullRequests.totalCount,
        topics,
        licenseSpdx: normalizeLicenseSpdx(raw.licenseInfo?.spdxId),
        starsCount: raw.stargazerCount,
        forksCount: raw.forkCount,
        openIssuesCount: raw.issues.totalCount,
        totalCommitCount: raw.defaultBranchRef?.target?.history?.totalCount ?? 0,
        isFork: raw.isFork,
        isTemplate: raw.isTemplate,
        isArchived: raw.isArchived,
        githubCreatedAt: new Date(raw.createdAt),
        githubUpdatedAt: new Date(raw.updatedAt),
        pushedAt: raw.pushedAt ? new Date(raw.pushedAt) : null,
    };
}

function mapCommit(raw: RawCommitNode): DiscoveredCommit {
    return {
        sha: raw.oid,
        messageHeadline: raw.messageHeadline,
        messageBody: normalizeOptionalText(raw.messageBody),
        url: raw.url,
        authorName: normalizeOptionalText(raw.author?.name ?? null) ?? 'Unknown',
        authorLogin: raw.author?.user?.login ?? null,
        additions: raw.additions,
        deletions: raw.deletions,
        committedAt: new Date(raw.committedDate),
    };
}

function mapPullRequest(raw: RawPullRequestNode): DiscoveredPullRequest | null {
    if (!raw.mergedAt) {
        return null;
    }

    return {
        id: raw.id,
        number: raw.number,
        title: raw.title,
        url: raw.url,
        authorLogin: raw.author?.login ?? null,
        body: normalizeOptionalText(raw.body),
        changedFiles: raw.changedFiles,
        mergedAt: new Date(raw.mergedAt),
        mergeCommitSha: raw.mergeCommit?.oid ?? null,
        additions: raw.additions,
        deletions: raw.deletions,
    };
}

export function createGitHubClient({
    token,
    username,
    fetchImpl = fetch,
}: GitHubClientOptions): GitHubClient {
    let graphQlRateLimitRemaining: number | null = null;
    let restApiRateLimitRemaining: number | null = null;

    async function executeGraphQl<T>(
        query: string,
        variables?: Record<string, unknown>,
    ): Promise<T> {
        const response = await fetchImpl(GITHUB_GRAPHQL_URL, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
                'User-Agent': 'unwreck-api',
            },
            body: JSON.stringify({ query, variables }),
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });

        const remaining = parseRateLimitRemaining(response);
        if (remaining !== null) {
            graphQlRateLimitRemaining = remaining;
        }

        if (!response.ok) {
            const responseBody = await response.text();
            const code = classifyHttpError(response);

            throw new GitHubApiError(
                code,
                `GitHub GraphQL request failed (${response.status})${responseBody ? `: ${responseBody}` : ''}`,
                { status: response.status },
            );
        }

        const payload = (await response.json()) as GraphQlResponse<T>;

        if (payload.errors?.length) {
            const message = payload.errors.map((error) => error.message).join('; ');
            throw new GitHubApiError(
                GitHubErrorCode.GraphQlError,
                `GitHub GraphQL error: ${message}`,
            );
        }

        if (payload.data === undefined || payload.data === null) {
            throw new GitHubApiError(
                GitHubErrorCode.EmptyResponse,
                'GitHub GraphQL response contained no data',
            );
        }

        return payload.data;
    }

    async function listRepositories(): Promise<DiscoveredRepository[]> {
        const repositories: DiscoveredRepository[] = [];
        let cursor: string | null = null;

        while (true) {
            const data: ListRepositoriesData = await executeGraphQl<ListRepositoriesData>(
                LIST_REPOSITORIES_QUERY,
                {
                    login: username,
                    pageSize: REPOS_PAGE_SIZE,
                    cursor,
                },
            );

            if (!data.user) {
                throw new GitHubApiError(
                    GitHubErrorCode.EmptyResponse,
                    `GitHub user "${username}" was not found`,
                );
            }

            const { nodes, pageInfo } = data.user.repositories;
            for (const node of nodes ?? []) {
                if (node) {
                    repositories.push(mapRepository(node));
                }
            }

            if (!pageInfo.hasNextPage || !pageInfo.endCursor) {
                break;
            }

            cursor = pageInfo.endCursor;
        }

        return repositories;
    }

    async function getRepositoryActivity(owner: string, repo: string): Promise<RepositoryActivity> {
        const data = await executeGraphQl<RepositoryActivityData>(REPOSITORY_ACTIVITY_QUERY, {
            owner,
            name: repo,
            commitLimit: COMMIT_LIMIT,
            prFetchLimit: PR_FETCH_LIMIT,
        });

        if (!data.repository) {
            throw new GitHubApiError(
                GitHubErrorCode.EmptyResponse,
                `GitHub repository ${owner}/${repo} was not found`,
            );
        }

        const commitNodes = data.repository.defaultBranchRef?.target?.history?.nodes ?? [];
        const commits = commitNodes
            .filter((node): node is RawCommitNode => node !== null)
            .map(mapCommit);

        const pullRequests = (data.repository.pullRequests.nodes ?? [])
            .filter((node): node is RawPullRequestNode => node !== null)
            .map(mapPullRequest)
            .filter((pr): pr is DiscoveredPullRequest => pr !== null)
            .sort((a, b) => b.mergedAt.getTime() - a.mergedAt.getTime())
            .slice(0, PR_KEEP_LIMIT);

        return { pullRequests, commits };
    }

    async function getRepositoryReadme(owner: string, repo: string): Promise<string | null> {
        const readmeUrl = `${GITHUB_REST_API_URL}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/readme`;
        const response = await fetchImpl(readmeUrl, {
            method: 'GET',
            headers: {
                Authorization: `Bearer ${token}`,
                Accept: GITHUB_RAW_ACCEPT,
                'X-GitHub-Api-Version': GITHUB_API_VERSION,
                'User-Agent': 'unwreck-api',
            },
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });

        const remaining = parseRateLimitRemaining(response);
        if (remaining !== null) {
            restApiRateLimitRemaining = remaining;
        }
        if (response.status === 404) {
            return null;
        }
        if (!response.ok) {
            const responseBody = await response.text();
            const code = classifyHttpError(response);

            throw new GitHubApiError(
                code,
                `GitHub REST README request failed (${response.status})${responseBody ? `: ${responseBody}` : ''}`,
                { status: response.status },
            );
        }

        const content = await response.text();

        if (content.trim() === '') return null;

        return content;
    }

    return {
        listRepositories,
        getRepositoryActivity,
        getRateLimitRemaining: () => {
            if (graphQlRateLimitRemaining === null) return restApiRateLimitRemaining;
            if (restApiRateLimitRemaining === null) return graphQlRateLimitRemaining;
            return Math.min(restApiRateLimitRemaining, graphQlRateLimitRemaining);
        },
        getRepositoryReadme,
    };
}
