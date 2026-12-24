import type { SyncTriggerValue } from '../../db/schema/enums.js';
import type { GitHubClient } from '../../domain/githubClient.js';
import type { SyncRunCompletionInput, SyncStore } from '../../domain/syncStore.js';

export const SyncSkipReason = {
    AlreadyRunning: 'already_running',
} as const;

export type SyncSkipReasonValue = (typeof SyncSkipReason)[keyof typeof SyncSkipReason];

export type SyncOrchestratorOptions = {
    githubClient: GitHubClient;
    syncStore: SyncStore;
};

export type SkippedSyncRunResult = {
    status: 'skipped';
    reason: SyncSkipReasonValue;
};

export type CompletedSyncRunResult = {
    runId: number;
} & SyncRunCompletionInput;

export type SyncRunResult = SkippedSyncRunResult | CompletedSyncRunResult;

export type SyncOrchestrator = {
    runSync(trigger: SyncTriggerValue): Promise<SyncRunResult>;
    isSyncing(): boolean;
};
