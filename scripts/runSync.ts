import { parseEnv } from '../src/config/env.js';
import { createDbClient } from '../src/db/client.js';
import { SyncRunStatus, SyncTrigger } from '../src/db/schema/enums.js';
import { createSyncStore } from '../src/repositories/sync.repository.js';
import { createGitHubClient } from '../src/services/github/githubGraphQl.service.js';
import { createSyncOrchestrator } from '../src/services/sync/syncOrchestrator.service.js';

async function main(): Promise<void> {
    const env = parseEnv();
    const { db, close } = createDbClient(env.DATABASE_URL, { max: 1 });

    try {
        const githubClient = createGitHubClient({
            token: env.GITHUB_TOKEN,
            username: env.GITHUB_USERNAME,
        });
        const syncStore = createSyncStore(db);
        const syncOrchestrator = createSyncOrchestrator({ githubClient, syncStore });
        const result = await syncOrchestrator.runSync(SyncTrigger.Cli);

        console.log(result);

        if (result.status === SyncRunStatus.Failed) {
            console.error(result.errorMessage);
            process.exitCode = 1;
        }
    } finally {
        await close();
    }
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
