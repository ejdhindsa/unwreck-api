import Fastify, { type FastifyInstance } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import type { Env } from './config/env.js';
import { corsPlugin } from './plugins/cors.plugin.js';
import { type SchedulerPluginOptions, schedulerPlugin } from './plugins/scheduler.plugin.js';
import { swaggerPlugin } from './plugins/swagger.plugin.js';
import { healthRoutes } from './routes/health.routes.js';

export interface AppOptions {
    corsAllowedOrigins: string[];
    checkDatabaseHealth: () => Promise<void>;
    logger?: boolean | { level: Env['LOG_LEVEL'] };
    syncScheduler?: SchedulerPluginOptions;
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

    if (options.syncScheduler) {
        await app.register(schedulerPlugin, options.syncScheduler);
    }

    return app;
}
