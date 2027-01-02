import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../app.js';
import { DEFAULT_OPERATOR_CARD } from '../domain/overview.js';
import {
    type RepositoryDossier,
    RepositorySort,
    type RepositoryStore,
    type RepositorySummary,
} from '../domain/repositoryStore.js';

function makeSummary(overrides: Partial<RepositorySummary> = {}): RepositorySummary {
    return {
        id: 'R_1',
        slug: 'unwreck-api',
        name: 'unwreck-api',
        fullName: 'ejdhindsa/unwreck-api',
        description: 'Backend API',
        url: 'https://github.com/ejdhindsa/unwreck-api',
        homepageUrl: 'https://unwreck.dev',
        defaultBranch: 'main',
        primaryLanguage: 'TypeScript',
        primaryLanguageColor: '#3178c6',
        topics: ['unwreck-pin'],
        licenseSpdx: 'GPL-3.0',
        starsCount: 3,
        forksCount: 1,
        openIssuesCount: 2,
        totalCommitCount: 42,
        mergedPrCount: 12,
        isArchived: false,
        isPinned: true,
        githubCreatedAt: new Date('2026-12-01T00:00:00.000Z'),
        githubUpdatedAt: new Date('2026-12-20T00:00:00.000Z'),
        pushedAt: new Date('2026-12-24T12:00:00.000Z'),
        syncedAt: new Date('2026-12-25T00:00:00.000Z'),
        ...overrides,
    };
}

function makeDossier(overrides: Partial<RepositoryDossier> = {}): RepositoryDossier {
    return {
        ...makeSummary(),
        readmeMarkdown: '# unwreck-api',
        pullRequests: [
            {
                id: 'PR_1',
                number: 20,
                title: 'feat(sync): enforce repository rules',
                body: 'Adds rules',
                url: 'https://github.com/ejdhindsa/unwreck-api/pull/20',
                authorLogin: 'ejdhindsa',
                mergedAt: new Date('2026-12-24T19:20:00.000Z'),
                mergeCommitSha: 'merge_sha_20',
                additions: 120,
                deletions: 5,
                changedFiles: 6,
            },
        ],
        commits: [
            {
                sha: 'abc123',
                messageHeadline: 'feat(sync): enforce repository rules',
                messageBody: null,
                url: 'https://github.com/ejdhindsa/unwreck-api/commit/abc123',
                authorName: 'Ekamjot Singh',
                authorLogin: 'ejdhindsa',
                additions: 120,
                deletions: 5,
                committedAt: new Date('2026-12-24T19:13:00.000Z'),
            },
        ],
        ...overrides,
    };
}

function makeRepositoryStore(overrides: Partial<RepositoryStore> = {}): RepositoryStore {
    return {
        listRepositories: vi.fn<RepositoryStore['listRepositories']>().mockResolvedValue([]),
        getRepositoryBySlug: vi
            .fn<RepositoryStore['getRepositoryBySlug']>()
            .mockResolvedValue(null),
        findCurrentSlugByPreviousSlug: vi
            .fn<RepositoryStore['findCurrentSlugByPreviousSlug']>()
            .mockResolvedValue(null),
        ...overrides,
    };
}

