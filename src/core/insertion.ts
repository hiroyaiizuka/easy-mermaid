export interface Position {
	line: number;
	ch: number;
}

/** `from`〜`to`（同じ行の中）を `text` で置き換える。 */
export interface Insertion {
	from: Position;
	to: Position;
	text: string;
}

interface Fence {
	marker: string;
	/** 行頭（引用の `>` の後ろ）から測ったフェンスの字下げ。リスト記号の幅も含む。 */
	indent: number;
	/** リスト項目の行で開いたフェンスなら、その項目の中身の桁。これより浅い行が来たら項目と一緒に終わる。 */
	listContent: number | null;
	depth: number;
	line: number;
}

const QUOTE_PREFIX = /^(?:[ \t]*>[ \t]?)+/;
// 開くフェンスの字下げはいくつでも許す（リストの下に字下げしたフェンスも拾い、取りこぼすよりは外に出す側に倒す）。
const OPENING_FENCE = /^(\s*)(`{3,}|~{3,})(.*)$/;
const CLOSING_FENCE = /^(\s*)(`{3,}|~{3,})\s*$/;
const LIST_MARKER = /^\s*(?:[-*+]|\d{1,9}[.)])[ \t]+/;
const FRONTMATTER_END = /^---\s*$/;

/**
 * カーソル位置に ```mermaid ブロックを入れる場所と文字列を決める。
 * - 行の途中なら空行で挟み、ブロックを独立した段落にする。分けた所の空白は落とす。
 * - frontmatter や別のコードブロックの中なら、壊さないよう外に出す。
 * - 引用・コールアウトの中なら、各行に同じ `>` を付けて中に残す。
 * - 開いた後にノートが縮んでいても、届く所に寄せる。
 */
export function planInsertion(lines: readonly string[], cursor: Position, block: string): Insertion {
	const at = outsideCodeAndFrontmatter(lines, clamp(lines, cursor));
	const line = lines[at.line] ?? '';
	const prefix = quotePrefix(line);
	const head = line.slice(prefix.length, Math.max(at.ch, prefix.length)).trimEnd();
	// 行頭（字下げの中）なら行をそのまま後ろに送り、字下げを残す。行を分けるときは、分けた所の空白を落とす。
	const rest = head ? line.slice(Math.max(at.ch, prefix.length)).trimStart() : line.slice(prefix.length);
	const tail = rest.trim() ? rest : '';
	const text = `${head ? '\n\n' : ''}${block}${tail ? '\n\n' : ''}`.replace(/\n/g, `\n${prefix}`);
	return {
		from: { line: at.line, ch: prefix.length + head.length },
		to: { line: at.line, ch: line.length - tail.length },
		text,
	};
}

function clamp(lines: readonly string[], { line, ch }: Position): Position {
	const clampedLine = Math.min(Math.max(line, 0), Math.max(lines.length - 1, 0));
	return { line: clampedLine, ch: Math.min(Math.max(ch, 0), (lines[clampedLine] ?? '').length) };
}

function endOf(lines: readonly string[], line: number): Position {
	return { line, ch: (lines[line] ?? '').length };
}

function quotePrefix(line: string): string {
	return line.match(QUOTE_PREFIX)?.[0] ?? '';
}

function outsideCodeAndFrontmatter(lines: readonly string[], cursor: Position): Position {
	const frontmatterEnd = lines[0]?.trimEnd() === '---'
		? lines.findIndex((line, i) => i > 0 && FRONTMATTER_END.test(line))
		: -1;
	if (frontmatterEnd !== -1 && cursor.line <= frontmatterEnd) return endOf(lines, frontmatterEnd);
	return outsideCodeBlock(lines, cursor, frontmatterEnd + 1);
}

/**
 * カーソルがコードブロックの中（開くフェンスの行を含む）なら、閉じるフェンスの行末を返す。
 * 閉じるフェンスの無いブロック（ノートの終わりか、引用・リスト項目の終わりまで続く。CommonMark）なら、開くフェンスの前に出す。
 */
function outsideCodeBlock(lines: readonly string[], cursor: Position, start: number): Position {
	let open: Fence | null = null;
	for (let i = start; i < lines.length; i++) {
		const line = lines[i] ?? '';
		const prefix = quotePrefix(line);
		const body = line.slice(prefix.length);
		const depth = prefix.split('>').length - 1;
		if (open !== null && endsContainer(body, depth, open)) {
			if (i > cursor.line) return { line: open.line, ch: 0 };
			open = null;
		}
		if (open === null) {
			if (i > cursor.line) return cursor;
			open = openingFence(body, depth, i);
		} else if (closes(body, depth, open)) {
			if (i >= cursor.line) return endOf(lines, i);
			open = null;
		}
	}
	return open === null ? cursor : { line: open.line, ch: 0 };
}

function openingFence(body: string, depth: number, line: number): Fence | null {
	const listMarker = body.match(LIST_MARKER)?.[0] ?? '';
	const [, spaces = '', marker, info = ''] = body.slice(listMarker.length).match(OPENING_FENCE) ?? [];
	// バッククォートのフェンスの後ろにバッククォートがあれば、行頭のインラインコード（CommonMark）。
	if (!marker || (marker.startsWith('`') && info.includes('`'))) return null;
	return {
		marker,
		indent: listMarker.length + spaces.length,
		listContent: listMarker ? listMarker.length : null,
		depth,
		line,
	};
}

/** 引用が浅くなるか、リスト項目より浅い行が来たら、その中で開いたフェンスも終わる。 */
function endsContainer(body: string, depth: number, open: Fence): boolean {
	if (depth < open.depth) return true;
	if (open.listContent === null || !body.trim()) return false;
	return body.length - body.trimStart().length < open.listContent;
}

function closes(body: string, depth: number, open: Fence): boolean {
	const [, indent = '', marker] = body.match(CLOSING_FENCE) ?? [];
	return marker !== undefined
		&& depth === open.depth
		&& indent.length <= open.indent + 3
		&& marker[0] === open.marker[0]
		&& marker.length >= open.marker.length;
}
