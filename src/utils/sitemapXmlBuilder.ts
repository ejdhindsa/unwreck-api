export interface SitemapRepositoryEntry {
    slug: string;
    pushedAt: Date;
}

const STATIC_SITEMAP_PATHS = ['/', '/projects', '/roadmap'] as const;
const SITEMAP_XML_HEADER = '<?xml version="1.0" encoding="UTF-8"?>';
const SITEMAP_XMLNS = 'http://www.sitemaps.org/schemas/sitemap/0.9';
const XML_ESCAPE_REGEX = /[&<>"']/g;
const XML_ESCAPE_MAP: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&apos;',
};

function escapeXml(value: string): string {
    return value.replace(XML_ESCAPE_REGEX, (char) => XML_ESCAPE_MAP[char] ?? char);
}

function buildUrlEntry(loc: string, lastmod?: Date): string {
    const entries = ['    <url>', `        <loc>${escapeXml(loc)}</loc>`];

    if (lastmod) {
        entries.push(`        <lastmod>${lastmod.toISOString()}</lastmod>`);
    }

    entries.push('    </url>');
    return entries.join('\n');
}

export function buildSitemapXml(
    siteUrl: string,
    repositories: readonly SitemapRepositoryEntry[],
): string {
    const baseUrl = siteUrl.replace(/\/+$/, '');
    const lines: string[] = [SITEMAP_XML_HEADER, `<urlset xmlns="${SITEMAP_XMLNS}">`];

    for (const path of STATIC_SITEMAP_PATHS) {
        lines.push(buildUrlEntry(`${baseUrl}${path}`));
    }

    for (const repo of repositories) {
        lines.push(
            buildUrlEntry(`${baseUrl}/projects/${encodeURIComponent(repo.slug)}`, repo.pushedAt),
        );
    }

    lines.push('</urlset>');
    return `${lines.join('\n')}\n`;
}
