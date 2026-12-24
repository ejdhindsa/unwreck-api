export const LIST_REPOSITORIES_QUERY = `
    query ListRepositories($login: String!, $pageSize: Int!, $cursor: String) {
        user(login: $login) {
            repositories(
                first: $pageSize
                after: $cursor
                ownerAffiliations: [OWNER]
                privacy: PUBLIC
                orderBy: { field: PUSHED_AT, direction: DESC }
            ) {
                pageInfo {
                    hasNextPage
                    endCursor
                }
                nodes {
                    id
                    name
                    nameWithOwner
                    description
                    url
                    homepageUrl
                    defaultBranchRef {
                        name
                        target {
                            ... on Commit {
                                oid
                                history {
                                    totalCount
                                }
                            }
                        }
                    }
                    primaryLanguage {
                        name
                        color
                    }
                    repositoryTopics(first: 20) {
                        nodes {
                            topic {
                                name
                            }
                        }
                    }
                    licenseInfo {
                        spdxId
                    }
                    stargazerCount
                    forkCount
                    issues(states: OPEN) {
                        totalCount
                    }
                    pullRequests(states: MERGED) {
                        totalCount
                    }
                    isFork
                    isTemplate
                    isArchived
                    createdAt
                    updatedAt
                    pushedAt
                }
            }
        }
    }
`;

export interface RawRepositoryNode {
    id: string;
    name: string;
    nameWithOwner: string;
    description: string | null;
    url: string;
    homepageUrl: string | null;
    defaultBranchRef: {
        name: string;
        target: {
            oid?: string;
            history?: {
                totalCount: number;
            };
        } | null;
    } | null;
    primaryLanguage: {
        name: string;
        color: string | null;
    } | null;
    repositoryTopics: {
        nodes: Array<{
            topic: {
                name: string;
            };
        } | null> | null;
    };
    licenseInfo: {
        spdxId: string | null;
    } | null;
    stargazerCount: number;
    forkCount: number;
    issues: {
        totalCount: number;
    };
    pullRequests: {
        totalCount: number;
    };
    isFork: boolean;
    isTemplate: boolean;
    isArchived: boolean;
    createdAt: string;
    updatedAt: string;
    pushedAt: string | null;
}

export interface ListRepositoriesData {
    user: {
        repositories: {
            pageInfo: {
                hasNextPage: boolean;
                endCursor: string | null;
            };
            nodes: Array<RawRepositoryNode | null> | null;
        };
    } | null;
}

export const REPOSITORY_ACTIVITY_QUERY = `
    query RepositoryActivity($owner: String!, $name: String!, $commitLimit: Int!, $prFetchLimit: Int!) {
        repository(owner: $owner, name: $name) {
            defaultBranchRef {
                target {
                    ... on Commit {
                        history(first: $commitLimit) {
                            nodes {
                                oid
                                messageHeadline
                                messageBody
                                url
                                additions
                                deletions
                                committedDate
                                author {
                                    name
                                    user {
                                        login
                                    }
                                }
                            }
                        }
                    }
                }
            }
            pullRequests(
                states: MERGED
                first: $prFetchLimit
                orderBy: { field: UPDATED_AT, direction: DESC }
            ) {
                nodes {
                    id
                    number
                    title
                    body
                    url
                    author {
                        login
                    }
                    mergedAt
                    additions
                    deletions
                    changedFiles
                    mergeCommit {
                        oid
                    }
                }
            }
        }
    }
`;

export interface RawCommitNode {
    oid: string;
    messageHeadline: string;
    messageBody: string | null;
    url: string;
    additions: number;
    deletions: number;
    committedDate: string;
    author: {
        name: string | null;
        user: {
            login: string;
        } | null;
    } | null;
}

export interface RawPullRequestNode {
    id: string;
    number: number;
    title: string;
    body: string | null;
    url: string;
    author: {
        login: string;
    } | null;
    mergedAt: string | null;
    additions: number;
    deletions: number;
    changedFiles: number;
    mergeCommit: {
        oid: string;
    } | null;
}

export interface RepositoryActivityData {
    repository: {
        defaultBranchRef: {
            target: {
                history?: {
                    nodes: Array<RawCommitNode | null> | null;
                } | null;
            } | null;
        } | null;
        pullRequests: {
            nodes: Array<RawPullRequestNode | null> | null;
        };
    } | null;
}