describe('repositoryRoutes', () => {
    let app: FastifyInstance | undefined;

    afterEach(async () => {
        await app?.close();
        app = undefined;
    });

    it('lists repositories with default filters and ISO date serialization', async () => {
        const repositoryStore = makeRepositoryStore({
            listRepositories: vi
                .fn<RepositoryStore['listRepositories']>()
                .mockResolvedValue([makeSummary()]),
        });

        app = await buildApp({
            corsAllowedOrigins: [],
            checkDatabaseHealth: async () => {},
            repositoryStore,
            operatorCard: DEFAULT_OPERATOR_CARD,
            siteUrl: 'https://unwreck.dev',
        });

        const response = await app.inject({ method: 'GET', url: '/api/repositories' });

        expect(response.statusCode).toBe(200);
        expect(repositoryStore.listRepositories).toHaveBeenCalledWith({
            sort: RepositorySort.Updated,
            includeArchived: true,
        });

        const body = response.json<{ repositories: Array<Record<string, unknown>> }>();
        expect(body.repositories).toHaveLength(1);
        expect(body.repositories[0]).toMatchObject({
            id: 'R_1',
            slug: 'unwreck-api',
            isPinned: true,
            topics: [],
            pushedAt: '2026-12-24T12:00:00.000Z',
            syncedAt: '2026-12-25T00:00:00.000Z',
        });
    });

    it('parses sort, language, includeArchived=false, and pinned=true query filters', async () => {
        const repositoryStore = makeRepositoryStore();

        app = await buildApp({
            corsAllowedOrigins: [],
            checkDatabaseHealth: async () => {},
            repositoryStore,
            operatorCard: DEFAULT_OPERATOR_CARD,
            siteUrl: 'https://unwreck.dev',
        });

        const response = await app.inject({
            method: 'GET',
            url: '/api/repositories?sort=commits&language=TypeScript&includeArchived=false&pinned=true',
        });

        expect(response.statusCode).toBe(200);
        expect(repositoryStore.listRepositories).toHaveBeenCalledWith({
            sort: RepositorySort.Commits,
            language: 'TypeScript',
            includeArchived: false,
            pinned: true,
        });
    });

    it('rejects invalid sort and boolean query parameters with 400', async () => {
        const repositoryStore = makeRepositoryStore();

        app = await buildApp({
            corsAllowedOrigins: [],
            checkDatabaseHealth: async () => {},
            repositoryStore,
            operatorCard: DEFAULT_OPERATOR_CARD,
            siteUrl: 'https://unwreck.dev',
        });

        const invalidSort = await app.inject({
            method: 'GET',
            url: '/api/repositories?sort=stars',
        });
        expect(invalidSort.statusCode).toBe(400);

        const invalidBoolean = await app.inject({
            method: 'GET',
            url: '/api/repositories?includeArchived=yes',
        });
        expect(invalidBoolean.statusCode).toBe(400);
    });

    it('returns a serialized repository dossier and normalizes slug casing', async () => {
        const repositoryStore = makeRepositoryStore({
            getRepositoryBySlug: vi
                .fn<RepositoryStore['getRepositoryBySlug']>()
                .mockResolvedValue(makeDossier()),
        });

        app = await buildApp({
            corsAllowedOrigins: [],
            checkDatabaseHealth: async () => {},
            repositoryStore,
            operatorCard: DEFAULT_OPERATOR_CARD,
            siteUrl: 'https://unwreck.dev',
        });

        const response = await app.inject({
            method: 'GET',
            url: '/api/repositories/Unwreck-API',
        });

        expect(response.statusCode).toBe(200);
        expect(repositoryStore.getRepositoryBySlug).toHaveBeenCalledWith('unwreck-api');
        expect(repositoryStore.findCurrentSlugByPreviousSlug).not.toHaveBeenCalled();

        const body = response.json<{
            slug: string;
            readmeMarkdown: string | null;
            pullRequests: Array<{ number: number; mergedAt: string }>;
            commits: Array<{ sha: string; committedAt: string }>;
        }>();
        expect(body.slug).toBe('unwreck-api');
        expect(body.readmeMarkdown).toBe('# unwreck-api');
        expect(body.pullRequests).toEqual([
            expect.objectContaining({
                number: 20,
                mergedAt: '2026-12-24T19:20:00.000Z',
            }),
        ]);
        expect(body.commits).toEqual([
            expect.objectContaining({
                sha: 'abc123',
                committedAt: '2026-12-24T19:13:00.000Z',
            }),
        ]);
    });

    it('rewrites relative README image and link URLs on the dossier endpoint', async () => {
        const repositoryStore = makeRepositoryStore({
            getRepositoryBySlug: vi.fn<RepositoryStore['getRepositoryBySlug']>().mockResolvedValue(
                makeDossier({
                    fullName: 'ejdhindsa/unwreck-api',
                    defaultBranch: 'main',
                    readmeMarkdown:
                        '![Arch](./docs/arch.png)\n[Guide](./docs/guide.md#setup)\n[Top](#top)',
                }),
            ),
        });

        app = await buildApp({
            corsAllowedOrigins: [],
            checkDatabaseHealth: async () => {},
            repositoryStore,
            operatorCard: DEFAULT_OPERATOR_CARD,
            siteUrl: 'https://unwreck.dev',
        });

        const response = await app.inject({
            method: 'GET',
            url: '/api/repositories/unwreck-api',
        });

        expect(response.statusCode).toBe(200);
        expect(response.json<{ readmeMarkdown: string | null }>().readmeMarkdown).toBe(
            [
                '![Arch](https://raw.githubusercontent.com/ejdhindsa/unwreck-api/main/docs/arch.png)',
                '[Guide](https://github.com/ejdhindsa/unwreck-api/blob/main/docs/guide.md#setup)',
                '[Top](#top)',
            ].join('\n'),
        );
    });

    it('returns 301 redirecting to the current slug when a previous slug matches', async () => {
        const repositoryStore = makeRepositoryStore({
            findCurrentSlugByPreviousSlug: vi
                .fn<RepositoryStore['findCurrentSlugByPreviousSlug']>()
                .mockResolvedValue('unwreck-api'),
        });

        app = await buildApp({
            corsAllowedOrigins: [],
            checkDatabaseHealth: async () => {},
            repositoryStore,
            operatorCard: DEFAULT_OPERATOR_CARD,
            siteUrl: 'https://unwreck.dev',
        });

        const response = await app.inject({
            method: 'GET',
            url: '/api/repositories/Old-Slug',
        });

        expect(response.statusCode).toBe(301);
        expect(response.headers.location).toBe('/api/repositories/unwreck-api');
        expect(repositoryStore.findCurrentSlugByPreviousSlug).toHaveBeenCalledWith('old-slug');
    });

    it('returns 404 RFC 7807 Problem Details for an unknown slug', async () => {
        const repositoryStore = makeRepositoryStore();

        app = await buildApp({
            corsAllowedOrigins: [],
            checkDatabaseHealth: async () => {},
            repositoryStore,
            operatorCard: DEFAULT_OPERATOR_CARD,
            siteUrl: 'https://unwreck.dev',
        });

        const response = await app.inject({
            method: 'GET',
            url: '/api/repositories/does-not-exist',
        });

        expect(response.statusCode).toBe(404);
        expect(response.json()).toEqual({
            type: 'about:blank',
            title: 'Repository not found',
            status: 404,
            detail: 'No repository found for slug "does-not-exist"',
            code: 'REPOSITORY_NOT_FOUND',
        });
    });

    it('publishes both repository routes in the OpenAPI 3.1 contract', async () => {
        const repositoryStore = makeRepositoryStore();

        app = await buildApp({
            corsAllowedOrigins: [],
            checkDatabaseHealth: async () => {},
            repositoryStore,
            operatorCard: DEFAULT_OPERATOR_CARD,
            siteUrl: 'https://unwreck.dev',
        });

        const response = await app.inject({ method: 'GET', url: '/api/openapi.json' });
        const spec = response.json<{
            paths: Record<string, { get?: { responses?: Record<string, unknown> } }>;
        }>();

        expect(response.statusCode).toBe(200);
        expect(spec.paths['/api/repositories']?.get?.responses).toHaveProperty('200');
        expect(spec.paths['/api/repositories/{slug}']?.get?.responses).toHaveProperty('200');
        expect(spec.paths['/api/repositories/{slug}']?.get?.responses).toHaveProperty('301');
        expect(spec.paths['/api/repositories/{slug}']?.get?.responses).toHaveProperty('404');
    });
});
