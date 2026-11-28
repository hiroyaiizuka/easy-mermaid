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

// 行頭の空白はいくつでも許す。リストの下に字下げしたフェンスも拾い、取りこぼすよりは外に出す側に倒す。
const FENCE = /^\s*(`{3,}|~{3,})(.*)$/;
const QUOTE_PREFIX = /^(?:[ \t]*>[ \t]?)+/;
const FRONTMATTER_END = /^(?:---|\.\.\.)\s*$/;

/**
 * カーソル位置に ```mermaid ブロックを入れる場所と文字列を決める。
 * - 行の途中なら空行で挟み、ブロックを独立した段落にする。分けた所の空白は落とす。
 * - frontmatter や別のコードブロックの中なら、壊さないよう、その終わりの行の後ろに出す。
 * - 引用・コールアウトの中なら、各行に同じ `>` を付けて中に残す。
 * - 開いた後にノートが縮んでいても、届く所に寄せる。
 */
export function planInsertion(lines: readonly string[], cursor: Position, block: string): Insertion {
	const at = outsideFrontmatter(lines, outsideCodeBlock(lines, clamp(lines, cursor)));
	const line = lines[at.line] ?? '';
	const prefix = line.match(QUOTE_PREFIX)?.[0] ?? '';
	const ch = Math.max(at.ch, prefix.length);
	const head = line.slice(prefix.length, ch).trimEnd();
	const tail = line.slice(ch).trimStart();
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

function outsideFrontmatter(lines: readonly string[], cursor: Position): Position {
	if (lines[0]?.trimEnd() !== '---') return cursor;
	const end = lines.findIndex((line, i) => i > 0 && FRONTMATTER_END.test(line));
	return end !== -1 && cursor.line <= end ? endOf(lines, end) : cursor;
}

/** カーソルがコードブロックの中（開くフェンスの行を含む）なら、閉じるフェンスの行末を返す。 */
function outsideCodeBlock(lines: readonly string[], cursor: Position): Position {
	let open: string | null = null;
	for (let i = 0; i < lines.length; i++) {
		const body = (lines[i] ?? '').replace(QUOTE_PREFIX, '');
		if (open === null) {
			if (i > cursor.line) return cursor;
			open = openingFence(body);
		} else if (closes(body, open)) {
			if (i >= cursor.line) return endOf(lines, i);
			open = null;
		}
	}
	return open === null ? cursor : endOf(lines, lines.length - 1);
}

function openingFence(body: string): string | null {
	const [, fence, info = ''] = body.match(FENCE) ?? [];
	// バッククォートのフェンスの後ろにバッククォートがあれば、行頭のインラインコード（CommonMark）。
	if (!fence || (fence.startsWith('`') && info.includes('`'))) return null;
	return fence;
}

function closes(body: string, open: string): boolean {
	const fence = body.match(FENCE)?.[1];
	return fence !== undefined
		&& fence[0] === open[0]
		&& fence.length >= open.length
		&& body.trim() === fence;
}
