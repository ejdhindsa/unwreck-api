import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import {
    type RepositoryCommit,
    type RepositoryDossier,
    type RepositoryPullRequest,
    RepositorySort,
    type RepositoryStore,
} from '../domain/repositoryStore.js';
import { rewriteReadmeUrls } from '../utils/readmeUrlRewriter.js';
import {
    repositorySummarySchema,
    serializeRepositorySummary,
} from './schemas/repository.schemas.js';

const queryBooleanSchema = z.enum(['true', 'false']).transform((value) => value === 'true');

const listRepositoriesQuerySchema = z.object({
    sort: z.enum([RepositorySort.Updated, RepositorySort.Commits]).default(RepositorySort.Updated),
    language: z.string().trim().min(1).optional(),
    includeArchived: queryBooleanSchema.default(true),
    pinned: queryBooleanSchema.optional(),
});

const repositoryParamsSchema = z.object({
    slug: z.string().trim().min(1),
});

const pullRequestSchema = z.object({
    id: z.string(),
    number: z.number().int(),
    title: z.string(),
    body: z.string().nullable(),
    url: z.string(),
    authorLogin: z.string().nullable(),
    mergedAt: z.iso.datetime(),
    mergeCommitSha: z.string().nullable(),
    additions: z.number().int(),
    deletions: z.number().int(),
    changedFiles: z.number().int(),
});

const commitSchema = z.object({
    sha: z.string(),
    messageHeadline: z.string(),
    messageBody: z.string().nullable(),
    url: z.string(),
    authorName: z.string(),
    authorLogin: z.string().nullable(),
    additions: z.number().int(),
    deletions: z.number().int(),
    committedAt: z.iso.datetime(),
});

const listRepositoriesResponseSchema = z.object({
    repositories: z.array(repositorySummarySchema),
});

const repositoryDossierSchema = repositorySummarySchema.extend({
    readmeMarkdown: z.string().nullable(),
    pullRequests: z.array(pullRequestSchema),
    commits: z.array(commitSchema),
});

const problemDetailsSchema = z.object({
    type: z.string(),
    title: z.string(),
    status: z.number().int(),
    detail: z.string(),
    code: z.string(),
});

function serializePullRequest(pr: RepositoryPullRequest) {
    return {
        ...pr,
        mergedAt: pr.mergedAt.toISOString(),
    };
}

function serializeCommit(commit: RepositoryCommit) {
    return {
        ...commit,
        committedAt: commit.committedAt.toISOString(),
    };
}

function serializeRepositoryDossier(dossier: RepositoryDossier) {
    const readmeMarkdown =
        dossier.readmeMarkdown === null
            ? null
            : rewriteReadmeUrls(dossier.readmeMarkdown, {
                  fullName: dossier.fullName,
                  defaultBranch: dossier.defaultBranch,
              });

    return {
        ...serializeRepositorySummary(dossier),
        readmeMarkdown,
        pullRequests: dossier.pullRequests.map(serializePullRequest),
        commits: dossier.commits.map(serializeCommit),
    };
}

export interface RepositoryRoutesOptions {
    repositoryStore: RepositoryStore;
}

export async function repositoryRoutes(
    app: FastifyInstance,
    options: RepositoryRoutesOptions,
): Promise<void> {
    const typedApp = app.withTypeProvider<ZodTypeProvider>();

    typedApp.get(
        '/api/repositories',
        {
            schema: {
                tags: ['Repositories'],
                summary: 'Return all repositories',
                querystring: listRepositoriesQuerySchema,
                response: {
                    200: listRepositoriesResponseSchema,
                },
            },
        },
        async (request, reply) => {
            const repos = await options.repositoryStore.listRepositories(request.query);

            return reply.code(200).send({
                repositories: repos.map(serializeRepositorySummary),
            });
        },
    );

    typedApp.get(
        '/api/repositories/:slug',
        {
            schema: {
                tags: ['Repositories'],
                summary: 'Return a repository',
                params: repositoryParamsSchema,
                response: {
                    200: repositoryDossierSchema,
                    301: z.null().describe('Moved permanently to the current slug'),
                    404: problemDetailsSchema,
                },
            },
        },
        async (request, reply) => {
            const normalizedSlug = request.params.slug.toLowerCase();
            const dossier = await options.repositoryStore.getRepositoryBySlug(normalizedSlug);

            if (dossier) {
                return reply.code(200).send(serializeRepositoryDossier(dossier));
            }

            const currentSlug =
                await options.repositoryStore.findCurrentSlugByPreviousSlug(normalizedSlug);

            if (currentSlug) {
                return reply.redirect(`/api/repositories/${encodeURIComponent(currentSlug)}`, 301);
            }

            return reply.code(404).send({
                type: 'about:blank',
                title: 'Repository not found',
                status: 404,
                detail: `No repository found for slug "${normalizedSlug}"`,
                code: 'REPOSITORY_NOT_FOUND',
            });
        },
    );
}
