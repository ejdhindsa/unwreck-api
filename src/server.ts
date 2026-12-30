import { buildApp } from './app.js';
import { parseEnv } from './config/env.js';
import { createDbClient } from './db/client.js';
import { DEFAULT_OPERATOR_CARD } from './domain/overview.js';
import { createRepositoryStore } from './repositories/catalog.repository.js';
import { createSyncStore } from './repositories/sync.repository.js';
import { createGitHubClient } from './services/github/githubGraphQl.service.js';
import { createSyncOrchestrator } from './services/sync/syncOrchestrator.service.js';

async function start(): Promise<void> {
    const env = parseEnv();
    const dbClient = createDbClient(env.DATABASE_URL);
    const githubClient = createGitHubClient({
        token: env.GITHUB_TOKEN,
        username: env.GITHUB_USERNAME,
    });
    const syncStore = createSyncStore(dbClient.db);
    const syncOrchestrator = createSyncOrchestrator({ githubClient, syncStore });
    const repositoryStore = createRepositoryStore(dbClient.db);

    const app = await buildApp({
        corsAllowedOrigins: env.CORS_ALLOWED_ORIGINS,
        checkDatabaseHealth: dbClient.ping,
        logger: { level: env.LOG_LEVEL },
        syncScheduler: { syncOrchestrator, intervalMinutes: env.SYNC_INTERVAL_MINUTES },
        repositoryStore,
        operatorCard: DEFAULT_OPERATOR_CARD,
        siteUrl: env.PUBLIC_SITE_URL,
    });

    app.addHook('onClose', async () => {
        await dbClient.close();
    });

    let isShuttingDown = false;
    const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
        if (isShuttingDown) {
            return;
        }
        isShuttingDown = true;
        app.log.info({ signal }, 'Shutting down server');
        try {
            await app.close();
        } catch (err) {
            app.log.error({ err }, 'Error during graceful shutdown');
            process.exitCode = 1;
        }
    };

    process.once('SIGINT', () => {
        void shutdown('SIGINT');
    });
    process.once('SIGTERM', () => {
        void shutdown('SIGTERM');
    });

    try {
        await app.listen({ host: env.HOST, port: env.PORT });
    } catch (err) {
        app.log.error({ err }, 'Failed to start server');
        await app.close();
        throw err;
    }
}

start().catch((err) => {
    console.error('Server exited with error:', err);
    process.exitCode = 1;
});
