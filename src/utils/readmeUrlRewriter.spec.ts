import { describe, expect, it } from 'vitest';
import { type ReadmeUrlRewriterContext, rewriteReadmeUrls } from './readmeUrlRewriter.js';

const CONTEXT: ReadmeUrlRewriterContext = {
    fullName: 'ejdhindsa/unwreck-api',
    defaultBranch: 'main',
};

describe('rewriteReadmeUrls', () => {
    it('rewrites relative markdown images to raw.githubusercontent.com and links to github.com', () => {
        const input = [
            '![Architecture](./docs/arch.png)',
            '![Banner](assets/banner.svg "Project Banner")',
            '![Root Image](/images/hero.webp)',
            '![Versioned](./docs/diagram_(v2).png)',
            '[Setup Guide](./docs/setup.md#install)',
            '[License](LICENSE "GPL-3.0")',
            '[Diagram](<./docs/my diagram.png>)',
        ].join('\n');

        const result = rewriteReadmeUrls(input, CONTEXT);

        expect(result).toBe(
            [
                '![Architecture](https://raw.githubusercontent.com/ejdhindsa/unwreck-api/main/docs/arch.png)',
                '![Banner](https://raw.githubusercontent.com/ejdhindsa/unwreck-api/main/assets/banner.svg "Project Banner")',
                '![Root Image](https://raw.githubusercontent.com/ejdhindsa/unwreck-api/main/images/hero.webp)',
                '![Versioned](https://raw.githubusercontent.com/ejdhindsa/unwreck-api/main/docs/diagram_(v2).png)',
                '[Setup Guide](https://github.com/ejdhindsa/unwreck-api/blob/main/docs/setup.md#install)',
                '[License](https://github.com/ejdhindsa/unwreck-api/blob/main/LICENSE "GPL-3.0")',
                '[Diagram](<https://github.com/ejdhindsa/unwreck-api/blob/main/docs/my%20diagram.png>)',
            ].join('\n'),
        );
    });

    it('rewrites both the image and outer link on linked badges', () => {
        const input = '[![CI](./badges/ci.svg)](./docs/ci.md)';

        expect(rewriteReadmeUrls(input, CONTEXT)).toBe(
            '[![CI](https://raw.githubusercontent.com/ejdhindsa/unwreck-api/main/badges/ci.svg)](https://github.com/ejdhindsa/unwreck-api/blob/main/docs/ci.md)',
        );
    });

    it('rewrites relative paths in inline HTML img and anchor tags', () => {
        const input = [
            '<p align="center"><img src="./docs/preview.png" width="600" alt="Preview" /></p>',
            "<a href='./CONTRIBUTING.md#workflow'>Contributing</a>",
            '<img src="https://cdn.example.com/logo.png" />',
        ].join('\n');

        const result = rewriteReadmeUrls(input, CONTEXT);

        expect(result).toBe(
            [
                '<p align="center"><img src="https://raw.githubusercontent.com/ejdhindsa/unwreck-api/main/docs/preview.png" width="600" alt="Preview" /></p>',
                "<a href='https://github.com/ejdhindsa/unwreck-api/blob/main/CONTRIBUTING.md#workflow'>Contributing</a>",
                '<img src="https://cdn.example.com/logo.png" />',
            ].join('\n'),
        );
    });

    it('leaves absolute URLs, protocol-relative URLs, non-http schemes, and hash anchors unchanged', () => {
        const input = [
            '![Remote](https://example.com/a.png)',
            '![Protocol Relative](//cdn.example.com/b.png)',
            '[Homepage](http://unwreck.dev)',
            '[Email](mailto:test@example.com)',
            '[Section](#getting-started)',
            '<a href="#top">Back to top</a>',
        ].join('\n');

        expect(rewriteReadmeUrls(input, CONTEXT)).toBe(input);
    });

    it('preserves inline code spans while rewriting surrounding links and unmatched backticks', () => {
        const input = [
            '`![Start](./start.png)` then [Guide](./guide.md)',
            'Use ``![Nested `tick`](./nested.png)`` and ![Real](./real.png)',
            'Unmatched [see `foo](./bar.md)',
        ].join('\n');

        const result = rewriteReadmeUrls(input, CONTEXT);

        expect(result).toBe(
            [
                '`![Start](./start.png)` then [Guide](https://github.com/ejdhindsa/unwreck-api/blob/main/guide.md)',
                'Use ``![Nested `tick`](./nested.png)`` and ![Real](https://raw.githubusercontent.com/ejdhindsa/unwreck-api/main/real.png)',
                'Unmatched [see `foo](https://github.com/ejdhindsa/unwreck-api/blob/main/bar.md)',
            ].join('\n'),
        );
    });

    it('does not rewrite links inside fenced code blocks including CRLF and nested fences', () => {
        const input = [
            '```markdown',
            '![Fenced](./fenced.png)',
            '[Fenced Link](./fenced.md)',
            '<img src="./fenced-html.png" />',
            '```',
            '````markdown',
            '```',
            '![Still Fenced](./still-fenced.png)',
            '````',
            '~~~html',
            '<a href="./tilde.md">tilde</a>',
            '~~~',
            '![Outside](./outside.png)',
        ].join('\r\n');

        const result = rewriteReadmeUrls(input, CONTEXT);

        expect(result).toBe(
            [
                '```markdown',
                '![Fenced](./fenced.png)',
                '[Fenced Link](./fenced.md)',
                '<img src="./fenced-html.png" />',
                '```',
                '````markdown',
                '```',
                '![Still Fenced](./still-fenced.png)',
                '````',
                '~~~html',
                '<a href="./tilde.md">tilde</a>',
                '~~~',
                '![Outside](https://raw.githubusercontent.com/ejdhindsa/unwreck-api/main/outside.png)',
            ].join('\r\n'),
        );
    });

    it('encodes defaultBranch segments while keeping slashes intact', () => {
        const result = rewriteReadmeUrls('![Shot](./shot.png)', {
            fullName: 'ejdhindsa/unwreck-api',
            defaultBranch: 'release/v1 beta',
        });

        expect(result).toBe(
            '![Shot](https://raw.githubusercontent.com/ejdhindsa/unwreck-api/release/v1%20beta/shot.png)',
        );
    });
});
