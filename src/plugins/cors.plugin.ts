import cors from '@fastify/cors';
import type { FastifyInstance } from 'fastify';
import fp from 'fastify-plugin';

export interface CorsPluginOptions {
    allowedOrigins: string[];
}

export const corsPlugin = fp(async (app: FastifyInstance, options: CorsPluginOptions) => {
    await app.register(cors, {
        origin: options.allowedOrigins.length > 0 ? options.allowedOrigins : false,
    });
});
