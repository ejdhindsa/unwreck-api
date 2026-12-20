import swagger from '@fastify/swagger';
import type { FastifyInstance } from 'fastify';
import fp from 'fastify-plugin';
import { openApiConfig } from '../config/openApi.config.js';

export const swaggerPlugin = fp(async (app: FastifyInstance) => {
    await app.register(swagger, openApiConfig);

    app.get('/api/openapi.json', { schema: { hide: true } }, async () => app.swagger());
});
