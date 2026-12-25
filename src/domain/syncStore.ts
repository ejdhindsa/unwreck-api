import type { SyncRunStatus, SyncRunStatusValue, SyncTriggerValue } from '../db/schema/enums.js';
import type { DiscoveredRepository, RepositoryActivity } from './repository.js';

export type CompletedSyncRunStatus = Exclude<SyncRunStatusValue, typeof SyncRunStatus.Running>;

export interface SyncRunCompletionInput {
    status: CompletedSyncRunStatus;
    reposScanned: number;
    reposUpserted: number;
    reposSkipped: number;
    reposPurged: number;
    githubRateRemaining: number | null;
    errorMessage: string | null;
}

export interface RepositoryUpsertInput
    extends Omit<
        DiscoveredRepository,
        'defaultBranch' | 'defaultBranchSha' | 'pushedAt' | 'isFork' | 'isTemplate'
    > {
    slug: string;
    isPinned: boolean;
    defaultBranch: string;
    defaultBranchSha: string;
    pushedAt: Date;
    readmeMarkdown: string | null;
}

export interface SyncStore {
    createSyncRun(trigger: SyncTriggerValue): Promise<number>;
    completeSyncRun(runId: number, input: SyncRunCompletionInput): Promise<void>;
    upsertRepositoryWithActivity(
        repo: RepositoryUpsertInput,
        activity: RepositoryActivity,
    ): Promise<void>;
    purgeRepositoriesNotIn(activeRepositoriesId: readonly string[]): Promise<number>;
}
