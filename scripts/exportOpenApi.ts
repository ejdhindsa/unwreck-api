import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildApp } from '../src/app.js';

async function exportOpenApi(): Promise<void> {
    const app = await buildApp({
        corsAllowedOrigins: [],
        checkDatabaseHealth: async () => {},
        repositoryStore: {
            listRepositories: async () => [],
            getRepositoryBySlug: async () => null,
            findCurrentSlugByPreviousSlug: async () => null,
        },
    });

    try {
        await app.ready();
        const spec = app.swagger();
        const outputPath = resolve(import.meta.dirname, '../openApiSpec.json');
        writeFileSync(outputPath, `${JSON.stringify(spec, null, 4)}\n`, 'utf8');
        console.log(`Exported OpenAPI spec to ${outputPath}`);
    } finally {
        await app.close();
    }
}

exportOpenApi().catch((err) => {
    console.error('Failed to export OpenAPI spec:', err);
    process.exitCode = 1;
});
