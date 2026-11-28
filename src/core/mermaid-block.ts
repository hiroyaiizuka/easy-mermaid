/** A ```mermaid block at the top level of a note, as Obsidian draws it. */
export interface MermaidBlock {
	/** Line of the opening fence. */
	start: number;
	/** Line of the closing fence. */
	end: number;
	/** The Mermaid text between the fences. */
	source: string;
	/** The note's lines from `start` to `end`, fences included, to check the block again before changing it. */
	lines: string[];
}

/**
 * Why there is no block to take at the cursor:
 * - `outside`: the cursor is not in a code block.
 * - `code`: the cursor is in a code block that is not a top-level Mermaid block (another language, or an example inside one).
 * - `container`: the block sits in a quote, callout, or list item.
 * - `unclosed`: the Mermaid block has no closing fence.
 */
export type MissingReason = 'outside' | 'code' | 'container' | 'unclosed';

export type BlockLookup = { found: true; block: MermaidBlock } | { found: false; reason: MissingReason };

interface Region {
	start: number;
	/** null when the fence never closes. */
	end: number | null;
	mermaid: boolean;
	inContainer: boolean;
}

interface OpenFence {
	marker: string;
	indent: number;
	start: number;
	mermaid: boolean;
	/** Content column of the list item the fence is in, or null at the top level. */
	listContent: number | null;
}

const FENCE = /^(\s*)(`{3,}|~{3,})(.*)$/;
const CLOSING_FENCE = /^(\s*)(`{3,}|~{3,})\s*$/;
const LIST_MARKER = /^(\s*)(?:[-*+]|\d{1,9}[.)])(?:[ \t]+|$)/;
const QUOTE = /^ {0,3}>/;
const QUOTE_LEVEL = /^ {0,3}> ?/;

/** The top-level ```mermaid block around `cursorLine`, or why there is none. */
export function findMermaidBlock(lines: readonly string[], cursorLine: number): BlockLookup {
	const region = scanRegions(lines).find((r) => r.start <= cursorLine && cursorLine <= (r.end ?? lines.length - 1));
	if (!region) return QUOTE.test(lines[cursorLine] ?? '') ? lookInQuote(lines, cursorLine) : missing('outside');
	if (region.inContainer) return missing('container');
	if (!region.mermaid) return missing('code');
	if (region.end === null) return missing('unclosed');
	const blockLines = lines.slice(region.start, region.end + 1);
	return {
		found: true,
		block: { start: region.start, end: region.end, source: blockLines.slice(1, -1).join('\n'), lines: blockLines },
	};
}

/** Whether `block` is still in `lines`, on the same lines, with the same text, and still a top-level Mermaid block. */
export function isSameBlock(lines: readonly string[], block: MermaidBlock): boolean {
	const again = findMermaidBlock(lines, block.start);
	return again.found
		&& again.block.start === block.start
		&& again.block.end === block.end
		&& again.block.lines.every((line, i) => line === block.lines[i]);
}

/** The body of a part note: just the block, with a backtick fence longer than any the source starts a line with. */
export function toPartNoteBody(source: string): string {
	const longest = Math.max(0, ...source.split('\n').map((line) => line.match(/^\s*(`+)/)?.[1]?.length ?? 0));
	const fence = '`'.repeat(Math.max(3, longest + 1));
	return `${fence}mermaid\n${source ? `${source}\n` : ''}${fence}\n`;
}

function missing(reason: MissingReason): BlockLookup {
	return { found: false, reason };
}

/** A block in a quote or callout is never taken; tell `container` apart from plain quoted text. */
function lookInQuote(lines: readonly string[], cursorLine: number): BlockLookup {
	let first = cursorLine;
	while (first > 0 && QUOTE.test(lines[first - 1] ?? '')) first--;
	let last = cursorLine;
	while (last < lines.length - 1 && QUOTE.test(lines[last + 1] ?? '')) last++;
	const inner = lines.slice(first, last + 1).map((line) => line.replace(QUOTE_LEVEL, ''));
	const result = findMermaidBlock(inner, cursorLine - first);
	if (result.found || result.reason === 'unclosed') return missing('container');
	return result;
}

function scanRegions(lines: readonly string[]): Region[] {
	const regions: Region[] = [];
	// Content columns of the list items the scan is in, innermost last.
	const lists: number[] = [];
	let open: OpenFence | null = null;
	for (let i = frontmatterEnd(lines) + 1; i < lines.length; i++) {
		const line = lines[i] ?? '';
		const indent = indentOf(line);
		const blank = !line.trim();
		if (open !== null) {
			if (open.listContent !== null && !blank && indent < open.listContent) {
				// The list item ends, and the fence with it.
				regions.push(regionOf(open, i - 1));
				open = null;
			} else {
				if (closes(line, indent, open)) {
					regions.push(regionOf(open, i));
					open = null;
				}
				continue;
			}
		}
		if (blank || QUOTE.test(line)) {
			if (!blank) lists.length = 0;
			continue;
		}
		while (lists.length > 0 && (lists[lists.length - 1] ?? 0) > indent) lists.pop();
		const marker = line.match(LIST_MARKER);
		if (marker) {
			const content = marker[0].length;
			lists.push(content);
			open = openFence(line.slice(content), content, i, content);
		} else {
			const listContent = lists.length > 0 ? (lists[lists.length - 1] ?? null) : null;
			// Four spaces at the top level make an indented code block, not a fence.
			if (listContent !== null || indent <= 3) open = openFence(line.trimStart(), indent, i, listContent);
		}
	}
	if (open !== null) regions.push(regionOf(open, null));
	return regions;
}

function openFence(rest: string, indent: number, start: number, listContent: number | null): OpenFence | null {
	const [, spaces = '', marker, info = ''] = rest.match(FENCE) ?? [];
	// A backtick after a backtick fence makes an inline code span (CommonMark).
	if (!marker || spaces || (marker.startsWith('`') && info.includes('`'))) return null;
	return { marker, indent, start, mermaid: info.trim().split(/\s+/)[0] === 'mermaid', listContent };
}

function closes(line: string, indent: number, open: OpenFence): boolean {
	const marker = line.match(CLOSING_FENCE)?.[2];
	return marker !== undefined
		&& marker[0] === open.marker[0]
		&& marker.length >= open.marker.length
		&& indent <= (open.listContent ?? 0) + 3;
}

function regionOf(open: OpenFence, end: number | null): Region {
	return { start: open.start, end, mermaid: open.mermaid, inContainer: open.listContent !== null };
}

function indentOf(line: string): number {
	let width = 0;
	for (const char of line) {
		if (char === ' ') width++;
		else if (char === '\t') width += 4 - (width % 4);
		else break;
	}
	return width;
}

function frontmatterEnd(lines: readonly string[]): number {
	if (lines[0]?.trimEnd() !== '---') return -1;
	return lines.findIndex((line, i) => i > 0 && /^(---|\.\.\.)\s*$/.test(line));
}
