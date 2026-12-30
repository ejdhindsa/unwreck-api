import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';
import { DEFAULT_OPERATOR_CARD } from '../domain/overview.js';
import type { RepositoryStore } from '../domain/repositoryStore.js';

const stubRepositoryStore: RepositoryStore = {
    listRepositories: async () => [],
    getRepositoryBySlug: async () => null,
    findCurrentSlugByPreviousSlug: async () => null,
};

describe('health, OpenAPI, and CORS wiring', () => {
    let app: FastifyInstance | undefined;

    afterEach(async () => {
        await app?.close();
        app = undefined;
    });

    it('returns 200 ok when database ping succeeds', async () => {
        app = await buildApp({
            corsAllowedOrigins: [],
            checkDatabaseHealth: async () => {},
            repositoryStore: stubRepositoryStore,
            operatorCard: DEFAULT_OPERATOR_CARD,
            siteUrl: 'https://unwreck.dev',
        });

        const response = await app.inject({ method: 'GET', url: '/health' });
        const body = response.json<{ status: string; database: string; timestamp: string }>();

        expect(response.statusCode).toBe(200);
        expect(body.status).toBe('ok');
        expect(body.database).toBe('ok');
        expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
    });

    it('returns 503 degraded without leaking internal database error details', async () => {
        const sensitiveMessage = 'password authentication failed for user "unwreck" at 10.0.0.5';
        app = await buildApp({
            corsAllowedOrigins: [],
            checkDatabaseHealth: async () => {
                throw new Error(sensitiveMessage);
            },
            repositoryStore: stubRepositoryStore,
            operatorCard: DEFAULT_OPERATOR_CARD,
            siteUrl: 'https://unwreck.dev',
        });

        const response = await app.inject({ method: 'GET', url: '/health' });
        const body = response.json<{ status: string; database: string; timestamp: string }>();

        expect(response.statusCode).toBe(503);
        expect(body.status).toBe('degraded');
        expect(body.database).toBe('unreachable');
        expect(response.body).not.toContain(sensitiveMessage);
    });

    it('publishes an OpenAPI 3.1 contract containing /health and hiding itself', async () => {
        app = await buildApp({
            corsAllowedOrigins: [],
            checkDatabaseHealth: async () => {},
            repositoryStore: stubRepositoryStore,
            operatorCard: DEFAULT_OPERATOR_CARD,
            siteUrl: 'https://unwreck.dev',
        });

        const response = await app.inject({ method: 'GET', url: '/api/openapi.json' });
        const spec = response.json<{
            openapi: string;
            paths: Record<string, { get?: { responses?: Record<string, unknown> } }>;
        }>();

        expect(response.statusCode).toBe(200);
        expect(spec.openapi).toBe('3.1.0');
        expect(spec.paths['/health']?.get?.responses).toHaveProperty('200');
        expect(spec.paths['/health']?.get?.responses).toHaveProperty('503');
        expect(spec.paths['/api/openapi.json']).toBeUndefined();
    });

    it('enforces the CORS allowlist and fails closed for unlisted origins', async () => {
        app = await buildApp({
            corsAllowedOrigins: ['https://next.unwreck.dev'],
            checkDatabaseHealth: async () => {},
            repositoryStore: stubRepositoryStore,
            operatorCard: DEFAULT_OPERATOR_CARD,
            siteUrl: 'https://unwreck.dev',
        });

        const allowed = await app.inject({
            method: 'GET',
            url: '/health',
            headers: { origin: 'https://next.unwreck.dev' },
        });
        expect(allowed.headers['access-control-allow-origin']).toBe('https://next.unwreck.dev');

        const denied = await app.inject({
            method: 'GET',
            url: '/health',
            headers: { origin: 'https://evil.example' },
        });
        expect(denied.headers['access-control-allow-origin']).toBeUndefined();
    });
});
