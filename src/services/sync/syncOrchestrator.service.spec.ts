import { describe, expect, it, vi } from 'vitest';
import { SyncRunStatus, SyncTrigger } from '../../db/schema/enums.js';
import type { GitHubClient } from '../../domain/githubClient.js';
import type { DiscoveredRepository, RepositoryActivity } from '../../domain/repository.js';
import type { SyncStore } from '../../domain/syncStore.js';
import { createSyncOrchestrator } from './syncOrchestrator.service.js';
import { SyncSkipReason } from './syncOrchestrator.types.js';

function makeRepo(overrides: Partial<DiscoveredRepository> = {}): DiscoveredRepository {
    return {
        id: 'R_1',
        name: 'Unwreck-API',
        fullName: 'ejdhindsa/Unwreck-API',
        description: 'Backend service',
        url: 'https://github.com/ejdhindsa/Unwreck-API',
        homepageUrl: 'https://unwreck.dev',
        defaultBranch: 'main',
        defaultBranchSha: 'abc123',
        primaryLanguage: 'TypeScript',
        primaryLanguageColor: '#3178c6',
        mergedPrCount: 4,
        topics: ['unwreck-pin'],
        licenseSpdx: 'GPL-3.0',
        starsCount: 2,
        forksCount: 0,
        openIssuesCount: 1,
        totalCommitCount: 25,
        isFork: false,
        isTemplate: false,
        isArchived: false,
        githubCreatedAt: new Date('2026-12-01T00:00:00Z'),
        githubUpdatedAt: new Date('2026-12-10T00:00:00Z'),
        pushedAt: new Date('2026-12-12T00:00:00Z'),
        ...overrides,
    };
}

function makeActivity(): RepositoryActivity {
    return {
        pullRequests: [
            {
                id: 'PR_1',
                number: 1,
                title: 'feat(sync): initial PR',
                url: 'https://github.com/ejdhindsa/Unwreck-API/pull/1',
                authorLogin: 'ejdhindsa',
                body: 'Details',
                changedFiles: 3,
                mergedAt: new Date('2026-12-11T00:00:00Z'),
                mergeCommitSha: 'merge_sha_1',
                additions: 40,
                deletions: 5,
            },
        ],
        commits: [
            {
                sha: 'commit_1',
                messageHeadline: 'feat(sync): initial commit',
                url: 'https://github.com/ejdhindsa/Unwreck-API/commit/commit_1',
                authorName: 'Ekamjot Singh',
                authorLogin: 'ejdhindsa',
                messageBody: null,
                additions: 40,
                deletions: 5,
                committedAt: new Date('2026-12-11T00:00:00Z'),
            },
        ],
    };
}

function makeSyncStore() {
    return {
        createSyncRun: vi.fn<SyncStore['createSyncRun']>().mockResolvedValue(42),
        completeSyncRun: vi.fn<SyncStore['completeSyncRun']>().mockResolvedValue(undefined),
        upsertRepositoryWithActivity: vi
            .fn<SyncStore['upsertRepositoryWithActivity']>()
            .mockResolvedValue(undefined),
        purgeRepositoriesNotIn: vi.fn<SyncStore['purgeRepositoriesNotIn']>().mockResolvedValue(0),
    };
}

function makeGitHubClient(overrides: Partial<GitHubClient> = {}): GitHubClient {
    return {
        listRepositories: vi.fn<GitHubClient['listRepositories']>().mockResolvedValue([]),
        getRepositoryActivity: vi
            .fn<GitHubClient['getRepositoryActivity']>()
            .mockResolvedValue(makeActivity()),
        getRepositoryReadme: vi
            .fn<GitHubClient['getRepositoryReadme']>()
            .mockResolvedValue('# Unwreck API'),
        getRateLimitRemaining: vi.fn<GitHubClient['getRateLimitRemaining']>().mockReturnValue(4980),
        ...overrides,
    };
}

