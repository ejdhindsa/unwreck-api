import type { FastifyDynamicSwaggerOptions } from '@fastify/swagger';
import { jsonSchemaTransform } from 'fastify-type-provider-zod';

export const openApiConfig: FastifyDynamicSwaggerOptions = {
    openapi: {
        openapi: '3.1.0',
        info: {
            title: 'unwreck-api',
            version: '0.1.0',
            description: 'API documentation for unwreck-api',
        },
    },
    transform: jsonSchemaTransform,
};
