import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema/index.js';

interface DbClientOptions {
    max?: number;
}

export interface DbClient {
    db: NodePgDatabase<typeof schema>;
    pool: Pool;
    ping: () => Promise<void>;
    close: () => Promise<void>;
}

export function createDbClient(databaseUrl: string, options?: DbClientOptions): DbClient {
    const pool = new Pool({
        connectionString: databaseUrl,
        max: options?.max ?? 10,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 5_000,
    });

    const db = drizzle({ client: pool, schema });

    return {
        db,
        pool,
        async ping() {
            await pool.query('SELECT 1');
        },
        async close() {
            await pool.end();
        },
    };
}
