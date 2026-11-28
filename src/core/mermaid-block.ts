/** ノートの最上位にある ```mermaid ブロック（Obsidian が図として描く物）。 */
export interface MermaidBlock {
	/** 開くフェンスの行。 */
	start: number;
	/** 閉じるフェンスの行。 */
	end: number;
	/** フェンスの間の Mermaid テキスト。 */
	source: string;
	/** `start`〜`end` の行（フェンスを含む）。書き換える前に確かめ直すために持つ。 */
	lines: string[];
}

/**
 * カーソルの所に切り出せるブロックが無い理由。
 * - `outside`：コードブロックの外。
 * - `code`：Mermaid でないコードブロックの中（別の言語や、その中に書かれた ```mermaid の例）。
 * - `container`：引用・コールアウト・リスト項目の中のブロック。
 * - `unclosed`：閉じるフェンスの無い ```mermaid ブロック。
 * - `comment`：Obsidian のコメント（`%%`〜`%%`）の中。描かれないので切り出さない。
 */
export type MissingReason = 'outside' | 'code' | 'container' | 'unclosed' | 'comment';

export interface Replacement {
	from: { line: number; ch: number };
	to: { line: number; ch: number };
	text: string;
}

export type BlockLookup = { found: true; block: MermaidBlock } | { found: false; reason: MissingReason };

type Region
	= | {
		kind: 'code';
		start: number;
		/** 閉じないフェンスなら null。 */
		end: number | null;
		mermaid: boolean;
		inContainer: boolean;
	}
	| { kind: 'comment'; start: number; end: number };

interface OpenFence {
	marker: string;
	start: number;
	mermaid: boolean;
	/** フェンスがあるリスト項目の中身の桁。最上位なら null。 */
	listContent: number | null;
}

