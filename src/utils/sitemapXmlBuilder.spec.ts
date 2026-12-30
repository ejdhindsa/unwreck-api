import { describe, expect, it } from 'vitest';
import { buildSitemapXml } from './sitemapXmlBuilder.js';

describe('buildSitemapXml', () => {
    it('builds valid Sitemaps 0.9 XML with static routes and repository entries', () => {
        const xml = buildSitemapXml('https://unwreck.dev/', [
            {
                slug: 'unwreck-api',
                pushedAt: new Date('2026-12-29T23:00:00.000Z'),
            },
            {
                slug: 'unwreck-web',
                pushedAt: new Date('2026-12-28T10:30:00.000Z'),
            },
        ]);

        expect(xml).toBe(
            [
                '<?xml version="1.0" encoding="UTF-8"?>',
                '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
                '    <url>',
                '        <loc>https://unwreck.dev/</loc>',
                '    </url>',
                '    <url>',
                '        <loc>https://unwreck.dev/projects</loc>',
                '    </url>',
                '    <url>',
                '        <loc>https://unwreck.dev/roadmap</loc>',
                '    </url>',
                '    <url>',
                '        <loc>https://unwreck.dev/projects/unwreck-api</loc>',
                '        <lastmod>2026-12-29T23:00:00.000Z</lastmod>',
                '    </url>',
                '    <url>',
                '        <loc>https://unwreck.dev/projects/unwreck-web</loc>',
                '        <lastmod>2026-12-28T10:30:00.000Z</lastmod>',
                '    </url>',
                '</urlset>',
                '',
            ].join('\n'),
        );
    });

    it('renders only static routes when there are no visible repositories', () => {
        const xml = buildSitemapXml('https://unwreck.dev', []);

        expect(xml).toContain('<loc>https://unwreck.dev/</loc>');
        expect(xml).toContain('<loc>https://unwreck.dev/projects</loc>');
        expect(xml).toContain('<loc>https://unwreck.dev/roadmap</loc>');
        expect(xml).not.toContain('<lastmod>');
    });

    it('encodes repository slugs and escapes XML special characters in URLs', () => {
        const xml = buildSitemapXml('https://unwreck.dev/?a=1&b=2', [
            {
                slug: 'repo with space',
                pushedAt: new Date('2026-12-29T00:00:00.000Z'),
            },
        ]);

        expect(xml).toContain('<loc>https://unwreck.dev/?a=1&amp;b=2/</loc>');
        expect(xml).toContain(
            '<loc>https://unwreck.dev/?a=1&amp;b=2/projects/repo%20with%20space</loc>',
        );
    });
});
