export interface ReadmeUrlRewriterContext {
    fullName: string;
    defaultBranch: string;
}

interface ActiveFence {
    char: '`' | '~';
    length: number;
}

const URL_SCHEME_REGEX = /^[a-zA-Z][a-zA-Z\d+.-]*:/;
const ANGLE_DESTINATION_REGEX = /^(\s*)<([^>]+)>([\s\S]*)$/;
const PLAIN_DESTINATION_REGEX = /^(\s*)(\S+)([\s\S]*)$/;
const BACKTICK_RUN_REGEX = /`+/g;
const MARKDOWN_IMAGE_REGEX = /!\[((?:[^\]\\]|\\.)*)\]\(((?:[^()\n]|\([^()\n]*\))+)\)/g;
const MARKDOWN_LINK_REGEX =
    /(?<!!)\[((?:!\[(?:[^\]\\]|\\.)*\]\((?:[^()\n]|\([^()\n]*\))+\)|[^\]\\]|\\.)*)\]\(((?:[^()\n]|\([^()\n]*\))+)\)/g;
const HTML_IMG_TAG_REGEX = /<img\b[^>]*>/gi;
const HTML_ANCHOR_TAG_REGEX = /<a\b[^>]*>/gi;
const HTML_SRC_ATTR_REGEX = /\b(src\s*=\s*)(["'])([^"']+)\2/i;
const HTML_HREF_ATTR_REGEX = /\b(href\s*=\s*)(["'])([^"']+)\2/i;
const FENCE_OPEN_REGEX = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const FENCE_CLOSE_REGEX = /^ {0,3}(`{3,}|~{3,})[ \t]*$/;

function isRelativeTarget(target: string): boolean {
    target = target.trim();

    if (!target) {
        return false;
    }
    if (target.startsWith('#') || target.startsWith('//')) {
        return false;
    }
    if (URL_SCHEME_REGEX.test(target)) {
        return false;
    }

    return true;
}

function buildGitHubUrl(
    target: string,
    context: ReadmeUrlRewriterContext,
    isImage: boolean,
): string {
    if (!isRelativeTarget(target)) {
        return target;
    }

    let resolvedRelativeSegments: URL;
    try {
        resolvedRelativeSegments = new URL(target.trim(), 'https://placeholder.invalid/');
    } catch {
        return target;
    }
    const cleanedPath = resolvedRelativeSegments.pathname.slice(1);

    if (!cleanedPath) {
        return target;
    }

    const encodedBranch = context.defaultBranch.split('/').map(encodeURIComponent).join('/');
    const pathSuffix = `${cleanedPath}${resolvedRelativeSegments.search}${resolvedRelativeSegments.hash}`;

    if (isImage) {
        return `https://raw.githubusercontent.com/${context.fullName}/${encodedBranch}/${pathSuffix}`;
    }

    return `https://github.com/${context.fullName}/blob/${encodedBranch}/${pathSuffix}`;
}

function rewriteDestination(
    rawDestination: string,
    context: ReadmeUrlRewriterContext,
    isImage: boolean,
): string {
    const match = ANGLE_DESTINATION_REGEX.exec(rawDestination);
    if (match) {
        const [, leading = '', url, trailing = ''] = match;
        if (url !== undefined) {
            return `${leading}<${buildGitHubUrl(url, context, isImage)}>${trailing}`;
        }
    }

    const plainMatch = PLAIN_DESTINATION_REGEX.exec(rawDestination);
    if (plainMatch) {
        const [, leading = '', url, trailing = ''] = plainMatch;
        if (url !== undefined) {
            return `${leading}${buildGitHubUrl(url, context, isImage)}${trailing}`;
        }
    }

    return rawDestination;
}

