import { fastifySchedule } from '@fastify/schedule';
import type { FastifyInstance } from 'fastify';
import fp from 'fastify-plugin';
import { AsyncTask, SimpleIntervalJob } from 'toad-scheduler';
import { SyncRunStatus, SyncTrigger } from '../db/schema/enums.js';
import type { SyncOrchestrator } from '../services/sync/syncOrchestrator.types.js';

const GITHUB_SYNC_JOB_ID = 'github-sync';

export interface SchedulerPluginOptions {
    syncOrchestrator: SyncOrchestrator;
    intervalMinutes: number;
    runImmediately?: boolean;
}

export const schedulerPlugin = fp(async (app: FastifyInstance, options: SchedulerPluginOptions) => {
    await app.register(fastifySchedule);

    const asyncTask = new AsyncTask(
        GITHUB_SYNC_JOB_ID,
        async () => {
            const result = await options.syncOrchestrator.runSync(SyncTrigger.Scheduled);

            if (result.status === 'skipped') {
                app.log.warn({ reason: result.reason }, 'Scheduled GitHub sync skipped');
                return;
            }

            if (result.status === SyncRunStatus.Failed) {
                app.log.error(
                    {
                        runId: result.runId,
                        errorMessage: result.errorMessage,
                    },
                    'Scheduled GitHub sync failed',
                );
                return;
            }

            app.log.info(
                {
                    runId: result.runId,
                    reposScanned: result.reposScanned,
                    reposUpserted: result.reposUpserted,
                    reposSkipped: result.reposSkipped,
                    reposPurged: result.reposPurged,
                },
                'Scheduled GitHub sync completed',
            );
        },
        (err: Error) => {
            app.log.error({ err }, 'Unexpected error during scheduled GitHub sync');
        },
    );

    const job = new SimpleIntervalJob(
        { minutes: options.intervalMinutes, runImmediately: options.runImmediately ?? false },
        asyncTask,
        { id: GITHUB_SYNC_JOB_ID, preventOverrun: false },
    );

    app.addHook('onReady', async () => {
        app.scheduler.addSimpleIntervalJob(job);
        app.log.info({ intervalMinutes: options.intervalMinutes }, 'GitHub sync scheduler started');
    });
});
