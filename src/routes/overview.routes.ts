import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { OperatorCard } from '../domain/overview.js';
import { RepositorySort, type RepositoryStore } from '../domain/repositoryStore.js';
import {
    repositorySummarySchema,
    serializeRepositorySummary,
} from './schemas/repository.schemas.js';

const operatorCardSchema = z.object({
    name: z.string(),
    headline: z.string(),
    summary: z.string(),
    websiteUrl: z.url(),
    githubUrl: z.url(),
});

const overviewResponseSchema = z.object({
    operatorCard: operatorCardSchema,
    pinnedRepositories: z.array(repositorySummarySchema),
});

export interface OverviewRoutesOptions {
    repositoryStore: RepositoryStore;
    operatorCard: OperatorCard;
}

export async function overviewRoutes(
    app: FastifyInstance,
    options: OverviewRoutesOptions,
): Promise<void> {
    const typedApp = app.withTypeProvider<ZodTypeProvider>();

    typedApp.get(
        '/api/overview',
        {
            schema: {
                tags: ['Overview'],
                summary: 'Returns operator card and overview',
                response: {
                    200: overviewResponseSchema,
                },
            },
        },
        async (_request, reply) => {
            const repositories = await options.repositoryStore.listRepositories({
                sort: RepositorySort.Updated,
                includeArchived: false,
                pinned: true,
            });

            return reply.code(200).send({
                operatorCard: options.operatorCard,
                pinnedRepositories: repositories.map(serializeRepositorySummary),
            });
        },
    );
}