function rewriteNonCodeText(line: string, transform: (segment: string) => string): string {
    if (!line.includes('`')) {
        return transform(line);
    }

    const runs: Array<{ start: number; length: number }> = [];
    const byLength = new Map<number, number[]>();

    for (const match of line.matchAll(BACKTICK_RUN_REGEX)) {
        if (match.index === undefined) {
            continue;
        }
        const runIndex = runs.length;
        const length = match[0].length;
        runs.push({ start: match.index, length });

        const list = byLength.get(length);
        if (list) {
            list.push(runIndex);
        } else {
            byLength.set(length, [runIndex]);
        }
    }

    const pointers = new Map<number, number>();
    let result = '';
    let cursor = 0;

    for (let i = 0; i < runs.length; i++) {
        const run = runs[i];
        if (!run) {
            continue;
        }
        const { start, length } = run;
        const sameLength = byLength.get(length);
        if (!sameLength) {
            continue;
        }

        let pointer = pointers.get(length) ?? 0;
        while (pointer < sameLength.length) {
            const candidate = sameLength[pointer];
            if (candidate === undefined || candidate > i) {
                break;
            }
            pointer++;
        }
        pointers.set(length, pointer);

        const closeRunIndex = sameLength[pointer];
        if (closeRunIndex === undefined) {
            continue;
        }
        const closeRun = runs[closeRunIndex];
        if (!closeRun) {
            continue;
        }
        const closeEnd = closeRun.start + length;

        if (start > cursor) {
            result += transform(line.slice(cursor, start));
        }
        result += line.slice(start, closeEnd);
        cursor = closeEnd;
        i = closeRunIndex;
    }

    if (cursor < line.length) {
        result += transform(line.slice(cursor));
    }

    return result;
}

function rewriteTextSegment(segment: string, context: ReadmeUrlRewriterContext): string {
    let output = segment;

    if (output.includes('![') && output.includes('](')) {
        output = output.replace(
            MARKDOWN_IMAGE_REGEX,
            (_match, alt: string, dest: string) =>
                `![${alt}](${rewriteDestination(dest, context, true)})`,
        );
    }

    if (output.includes('](')) {
        output = output.replace(
            MARKDOWN_LINK_REGEX,
            (_match, label: string, dest: string) =>
                `[${label}](${rewriteDestination(dest, context, false)})`,
        );
    }

    if (output.includes('<') && output.includes('>')) {
        output = output.replace(HTML_IMG_TAG_REGEX, (tag: string) =>
            tag.replace(
                HTML_SRC_ATTR_REGEX,
                (_attrMatch, prefix: string, quote: string, url: string) =>
                    `${prefix}${quote}${buildGitHubUrl(url, context, true)}${quote}`,
            ),
        );

        output = output.replace(HTML_ANCHOR_TAG_REGEX, (tag: string) =>
            tag.replace(
                HTML_HREF_ATTR_REGEX,
                (_attrMatch, prefix: string, quote: string, url: string) =>
                    `${prefix}${quote}${buildGitHubUrl(url, context, false)}${quote}`,
            ),
        );
    }

    return output;
}

function matchFenceOpen(line: string): ActiveFence | null {
    const cleanLine = line.endsWith('\r') ? line.slice(0, -1) : line;
    const match = FENCE_OPEN_REGEX.exec(cleanLine);

    if (!match) {
        return null;
    }

    const [, marker, info = ''] = match;
    if (!marker) {
        return null;
    }

    const char = marker[0];
    if (char !== '`' && char !== '~') {
        return null;
    }

    if (char === '`' && info.includes('`')) {
        return null;
    }

    return { char, length: marker.length };
}

function isFenceClosed(line: string, activeFence: ActiveFence): boolean {
    const cleanLine = line.endsWith('\r') ? line.slice(0, -1) : line;
    const match = FENCE_CLOSE_REGEX.exec(cleanLine);

    if (!match) {
        return false;
    }

    const [, marker] = match;
    if (!marker) {
        return false;
    }

    return marker[0] === activeFence.char && marker.length >= activeFence.length;
}

export function rewriteReadmeUrls(markdown: string, context: ReadmeUrlRewriterContext): string {
    if (!markdown) {
        return markdown;
    }

    const lines = markdown.split('\n');
    let activeFence: ActiveFence | null = null;

    const mappedLines = lines.map((line) => {
        if (activeFence) {
            activeFence = isFenceClosed(line, activeFence) ? null : activeFence;
            return line;
        }
        const opened = matchFenceOpen(line);
        if (opened) {
            activeFence = opened;
            return line;
        }
        return rewriteNonCodeText(line, (segment) => rewriteTextSegment(segment, context));
    });

    const result = mappedLines.join('\n');
    return result;
}
