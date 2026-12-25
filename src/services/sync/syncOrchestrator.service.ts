import { SyncRunStatus, type SyncTriggerValue } from '../../db/schema/enums.js';
import type { SyncRunCompletionInput } from '../../domain/syncStore.js';
import {
    type SyncOrchestrator,
    type SyncOrchestratorOptions,
    type SyncRunResult,
    SyncSkipReason,
} from './syncOrchestrator.types.js';
import { isPinnedRepository, shouldSkipRepository } from './syncRules.js';

function formatErrorMessage(error: unknown): string {
    if (error instanceof Error) {
        return error.message;
    }

    return String(error);
}

export function createSyncOrchestrator({
    githubClient,
    syncStore,
}: SyncOrchestratorOptions): SyncOrchestrator {
    let running = false;

    async function runSync(trigger: SyncTriggerValue): Promise<SyncRunResult> {
        if (running) {
            return { status: 'skipped', reason: SyncSkipReason.AlreadyRunning };
        }

        running = true;

        try {
            const runId = await syncStore.createSyncRun(trigger);
            let reposScanned = 0;
            let reposUpserted = 0;
            let reposSkipped = 0;
            let reposPurged = 0;

            try {
                const discoveredRepositories = await githubClient.listRepositories();
                const activeRepositoryIds: string[] = [];
                reposScanned = discoveredRepositories.length;

                for (const repo of discoveredRepositories) {
                    if (
                        shouldSkipRepository(repo) ||
                        !repo.defaultBranch ||
                        !repo.defaultBranchSha ||
                        !repo.pushedAt
                    ) {
                        reposSkipped++;
                        continue;
                    }

                    const [owner, repoName] = repo.fullName.split('/');
                    if (!owner || !repoName) {
                        reposSkipped++;
                        continue;
                    }

                    const [activity, readmeMarkdown] = await Promise.all([
                        githubClient.getRepositoryActivity(owner, repoName),
                        githubClient.getRepositoryReadme(owner, repoName),
                    ]);

                    await syncStore.upsertRepositoryWithActivity(
                        {
                            ...repo,
                            slug: repo.name.toLowerCase(),
                            isPinned: isPinnedRepository(repo),
                            defaultBranch: repo.defaultBranch,
                            defaultBranchSha: repo.defaultBranchSha,
                            pushedAt: repo.pushedAt,
                            readmeMarkdown,
                        },
                        activity,
                    );
                    activeRepositoryIds.push(repo.id);
                    reposUpserted++;
                }

                reposPurged = await syncStore.purgeRepositoriesNotIn(activeRepositoryIds);

                const completion: SyncRunCompletionInput = {
                    status: SyncRunStatus.Succeeded,
                    reposScanned,
                    reposSkipped,
                    reposUpserted,
                    reposPurged,
                    githubRateRemaining: githubClient.getRateLimitRemaining(),
                    errorMessage: null,
                };

                await syncStore.completeSyncRun(runId, completion);

                return { runId, ...completion };
            } catch (error) {
                const completion: SyncRunCompletionInput = {
                    status: SyncRunStatus.Failed,
                    reposScanned,
                    reposSkipped,
                    reposUpserted,
                    reposPurged,
                    githubRateRemaining: githubClient.getRateLimitRemaining(),
                    errorMessage: formatErrorMessage(error),
                };

                await syncStore.completeSyncRun(runId, completion);

                return { runId, ...completion };
            }
        } finally {
            running = false;
        }
    }

    return { runSync, isSyncing: () => running };
}
