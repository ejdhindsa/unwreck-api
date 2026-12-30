import { describe, expect, it } from 'vitest';
import { parseEnv } from './env.js';

const BASE_ENV = {
    DATABASE_URL: 'postgresql://unwreck:placeholder@localhost:5432/unwreck_dev',
    GITHUB_TOKEN: 'github_pat_placeholder',
    GITHUB_USERNAME: 'ejdhindsa',
};

describe('parseEnv', () => {
    it('fails closed on CORS_ALLOWED_ORIGINS when omitted', () => {
        const env = parseEnv(BASE_ENV);

        expect(env.CORS_ALLOWED_ORIGINS).toEqual([]);
    });

    it('normalizes comma-separated CORS origins and rejects malformed entries', () => {
        const env = parseEnv({
            ...BASE_ENV,
            CORS_ALLOWED_ORIGINS: ' https://next.unwreck.dev , , https://unwreck.dev ',
        });

        expect(env.CORS_ALLOWED_ORIGINS).toEqual([
            'https://next.unwreck.dev',
            'https://unwreck.dev',
        ]);

        expect(() =>
            parseEnv({
                ...BASE_ENV,
                CORS_ALLOWED_ORIGINS: 'https://unwreck.dev,not-a-url',
            }),
        ).toThrow();
    });

    it('rejects non-postgres DATABASE_URL and empty-string PORT coercion', () => {
        expect(() => parseEnv({ ...BASE_ENV, DATABASE_URL: 'http://localhost:5432/db' })).toThrow();
        expect(() => parseEnv({ ...BASE_ENV, PORT: '' })).toThrow();
    });

    it('trims GitHub sync credentials, defaults interval, and rejects malformed inputs', () => {
        const env = parseEnv({
            ...BASE_ENV,
            GITHUB_TOKEN: '  github_pat_placeholder  ',
            GITHUB_USERNAME: '  ejdhindsa  ',
        });

        expect(env.GITHUB_TOKEN).toBe('github_pat_placeholder');
        expect(env.GITHUB_USERNAME).toBe('ejdhindsa');
        expect(env.SYNC_INTERVAL_MINUTES).toBe(30);

        expect(() => parseEnv({ ...BASE_ENV, GITHUB_USERNAME: '@ejdhindsa' })).toThrow();
        expect(() =>
            parseEnv({ ...BASE_ENV, GITHUB_USERNAME: 'https://github.com/ejdhindsa' }),
        ).toThrow();
        expect(() => parseEnv({ ...BASE_ENV, SYNC_INTERVAL_MINUTES: '' })).toThrow();
    });

    it('defaults and normalizes PUBLIC_SITE_URL and rejects non-http protocols', () => {
        expect(parseEnv(BASE_ENV).PUBLIC_SITE_URL).toBe('https://unwreck.dev');
        expect(
            parseEnv({ ...BASE_ENV, PUBLIC_SITE_URL: '  https://next.unwreck.dev///  ' })
                .PUBLIC_SITE_URL,
        ).toBe('https://next.unwreck.dev');
        expect(() => parseEnv({ ...BASE_ENV, PUBLIC_SITE_URL: 'ftp://unwreck.dev' })).toThrow();
    });
});
