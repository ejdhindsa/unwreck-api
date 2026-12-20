import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';

const healthyResponseSchema = z.object({
    status: z.literal('ok'),
    database: z.literal('ok'),
    timestamp: z.string(),
});

const unhealthyResponseSchema = z.object({
    status: z.literal('degraded'),
    database: z.literal('unreachable'),
    timestamp: z.string(),
});

export interface HealthRoutesOptions {
    checkDatabaseHealth: () => Promise<void>;
}

export async function healthRoutes(
    app: FastifyInstance,
    options: HealthRoutesOptions,
): Promise<void> {
    const typedApp = app.withTypeProvider<ZodTypeProvider>();

    typedApp.get(
        '/health',
        {
            schema: {
                tags: ['System'],
                summary: 'Service and database health check',
                response: {
                    200: healthyResponseSchema,
                    503: unhealthyResponseSchema,
                },
            },
        },
        async (request, reply) => {
            const timestamp = new Date().toISOString();

            try {
                await options.checkDatabaseHealth();
                return reply.code(200).send({
                    status: 'ok',
                    database: 'ok',
                    timestamp,
                });
            } catch (err) {
                request.log.error({ err }, 'Database health check failed');
                return reply.code(503).send({
                    status: 'degraded',
                    database: 'unreachable',
                    timestamp,
                });
            }
        },
    );
}
