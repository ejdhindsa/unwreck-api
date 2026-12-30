import type { FastifyInstance } from 'fastify';
import { RepositorySort, type RepositoryStore } from '../domain/repositoryStore.js';
import { buildSitemapXml } from '../utils/sitemapXmlBuilder.js';

const DEFAULT_SITEMAP_CACHE_TTL_MS = 60 * 60 * 1000;
const SITEMAP_CACHE_CONTROL = 'public, max-age=3600';
const SITEMAP_CONTENT_TYPE = 'application/xml; charset=utf-8';

export interface SitemapRoutesOptions {
    repositoryStore: RepositoryStore;
    siteUrl: string;
    cacheTtlMs?: number;
}

export async function sitemapRoutes(
    app: FastifyInstance,
    options: SitemapRoutesOptions,
): Promise<void> {
    const cacheTtlMs = options.cacheTtlMs ?? DEFAULT_SITEMAP_CACHE_TTL_MS;
    let cached: { xml: string; expiresAt: number } | null = null;
    let inFlight: Promise<string> | null = null;

    async function getSitemapXml(): Promise<string> {
        const now = Date.now();
        if (cached && now < cached.expiresAt) {
            return cached.xml;
        }

        if (inFlight) {
            return inFlight;
        }

        inFlight = (async () => {
            const repositories = await options.repositoryStore.listRepositories({
                sort: RepositorySort.Updated,
                includeArchived: true,
            });
            const xml = buildSitemapXml(options.siteUrl, repositories);
            cached = {
                xml,
                expiresAt: Date.now() + cacheTtlMs,
            };
            return xml;
        })();

        try {
            return await inFlight;
        } finally {
            inFlight = null;
        }
    }

    app.get('/sitemap.xml', { schema: { hide: true } }, async (_request, reply) => {
        const xml = await getSitemapXml();
        return reply
            .code(200)
            .header('cache-control', SITEMAP_CACHE_CONTROL)
            .type(SITEMAP_CONTENT_TYPE)
            .send(xml);
    });
}
