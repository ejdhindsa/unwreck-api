import type { DiscoveredRepository } from '../../domain/repository.js';

export const SyncTopic = {
    Ignore: 'unwreck-ignore',
    Pin: 'unwreck-pin',
} as const;

export type SyncTopicValue = (typeof SyncTopic)[keyof typeof SyncTopic];

const INTERNAL_SYNC_TOPICS = new Set<string>(Object.values(SyncTopic));

function hasTopic(topics: readonly string[], target: SyncTopicValue): boolean {
    return topics.some((topic) => topic.trim().toLowerCase() === target);
}

export function stripInternalSyncTopics(topics: readonly string[]): string[] {
    return topics.filter((topic) => !INTERNAL_SYNC_TOPICS.has(topic.trim().toLowerCase()));
}

export function shouldSkipRepository(repo: DiscoveredRepository): boolean {
    if (repo.isFork) return true;
    if (repo.isTemplate) return true;
    if (repo.totalCommitCount <= 0) return true;
    if (!repo.defaultBranch) return true;
    if (!repo.defaultBranchSha) return true;
    if (!repo.pushedAt) return true;
    if (hasTopic(repo.topics, SyncTopic.Ignore)) return true;

    return false;
}

export function isPinnedRepository(repo: DiscoveredRepository): boolean {
    return hasTopic(repo.topics, SyncTopic.Pin);
}

export function resolvePreviousSlugs(
    currentSlug: string,
    existingPreviousSlugs: readonly string[],
    nextSlug: string,
): string[] {
    if (currentSlug === nextSlug) {
        return [...existingPreviousSlugs];
    }

    const newSlugs: string[] = existingPreviousSlugs.filter((slug) => slug !== nextSlug);
    if (!newSlugs.includes(currentSlug)) {
        newSlugs.push(currentSlug);
    }

    return newSlugs;
}