const FENCE = /^(`{3,}|~{3,})(.*)$/;
const CLOSING_FENCE = /^(\s*)(`{3,}|~{3,})\s*$/;
const LIST_MARKER = /^(\s*)(?:[-*+]|\d{1,9}[.)])(?:[ \t]+|$)/;
const QUOTE = /^ {0,3}>/;
const QUOTE_LEVEL = /^ {0,3}> ?/;
const INLINE_CODE = /(`+).*?\1/g;

/** `cursorLine` を含む最上位の ```mermaid ブロックか、無い理由。 */
export function findMermaidBlock(lines: readonly string[], cursorLine: number): BlockLookup {
	return lookUp(lines, cursorLine, frontmatterEnd(lines) + 1);
}

/** `from` の行から走査する。引用の中を見るときは frontmatter を探さない。 */
function lookUp(lines: readonly string[], cursorLine: number, from: number): BlockLookup {
	const region = scanRegions(lines, from).find((r) => r.start <= cursorLine && cursorLine <= (r.end ?? lines.length - 1));
	if (!region) return QUOTE.test(lines[cursorLine] ?? '') ? lookInQuote(lines, cursorLine) : missing('outside');
	if (region.kind === 'comment') return missing('comment');
	if (region.inContainer) return missing('container');
	if (!region.mermaid) return missing('code');
	if (region.end === null) return missing('unclosed');
	const blockLines = lines.slice(region.start, region.end + 1);
	return {
		found: true,
		block: { start: region.start, end: region.end, source: blockLines.slice(1, -1).join('\n'), lines: blockLines },
	};
}

/** `block` が `lines` の同じ行に同じ本文のまま、最上位の Mermaid ブロックとして残っているか。 */
export function isSameBlock(lines: readonly string[], block: MermaidBlock): boolean {
	const again = findMermaidBlock(lines, block.start);
	return again.found
		&& again.block.start === block.start
		&& again.block.end === block.end
		&& again.block.lines.every((line, i) => line === block.lines[i]);
}

/** 部品ノートの本文。ブロックだけで、フェンスは本文の行頭のどのバッククォートの並びより長くする。 */
export function toPartNoteBody(source: string): string {
	const longest = Math.max(0, ...source.split('\n').map((line) => line.match(/^\s*(`+)/)?.[1]?.length ?? 0));
	const fence = '`'.repeat(Math.max(3, longest + 1));
	return `${fence}mermaid\n${source ? `${source}\n` : ''}${fence}\n`;
}

/** ブロックを埋め込みに置き換える範囲と文字列。前後の行に文字があれば空行で挟み、埋め込みを独立した段落にする。 */
export function embedReplacement(lines: readonly string[], block: MermaidBlock, embed: string): Replacement {
	const before = block.start > 0 && (lines[block.start - 1] ?? '').trim() !== '';
	const after = (lines[block.end + 1] ?? '').trim() !== '';
	return {
		from: { line: block.start, ch: 0 },
		to: { line: block.end, ch: (lines[block.end] ?? '').length },
		text: `${before ? '\n' : ''}${embed}${after ? '\n' : ''}`,
	};
}

function missing(reason: MissingReason): BlockLookup {
	return { found: false, reason };
}

/** 引用・コールアウトの中は切り出さない。中にブロックがあれば `container`、ただの引用文なら `outside`。 */
function lookInQuote(lines: readonly string[], cursorLine: number): BlockLookup {
	let first = cursorLine;
	while (first > 0 && QUOTE.test(lines[first - 1] ?? '')) first--;
	let last = cursorLine;
	while (last < lines.length - 1 && QUOTE.test(lines[last + 1] ?? '')) last++;
	const inner = lines.slice(first, last + 1).map((line) => line.replace(QUOTE_LEVEL, ''));
	const result = lookUp(inner, cursorLine - first, 0);
	if (result.found || result.reason === 'unclosed') return missing('container');
	return result;
}

function scanRegions(lines: readonly string[], from: number): Region[] {
	const regions: Region[] = [];
	// 今いるリスト項目の中身の桁。内側の項目ほど後ろ。
	const lists: number[] = [];
	let open: OpenFence | null = null;
	let commentStart: number | null = null;
	for (let i = from; i < lines.length; i++) {
		const line = lines[i] ?? '';
		const indent = indentOf(line);
		const blank = !line.trim();
		if (open !== null) {
			if (open.listContent !== null && !blank && indent < open.listContent) {
				// リスト項目が終わり、その中のフェンスも一緒に終わる。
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
		// `%%` が奇数個ある行で、コメントが開くか閉じる。コードブロック・インラインコード・字下げのコードブロックの `%%` は数えない。
		const inIndentedCode = commentStart === null && indent >= 4 && lists.length === 0;
		const togglesComment = !inIndentedCode && (line.replace(INLINE_CODE, '').match(/%%/g)?.length ?? 0) % 2 === 1;
		if (commentStart !== null) {
			if (togglesComment) {
				regions.push({ kind: 'comment', start: commentStart, end: i });
				commentStart = null;
			}
			continue;
		}
		if (togglesComment) {
			commentStart = i;
			continue;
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
			open = openFence(line.slice(content), i, content);
		} else {
			const listContent = lists.length > 0 ? (lists[lists.length - 1] ?? null) : null;
			// 最上位で 4 つ以上の字下げは、フェンスでなく字下げのコードブロック。
			if (listContent !== null || indent <= 3) open = openFence(line.trimStart(), i, listContent);
		}
	}
	if (open !== null) regions.push(regionOf(open, null));
	if (commentStart !== null) regions.push({ kind: 'comment', start: commentStart, end: lines.length - 1 });
	return regions;
}

function openFence(rest: string, start: number, listContent: number | null): OpenFence | null {
	const [, marker, info = ''] = rest.match(FENCE) ?? [];
	// バッククォートのフェンスの後ろにバッククォートがあれば、行頭のインラインコード（CommonMark）。
	if (!marker || (marker.startsWith('`') && info.includes('`'))) return null;
	return { marker, start, mermaid: info.trim().split(/\s+/)[0] === 'mermaid', listContent };
}

function closes(line: string, indent: number, open: OpenFence): boolean {
	const marker = line.match(CLOSING_FENCE)?.[2];
	return marker !== undefined
		&& marker[0] === open.marker[0]
		&& marker.length >= open.marker.length
		&& indent <= (open.listContent ?? 0) + 3;
}

function regionOf(open: OpenFence, end: number | null): Region {
	return { kind: 'code', start: open.start, end, mermaid: open.mermaid, inContainer: open.listContent !== null };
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
