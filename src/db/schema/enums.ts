export const SyncRunStatus = {
    Running: 'running',
    Succeeded: 'succeeded',
    Failed: 'failed',
} as const;

export type SyncRunStatusValue = (typeof SyncRunStatus)[keyof typeof SyncRunStatus];

export const SyncTrigger = {
    Scheduled: 'scheduled',
    Cli: 'cli',
} as const;

export type SyncTriggerValue = (typeof SyncTrigger)[keyof typeof SyncTrigger];
