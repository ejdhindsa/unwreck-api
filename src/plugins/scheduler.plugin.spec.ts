import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../app.js';
import { SyncRunStatus, SyncTrigger } from '../db/schema/enums.js';
import type { GitHubClient } from '../domain/githubClient.js';
import { DEFAULT_OPERATOR_CARD } from '../domain/overview.js';
import type { DiscoveredRepository } from '../domain/repository.js';
import type { RepositoryStore } from '../domain/repositoryStore.js';
import type { SyncStore } from '../domain/syncStore.js';
import { createSyncOrchestrator } from '../services/sync/syncOrchestrator.service.js';
import type { SyncOrchestrator } from '../services/sync/syncOrchestrator.types.js';

const MINUTE_MS = 60_000;

const stubRepositoryStore: RepositoryStore = {
    listRepositories: async () => [],
    getRepositoryBySlug: async () => null,
    findCurrentSlugByPreviousSlug: async () => null,
};

function useSchedulerFakeTimers(): void {
    vi.useFakeTimers({
        toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
    });
}

function makeSucceededResult() {
    return {
        runId: 1,
        status: SyncRunStatus.Succeeded,
        reposScanned: 3,
        reposUpserted: 3,
        reposSkipped: 0,
        reposPurged: 0,
        githubRateRemaining: 4990,
        errorMessage: null,
    } as const;
}

describe('schedulerPlugin', () => {
    let app: FastifyInstance | undefined;

    afterEach(async () => {
        await app?.close();
        app = undefined;
        vi.useRealTimers();
    });

    it('runs scheduled sync on the configured interval and stops on close', async () => {
        useSchedulerFakeTimers();

        const syncOrchestrator: SyncOrchestrator = {
            runSync: vi.fn<SyncOrchestrator['runSync']>().mockResolvedValue(makeSucceededResult()),
            isSyncing: vi.fn<SyncOrchestrator['isSyncing']>().mockReturnValue(false),
        };

        app = await buildApp({
            corsAllowedOrigins: [],
            checkDatabaseHealth: async () => {},
            repositoryStore: stubRepositoryStore,
            operatorCard: DEFAULT_OPERATOR_CARD,
            siteUrl: 'https://unwreck.dev',
            syncScheduler: {
                syncOrchestrator,
                intervalMinutes: 30,
            },
        });
        await app.ready();

        expect(syncOrchestrator.runSync).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(29 * MINUTE_MS);
        expect(syncOrchestrator.runSync).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(MINUTE_MS);
        expect(syncOrchestrator.runSync).toHaveBeenCalledTimes(1);
        expect(syncOrchestrator.runSync).toHaveBeenCalledWith(SyncTrigger.Scheduled);

        await vi.advanceTimersByTimeAsync(30 * MINUTE_MS);
        expect(syncOrchestrator.runSync).toHaveBeenCalledTimes(2);

        await app.close();
        app = undefined;

        await vi.advanceTimersByTimeAsync(60 * MINUTE_MS);
        expect(syncOrchestrator.runSync).toHaveBeenCalledTimes(2);
    });

    it('skips overlapping scheduled ticks cleanly through the isSyncing lock', async () => {
        useSchedulerFakeTimers();

        let resolveFirstList!: (repos: DiscoveredRepository[]) => void;
        const pendingFirstList = new Promise<DiscoveredRepository[]>((resolve) => {
            resolveFirstList = resolve;
        });

        const githubClient: GitHubClient = {
            listRepositories: vi
                .fn<GitHubClient['listRepositories']>()
                .mockReturnValueOnce(pendingFirstList)
                .mockResolvedValueOnce([]),
            getRepositoryActivity: vi
                .fn<GitHubClient['getRepositoryActivity']>()
                .mockResolvedValue({ pullRequests: [], commits: [] }),
            getRepositoryReadme: vi
                .fn<GitHubClient['getRepositoryReadme']>()
                .mockResolvedValue(null),
            getRateLimitRemaining: vi
                .fn<GitHubClient['getRateLimitRemaining']>()
                .mockReturnValue(4990),
        };

        const syncStore: SyncStore = {
            createSyncRun: vi.fn<SyncStore['createSyncRun']>().mockResolvedValue(1),
            completeSyncRun: vi.fn<SyncStore['completeSyncRun']>().mockResolvedValue(undefined),
            upsertRepositoryWithActivity: vi
                .fn<SyncStore['upsertRepositoryWithActivity']>()
                .mockResolvedValue(undefined),
            purgeRepositoriesNotIn: vi
                .fn<SyncStore['purgeRepositoriesNotIn']>()
                .mockResolvedValue(0),
        };

        const syncOrchestrator = createSyncOrchestrator({ githubClient, syncStore });

        app = await buildApp({
            corsAllowedOrigins: [],
            checkDatabaseHealth: async () => {},
            repositoryStore: stubRepositoryStore,
            operatorCard: DEFAULT_OPERATOR_CARD,
            siteUrl: 'https://unwreck.dev',
            syncScheduler: {
                syncOrchestrator,
                intervalMinutes: 10,
            },
        });
        await app.ready();

        await vi.advanceTimersByTimeAsync(10 * MINUTE_MS);
        expect(syncOrchestrator.isSyncing()).toBe(true);
        expect(syncStore.createSyncRun).toHaveBeenCalledTimes(1);

        await vi.advanceTimersByTimeAsync(10 * MINUTE_MS);
        expect(syncStore.createSyncRun).toHaveBeenCalledTimes(1);

        resolveFirstList([]);
        await vi.advanceTimersByTimeAsync(0);
        expect(syncOrchestrator.isSyncing()).toBe(false);

        await vi.advanceTimersByTimeAsync(10 * MINUTE_MS);
        expect(syncStore.createSyncRun).toHaveBeenCalledTimes(2);
    });

    it('keeps running after a rejected or failed scheduled sync', async () => {
        useSchedulerFakeTimers();

        const syncOrchestrator: SyncOrchestrator = {
            runSync: vi
                .fn<SyncOrchestrator['runSync']>()
                .mockRejectedValueOnce(new Error('database connection refused'))
                .mockResolvedValueOnce({
                    runId: 2,
                    status: SyncRunStatus.Failed,
                    reposScanned: 0,
                    reposUpserted: 0,
                    reposSkipped: 0,
                    reposPurged: 0,
                    githubRateRemaining: null,
                    errorMessage: 'GitHub rate limit exceeded',
                })
                .mockResolvedValueOnce(makeSucceededResult()),
            isSyncing: vi.fn<SyncOrchestrator['isSyncing']>().mockReturnValue(false),
        };

        app = await buildApp({
            corsAllowedOrigins: [],
            checkDatabaseHealth: async () => {},
            repositoryStore: stubRepositoryStore,
            operatorCard: DEFAULT_OPERATOR_CARD,
            siteUrl: 'https://unwreck.dev',
            syncScheduler: {
                syncOrchestrator,
                intervalMinutes: 5,
            },
        });
        await app.ready();

        await vi.advanceTimersByTimeAsync(5 * MINUTE_MS);
        await vi.advanceTimersByTimeAsync(5 * MINUTE_MS);
        await vi.advanceTimersByTimeAsync(5 * MINUTE_MS);

        expect(syncOrchestrator.runSync).toHaveBeenCalledTimes(3);
    });
});
