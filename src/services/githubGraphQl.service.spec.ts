import { describe, expect, it, vi } from 'vitest';
import { GitHubApiError, GitHubErrorCode } from './errors.js';
import type {
    RawCommitNode,
    RawPullRequestNode,
    RawRepositoryNode,
} from './githubGraphQl.queries.js';
import { createGitHubClient } from './githubGraphQl.service.js';

function jsonResponse(
    body: unknown,
    options?: { status?: number; headers?: Record<string, string> },
): Response {
    return new Response(JSON.stringify(body), {
        status: options?.status ?? 200,
        headers: {
            'content-type': 'application/json',
            ...options?.headers,
        },
    });
}

function makeRawRepo(overrides: Partial<RawRepositoryNode> = {}): RawRepositoryNode {
    return {
        id: 'R_1',
        name: 'unwreck-api',
        nameWithOwner: 'ejdhindsa/unwreck-api',
        description: 'Backend API',
        url: 'https://github.com/ejdhindsa/unwreck-api',
        homepageUrl: 'https://unwreck.dev',
        defaultBranchRef: {
            name: 'main',
            target: {
                oid: 'abc123',
                history: { totalCount: 42 },
            },
        },
        primaryLanguage: { name: 'TypeScript', color: '#3178c6' },
        repositoryTopics: {
            nodes: [{ topic: { name: 'unwreck-pin' } }, null],
        },
        licenseInfo: { spdxId: 'GPL-3.0' },
        stargazerCount: 3,
        forkCount: 1,
        issues: { totalCount: 2 },
        pullRequests: { totalCount: 7 },
        isFork: false,
        isTemplate: false,
        isArchived: false,
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-10T00:00:00Z',
        pushedAt: '2026-12-12T00:00:00Z',
        ...overrides,
    };
}

function makeRawPr(number: number, mergedAt: string | null): RawPullRequestNode {
    return {
        id: `PR_${number}`,
        number,
        title: `PR #${number}`,
        body: number % 2 === 0 ? `Details for #${number}` : '   ',
        url: `https://github.com/ejdhindsa/unwreck-api/pull/${number}`,
        author: { login: 'ejdhindsa' },
        mergedAt,
        additions: number * 10,
        deletions: number,
        changedFiles: 2,
        mergeCommit: { oid: `sha_${number}` },
    };
}

function makeRawCommit(overrides: Partial<RawCommitNode> = {}): RawCommitNode {
    return {
        oid: 'commit_1',
        messageHeadline: 'feat(sync): add client',
        messageBody: 'Extended description',
        url: 'https://github.com/ejdhindsa/unwreck-api/commit/commit_1',
        additions: 50,
        deletions: 10,
        committedDate: '2026-12-15T12:00:00Z',
        author: {
            name: 'Ekamjot Singh',
            user: { login: 'ejdhindsa' },
        },
        ...overrides,
    };
}