describe('createSyncOrchestrator', () => {
    it('upserts valid repositories with lowercased slug, skips empty repos, and records run metrics', async () => {
        const validRepo = makeRepo();
        const emptyRepo = makeRepo({
            id: 'R_2',
            name: 'empty-repo',
            fullName: 'ejdhindsa/empty-repo',
            defaultBranch: null,
            defaultBranchSha: null,
            pushedAt: null,
        });
        const activity = makeActivity();

        const githubClient = makeGitHubClient({
            listRepositories: vi
                .fn<GitHubClient['listRepositories']>()
                .mockResolvedValue([validRepo, emptyRepo]),
            getRepositoryActivity: vi
                .fn<GitHubClient['getRepositoryActivity']>()
                .mockResolvedValue(activity),
        });
        const syncStore = makeSyncStore();

        const orchestrator = createSyncOrchestrator({ githubClient, syncStore });
        const result = await orchestrator.runSync(SyncTrigger.Cli);

        expect(syncStore.createSyncRun).toHaveBeenCalledWith(SyncTrigger.Cli);
        expect(githubClient.getRepositoryActivity).toHaveBeenCalledWith('ejdhindsa', 'Unwreck-API');
        expect(githubClient.getRepositoryReadme).toHaveBeenCalledWith('ejdhindsa', 'Unwreck-API');
        expect(syncStore.upsertRepositoryWithActivity).toHaveBeenCalledTimes(1);
        expect(syncStore.upsertRepositoryWithActivity).toHaveBeenCalledWith(
            expect.objectContaining({
                id: 'R_1',
                slug: 'unwreck-api',
                isPinned: true,
                defaultBranch: 'main',
                defaultBranchSha: 'abc123',
                readmeMarkdown: '# Unwreck API',
            }),
            activity,
        );

        const expectedCompletion = {
            status: SyncRunStatus.Succeeded,
            reposScanned: 2,
            reposUpserted: 1,
            reposSkipped: 1,
            reposPurged: 0,
            githubRateRemaining: 4980,
            errorMessage: null,
        };

        expect(syncStore.purgeRepositoriesNotIn).toHaveBeenCalledWith(['R_1']);
        expect(syncStore.completeSyncRun).toHaveBeenCalledWith(42, expectedCompletion);
        expect(result).toEqual({ runId: 42, ...expectedCompletion });
        expect(orchestrator.isSyncing()).toBe(false);
    });

    it('skips forks, templates, zero-commit repos, and unwreck-ignore without fetching activity or README', async () => {
        const pinnedRepo = makeRepo({
            id: 'R_PIN',
            name: 'pinned-repo',
            fullName: 'ejdhindsa/pinned-repo',
            topics: ['unwreck-pin'],
        });
        const unpinnedRepo = makeRepo({
            id: 'R_PLAIN',
            name: 'plain-repo',
            fullName: 'ejdhindsa/plain-repo',
            topics: ['typescript'],
        });
        const forkRepo = makeRepo({
            id: 'R_FORK',
            name: 'fork-repo',
            fullName: 'ejdhindsa/fork-repo',
            isFork: true,
        });
        const templateRepo = makeRepo({
            id: 'R_TEMPLATE',
            name: 'template-repo',
            fullName: 'ejdhindsa/template-repo',
            isTemplate: true,
        });
        const zeroCommitRepo = makeRepo({
            id: 'R_ZERO',
            name: 'zero-commit-repo',
            fullName: 'ejdhindsa/zero-commit-repo',
            totalCommitCount: 0,
        });
        const ignoredAndPinnedRepo = makeRepo({
            id: 'R_IGNORED',
            name: 'ignored-repo',
            fullName: 'ejdhindsa/ignored-repo',
            topics: ['unwreck-pin', 'unwreck-ignore'],
        });

        const githubClient = makeGitHubClient({
            listRepositories: vi
                .fn<GitHubClient['listRepositories']>()
                .mockResolvedValue([
                    pinnedRepo,
                    unpinnedRepo,
                    forkRepo,
                    templateRepo,
                    zeroCommitRepo,
                    ignoredAndPinnedRepo,
                ]),
        });
        const syncStore = makeSyncStore();
        syncStore.purgeRepositoriesNotIn.mockResolvedValueOnce(2);

        const orchestrator = createSyncOrchestrator({ githubClient, syncStore });
        const result = await orchestrator.runSync(SyncTrigger.Cli);

        expect(githubClient.getRepositoryActivity).toHaveBeenCalledTimes(2);
        expect(githubClient.getRepositoryReadme).toHaveBeenCalledTimes(2);
        expect(syncStore.upsertRepositoryWithActivity).toHaveBeenCalledTimes(2);
        expect(syncStore.upsertRepositoryWithActivity).toHaveBeenNthCalledWith(
            1,
            expect.objectContaining({ id: 'R_PIN', isPinned: true }),
            expect.any(Object),
        );
        expect(syncStore.upsertRepositoryWithActivity).toHaveBeenNthCalledWith(
            2,
            expect.objectContaining({ id: 'R_PLAIN', isPinned: false }),
            expect.any(Object),
        );
        expect(syncStore.purgeRepositoriesNotIn).toHaveBeenCalledWith(['R_PIN', 'R_PLAIN']);
        expect(result).toEqual({
            runId: 42,
            status: SyncRunStatus.Succeeded,
            reposScanned: 6,
            reposUpserted: 2,
            reposSkipped: 4,
            reposPurged: 2,
            githubRateRemaining: 4980,
            errorMessage: null,
        });
    });

    it('skips overlapping sync calls cleanly while a run is active', async () => {
        let resolveList!: (repos: DiscoveredRepository[]) => void;
        const pendingList = new Promise<DiscoveredRepository[]>((resolve) => {
            resolveList = resolve;
        });

        const githubClient = makeGitHubClient({
            listRepositories: vi
                .fn<GitHubClient['listRepositories']>()
                .mockReturnValueOnce(pendingList)
                .mockResolvedValueOnce([]),
        });
        const syncStore = makeSyncStore();

        const orchestrator = createSyncOrchestrator({ githubClient, syncStore });

        const firstRunPromise = orchestrator.runSync(SyncTrigger.Scheduled);
        expect(orchestrator.isSyncing()).toBe(true);

        const secondResult = await orchestrator.runSync(SyncTrigger.Cli);
        expect(secondResult).toEqual({
            status: 'skipped',
            reason: SyncSkipReason.AlreadyRunning,
        });
        expect(syncStore.createSyncRun).toHaveBeenCalledTimes(1);

        resolveList([]);
        const firstResult = await firstRunPromise;
        expect(firstResult.status).toBe(SyncRunStatus.Succeeded);
        expect(orchestrator.isSyncing()).toBe(false);

        const thirdResult = await orchestrator.runSync(SyncTrigger.Cli);
        expect(thirdResult.status).toBe(SyncRunStatus.Succeeded);
        expect(syncStore.createSyncRun).toHaveBeenCalledTimes(2);
    });

    it('records a failed sync run with partial counts and releases the lock on error', async () => {
        const repoOne = makeRepo({ id: 'R_1', name: 'one', fullName: 'ejdhindsa/one' });
        const repoTwo = makeRepo({ id: 'R_2', name: 'two', fullName: 'ejdhindsa/two' });

        const githubClient = makeGitHubClient({
            listRepositories: vi
                .fn<GitHubClient['listRepositories']>()
                .mockResolvedValue([repoOne, repoTwo]),
            getRepositoryActivity: vi
                .fn<GitHubClient['getRepositoryActivity']>()
                .mockResolvedValueOnce(makeActivity())
                .mockRejectedValueOnce(new Error('GitHub API rate limit exceeded')),
            getRateLimitRemaining: vi
                .fn<GitHubClient['getRateLimitRemaining']>()
                .mockReturnValue(0),
        });
        const syncStore = makeSyncStore();

        const orchestrator = createSyncOrchestrator({ githubClient, syncStore });
        const result = await orchestrator.runSync(SyncTrigger.Cli);

        const expectedFailure = {
            status: SyncRunStatus.Failed,
            reposScanned: 2,
            reposUpserted: 1,
            reposSkipped: 0,
            reposPurged: 0,
            githubRateRemaining: 0,
            errorMessage: 'GitHub API rate limit exceeded',
        };

        expect(syncStore.purgeRepositoriesNotIn).not.toHaveBeenCalled();
        expect(syncStore.completeSyncRun).toHaveBeenCalledWith(42, expectedFailure);
        expect(result).toEqual({ runId: 42, ...expectedFailure });
        expect(orchestrator.isSyncing()).toBe(false);
    });

    it('never purges repositories when listRepositories fails', async () => {
        const githubClient = makeGitHubClient({
            listRepositories: vi
                .fn<GitHubClient['listRepositories']>()
                .mockRejectedValueOnce(new Error('GitHub GraphQL unavailable')),
        });
        const syncStore = makeSyncStore();

        const orchestrator = createSyncOrchestrator({ githubClient, syncStore });
        const result = await orchestrator.runSync(SyncTrigger.Cli);

        expect(syncStore.purgeRepositoriesNotIn).not.toHaveBeenCalled();
        expect(result).toEqual({
            runId: 42,
            status: SyncRunStatus.Failed,
            reposScanned: 0,
            reposUpserted: 0,
            reposSkipped: 0,
            reposPurged: 0,
            githubRateRemaining: 4980,
            errorMessage: 'GitHub GraphQL unavailable',
        });
    });

    it('releases the lock even if createSyncRun rejects', async () => {
        const githubClient = makeGitHubClient();
        const syncStore = makeSyncStore();
        syncStore.createSyncRun.mockRejectedValueOnce(new Error('connection refused'));

        const orchestrator = createSyncOrchestrator({ githubClient, syncStore });

        await expect(orchestrator.runSync(SyncTrigger.Cli)).rejects.toThrow('connection refused');
        expect(orchestrator.isSyncing()).toBe(false);
    });
});
