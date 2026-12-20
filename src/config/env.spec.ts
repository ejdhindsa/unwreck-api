import { describe, expect, it } from 'vitest';
import { parseEnv } from './env.js';

const VALID_DATABASE_URL = 'postgresql://unwreck:placeholder@localhost:5432/unwreck_dev';

describe('parseEnv', () => {
    it('fails closed on CORS_ALLOWED_ORIGINS when omitted', () => {
        const env = parseEnv({ DATABASE_URL: VALID_DATABASE_URL });

        expect(env.CORS_ALLOWED_ORIGINS).toEqual([]);
    });

    it('normalizes comma-separated CORS origins and rejects malformed entries', () => {
        const env = parseEnv({
            DATABASE_URL: VALID_DATABASE_URL,
            CORS_ALLOWED_ORIGINS: ' https://next.unwreck.dev , , https://unwreck.dev ',
        });

        expect(env.CORS_ALLOWED_ORIGINS).toEqual([
            'https://next.unwreck.dev',
            'https://unwreck.dev',
        ]);

        expect(() =>
            parseEnv({
                DATABASE_URL: VALID_DATABASE_URL,
                CORS_ALLOWED_ORIGINS: 'https://unwreck.dev,not-a-url',
            }),
        ).toThrow();
    });

    it('rejects non-postgres DATABASE_URL and empty-string PORT coercion', () => {
        expect(() => parseEnv({ DATABASE_URL: 'http://localhost:5432/db' })).toThrow();
        expect(() => parseEnv({ DATABASE_URL: VALID_DATABASE_URL, PORT: '' })).toThrow();
    });
});
