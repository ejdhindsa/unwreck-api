import Fastify, { type FastifyInstance } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import type { Env } from './config/env.js';
import type { OperatorCard } from './domain/overview.js';
import type { RepositoryStore } from './domain/repositoryStore.js';
import { corsPlugin } from './plugins/cors.plugin.js';
import { type SchedulerPluginOptions, schedulerPlugin } from './plugins/scheduler.plugin.js';
import { swaggerPlugin } from './plugins/swagger.plugin.js';
import { healthRoutes } from './routes/health.routes.js';
import { overviewRoutes } from './routes/overview.routes.js';
import { repositoryRoutes } from './routes/repositories.routes.js';
import { sitemapRoutes } from './routes/sitemap.routes.js';

export interface AppOptions {
    corsAllowedOrigins: string[];
    checkDatabaseHealth: () => Promise<void>;
    logger?: boolean | { level: Env['LOG_LEVEL'] };
    syncScheduler?: SchedulerPluginOptions;
    repositoryStore: RepositoryStore;
    operatorCard: OperatorCard;
    siteUrl: string;
}

export async function buildApp(options: AppOptions): Promise<FastifyInstance> {
    const app = Fastify({
        logger: options.logger ?? false,
        trustProxy: true,
    });

    app.setValidatorCompiler(validatorCompiler);
    app.setSerializerCompiler(serializerCompiler);

    await app.register(corsPlugin, {
        allowedOrigins: options.corsAllowedOrigins,
    });
    await app.register(swaggerPlugin);
    await app.register(healthRoutes, {
        checkDatabaseHealth: options.checkDatabaseHealth,
    });
    await app.register(repositoryRoutes, {
        repositoryStore: options.repositoryStore,
    });
    await app.register(overviewRoutes, {
        repositoryStore: options.repositoryStore,
        operatorCard: options.operatorCard,
    });
    await app.register(sitemapRoutes, {
        repositoryStore: options.repositoryStore,
        siteUrl: options.siteUrl,
    });

    if (options.syncScheduler) {
        await app.register(schedulerPlugin, options.syncScheduler);
    }

    return app;
}
