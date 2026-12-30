import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../app.js';
import { DEFAULT_OPERATOR_CARD, type OperatorCard } from '../domain/overview.js';
import {
    RepositorySort,
    type RepositoryStore,
    type RepositorySummary,
} from '../domain/repositoryStore.js';

function makePinnedSummary(overrides: Partial<RepositorySummary> = {}): RepositorySummary {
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

describe('overviewRoutes', () => {
    let app: FastifyInstance | undefined;

    afterEach(async () => {
        await app?.close();
        app = undefined;
    });

    it('returns the operator card and active pinned repositories sorted by newest push', async () => {
        const operatorCard: OperatorCard = {
            name: 'Ekamjot Singh',
            headline: 'Full Stack Software Developer',
            summary: 'Personal project hub',
            websiteUrl: 'https://ekamjot.me',
            githubUrl: 'https://github.com/ejdhindsa',
        };
        const newerRepo = makePinnedSummary({
            id: 'R_2',
            slug: 'newer-repo',
            name: 'newer-repo',
            pushedAt: new Date('2026-12-27T12:00:00.000Z'),
        });
        const olderRepo = makePinnedSummary({
            id: 'R_1',
            slug: 'older-repo',
            name: 'older-repo',
            pushedAt: new Date('2026-12-20T12:00:00.000Z'),
        });
        const repositoryStore = makeRepositoryStore({
            listRepositories: vi
                .fn<RepositoryStore['listRepositories']>()
                .mockResolvedValue([newerRepo, olderRepo]),
        });

        app = await buildApp({
            corsAllowedOrigins: [],
            checkDatabaseHealth: async () => {},
            repositoryStore,
            operatorCard,
            siteUrl: 'https://unwreck.dev',
        });

        const response = await app.inject({ method: 'GET', url: '/api/overview' });

        expect(response.statusCode).toBe(200);
        expect(repositoryStore.listRepositories).toHaveBeenCalledWith({
            sort: RepositorySort.Updated,
            includeArchived: false,
            pinned: true,
        });

        const body = response.json<{
            operatorCard: OperatorCard;
            pinnedRepositories: Array<{ id: string; slug: string; pushedAt: string }>;
        }>();
        expect(body.operatorCard).toEqual(operatorCard);
        expect(body.pinnedRepositories.map((repo) => repo.slug)).toEqual([
            'newer-repo',
            'older-repo',
        ]);
        expect(body.pinnedRepositories[0]).toMatchObject({
            id: 'R_2',
            pushedAt: '2026-12-27T12:00:00.000Z',
        });
    });

    it('returns an empty pinnedRepositories list when no active repos are pinned', async () => {
        const repositoryStore = makeRepositoryStore();

        app = await buildApp({
            corsAllowedOrigins: [],
            checkDatabaseHealth: async () => {},
            repositoryStore,
            operatorCard: DEFAULT_OPERATOR_CARD,
            siteUrl: 'https://unwreck.dev',
        });

        const response = await app.inject({ method: 'GET', url: '/api/overview' });

        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual({
            operatorCard: DEFAULT_OPERATOR_CARD,
            pinnedRepositories: [],
        });
    });

    it('publishes GET /api/overview in the OpenAPI 3.1 contract', async () => {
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
        expect(spec.paths['/api/overview']?.get?.responses).toHaveProperty('200');
    });
});