describe('createGitHubClient', () => {
    it('paginates repositories, normalizes GitHub quirks, and tracks remaining rate limit', async () => {
        const fetchImpl = vi
            .fn<typeof fetch>()
            .mockResolvedValueOnce(
                jsonResponse(
                    {
                        data: {
                            user: {
                                repositories: {
                                    pageInfo: { hasNextPage: true, endCursor: 'cursor-1' },
                                    nodes: [
                                        makeRawRepo({
                                            homepageUrl: '   ',
                                            licenseInfo: { spdxId: 'NOASSERTION' },
                                        }),
                                    ],
                                },
                            },
                        },
                    },
                    { headers: { 'x-ratelimit-remaining': '4980' } },
                ),
            )
            .mockResolvedValueOnce(
                jsonResponse(
                    {
                        data: {
                            user: {
                                repositories: {
                                    pageInfo: { hasNextPage: false, endCursor: null },
                                    nodes: [
                                        null,
                                        makeRawRepo({
                                            id: 'R_2',
                                            name: 'empty-repo',
                                            nameWithOwner: 'ejdhindsa/empty-repo',
                                            description: '',
                                            defaultBranchRef: null,
                                            primaryLanguage: null,
                                            licenseInfo: null,
                                            pushedAt: null,
                                        }),
                                    ],
                                },
                            },
                        },
                    },
                    { headers: { 'x-ratelimit-remaining': '4979' } },
                ),
            );

        const client = createGitHubClient({
            token: 'test-token',
            username: 'ejdhindsa',
            fetchImpl,
        });

        const repos = await client.listRepositories();

        expect(fetchImpl).toHaveBeenCalledTimes(2);
        const secondRequestBody = JSON.parse(String(fetchImpl.mock.calls[1]?.[1]?.body));
        expect(secondRequestBody.variables).toMatchObject({
            login: 'ejdhindsa',
            cursor: 'cursor-1',
        });

        expect(repos).toHaveLength(2);
        expect(repos[0]).toMatchObject({
            id: 'R_1',
            homepageUrl: null,
            licenseSpdx: null,
            topics: ['unwreck-pin'],
            mergedPrCount: 7,
            totalCommitCount: 42,
        });
        expect(repos[0]?.githubCreatedAt).toBeInstanceOf(Date);

        expect(repos[1]).toMatchObject({
            id: 'R_2',
            description: null,
            defaultBranch: null,
            defaultBranchSha: null,
            primaryLanguage: null,
            totalCommitCount: 0,
            pushedAt: null,
        });

        expect(client.getRateLimitRemaining()).toBe(4979);
    });

    it('sorts merged PRs by mergedAt descending, caps at 10, and normalizes commits', async () => {
        const unorderedPrs: Array<RawPullRequestNode | null> = [
            makeRawPr(3, '2026-01-03T00:00:00Z'),
            makeRawPr(11, '2026-01-11T00:00:00Z'),
            makeRawPr(1, '2026-01-01T00:00:00Z'),
            makeRawPr(12, '2026-01-12T00:00:00Z'),
            makeRawPr(99, null),
            null,
            makeRawPr(5, '2026-01-05T00:00:00Z'),
            makeRawPr(2, '2026-01-02T00:00:00Z'),
            makeRawPr(8, '2026-01-08T00:00:00Z'),
            makeRawPr(10, '2026-01-10T00:00:00Z'),
            makeRawPr(4, '2026-01-04T00:00:00Z'),
            makeRawPr(9, '2026-01-09T00:00:00Z'),
            makeRawPr(6, '2026-01-06T00:00:00Z'),
            makeRawPr(7, '2026-01-07T00:00:00Z'),
        ];

        const fetchImpl = vi.fn<typeof fetch>().mockResolvedValueOnce(
            jsonResponse({
                data: {
                    repository: {
                        defaultBranchRef: {
                            target: {
                                history: {
                                    nodes: [
                                        makeRawCommit(),
                                        makeRawCommit({
                                            oid: 'commit_2',
                                            messageBody: '   ',
                                            author: null,
                                        }),
                                    ],
                                },
                            },
                        },
                        pullRequests: { nodes: unorderedPrs },
                    },
                },
            }),
        );

        const client = createGitHubClient({
            token: 'test-token',
            username: 'ejdhindsa',
            fetchImpl,
        });

        const activity = await client.getRepositoryActivity('ejdhindsa', 'unwreck-api');

        expect(activity.pullRequests).toHaveLength(10);
        expect(activity.pullRequests.map((pr) => pr.number)).toEqual([
            12, 11, 10, 9, 8, 7, 6, 5, 4, 3,
        ]);
        expect(activity.pullRequests[0]).toMatchObject({
            body: 'Details for #12',
            mergeCommitSha: 'sha_12',
            changedFiles: 2,
        });
        expect(activity.pullRequests[1]?.body).toBeNull();

        expect(activity.commits).toHaveLength(2);
        expect(activity.commits[1]).toMatchObject({
            sha: 'commit_2',
            authorName: 'Unknown',
            authorLogin: null,
            messageBody: null,
        });
    });

    it('returns empty commits when a repository has no default branch', async () => {
        const fetchImpl = vi.fn<typeof fetch>().mockResolvedValueOnce(
            jsonResponse({
                data: {
                    repository: {
                        defaultBranchRef: null,
                        pullRequests: { nodes: [] },
                    },
                },
            }),
        );

        const client = createGitHubClient({
            token: 'test-token',
            username: 'ejdhindsa',
            fetchImpl,
        });

        const activity = await client.getRepositoryActivity('ejdhindsa', 'empty-repo');

        expect(activity).toEqual({ commits: [], pullRequests: [] });
    });

    it('classifies HTTP, rate-limit, GraphQL, and missing-entity errors', async () => {
        const fetchImpl = vi
            .fn<typeof fetch>()
            .mockResolvedValueOnce(jsonResponse({ message: 'Bad credentials' }, { status: 401 }))
            .mockResolvedValueOnce(
                jsonResponse(
                    { message: 'API rate limit exceeded' },
                    { status: 403, headers: { 'x-ratelimit-remaining': '0' } },
                ),
            )
            .mockResolvedValueOnce(jsonResponse({ errors: [{ message: 'Invalid cursor' }] }))
            .mockResolvedValueOnce(jsonResponse({ data: { user: null } }))
            .mockResolvedValueOnce(jsonResponse({ data: { repository: null } }));

        const client = createGitHubClient({
            token: 'test-token',
            username: 'ejdhindsa',
            fetchImpl,
        });

        await expect(client.listRepositories()).rejects.toSatisfy(
            (err) =>
                err instanceof GitHubApiError &&
                err.code === GitHubErrorCode.Unauthorized &&
                err.status === 401,
        );

        await expect(client.listRepositories()).rejects.toMatchObject({
            code: GitHubErrorCode.RateLimited,
            status: 403,
        });
        expect(client.getRateLimitRemaining()).toBe(0);

        await expect(client.listRepositories()).rejects.toMatchObject({
            code: GitHubErrorCode.GraphQlError,
        });

        await expect(client.listRepositories()).rejects.toMatchObject({
            code: GitHubErrorCode.EmptyResponse,
        });

        await expect(
            client.getRepositoryActivity('ejdhindsa', 'missing-repo'),
        ).rejects.toMatchObject({
            code: GitHubErrorCode.EmptyResponse,
        });
    });

    it('fetches raw repository README via REST and preserves content', async () => {
        const readmeBody = '    # Indented Title\n\nBody text.\n';
        const fetchImpl = vi.fn<typeof fetch>().mockResolvedValueOnce(
            new Response(readmeBody, {
                status: 200,
                headers: {
                    'content-type': 'application/vnd.github.raw+json',
                    'x-ratelimit-remaining': '4995',
                },
            }),
        );

        const client = createGitHubClient({
            token: 'test-token',
            username: 'ejdhindsa',
            fetchImpl,
        });

        const readme = await client.getRepositoryReadme('ejdhindsa', 'unwreck-api');

        expect(readme).toBe(readmeBody);
        expect(client.getRateLimitRemaining()).toBe(4995);

        const [url, init] = fetchImpl.mock.calls[0] ?? [];
        expect(url).toBe('https://api.github.com/repos/ejdhindsa/unwreck-api/readme');
        expect(init?.method).toBe('GET');
        expect(init?.headers).toMatchObject({
            Authorization: 'Bearer test-token',
            Accept: 'application/vnd.github.raw+json',
            'X-GitHub-Api-Version': '2022-11-28',
            'User-Agent': 'unwreck-api',
        });
    });

    it('returns null on 404 or blank README and classifies REST errors', async () => {
        const fetchImpl = vi
            .fn<typeof fetch>()
            .mockResolvedValueOnce(
                jsonResponse(
                    { message: 'Not Found' },
                    { status: 404, headers: { 'x-ratelimit-remaining': '4990' } },
                ),
            )
            .mockResolvedValueOnce(new Response('   \n\t  ', { status: 200 }))
            .mockResolvedValueOnce(
                jsonResponse(
                    { message: 'API rate limit exceeded' },
                    { status: 403, headers: { 'x-ratelimit-remaining': '0' } },
                ),
            );

        const client = createGitHubClient({
            token: 'test-token',
            username: 'ejdhindsa',
            fetchImpl,
        });

        await expect(client.getRepositoryReadme('ejdhindsa', 'no-readme')).resolves.toBeNull();
        expect(client.getRateLimitRemaining()).toBe(4990);

        await expect(client.getRepositoryReadme('ejdhindsa', 'blank-readme')).resolves.toBeNull();
        expect(client.getRateLimitRemaining()).toBe(4990);

        await expect(client.getRepositoryReadme('ejdhindsa', 'rate-limited')).rejects.toSatisfy(
            (err) =>
                err instanceof GitHubApiError &&
                err.code === GitHubErrorCode.RateLimited &&
                err.status === 403,
        );
        expect(client.getRateLimitRemaining()).toBe(0);
    });

    it('tracks GraphQL and REST rate limits independently and reports the lower remaining pool', async () => {
        const fetchImpl = vi
            .fn<typeof fetch>()
            .mockResolvedValueOnce(
                jsonResponse(
                    {
                        data: {
                            user: {
                                repositories: {
                                    pageInfo: { hasNextPage: false, endCursor: null },
                                    nodes: [],
                                },
                            },
                        },
                    },
                    { headers: { 'x-ratelimit-remaining': '120' } },
                ),
            )
            .mockResolvedValueOnce(
                new Response('# Hello', {
                    status: 200,
                    headers: { 'x-ratelimit-remaining': '4980' },
                }),
            )
            .mockResolvedValueOnce(
                jsonResponse(
                    {
                        data: {
                            user: {
                                repositories: {
                                    pageInfo: { hasNextPage: false, endCursor: null },
                                    nodes: [],
                                },
                            },
                        },
                    },
                    { headers: { 'x-ratelimit-remaining': '5000' } },
                ),
            );

        const client = createGitHubClient({
            token: 'test-token',
            username: 'ejdhindsa',
            fetchImpl,
        });

        await client.listRepositories();
        expect(client.getRateLimitRemaining()).toBe(120);

        await client.getRepositoryReadme('ejdhindsa', 'unwreck-api');
        expect(client.getRateLimitRemaining()).toBe(120);

        await client.listRepositories();
        expect(client.getRateLimitRemaining()).toBe(4980);
    });
});
