import { describe, expect, it } from 'vitest';
import type { DiscoveredRepository } from '../../domain/repository.js';
import {
    isPinnedRepository,
    resolvePreviousSlugs,
    SyncTopic,
    shouldSkipRepository,
    stripInternalSyncTopics,
} from './syncRules.js';

function makeRepo(overrides: Partial<DiscoveredRepository> = {}): DiscoveredRepository {
    return {
        id: 'R_1',
        name: 'unwreck-api',
        fullName: 'ejdhindsa/unwreck-api',
        description: 'Backend service',
        url: 'https://github.com/ejdhindsa/unwreck-api',
        homepageUrl: 'https://unwreck.dev',
        defaultBranch: 'main',
        defaultBranchSha: 'abc123',
        primaryLanguage: 'TypeScript',
        primaryLanguageColor: '#3178c6',
        mergedPrCount: 4,
        topics: [],
        licenseSpdx: 'GPL-3.0',
        starsCount: 2,
        forksCount: 0,
        openIssuesCount: 1,
        totalCommitCount: 25,
        isFork: false,
        isTemplate: false,
        isArchived: false,
        githubCreatedAt: new Date('2026-12-01T00:00:00Z'),
        githubUpdatedAt: new Date('2026-12-10T00:00:00Z'),
        pushedAt: new Date('2026-12-12T00:00:00Z'),
        ...overrides,
    };
}

describe('shouldSkipRepository', () => {
    it('keeps a normal public repository, including archived ones', () => {
        expect(shouldSkipRepository(makeRepo())).toBe(false);
        expect(shouldSkipRepository(makeRepo({ isArchived: true }))).toBe(false);
    });

    it('skips forks and templates', () => {
        expect(shouldSkipRepository(makeRepo({ isFork: true }))).toBe(true);
        expect(shouldSkipRepository(makeRepo({ isTemplate: true }))).toBe(true);
    });

    it('skips empty repositories with zero commits or missing branch metadata', () => {
        expect(shouldSkipRepository(makeRepo({ totalCommitCount: 0 }))).toBe(true);
        expect(shouldSkipRepository(makeRepo({ defaultBranch: null }))).toBe(true);
        expect(shouldSkipRepository(makeRepo({ defaultBranchSha: null }))).toBe(true);
        expect(shouldSkipRepository(makeRepo({ pushedAt: null }))).toBe(true);
    });

    it('skips repositories tagged with unwreck-ignore regardless of casing or pin topic', () => {
        expect(shouldSkipRepository(makeRepo({ topics: [SyncTopic.Ignore] }))).toBe(true);
        expect(shouldSkipRepository(makeRepo({ topics: [' UNWRECK-IGNORE '] }))).toBe(true);
        const ignoredAndPinned = makeRepo({ topics: [SyncTopic.Pin, SyncTopic.Ignore] });
        expect(shouldSkipRepository(ignoredAndPinned)).toBe(true);
    });
});

describe('isPinnedRepository', () => {
    it('returns true when the unwreck-pin topic is present', () => {
        expect(isPinnedRepository(makeRepo({ topics: [SyncTopic.Pin] }))).toBe(true);
        expect(isPinnedRepository(makeRepo({ topics: ['typescript', ' UNWRECK-PIN '] }))).toBe(
            true,
        );
    });

    it('returns false when the unwreck-pin topic is absent', () => {
        expect(isPinnedRepository(makeRepo({ topics: [] }))).toBe(false);
        expect(isPinnedRepository(makeRepo({ topics: ['typescript', 'fastify'] }))).toBe(false);
    });
});

describe('resolvePreviousSlugs', () => {
    it('keeps existing previous slugs unchanged when the slug did not change', () => {
        const existing = ['legacy-slug'];
        const result = resolvePreviousSlugs('unwreck-api', existing, 'unwreck-api');

        expect(result).toEqual(['legacy-slug']);
        expect(result).not.toBe(existing);
    });

    it('appends the old slug on rename across multiple renames', () => {
        expect(resolvePreviousSlugs('old-name', [], 'new-name')).toEqual(['old-name']);
        expect(resolvePreviousSlugs('new-name', ['old-name'], 'newest-name')).toEqual([
            'old-name',
            'new-name',
        ]);
    });

    it('drops the target slug when renaming back and avoids duplicates', () => {
        expect(resolvePreviousSlugs('new-name', ['old-name'], 'old-name')).toEqual(['new-name']);
        expect(resolvePreviousSlugs('alpha', ['alpha', 'beta'], 'gamma')).toEqual([
            'alpha',
            'beta',
        ]);
    });
});

describe('stripInternalSyncTopics', () => {
    it('removes internal sync topics regardless of casing or whitespace while preserving public topics', () => {
        expect(
            stripInternalSyncTopics([
                'typescript',
                SyncTopic.Pin,
                ' UNWRECK-IGNORE ',
                'fastify',
                'Unwreck-Pin',
            ]),
        ).toEqual(['typescript', 'fastify']);
    });
});
