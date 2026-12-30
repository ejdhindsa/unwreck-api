import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../app.js';
import { DEFAULT_OPERATOR_CARD } from '../domain/overview.js';
import {
    RepositorySort,
    type RepositoryStore,
    type RepositorySummary,
} from '../domain/repositoryStore.js';

const ONE_HOUR_MS = 60 * 60 * 1000;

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
        topics: [],
        licenseSpdx: 'GPL-3.0',
        starsCount: 3,
        forksCount: 1,
        openIssuesCount: 0,
        totalCommitCount: 42,
        mergedPrCount: 12,
        isArchived: false,
        isPinned: false,
        githubCreatedAt: new Date('2026-12-01T00:00:00.000Z'),
        githubUpdatedAt: new Date('2026-12-20T00:00:00.000Z'),
        pushedAt: new Date('2026-12-29T12:00:00.000Z'),
        syncedAt: new Date('2026-12-29T12:30:00.000Z'),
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

describe('sitemapRoutes', () => {
    let app: FastifyInstance | undefined;

    afterEach(async () => {
        await app?.close();
        app = undefined;
        vi.useRealTimers();
    });

    it('returns XML sitemap with static routes, visible repos, and 1-hour cache headers', async () => {
        const repositoryStore = makeRepositoryStore({
            listRepositories: vi.fn<RepositoryStore['listRepositories']>().mockResolvedValue([
                makeSummary({
                    slug: 'unwreck-api',
                    pushedAt: new Date('2026-12-29T12:00:00.000Z'),
                }),
                makeSummary({
                    id: 'R_2',
                    slug: 'archived-tool',
                    isArchived: true,
                    pushedAt: new Date('2026-11-10T08:00:00.000Z'),
                }),
            ]),
        });

        app = await buildApp({
            corsAllowedOrigins: [],
            checkDatabaseHealth: async () => {},
            repositoryStore,
            operatorCard: DEFAULT_OPERATOR_CARD,
            siteUrl: 'https://unwreck.dev',
        });

        const response = await app.inject({ method: 'GET', url: '/sitemap.xml' });

        expect(response.statusCode).toBe(200);
        expect(response.headers['content-type']).toBe('application/xml; charset=utf-8');
        expect(response.headers['cache-control']).toBe('public, max-age=3600');
        expect(repositoryStore.listRepositories).toHaveBeenCalledWith({
            sort: RepositorySort.Updated,
            includeArchived: true,
        });
        expect(response.body).toContain('<loc>https://unwreck.dev/</loc>');
        expect(response.body).toContain('<loc>https://unwreck.dev/projects</loc>');
        expect(response.body).toContain('<loc>https://unwreck.dev/roadmap</loc>');
        expect(response.body).toContain('<loc>https://unwreck.dev/projects/unwreck-api</loc>');
        expect(response.body).toContain('<lastmod>2026-12-29T12:00:00.000Z</lastmod>');
        expect(response.body).toContain('<loc>https://unwreck.dev/projects/archived-tool</loc>');
    });

    it('serves cached XML within 1 hour and rebuilds after TTL expires', async () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2026-12-29T12:00:00.000Z'));

        const listRepositories = vi
            .fn<RepositoryStore['listRepositories']>()
            .mockResolvedValueOnce([makeSummary({ slug: 'first-repo' })])
            .mockResolvedValueOnce([makeSummary({ slug: 'second-repo' })]);

        app = await buildApp({
            corsAllowedOrigins: [],
            checkDatabaseHealth: async () => {},
            repositoryStore: makeRepositoryStore({ listRepositories }),
            operatorCard: DEFAULT_OPERATOR_CARD,
            siteUrl: 'https://unwreck.dev',
        });

        const first = await app.inject({ method: 'GET', url: '/sitemap.xml' });
        const second = await app.inject({ method: 'GET', url: '/sitemap.xml' });

        expect(first.body).toContain('/projects/first-repo');
        expect(second.body).toContain('/projects/first-repo');
        expect(listRepositories).toHaveBeenCalledTimes(1);

        vi.setSystemTime(new Date(Date.now() + ONE_HOUR_MS));

        const third = await app.inject({ method: 'GET', url: '/sitemap.xml' });

        expect(third.body).toContain('/projects/second-repo');
        expect(listRepositories).toHaveBeenCalledTimes(2);
    });

    it('coalesces concurrent cache misses into a single store query', async () => {
        let resolveRepos!: (repos: RepositorySummary[]) => void;
        const pendingRepos = new Promise<RepositorySummary[]>((resolve) => {
            resolveRepos = resolve;
        });
        const listRepositories = vi
            .fn<RepositoryStore['listRepositories']>()
            .mockReturnValue(pendingRepos);

        app = await buildApp({
            corsAllowedOrigins: [],
            checkDatabaseHealth: async () => {},
            repositoryStore: makeRepositoryStore({ listRepositories }),
            operatorCard: DEFAULT_OPERATOR_CARD,
            siteUrl: 'https://unwreck.dev',
        });

        const firstRequest = app.inject({ method: 'GET', url: '/sitemap.xml' });
        const secondRequest = app.inject({ method: 'GET', url: '/sitemap.xml' });

        resolveRepos([makeSummary({ slug: 'shared-repo' })]);

        const [first, second] = await Promise.all([firstRequest, secondRequest]);

        expect(first.statusCode).toBe(200);
        expect(second.statusCode).toBe(200);
        expect(first.body).toContain('/projects/shared-repo');
        expect(second.body).toContain('/projects/shared-repo');
        expect(listRepositories).toHaveBeenCalledTimes(1);
    });

    it('keeps /sitemap.xml hidden from the OpenAPI 3.1 contract', async () => {
        app = await buildApp({
            corsAllowedOrigins: [],
            checkDatabaseHealth: async () => {},
            repositoryStore: makeRepositoryStore(),
            operatorCard: DEFAULT_OPERATOR_CARD,
            siteUrl: 'https://unwreck.dev',
        });

        const response = await app.inject({ method: 'GET', url: '/api/openapi.json' });
        const spec = response.json<{ paths: Record<string, unknown> }>();

        expect(response.statusCode).toBe(200);
        expect(spec.paths['/sitemap.xml']).toBeUndefined();
    });
});
