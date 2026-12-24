import type { DiscoveredRepository, RepositoryActivity } from './repository.js';

export interface GitHubClientOptions {
    token: string;
    username: string;
    fetchImpl?: typeof fetch;
}

export interface GitHubClient {
    listRepositories(): Promise<DiscoveredRepository[]>;
    getRepositoryActivity(owner: string, repo: string): Promise<RepositoryActivity>;
    getRateLimitRemaining(): number | null;
    getRepositoryReadme(owner: string, repo: string): Promise<string | null>;
}
