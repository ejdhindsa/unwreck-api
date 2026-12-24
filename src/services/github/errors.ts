export const GitHubErrorCode = {
    Unauthorized: 'GITHUB_UNAUTHORIZED',
    RateLimited: 'GITHUB_RATE_LIMITED',
    HttpError: 'GITHUB_HTTP_ERROR',
    GraphQlError: 'GITHUB_GRAPHQL_ERROR',
    EmptyResponse: 'GITHUB_EMPTY_RESPONSE',
} as const;

export type GitHubErrorCodeValue = (typeof GitHubErrorCode)[keyof typeof GitHubErrorCode];

export class GitHubApiError extends Error {
    readonly code: GitHubErrorCodeValue;
    readonly status?: number;

    constructor(
        code: GitHubErrorCodeValue,
        message: string,
        options?: { status?: number; cause?: unknown },
    ) {
        super(message, { cause: options?.cause });
        this.name = 'GitHubApiError';
        this.code = code;
        this.status = options?.status;
    }
}
