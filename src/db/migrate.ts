import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { parseEnv } from '../config/env.js';
import { createDbClient } from './client.js';

async function runMigrations(): Promise<void> {
    const migrationsFolder = resolve(import.meta.dirname, '../../drizzle/migrations');
    const journalPath = join(migrationsFolder, 'meta', '_journal.json');

    if (!existsSync(journalPath)) {
        console.log('No migrations found, skipping.');
        return;
    }

    const env = parseEnv();
    const { db, close } = createDbClient(env.DATABASE_URL, { max: 1 });

    try {
        await migrate(db, { migrationsFolder });
        console.log('All migrations have been successfully applied.');
    } finally {
        await close();
    }
}

runMigrations().catch((error) => {
    console.error('Failed to apply migrations:', error);
    process.exitCode = 1;
});
