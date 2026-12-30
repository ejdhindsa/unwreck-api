import { z } from 'zod';

const corsOriginsSchema = z
    .string()
    .default('')
    .transform((value) =>
        value
            .split(',')
            .map((origin) => origin.trim())
            .filter((origin) => origin.length > 0),
    )
    .pipe(z.array(z.url({ protocol: /^https?$/ })));

const envSchema = z.object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    HOST: z.string().min(1).default('0.0.0.0'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    LOG_LEVEL: z
        .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
        .default('info'),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    CORS_ALLOWED_ORIGINS: corsOriginsSchema,
    GITHUB_TOKEN: z.string().trim().min(1),
    GITHUB_USERNAME: z
        .string()
        .trim()
        .regex(/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/),
    SYNC_INTERVAL_MINUTES: z.coerce.number().int().min(5).max(1440).default(30),
    PUBLIC_SITE_URL: z
        .string()
        .trim()
        .default('https://unwreck.dev')
        .pipe(z.url({ protocol: /^https?$/ }))
        .transform((value) => value.replace(/\/+$/, '')),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(raw: NodeJS.ProcessEnv = process.env): Env {
    return envSchema.parse(raw);
}
